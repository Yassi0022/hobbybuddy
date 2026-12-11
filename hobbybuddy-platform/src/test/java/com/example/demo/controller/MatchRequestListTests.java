package com.example.demo.controller;

import com.example.demo.model.User;
import com.example.demo.repository.MatchRequestFeedbackRepository;
import com.example.demo.repository.MatchRequestRepository;
import com.example.demo.repository.PasswordResetTokenRepository;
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

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Regression test for the match-requests list 500.
 *
 * GET /api/match-requests used to return 500 whenever the user had any
 * request: listForCurrentUser touches the LAZY requester/candidate
 * associations with spring.jpa.open-in-view=false and no @Transactional,
 * so every buddy-detail read threw LazyInitializationException. A user
 * with zero requests got 200, which is why the bug hid for so long.
 *
 * Named *Tests (not *IT) on purpose: the *IT suites are excluded from
 * `mvn test` by surefire defaults, so a regression test there would never
 * run in CI. This one does.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class MatchRequestListTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private MatchRequestRepository matchRequestRepository;

    @Autowired
    private MatchRequestFeedbackRepository feedbackRepository;

    @Autowired
    private PasswordResetTokenRepository passwordResetTokenRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private JwtUtil jwtUtil;

    private String userAToken;
    private String userBToken;
    private Long userBId;

    @BeforeEach
    void setUp() {
        // Clean up in FK-safe order (child tables first)
        feedbackRepository.deleteAll();
        matchRequestRepository.deleteAll();
        passwordResetTokenRepository.deleteAll();
        userRepository.deleteAll();

        User a = new User();
        a.setEmail("a@test.com");
        a.setPassword(passwordEncoder.encode("pass123"));
        a.setEmailVerified(true);
        a.setName("Alice Tester");
        a.setArchetype("The Explorer");
        a.setCity("Rome");
        a = userRepository.save(a);
        userAToken = jwtUtil.generateToken(a.getEmail());

        User b = new User();
        b.setEmail("b@test.com");
        b.setPassword(passwordEncoder.encode("pass456"));
        b.setEmailVerified(true);
        b.setName("Bob Tester");
        b.setArchetype("The Diplomat");
        b.setCity("Rome");
        b = userRepository.save(b);
        userBId = b.getId();
        userBToken = jwtUtil.generateToken(b.getEmail());
    }

    @Test
    void listWithPendingRequestReturnsBuddyDetails() throws Exception {
        // A sends a request to B (PENDING)
        mockMvc.perform(post("/api/match-requests/{candidateId}", userBId)
                        .header("Authorization", "Bearer " + userAToken)
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isCreated());

        // A lists their requests: must be 200 with buddy details, not 500
        mockMvc.perform(get("/api/match-requests")
                        .header("Authorization", "Bearer " + userAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.matchRequests").isArray())
                .andExpect(jsonPath("$.matchRequests.length()").value(1))
                .andExpect(jsonPath("$.matchRequests[0].status").value("PENDING"))
                .andExpect(jsonPath("$.matchRequests[0].role").value("requester"))
                .andExpect(jsonPath("$.matchRequests[0].buddyId").value(userBId))
                .andExpect(jsonPath("$.matchRequests[0].buddyName").value("Bob Tester"))
                .andExpect(jsonPath("$.matchRequests[0].buddyArchetype").value("The Diplomat"))
                .andExpect(jsonPath("$.matchRequests[0].buddyCity").value("Rome"));

        // B lists as the candidate: also 200, role candidate, buddy is A
        mockMvc.perform(get("/api/match-requests")
                        .header("Authorization", "Bearer " + userBToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.matchRequests.length()").value(1))
                .andExpect(jsonPath("$.matchRequests[0].role").value("candidate"))
                .andExpect(jsonPath("$.matchRequests[0].buddyName").value("Alice Tester"));
    }
}
