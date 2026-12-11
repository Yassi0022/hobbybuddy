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
    public ResponseEntity<?> ping(Authentication authentication,
                                  @RequestBody(required = false) Map<String, Object> payload) {
        User currentUser = getAuthenticatedUser(authentication);
        if (currentUser == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        // "Today" is the USER's local date, not the server's: the Render
        // server runs on UTC, so at 00:36 CET on a Saturday it is still
        // Friday in UTC and the ping used to record Friday as active while
        // the user's Saturday stayed inactive ("Your week" showed Friday
        // active on a Saturday). The client sends its local date; an absent
        // or invalid value falls back to the server date.
        LocalDate today = resolveClientDate(payload != null ? (String) payload.get("date") : null);
        if (!userActivityRepository.existsByUserIdAndActiveDate(currentUser.getId(), today)) {
            userActivityRepository.save(new UserActivity(currentUser.getId(), today));
        }
        return ResponseEntity.ok(Map.of("activeDate", today.toString(), "recorded", true));
    }

    @GetMapping("/streak")
    public ResponseEntity<?> getStreak(Authentication authentication,
                                       @RequestParam(required = false) String date) {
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

        // Same client-local "today" as /ping (see above): the week window
        // and the streak cursor must use the user's date, not UTC.
        LocalDate today = resolveClientDate(date);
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

    /**
     * Resolve "today" from the client-supplied local date (YYYY-MM-DD).
     * Accepts the date only when it parses and is within one day of the
     * server date in either direction — that covers every real timezone
     * offset (UTC-12..UTC+14) while preventing backdated or far-future
     * dates. Anything else falls back to the server date.
     */
    private LocalDate resolveClientDate(String dateStr) {
        if (dateStr != null && !dateStr.isBlank()) {
            try {
                LocalDate parsed = LocalDate.parse(dateStr.trim());
                LocalDate serverToday = LocalDate.now();
                if (!parsed.isBefore(serverToday.minusDays(1))
                        && !parsed.isAfter(serverToday.plusDays(1))) {
                    return parsed;
                }
            } catch (Exception e) {
                // Fall through to the server date.
            }
        }
        return LocalDate.now();
    }

    private User getAuthenticatedUser(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()
                || "anonymousUser".equals(authentication.getPrincipal())) {
            return null;
        }
        return userRepository.findByEmail(authentication.getName()).orElse(null);
    }
}
