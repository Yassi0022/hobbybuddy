package com.example.demo.controller;

import com.example.demo.model.Event;
import com.example.demo.model.User;
import com.example.demo.repository.EventRepository;
import com.example.demo.repository.FunnelEventRepository;
import com.example.demo.repository.MatchRequestRepository;
import com.example.demo.repository.PasswordResetTokenRepository;
import com.example.demo.repository.UserBlockRepository;
import com.example.demo.repository.UserReportRepository;
import com.example.demo.repository.UserRepository;
import com.example.demo.security.JwtUtil;
import org.junit.jupiter.api.AfterEach;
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
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Batch 1 P0: guest quiz funnel, past events, block/report/export/delete,
 * no numeric matching score in user payloads, funnel measurement.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class Batch1P0IT {

    @Autowired MockMvc mockMvc;
    @Autowired UserRepository userRepository;
    @Autowired EventRepository eventRepository;
    @Autowired MatchRequestRepository matchRequestRepository;
    @Autowired PasswordResetTokenRepository passwordResetTokenRepository;
    @Autowired UserBlockRepository blockRepository;
    @Autowired UserReportRepository reportRepository;
    @Autowired FunnelEventRepository funnelRepository;
    @Autowired PasswordEncoder passwordEncoder;
    @Autowired JwtUtil jwtUtil;

    private User alice;
    private User bob;
    private String aliceToken;

    @BeforeEach
    void setUp() {
        reportRepository.deleteAll();
        blockRepository.deleteAll();
        funnelRepository.deleteAll();
        eventRepository.deleteAll();
        matchRequestRepository.deleteAll();
        passwordResetTokenRepository.deleteAll();
        userRepository.deleteAll();
        alice = createUser("alice@test.com", "Alice", "Rome");
        bob = createUser("bob@test.com", "Bob", "Rome");
        aliceToken = jwtUtil.generateToken(alice.getEmail());
    }

    @AfterEach
    void tearDown() {
        // Other suites share this DB and delete users in their own setUp;
        // leave no block/report rows behind to FK-block them.
        reportRepository.deleteAll();
        blockRepository.deleteAll();
        funnelRepository.deleteAll();
    }

    private User createUser(String email, String name, String city) {
        User u = new User();
        u.setEmail(email);
        u.setPassword(passwordEncoder.encode("pass1234"));
        u.setEmailVerified(true);
        u.setName(name);
        u.setOpenness(80.0);
        u.setConscientiousness(70.0);
        u.setExtraversion(60.0);
        u.setAgreeableness(75.0);
        u.setNeuroticism(30.0);
        u.setArchetype("The Champion");
        u.setHobbies("hiking,reading,cooking");
        u.setCity(city);
        u.setAge(28);
        return userRepository.save(u);
    }

    private Event createEvent(String title, LocalDateTime date) {
        Event e = new Event();
        e.setTitle(title);
        e.setDescription("desc");
        e.setHobbyCategory("Social");
        e.setLocation("Somewhere");
        e.setCity("Rome");
        e.setDate(date);
        e.setMaxParticipants(20);
        e.setCreatedBy(alice);
        e.setParticipants(new java.util.ArrayList<>(List.of(alice)));
        return eventRepository.save(e);
    }

    @Test
    void guestQuizAttachesAtRegistration() throws Exception {
        mockMvc.perform(post("/api/users")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Guest","email":"guest@test.com","password":"guestpass1",
                                 "openness":80,"conscientiousness":70,"extraversion":60,
                                 "agreeableness":75,"neuroticism":30,
                                 "hobbies":"hiking,reading,cooking","gdprConsent":true,
                                 "emailVerified":true,"referralCount":999}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.quizCompleted").value(true))
                .andExpect(jsonPath("$.archetype").isString());
        User saved = userRepository.findByEmail("guest@test.com").orElseThrow();
        assertNotNull(saved.getArchetype());
        assertEquals("hiking,reading,cooking", saved.getHobbies());
        // Mass-assignment guard: client cannot set referral credit.
        assertEquals(0, saved.getReferralCount());
    }

    @Test
    void guestQuizWithoutConsentIsRejected() throws Exception {
        mockMvc.perform(post("/api/users")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Guest","email":"guest2@test.com","password":"guestpass1",
                                 "openness":80,"conscientiousness":70,"extraversion":60,
                                 "agreeableness":75,"neuroticism":30,
                                 "hobbies":"hiking,reading,cooking"}
                                """))
                .andExpect(status().isBadRequest());
        assertTrue(userRepository.findByEmail("guest2@test.com").isEmpty());
    }

    @Test
    void pastEventsAreExcludedFromMainListAndShownInPastSection() throws Exception {
        createEvent("Future meetup", LocalDateTime.now().plusDays(3));
        createEvent("Old meetup", LocalDateTime.now().minusDays(3));

        mockMvc.perform(get("/api/events").param("city", "Rome")
                        .header("Authorization", "Bearer " + aliceToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.events.length()").value(1))
                .andExpect(jsonPath("$.events[0].title").value("Future meetup"));

        mockMvc.perform(get("/api/events").param("city", "Rome").param("when", "past")
                        .header("Authorization", "Bearer " + aliceToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.events.length()").value(1))
                .andExpect(jsonPath("$.events[0].title").value("Old meetup"));
    }

    @Test
    void blockHidesFromDiscoverAndPreventsContact() throws Exception {
        mockMvc.perform(post("/api/safety/block/{id}", bob.getId())
                        .header("Authorization", "Bearer " + aliceToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.blocked").value(true));

        mockMvc.perform(get("/api/discover").header("Authorization", "Bearer " + aliceToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.people.length()").value(0));

        String bobToken = jwtUtil.generateToken(bob.getEmail());
        mockMvc.perform(get("/api/discover").header("Authorization", "Bearer " + bobToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.people.length()").value(0));

        mockMvc.perform(post("/api/match-requests/{id}", alice.getId())
                        .header("Authorization", "Bearer " + bobToken))
                .andExpect(status().isForbidden());

        // Blocked person's view of the blocker: profile does not exist.
        mockMvc.perform(get("/api/users/{id}/public", alice.getId())
                        .header("Authorization", "Bearer " + bobToken))
                .andExpect(status().isNotFound());

        // Blocker sees a minimal card so they can unblock.
        mockMvc.perform(get("/api/users/{id}/public", bob.getId())
                        .header("Authorization", "Bearer " + aliceToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.blockedByMe").value(true));

        mockMvc.perform(delete("/api/safety/block/{id}", bob.getId())
                        .header("Authorization", "Bearer " + aliceToken))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/discover").header("Authorization", "Bearer " + aliceToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.people.length()").value(1));
    }

    @Test
    void reportIsSaved() throws Exception {
        mockMvc.perform(post("/api/safety/report/{id}", bob.getId())
                        .header("Authorization", "Bearer " + aliceToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"harassment\",\"details\":\"rude messages\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.reported").value(true))
                .andExpect(jsonPath("$.status").value("OPEN"));
        assertEquals(1, reportRepository.count());
        var report = reportRepository.findAll().get(0);
        assertEquals(alice.getId(), report.getReporterId());
        assertEquals(bob.getId(), report.getReportedId());
        assertEquals("harassment", report.getReason());
    }

    @Test
    void exportContainsOwnDataWithoutPassword() throws Exception {
        String body = mockMvc.perform(get("/api/safety/me/export")
                        .header("Authorization", "Bearer " + aliceToken))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Disposition",
                        org.hamcrest.Matchers.containsString("hobbybuddy-my-data.json")))
                .andExpect(jsonPath("$.profile.email").value("alice@test.com"))
                .andExpect(jsonPath("$.profile.hobbies").value("hiking,reading,cooking"))
                .andReturn().getResponse().getContentAsString();
        assertFalse(body.contains("$2"), "export must never contain the password hash");
    }

    @Test
    void deleteAccountRequiresPasswordAndConfirmation() throws Exception {
        mockMvc.perform(delete("/api/safety/me")
                        .header("Authorization", "Bearer " + aliceToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"password\":\"wrong\",\"confirmation\":\"DELETE\"}"))
                .andExpect(status().isForbidden());
        assertTrue(userRepository.findById(alice.getId()).isPresent());

        mockMvc.perform(delete("/api/safety/me")
                        .header("Authorization", "Bearer " + aliceToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"password\":\"pass1234\",\"confirmation\":\"yes\"}"))
                .andExpect(status().isBadRequest());
        assertTrue(userRepository.findById(alice.getId()).isPresent());

        mockMvc.perform(delete("/api/safety/me")
                        .header("Authorization", "Bearer " + aliceToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"password\":\"pass1234\",\"confirmation\":\"DELETE\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.deleted").value(true));
        assertTrue(userRepository.findById(alice.getId()).isEmpty());
    }

    @Test
    void noNumericMatchingScoreInUserPayloads() throws Exception {
        String discover = mockMvc.perform(get("/api/discover")
                        .header("Authorization", "Bearer " + aliceToken))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertFalse(discover.contains("matchScore"), discover);
        assertFalse(discover.contains("compatibilityPercentage"), discover);
        assertTrue(discover.contains("matchLabel"), discover);

        String findBuddy = mockMvc.perform(get("/api/users/{id}/find-buddy", alice.getId())
                        .header("Authorization", "Bearer " + aliceToken))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertFalse(findBuddy.contains("compatibilityPercentage"), findBuddy);
        assertFalse(findBuddy.contains("traitBreakdowns"), findBuddy);
        assertFalse(findBuddy.contains("matchScore"), findBuddy);
    }

    @Test
    void funnelEventsAreAllowlistedAndHashed() throws Exception {
        mockMvc.perform(post("/api/funnel/events")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"event\":\"quiz_complete\",\"sessionId\":\"random-session-123\",\"path\":\"/quiz?ref=secret\"}"))
                .andExpect(status().isAccepted());
        assertEquals(1, funnelRepository.countByEventName("quiz_complete"));
        var saved = funnelRepository.findAll().get(0);
        assertEquals(64, saved.getSessionHash().length());
        assertFalse(saved.getSessionHash().contains("random-session"));
        assertEquals("/quiz", saved.getPath());

        mockMvc.perform(post("/api/funnel/events")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"event\":\"not_a_real_event\",\"sessionId\":\"random-session-123\",\"path\":\"/\"}"))
                .andExpect(status().isBadRequest());
    }
}
