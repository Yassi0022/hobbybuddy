package com.example.demo.controller;

import com.example.demo.model.AppNotification;
import com.example.demo.model.User;
import com.example.demo.repository.AppNotificationRepository;
import com.example.demo.repository.UserRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** In-app notification centre (Batch3). Own notifications only. */
@RestController
@RequestMapping("/api/notifications")
public class NotificationController {
    private final AppNotificationRepository notifications;
    private final UserRepository users;
    public NotificationController(AppNotificationRepository notifications, UserRepository users) {
        this.notifications = notifications; this.users = users;
    }

    @GetMapping
    public ResponseEntity<?> list(Authentication auth) {
        User me = me(auth);
        List<Map<String, Object>> items = notifications
                .findTop50ByUserIdOrderByCreatedAtDesc(me.getId()).stream().map(n -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("id", n.getId()); m.put("type", n.getType()); m.put("title", n.getTitle());
                    m.put("body", n.getBody()); m.put("link", n.getLink());
                    m.put("read", n.getReadAt() != null); m.put("createdAt", String.valueOf(n.getCreatedAt()));
                    return m;
                }).toList();
        // Qualitative flag for the UI dot; the count itself stays server-side.
        return ResponseEntity.ok(Map.of("items", items,
                "hasUnread", notifications.countByUserIdAndReadAtIsNull(me.getId()) > 0));
    }

    @PostMapping("/{id}/read")
    public ResponseEntity<?> read(@PathVariable Long id, Authentication auth) {
        User me = me(auth);
        AppNotification n = notifications.findById(id).orElse(null);
        if (n == null || !n.getUserId().equals(me.getId())) {
            return ResponseEntity.status(404).body(Map.of("error", "Notifica non trovata"));
        }
        if (n.getReadAt() == null) { n.setReadAt(LocalDateTime.now()); notifications.save(n); }
        return ResponseEntity.ok(Map.of("read", true));
    }

    @PostMapping("/read-all")
    public ResponseEntity<?> readAll(Authentication auth) {
        User me = me(auth);
        notifications.findTop50ByUserIdOrderByCreatedAtDesc(me.getId()).stream()
                .filter(n -> n.getReadAt() == null)
                .forEach(n -> { n.setReadAt(LocalDateTime.now()); notifications.save(n); });
        return ResponseEntity.ok(Map.of("read", true));
    }

    private User me(Authentication auth) {
        return users.findByEmail(auth.getName())
                .orElseThrow(() -> new IllegalStateException("Authenticated user not found"));
    }
}
