package com.example.demo.controller;

import com.example.demo.model.User;
import com.example.demo.model.UserActivity;
import com.example.demo.repository.UserActivityRepository;
import com.example.demo.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Cross-device activity streak (Tranche 2).
 *
 * Replaces the localStorage-only weekly streak ("on this device").
 * The frontend tries this endpoint first and falls back to local data
 * only when the server is unreachable — the two counts are never mixed.
 *
 * - POST /api/activity/ping   — record today as an active day (idempotent)
 * - GET  /api/activity/streak — { currentStreak, longestStreak,
 *                                activeDaysThisWeek: ["YYYY-MM-DD", ...],
 *                                source: "server" }
 */
@RestController
@RequestMapping("/api/activity")
public class ActivityController {

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private UserActivityRepository userActivityRepository;

    @PostMapping("/ping")
    public ResponseEntity<?> ping(Authentication authentication) {
        User currentUser = getAuthenticatedUser(authentication);
        if (currentUser == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        LocalDate today = LocalDate.now();
        if (!userActivityRepository.existsByUserIdAndActiveDate(currentUser.getId(), today)) {
            userActivityRepository.save(new UserActivity(currentUser.getId(), today));
        }
        return ResponseEntity.ok(Map.of("activeDate", today.toString(), "recorded", true));
    }

    @GetMapping("/streak")
    public ResponseEntity<?> getStreak(Authentication authentication) {
        User currentUser = getAuthenticatedUser(authentication);
        if (currentUser == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        Long userId = currentUser.getId();
        List<UserActivity> all = userActivityRepository.findByUserIdOrderByActiveDateDesc(userId);
        Set<LocalDate> days = new HashSet<>();
        for (UserActivity a : all) {
            days.add(a.getActiveDate());
        }

        LocalDate today = LocalDate.now();
        // Current streak: consecutive days ending today, or yesterday
        // (yesterday counts so a streak isn't lost before today's first ping).
        int currentStreak = 0;
        LocalDate cursor = days.contains(today) ? today : today.minusDays(1);
        while (days.contains(cursor)) {
            currentStreak++;
            cursor = cursor.minusDays(1);
        }

        // Longest streak ever: walk the sorted days once.
        int longestStreak = 0;
        int run = 0;
        LocalDate previous = null;
        List<LocalDate> ascending = new ArrayList<>(days);
        ascending.sort(LocalDate::compareTo);
        for (LocalDate day : ascending) {
            run = (previous != null && day.equals(previous.plusDays(1))) ? run + 1 : 1;
            longestStreak = Math.max(longestStreak, run);
            previous = day;
        }

        // Active days of the current week (Monday..Sunday).
        LocalDate monday = today.with(DayOfWeek.MONDAY);
        LocalDate sunday = today.with(DayOfWeek.SUNDAY);
        List<String> activeDaysThisWeek = new ArrayList<>();
        for (UserActivity a : userActivityRepository.findByUserIdAndActiveDateBetween(userId, monday, sunday)) {
            activeDaysThisWeek.add(a.getActiveDate().toString());
        }
        activeDaysThisWeek.sort(String::compareTo);

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("currentStreak", currentStreak);
        result.put("longestStreak", longestStreak);
        result.put("activeDaysThisWeek", activeDaysThisWeek);
        result.put("source", "server");
        return ResponseEntity.ok(result);
    }

    private User getAuthenticatedUser(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()
                || "anonymousUser".equals(authentication.getPrincipal())) {
            return null;
        }
        return userRepository.findByEmail(authentication.getName()).orElse(null);
    }
}
