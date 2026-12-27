package com.example.demo.controller;

import com.example.demo.model.ModerationAudit;
import com.example.demo.model.User;
import com.example.demo.model.UserReport;
import com.example.demo.repository.ModerationAuditRepository;
import com.example.demo.repository.UserReportRepository;
import com.example.demo.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.*;

/**
 * Batch3 moderation queue. There is no admin role in the schema, so admin
 * is an explicit allowlist: app.admin.emails (env ADMIN_EMAILS, comma
 * separated). Empty = nobody is admin (fail closed). Every action is
 * written to moderation_audit.
 */
@RestController
@RequestMapping("/api/admin")
public class AdminModerationController {
    private static final Logger logger = LoggerFactory.getLogger(AdminModerationController.class);
    private final UserReportRepository reports;
    private final ModerationAuditRepository audit;
    private final UserRepository users;

    @Value("${app.admin.emails:}")
    private String adminEmails;

    public AdminModerationController(UserReportRepository reports, ModerationAuditRepository audit,
                                     UserRepository users) {
        this.reports = reports; this.audit = audit; this.users = users;
    }

    boolean isAdmin(String email) {
        if (email == null || adminEmails == null || adminEmails.isBlank()) return false;
        return Arrays.stream(adminEmails.split(",")).map(String::trim)
                .anyMatch(e -> e.equalsIgnoreCase(email.trim()));
    }

    @GetMapping("/reports")
    public ResponseEntity<?> queue(@RequestParam(defaultValue = "OPEN") String status, Authentication auth) {
        if (!isAdmin(auth.getName())) return forbidden();
        List<Map<String, Object>> out = new ArrayList<>();
        for (UserReport r : reports.findByStatusOrderByCreatedAtAsc(status.toUpperCase(Locale.ROOT))) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", r.getId()); m.put("reason", r.getReason()); m.put("details", r.getDetails());
            m.put("status", r.getStatus()); m.put("createdAt", String.valueOf(r.getCreatedAt()));
            m.put("reporter", brief(r.getReporterId()));
            m.put("reported", brief(r.getReportedId()));
            m.put("audit", audit.findByReportIdOrderByCreatedAtDesc(r.getId()).stream()
                    .map(a -> Map.of("action", a.getAction(), "adminId", a.getAdminId(),
                            "createdAt", String.valueOf(a.getCreatedAt()))).toList());
            out.add(m);
        }
        return ResponseEntity.ok(Map.of("reports", out));
    }

    @PostMapping("/reports/{id}/resolve")
    public ResponseEntity<?> resolve(@PathVariable Long id,
                                     @RequestBody(required = false) Map<String, Object> body,
                                     Authentication auth) {
        return act(id, "RESOLVE", body, auth);
    }

    /** Block = suspend the reported account (cannot authenticate) + resolve. */
    @PostMapping("/reports/{id}/block")
    public ResponseEntity<?> block(@PathVariable Long id,
                                   @RequestBody(required = false) Map<String, Object> body,
                                   Authentication auth) {
        return act(id, "BLOCK", body, auth);
    }

    private ResponseEntity<?> act(Long id, String action, Map<String, Object> body, Authentication auth) {
        if (!isAdmin(auth.getName())) return forbidden();
        UserReport r = reports.findById(id).orElse(null);
        if (r == null) return ResponseEntity.status(404).body(Map.of("error", "Segnalazione non trovata"));
        User admin = users.findByEmail(auth.getName()).orElseThrow();
        String note = body != null && body.get("note") != null ? String.valueOf(body.get("note")) : null;
        if ("BLOCK".equals(action) && r.getReportedId() != null) {
            users.findById(r.getReportedId()).ifPresent(u -> {
                u.setSuspended(true);
                u.incrementAuthVersion(); // kill live sessions too
                users.save(u);
            });
        }
        r.setStatus("BLOCK".equals(action) ? "BLOCKED" : "RESOLVED");
        reports.save(r);
        audit.save(new ModerationAudit(r.getId(), admin.getId(), action, note));
        logger.info("[MODERATION] {} report {} by admin {}", action, r.getId(), admin.getId());
        return ResponseEntity.ok(Map.of("id", r.getId(), "status", r.getStatus(), "action", action));
    }

    private Map<String, Object> brief(Long userId) {
        if (userId == null) return Map.of("id", "", "name", "(account eliminato)");
        return users.findById(userId)
                .map(u -> Map.<String, Object>of("id", u.getId(), "name",
                        u.getName() == null ? "" : u.getName(), "suspended", u.isSuspended()))
                .orElse(Map.of("id", userId, "name", "(account eliminato)"));
    }

    private ResponseEntity<?> forbidden() {
        return ResponseEntity.status(403).body(Map.of("error", "Solo admin"));
    }
}
