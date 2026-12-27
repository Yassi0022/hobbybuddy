package com.example.demo.controller;

import com.example.demo.model.FunnelEvent;
import com.example.demo.repository.FunnelEventRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.Map;
import java.util.Set;

/**
 * Privacy-safe funnel measurement (visit -> quiz -> registration).
 * The browser sends a random per-session id; only its SHA-256 hash is
 * stored, with the event name and path. No IP, email or user id.
 * Landing/SEO/share work (next batch) integrates by calling
 * trackFunnel('landing_visit') / ('share_click') from the frontend util;
 * add new names to ALLOWED here first.
 */
@RestController
@RequestMapping("/api/funnel")
public class FunnelController {

    static final Set<String> ALLOWED = Set.of(
            "landing_visit", "quiz_view", "quiz_start", "quiz_complete",
            "registration_start", "registration_complete", "share_click");

    private final FunnelEventRepository funnelEvents;

    public FunnelController(FunnelEventRepository funnelEvents) {
        this.funnelEvents = funnelEvents;
    }

    @PostMapping("/events")
    public ResponseEntity<?> record(@RequestBody Map<String, Object> body) {
        String event = body.get("event") instanceof String s ? s.trim() : "";
        String sessionId = body.get("sessionId") instanceof String s ? s.trim() : "";
        String path = body.get("path") instanceof String s ? s.trim() : "";
        if (!ALLOWED.contains(event) || sessionId.length() < 8 || sessionId.length() > 128) {
            return ResponseEntity.badRequest().body(Map.of("error", "Unknown funnel event"));
        }
        if (path.length() > 255) path = path.substring(0, 255);
        // Only the path, never a query string (it can carry tokens/refs).
        int q = path.indexOf('?');
        if (q >= 0) path = path.substring(0, q);
        funnelEvents.save(new FunnelEvent(event, sha256Hex(sessionId),
                path.isBlank() ? null : path, sanitizeSrc(body.get("src"))));
        return ResponseEntity.accepted().body(Map.of("recorded", true));
    }

    /**
     * Acquisition channel (?src=whatsapp, qr-unipa, ig-reel...): kept only
     * as a short lowercase slug so a crafted link cannot stuff free text,
     * tokens or PII into the funnel table.
     */
    static String sanitizeSrc(Object raw) {
        if (!(raw instanceof String s)) return null;
        String slug = s.trim().toLowerCase(java.util.Locale.ROOT);
        if (slug.length() > 64 || !slug.matches("[a-z0-9][a-z0-9_-]*")) return null;
        return slug;
    }

    static String sha256Hex(String value) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(value.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (Exception e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
    }
}
