package com.example.demo.controller;

import com.example.demo.model.User;
import com.example.demo.repository.UserRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.text.Normalizer;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Batch3 viral loop + preferences.
 * Public profile is OFF by default and only exists after explicit opt-in.
 * Payload is privacy-safe: first name, city, hobbies, qualitative vibe and
 * the light "email verified" badge. Never email, contacts, scores or counts.
 */
@RestController
public class PublicProfileController {
    private final UserRepository users;
    public PublicProfileController(UserRepository users) { this.users = users; }

    @GetMapping("/api/public/profiles/{slug}")
    public ResponseEntity<?> publicProfile(@PathVariable String slug) {
        User u = users.findByPublicSlug(slug).orElse(null);
        if (u == null || !u.isPublicProfileOptIn() || u.isSuspended()) {
            return ResponseEntity.status(404).body(Map.of("error", "Profilo non pubblico"));
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("slug", u.getPublicSlug());
        out.put("firstName", firstName(u));
        out.put("city", u.getCity());
        out.put("hobbies", hobbies(u));
        out.put("vibe", u.getArchetype());
        out.put("tagline", u.getPersonalityTagline());
        out.put("emailVerified", u.isEmailVerified());
        return ResponseEntity.ok(out);
    }

    @GetMapping("/api/users/me/preferences")
    public ResponseEntity<?> preferences(Authentication auth) {
        return ResponseEntity.ok(prefs(me(auth)));
    }

    @PutMapping("/api/users/me/preferences")
    public ResponseEntity<?> updatePreferences(@RequestBody Map<String, Object> body, Authentication auth) {
        User u = me(auth);
        if (body.containsKey("publicProfileOptIn")) {
            boolean optIn = Boolean.TRUE.equals(body.get("publicProfileOptIn"));
            u.setPublicProfileOptIn(optIn);
            if (optIn && (u.getPublicSlug() == null || u.getPublicSlug().isBlank())) {
                u.setPublicSlug(uniqueSlug(u));
            }
        }
        if (body.containsKey("emailNotificationsOptIn")) {
            u.setEmailNotificationsOptIn(Boolean.TRUE.equals(body.get("emailNotificationsOptIn")));
        }
        if (body.containsKey("weeklyDigestOptIn")) {
            boolean digest = Boolean.TRUE.equals(body.get("weeklyDigestOptIn"));
            u.setWeeklyDigestOptIn(digest);
            if (digest) u.setEmailNotificationsOptIn(true); // digest travels by email too
        }
        users.save(u);
        return ResponseEntity.ok(prefs(u));
    }

    private Map<String, Object> prefs(User u) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("publicProfileOptIn", u.isPublicProfileOptIn());
        out.put("publicSlug", u.getPublicSlug());
        out.put("publicProfilePath", u.isPublicProfileOptIn() && u.getPublicSlug() != null
                ? "/p/" + u.getPublicSlug() : null);
        out.put("emailNotificationsOptIn", u.isEmailNotificationsOptIn());
        out.put("weeklyDigestOptIn", u.isWeeklyDigestOptIn());
        out.put("emailVerified", u.isEmailVerified());
        return out;
    }

    private String uniqueSlug(User u) {
        String base = Normalizer.normalize(firstName(u).toLowerCase(Locale.ROOT), Normalizer.Form.NFD)
                .replaceAll("[^a-z0-9]+", "-").replaceAll("^-+|-+$", "");
        if (base.isBlank()) base = "buddy";
        String slug;
        do {
            slug = base + "-" + UUID.randomUUID().toString().substring(0, 6);
        } while (users.findByPublicSlug(slug).isPresent());
        return slug;
    }

    static String firstName(User u) {
        if (u.getName() == null || u.getName().isBlank()) return "Buddy";
        return u.getName().trim().split("\\s+")[0];
    }

    static List<String> hobbies(User u) {
        if (u.getHobbies() == null || u.getHobbies().isBlank()) return List.of();
        return Arrays.stream(u.getHobbies().split(",")).map(String::trim)
                .filter(s -> !s.isEmpty()).limit(5).collect(Collectors.toList());
    }

    private User me(Authentication auth) {
        return users.findByEmail(auth.getName())
                .orElseThrow(() -> new IllegalStateException("Authenticated user not found"));
    }
}
