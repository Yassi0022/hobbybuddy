package com.example.demo.controller;

import com.example.demo.model.User;
import com.example.demo.model.UserActivity;
import com.example.demo.repository.UserActivityRepository;
import com.example.demo.repository.UserRepository;
import com.example.demo.security.JwtUtil;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.time.LocalDate;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Cross-device activity streak (Tranche 2).
 * Streaks are computed from the user_activity table, not from localStorage.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ActivityControllerIT {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private UserActivityRepository userActivityRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private JwtUtil jwtUtil;

    private String userToken;
    private Long userId;

    @BeforeEach
    void setUp() {
        userActivityRepository.deleteAll();
        userRepository.deleteAll();

        User user = new User();
        user.setEmail("streak@test.com");
        user.setPassword(passwordEncoder.encode("pass123"));
        user.setEmailVerified(true);
        user = userRepository.save(user);
        userId = user.getId();
        userToken = jwtUtil.generateToken(user.getEmail());
    }

    // 1. Ping without auth -> 401
    @Test
    void pingUnauthenticated() throws Exception {
        mockMvc.perform(post("/api/activity/ping"))
                .andExpect(status().isUnauthorized());
    }

    // 2. Streak without auth -> 401
    @Test
    void streakUnauthenticated() throws Exception {
        mockMvc.perform(get("/api/activity/streak"))
                .andExpect(status().isUnauthorized());
    }

    // 3. Ping records today; streak is 1 and source is "server"
    @Test
    void pingRecordsToday() throws Exception {
        mockMvc.perform(post("/api/activity/ping")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.activeDate").value(LocalDate.now().toString()));

        mockMvc.perform(get("/api/activity/streak")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currentStreak").value(1))
                .andExpect(jsonPath("$.longestStreak").value(1))
                .andExpect(jsonPath("$.source").value("server"))
                .andExpect(jsonPath("$.activeDaysThisWeek[0]").value(LocalDate.now().toString()));
    }

    // 4. Ping is idempotent — two pings on the same day create one row
    @Test
    void pingIsIdempotent() throws Exception {
        mockMvc.perform(post("/api/activity/ping")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/activity/ping")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isOk());

        org.junit.jupiter.api.Assertions.assertEquals(1, userActivityRepository.count());
        mockMvc.perform(get("/api/activity/streak")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currentStreak").value(1));
    }

    // 5. Consecutive days build a streak of 2
    @Test
    void consecutiveDaysBuildStreak() throws Exception {
        userActivityRepository.save(new UserActivity(userId, LocalDate.now().minusDays(1)));
        userActivityRepository.save(new UserActivity(userId, LocalDate.now()));

        mockMvc.perform(get("/api/activity/streak")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currentStreak").value(2))
                .andExpect(jsonPath("$.longestStreak").value(2));
    }

    // 6. A gap breaks the current streak, but the longest streak is kept
    @Test
    void gapBreaksCurrentStreakNotLongest() throws Exception {
        userActivityRepository.save(new UserActivity(userId, LocalDate.now().minusDays(3)));
        userActivityRepository.save(new UserActivity(userId, LocalDate.now().minusDays(2)));
        userActivityRepository.save(new UserActivity(userId, LocalDate.now()));

        mockMvc.perform(get("/api/activity/streak")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currentStreak").value(1))
                .andExpect(jsonPath("$.longestStreak").value(2));
    }

    // 7. Fresh user with no activity -> streak 0, empty week
    @Test
    void freshUserHasZeroStreak() throws Exception {
        mockMvc.perform(get("/api/activity/streak")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currentStreak").value(0))
                .andExpect(jsonPath("$.longestStreak").value(0))
                .andExpect(jsonPath("$.activeDaysThisWeek").isEmpty());
    }
}
