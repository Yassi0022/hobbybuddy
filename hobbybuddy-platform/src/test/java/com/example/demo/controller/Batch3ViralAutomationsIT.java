package com.example.demo.controller;

import com.example.demo.model.Event;
import com.example.demo.model.User;
import com.example.demo.model.UserReport;
import com.example.demo.repository.*;
import com.example.demo.security.JwtUtil;
import com.example.demo.service.NotificationService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import java.time.LocalDateTime;
import java.util.ArrayList;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Batch3: public profile opt-in privacy, tracked invite landing,
 * notifications dedup, moderation queue + block/audit, series + feedback.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestPropertySource(properties = "app.admin.emails=admin3@test.com")
class Batch3ViralAutomationsIT {

    @Autowired MockMvc mockMvc;
    @Autowired UserRepository users;
    @Autowired EventRepository events;
    @Autowired UserReportRepository reports;
    @Autowired ModerationAuditRepository audit;
    @Autowired AppNotificationRepository notifications;
    @Autowired InviteTokenRepository inviteTokens;
    @Autowired MatchRequestRepository matchRequests;
    @Autowired MessageRepository messageRepo;
    @Autowired NotificationService notificationService;
    @Autowired PasswordEncoder encoder;
    @Autowired JwtUtil jwt;

    private User alice, bob, admin;

    @BeforeEach
    void setUp() {
        inviteTokens.deleteAll();
        matchRequests.deleteAll();
        messageRepo.deleteAll();
        notifications.deleteAll();
        audit.deleteAll();
        reports.deleteAll();
        events.deleteAll();
        users.deleteAll();
        alice = create("alice3@test.com", "Alice Rossi");
        bob = create("bob3@test.com", "Bob Bianchi");
        admin = create("admin3@test.com", "Admin");
    }

    private User create(String email, String name) {
        User u = new User();
        u.setEmail(email);
        u.setPassword(encoder.encode("pass1234"));
        u.setEmailVerified(true);
        u.setName(name);
        u.setCity("Palermo");
        u.setHobbies("Music 🎵,Photography 📷");
        u.setArchetype("The Explorer");
        return users.save(u);
    }

    private String auth(User u) { return "Bearer " + jwt.generateToken(u.getEmail(), u.getAuthVersion()); }

    @Test
    void publicProfileOnlyAfterOptInAndPrivacySafe() throws Exception {
        // No slug yet: nothing public.
        mockMvc.perform(get("/api/public/profiles/alice-xxxxxx")).andExpect(status().isNotFound());

        String prefs = mockMvc.perform(put("/api/users/me/preferences")
                        .header("Authorization", auth(alice))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"publicProfileOptIn\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.publicProfilePath").exists())
                .andReturn().getResponse().getContentAsString();
        String slug = prefs.replaceAll(".*\"publicSlug\":\"([^\"]+)\".*", "$1");

        String body = mockMvc.perform(get("/api/public/profiles/" + slug))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.firstName").value("Alice"))
                .andExpect(jsonPath("$.city").value("Palermo"))
                .andExpect(jsonPath("$.emailVerified").value(true))
                .andReturn().getResponse().getContentAsString();
        assertFalse(body.contains("alice3@test.com"), "email must never be public");
        assertFalse(body.contains("Rossi"), "surname stays private");
        assertFalse(body.toLowerCase().contains("score"));

        // Opt back out: link dies immediately.
        mockMvc.perform(put("/api/users/me/preferences")
                        .header("Authorization", auth(alice))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"publicProfileOptIn\":false}"))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/public/profiles/" + slug)).andExpect(status().isNotFound());
    }

    @Test
    void inviteLandsOnQuizOrEventWithSrc() throws Exception {
        String quiz = mockMvc.perform(post("/api/invites")
                        .header("Authorization", auth(alice))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"landing\":\"quiz\"}"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertTrue(quiz.contains("/quiz?src=invite&token="), quiz);

        Event e = event("Concerto", LocalDateTime.now().plusDays(3));
        String ev = mockMvc.perform(post("/api/invites")
                        .header("Authorization", auth(alice))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"landing\":\"event\",\"eventId\":" + e.getId() + "}"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertTrue(ev.contains("/events/" + e.getId() + "?src=invite&token="), ev);
    }

    @Test
    void notificationsDedupAndOwnOnly() throws Exception {
        assertTrue(notificationService.notifyInApp(alice, "test", "Ciao", "body", "/events", "k1:" + alice.getId()));
        assertFalse(notificationService.notifyInApp(alice, "test", "Ciao", "body", "/events", "k1:" + alice.getId()),
                "same dedup key must not duplicate");
        mockMvc.perform(get("/api/notifications").header("Authorization", auth(alice)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.hasUnread").value(true))
                .andExpect(jsonPath("$.items[0].title").value("Ciao"));
        mockMvc.perform(get("/api/notifications").header("Authorization", auth(bob)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.hasUnread").value(false));
    }

    @Test
    void moderationQueueAdminOnlyBlockSuspendsAndAudits() throws Exception {
        UserReport r = new UserReport();
        r.setReporterId(alice.getId());
        r.setReportedId(bob.getId());
        r.setReason("harassment");
        r = reports.save(r);

        mockMvc.perform(get("/api/admin/reports").header("Authorization", auth(alice)))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/admin/reports").header("Authorization", auth(admin)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.reports[0].reason").value("harassment"));

        mockMvc.perform(post("/api/admin/reports/" + r.getId() + "/block")
                        .header("Authorization", auth(admin))
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("BLOCKED"));
        assertTrue(users.findById(bob.getId()).orElseThrow().isSuspended());
        assertEquals(1, audit.findByReportIdOrderByCreatedAtDesc(r.getId()).size());
        // Suspended account can no longer use the API.
        mockMvc.perform(get("/api/notifications").header("Authorization", auth(bob)))
                .andExpect(status().isForbidden());
    }

    @Test
    void seriesAndPostEventFeedback() throws Exception {
        Event past = event("Concerto passato", LocalDateTime.now().minusDays(1));
        past.getParticipants().add(alice);
        alice.setEventVisibilityConsent(true);
        users.save(alice);
        events.save(past);
        Event next = event("Concerto prossimo", LocalDateTime.now().plusDays(5));
        next.getParticipants().add(alice);
        events.save(next);

        String body = mockMvc.perform(get("/api/events/" + past.getId() + "/series"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertTrue(body.contains("Concerto prossimo"), body);
        assertTrue(body.contains("Alice"), body);

        mockMvc.perform(post("/api/events/" + past.getId() + "/feedback")
                        .header("Authorization", auth(alice))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rating\":\"great\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/events/" + past.getId() + "/feedback")
                        .header("Authorization", auth(bob))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rating\":\"great\"}"))
                .andExpect(status().isForbidden());
    }

    private Event event(String title, LocalDateTime date) {
        Event e = new Event();
        e.setTitle(title);
        e.setDescription("desc");
        e.setHobbyCategory("Musica live");
        e.setLocation("Teatro Politeama, Palermo");
        e.setCity("Palermo");
        e.setDate(date);
        e.setMaxParticipants(20);
        e.setParticipants(new ArrayList<>());
        return events.save(e);
    }
}
