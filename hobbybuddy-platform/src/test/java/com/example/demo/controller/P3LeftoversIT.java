package com.example.demo.controller;

import com.example.demo.model.Event;
import com.example.demo.model.MatchRequest;
import com.example.demo.model.User;
import com.example.demo.repository.*;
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
import java.util.ArrayList;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * P3 leftovers: registration validation, leave-event, and the
 * bidirectional pending match-request guard.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class P3LeftoversIT {

    @Autowired private MockMvc mockMvc;
    @Autowired private UserRepository userRepository;
    @Autowired private EventRepository eventRepository;
    @Autowired private MatchRequestRepository matchRequestRepository;
    @Autowired private MatchRequestFeedbackRepository feedbackRepository;
    @Autowired private CommentRepository commentRepository;
    @Autowired private PostLikeRepository postLikeRepository;
    @Autowired private PostRepository postRepository;
    @Autowired private MessageRepository messageRepository;
    @Autowired private InviteTokenRepository inviteTokenRepository;
    @Autowired private PasswordResetTokenRepository passwordResetTokenRepository;
    @Autowired private UserActivityRepository userActivityRepository;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private JwtUtil jwtUtil;

    private User userA;
    private User userB;
    private String tokenA;
    private String tokenB;

    @BeforeEach
    void setUp() {
        // FK-safe cleanup: *IT suites share one H2 database.
        commentRepository.deleteAll();
        postLikeRepository.deleteAll();
        postRepository.deleteAll();
        messageRepository.deleteAll();
        feedbackRepository.deleteAll();
        matchRequestRepository.deleteAll();
        eventRepository.deleteAll();
        inviteTokenRepository.deleteAll();
        passwordResetTokenRepository.deleteAll();
        userActivityRepository.deleteAll();
        userRepository.deleteAll();

        userA = saveUser("a@p3.test", "Alice");
        userB = saveUser("b@p3.test", "Bob");
        tokenA = jwtUtil.generateToken(userA.getEmail());
        tokenB = jwtUtil.generateToken(userB.getEmail());
    }

    @AfterEach
    void tearDown() {
        // Leave the shared H2 database clean: some older suites
        // (InviteReferralIT) only delete invite/password tokens before
        // users, so a leftover match request here breaks their setUp
        // with an FK violation.
        commentRepository.deleteAll();
        postLikeRepository.deleteAll();
        postRepository.deleteAll();
        messageRepository.deleteAll();
        feedbackRepository.deleteAll();
        matchRequestRepository.deleteAll();
        eventRepository.deleteAll();
        inviteTokenRepository.deleteAll();
        passwordResetTokenRepository.deleteAll();
        userActivityRepository.deleteAll();
        userRepository.deleteAll();
    }

    private User saveUser(String email, String name) {
        User u = new User();
        u.setEmail(email);
        u.setName(name);
        u.setPassword(passwordEncoder.encode("password123"));
        u.setEmailVerified(true);
        return userRepository.save(u);
    }

    // ── Registration validation ──────────────────────────────────────

    @Test
    void registerRejectsInvalidEmail() throws Exception {
        mockMvc.perform(post("/api/users/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"not-an-email\",\"password\":\"password123\",\"name\":\"X\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("A valid email address is required"));
    }

    @Test
    void registerRejectsShortPassword() throws Exception {
        mockMvc.perform(post("/api/users/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"short@p3.test\",\"password\":\"short\",\"name\":\"X\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("Password must be at least 8 characters"));
    }

    @Test
    void registerRejectsBlankName() throws Exception {
        mockMvc.perform(post("/api/users/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"blank@p3.test\",\"password\":\"password123\",\"name\":\"  \"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("Name is required"));
    }

    @Test
    void registerRejectsUnderageAndOverage() throws Exception {
        mockMvc.perform(post("/api/users/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"young@p3.test\",\"password\":\"password123\",\"name\":\"Young\",\"age\":17}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("Age must be between 18 and 120"));
        mockMvc.perform(post("/api/users/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"old@p3.test\",\"password\":\"password123\",\"name\":\"Old\",\"age\":121}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void registerAcceptsValidAndNormalizesEmail() throws Exception {
        mockMvc.perform(post("/api/users/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"  Mixed@P3.Test \",\"password\":\"password123\",\"name\":\" Mixed \",\"age\":30}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.email").value("mixed@p3.test"));
        assertTrue(userRepository.findByEmail("mixed@p3.test").isPresent());
    }

    // ── Leave event ──────────────────────────────────────────────────

    private Event saveEventWithParticipants(User... participants) {
        Event e = new Event();
        e.setTitle("P3 Walk");
        e.setDescription("");
        e.setHobbyCategory("Social");
        e.setLocation("Villa Borghese, Roma");
        e.setCity("Rome");
        e.setDate(LocalDateTime.now().plusDays(3));
        e.setMaxParticipants(10);
        e.setCreatedBy(userA);
        e.setParticipants(new ArrayList<>(java.util.List.of(participants)));
        return eventRepository.save(e);
    }

    @Test
    void leaveEventRemovesOnlyOwnParticipation() throws Exception {
        Event event = saveEventWithParticipants(userA, userB);

        mockMvc.perform(delete("/api/events/{id}/join", event.getId())
                        .header("Authorization", "Bearer " + tokenB))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.joined").value(false));

        Event reloaded = eventRepository.findById(event.getId()).orElseThrow();
        assertEquals(1, reloaded.getParticipants().size());
        assertEquals(userA.getId(), reloaded.getParticipants().get(0).getId());
    }

    @Test
    void leaveEventWhenNotJoinedIs409() throws Exception {
        Event event = saveEventWithParticipants(userA);

        mockMvc.perform(delete("/api/events/{id}/join", event.getId())
                        .header("Authorization", "Bearer " + tokenB))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.joined").value(false));
    }

    @Test
    void leaveUnknownEventIs404AndUnauthenticatedIs401() throws Exception {
        mockMvc.perform(delete("/api/events/{id}/join", 999999L)
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isNotFound());
        mockMvc.perform(delete("/api/events/{id}/join", 1L))
                .andExpect(status().isUnauthorized());
    }

    // ── Bidirectional pending guard ──────────────────────────────────

    @Test
    void reversePendingMatchRequestIs409() throws Exception {
        MatchRequest pending = new MatchRequest();
        pending.setRequester(userA);
        pending.setCandidate(userB);
        pending.setStatus(MatchRequest.Status.PENDING);
        matchRequestRepository.save(pending);

        // B -> A while A -> B is pending must conflict, not create a second row.
        mockMvc.perform(post("/api/match-requests/{candidateId}", userA.getId())
                        .header("Authorization", "Bearer " + tokenB))
                .andExpect(status().isConflict());

        // Same-direction duplicate still conflicts too.
        mockMvc.perform(post("/api/match-requests/{candidateId}", userB.getId())
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isConflict());

        assertEquals(1, matchRequestRepository.count());
    }
}
