package com.example.demo.controller;

import com.example.demo.model.Event;
import com.example.demo.model.User;
import com.example.demo.repository.EventRepository;
import com.example.demo.repository.FunnelEventRepository;
import com.example.demo.repository.InviteTokenRepository;
import com.example.demo.repository.MatchRequestRepository;
import com.example.demo.repository.MessageRepository;
import com.example.demo.repository.UserRepository;
import com.example.demo.security.JwtUtil;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Batch 2: public shareable event detail, RSVP needs a verified account,
 * attendee faces are consent-only with no counters, funnel src channel.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class Batch2EventsIT {

    @Autowired MockMvc mockMvc;
    @Autowired UserRepository userRepository;
    @Autowired EventRepository eventRepository;
    @Autowired FunnelEventRepository funnelRepository;
    @Autowired InviteTokenRepository inviteTokenRepository;
    @Autowired MatchRequestRepository matchRequestRepository;
    @Autowired MessageRepository messageRepository;
    @Autowired PasswordEncoder passwordEncoder;
    @Autowired JwtUtil jwtUtil;

    private User alice;
    private User bob;
    private Event seedEvent;

    @BeforeEach
    void setUp() {
        // Shared H2 across IT suites: clear FK holders before deleting users.
        inviteTokenRepository.deleteAll();
        matchRequestRepository.deleteAll();
        messageRepository.deleteAll();
        funnelRepository.deleteAll();
        eventRepository.deleteAll();
        userRepository.deleteAll();
        alice = createUser("alice2@test.com", "Alice Rossi", true);
        bob = createUser("bob2@test.com", "Bob Bianchi", true);
        seedEvent = new Event();
        seedEvent.setTitle("Concerto seed Palermo");
        seedEvent.setDescription("desc");
        seedEvent.setHobbyCategory("Musica live");
        seedEvent.setLocation("Teatro Politeama, Palermo");
        seedEvent.setCity("Palermo");
        seedEvent.setDate(LocalDateTime.now().plusDays(7));
        seedEvent.setMaxParticipants(20);
        seedEvent.setCreatedBy(null);
        seedEvent.setExternalId("seed:test-palermo");
        seedEvent.setSourceName("Fonte ufficiale");
        seedEvent.setExternalUrl("https://example.org/biglietti");
        seedEvent.setMeetingPoint("Ritrovo nel foyer");
        seedEvent.setPriceLabel(null);
        seedEvent.setParticipants(new ArrayList<>());
        seedEvent = eventRepository.save(seedEvent);
    }

    private User createUser(String email, String name, boolean verified) {
        User u = new User();
        u.setEmail(email);
        u.setPassword(passwordEncoder.encode("pass1234"));
        u.setEmailVerified(verified);
        u.setName(name);
        u.setCity("Palermo");
        u.setAge(28);
        return userRepository.save(u);
    }

    @Test
    void publicDetailWithoutAccountIsPrivacySafe() throws Exception {
        // Bob attends but never consented: his face must not appear.
        seedEvent.getParticipants().add(bob);
        eventRepository.save(seedEvent);

        String body = mockMvc.perform(get("/api/events/" + seedEvent.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Concerto seed Palermo"))
                .andExpect(jsonPath("$.origin").value("seed"))
                .andExpect(jsonPath("$.meetingPoint").value("Ritrovo nel foyer"))
                .andExpect(jsonPath("$.externalUrl").value("https://example.org/biglietti"))
                .andExpect(jsonPath("$.participants").isEmpty())
                .andReturn().getResponse().getContentAsString();
        assertFalse(body.contains("Bob"), "non-consenting participant leaked");
        assertFalse(body.contains("participantCount"), "counter leaked");
        assertFalse(body.contains("@test.com"), "email leaked");
    }

    @Test
    void publicListShowsSeedEventInPalermo() throws Exception {
        mockMvc.perform(get("/api/events").param("city", "Palermo"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.events[0].title").value("Concerto seed Palermo"))
                .andExpect(jsonPath("$.events[0].origin").value("seed"));
    }

    @Test
    void rsvpRequiresVerifiedAccountAndGrantsConsent() throws Exception {
        User unverified = createUser("unverified@test.com", "Uma", false);
        mockMvc.perform(post("/api/events/" + seedEvent.getId() + "/join")
                        .header("Authorization", "Bearer " + jwtUtil.generateToken(unverified.getEmail())))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("email_not_verified"));

        mockMvc.perform(post("/api/events/" + seedEvent.getId() + "/join"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/events/" + seedEvent.getId() + "/join")
                        .header("Authorization", "Bearer " + jwtUtil.generateToken(alice.getEmail())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.joined").value(true));

        // After joining with the notice, Alice's first name (only) is shown.
        String body = mockMvc.perform(get("/api/events/" + seedEvent.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.participants[0].name").value("Alice"))
                .andReturn().getResponse().getContentAsString();
        assertFalse(body.contains("Rossi"), "surname leaked");

        // Leave removes her again.
        mockMvc.perform(delete("/api/events/" + seedEvent.getId() + "/join")
                        .header("Authorization", "Bearer " + jwtUtil.generateToken(alice.getEmail())))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/events/" + seedEvent.getId()))
                .andExpect(jsonPath("$.participants").isEmpty());
    }

    @Test
    void detailNotFoundIsJson404() throws Exception {
        mockMvc.perform(get("/api/events/999999"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error").value("Event not found"));
    }

    @Test
    void funnelStoresSanitizedSrcOnly() throws Exception {
        mockMvc.perform(post("/api/funnel/events")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"event":"landing_visit","sessionId":"session-123456",
                                 "path":"/","src":"qr-unipa"}
                                """))
                .andExpect(status().isAccepted());
        mockMvc.perform(post("/api/funnel/events")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"event":"share_click","sessionId":"session-123456",
                                 "path":"/events/1","src":"evil src with spaces & token=abc"}
                                """))
                .andExpect(status().isAccepted());
        List<com.example.demo.model.FunnelEvent> rows = funnelRepository.findAll();
        assertEquals(2, rows.size());
        assertTrue(rows.stream().anyMatch(r -> "qr-unipa".equals(r.getSrc())));
        assertTrue(rows.stream().anyMatch(r -> r.getSrc() == null),
                "crafted src must be dropped, not stored");
    }

    @Test
    void cityNormalizationPalermo() {
        // Profile city write path normalizes via LocationService; Palermo
        // stays Palermo so seed events match the profile-city listing.
        assertEquals("Palermo",
                new com.example.demo.service.LocationService().normalizeCity("  palermo "));
    }
}
