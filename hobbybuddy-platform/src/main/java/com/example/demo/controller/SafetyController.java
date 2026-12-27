package com.example.demo.controller;

import com.example.demo.model.Event;
import com.example.demo.model.MatchRequest;
import com.example.demo.model.Message;
import com.example.demo.model.Post;
import com.example.demo.model.User;
import com.example.demo.model.UserBlock;
import com.example.demo.model.UserReport;
import com.example.demo.repository.EventRepository;
import com.example.demo.repository.MatchRequestRepository;
import com.example.demo.repository.MessageRepository;
import com.example.demo.repository.PostRepository;
import com.example.demo.repository.UserBlockRepository;
import com.example.demo.repository.UserReportRepository;
import com.example.demo.repository.UserRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Trust & safety for real-life meetings: block, report, export my data,
 * delete my account. All endpoints act only on the authenticated user.
 */
@RestController
@RequestMapping("/api/safety")
public class SafetyController {

    private static final Logger logger = LoggerFactory.getLogger(SafetyController.class);
    private static final Set<String> REPORT_REASONS = Set.of(
            "harassment", "spam", "fake_profile", "unsafe_behaviour", "other");

    private final UserRepository users;
    private final UserBlockRepository blocks;
    private final UserReportRepository reports;
    private final EventRepository events;
    private final PostRepository posts;
    private final MessageRepository messages;
    private final MatchRequestRepository matchRequests;
    private final PasswordEncoder passwordEncoder;

    @PersistenceContext
    private EntityManager entityManager;

    public SafetyController(UserRepository users, UserBlockRepository blocks,
                            UserReportRepository reports, EventRepository events,
                            PostRepository posts, MessageRepository messages,
                            MatchRequestRepository matchRequests,
                            PasswordEncoder passwordEncoder) {
        this.users = users;
        this.blocks = blocks;
        this.reports = reports;
        this.events = events;
        this.posts = posts;
        this.messages = messages;
        this.matchRequests = matchRequests;
        this.passwordEncoder = passwordEncoder;
    }

    private User currentUser(Authentication auth) {
        if (auth == null || !auth.isAuthenticated() || "anonymousUser".equals(auth.getPrincipal())) {
            return null;
        }
        return users.findByEmail(auth.getName()).orElse(null);
    }

    // ── Block / unblock / list ───────────────────────────────────────

    @PostMapping("/block/{userId}")
    @Transactional
    public ResponseEntity<?> block(@PathVariable Long userId, Authentication auth) {
        User me = currentUser(auth);
        if (me == null) return unauthorized();
        if (me.getId().equals(userId)) {
            return ResponseEntity.badRequest().body(Map.of("error", "You cannot block yourself"));
        }
        if (!users.existsById(userId)) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "User not found"));
        }
        if (!blocks.existsByBlockerIdAndBlockedId(me.getId(), userId)) {
            blocks.save(new UserBlock(me.getId(), userId));
            logger.info("[SAFETY] User {} blocked user {}", me.getId(), userId);
        }
        return ResponseEntity.ok(Map.of("blocked", true, "userId", userId));
    }

    @DeleteMapping("/block/{userId}")
    @Transactional
    public ResponseEntity<?> unblock(@PathVariable Long userId, Authentication auth) {
        User me = currentUser(auth);
        if (me == null) return unauthorized();
        blocks.deleteByBlockerIdAndBlockedId(me.getId(), userId);
        return ResponseEntity.ok(Map.of("blocked", false, "userId", userId));
    }

    @GetMapping("/blocks")
    public ResponseEntity<?> myBlocks(Authentication auth) {
        User me = currentUser(auth);
        if (me == null) return unauthorized();
        List<Map<String, Object>> out = new ArrayList<>();
        for (UserBlock b : blocks.findByBlockerIdOrderByCreatedAtDesc(me.getId())) {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("userId", b.getBlockedId());
            item.put("name", users.findById(b.getBlockedId()).map(u -> u.getName() == null ? "" : u.getName()).orElse(""));
            item.put("blockedAt", String.valueOf(b.getCreatedAt()));
            out.add(item);
        }
        return ResponseEntity.ok(Map.of("blocks", out));
    }

    // ── Report ───────────────────────────────────────────────────────

    @PostMapping("/report/{userId}")
    public ResponseEntity<?> report(@PathVariable Long userId,
                                    @RequestBody(required = false) Map<String, Object> body,
                                    Authentication auth) {
        User me = currentUser(auth);
        if (me == null) return unauthorized();
        if (me.getId().equals(userId)) {
            return ResponseEntity.badRequest().body(Map.of("error", "You cannot report yourself"));
        }
        if (!users.existsById(userId)) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "User not found"));
        }
        String reason = body != null && body.get("reason") instanceof String s ? s.trim() : "other";
        if (!REPORT_REASONS.contains(reason)) reason = "other";
        String details = body != null && body.get("details") instanceof String s ? s.trim() : "";
        if (details.length() > 1000) details = details.substring(0, 1000);

        UserReport report = new UserReport();
        report.setReporterId(me.getId());
        report.setReportedId(userId);
        report.setReason(reason);
        report.setDetails(details.isBlank() ? null : details);
        reports.save(report);
        logger.info("[SAFETY] Report {} filed by {} about {} ({})", report.getId(), me.getId(), userId, reason);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(Map.of("reported", true, "reportId", report.getId(), "status", report.getStatus()));
    }

    // ── Export my data (JSON download) ───────────────────────────────

    @GetMapping("/me/export")
    @Transactional(readOnly = true)
    public ResponseEntity<Map<String, Object>> exportMyData(Authentication auth) {
        User me = currentUser(auth);
        if (me == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Authentication required"));
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("exportedAt", Instant.now().toString());

        Map<String, Object> profile = new LinkedHashMap<>();
        profile.put("id", me.getId());
        profile.put("name", me.getName());
        profile.put("email", me.getEmail());
        profile.put("city", me.getCity());
        profile.put("age", me.getAge());
        profile.put("archetype", me.getArchetype());
        profile.put("hobbies", me.getHobbies());
        profile.put("personalityTagline", me.getPersonalityTagline());
        profile.put("prompt1", me.getPrompt1());
        profile.put("prompt2", me.getPrompt2());
        profile.put("prompt3", me.getPrompt3());
        profile.put("photosJson", me.getPhotosJson());
        profile.put("emailVerified", me.isEmailVerified());
        // Own quiz trait values are the user's own data, so they belong in
        // their export (they are never shown to other users).
        Map<String, Object> traits = new LinkedHashMap<>();
        traits.put("openness", me.getOpenness());
        traits.put("conscientiousness", me.getConscientiousness());
        traits.put("extraversion", me.getExtraversion());
        traits.put("agreeableness", me.getAgreeableness());
        traits.put("neuroticism", me.getNeuroticism());
        profile.put("quizTraits", traits);
        out.put("profile", profile);

        List<Map<String, Object>> myEvents = new ArrayList<>();
        for (Event e : events.findAll()) {
            boolean created = e.getCreatedBy() != null && me.getId().equals(e.getCreatedBy().getId());
            boolean joined = e.getParticipants() != null
                    && e.getParticipants().stream().anyMatch(p -> me.getId().equals(p.getId()));
            if (created || joined) {
                myEvents.add(Map.of("id", e.getId(), "title", String.valueOf(e.getTitle()),
                        "date", String.valueOf(e.getDate()), "city", String.valueOf(e.getCity()),
                        "role", created ? "creator" : "participant"));
            }
        }
        out.put("events", myEvents);

        List<Map<String, Object>> myPosts = new ArrayList<>();
        for (Post p : posts.findAll()) {
            if (p.getAuthor() != null && me.getId().equals(p.getAuthor().getId())) {
                myPosts.add(Map.of("id", p.getId(), "content", String.valueOf(p.getContent()),
                        "createdAt", String.valueOf(p.getCreatedAt())));
            }
        }
        out.put("posts", myPosts);

        List<Map<String, Object>> myMessages = new ArrayList<>();
        for (Message m : messages.findAllForUser(me.getId())) {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("id", m.getId());
            item.put("direction", me.getId().equals(m.getSenderId()) ? "sent" : "received");
            item.put("otherUserId", me.getId().equals(m.getSenderId()) ? m.getReceiverId() : m.getSenderId());
            item.put("content", m.getContent());
            item.put("timestamp", String.valueOf(m.getTimestamp()));
            myMessages.add(item);
        }
        out.put("messages", myMessages);

        List<Map<String, Object>> myMatches = new ArrayList<>();
        for (MatchRequest mr : matchRequests.findAllInvolving(me)) {
            boolean iAmRequester = mr.getRequester().getId().equals(me.getId());
            myMatches.add(Map.of("id", mr.getId(), "status", mr.getStatus().name(),
                    "role", iAmRequester ? "requester" : "candidate",
                    "otherUserId", iAmRequester ? mr.getCandidate().getId() : mr.getRequester().getId(),
                    "createdAt", String.valueOf(mr.getCreatedAt())));
        }
        out.put("matchRequests", myMatches);

        out.put("blockedUserIds", blocks.findByBlockerIdOrderByCreatedAtDesc(me.getId()).stream()
                .map(UserBlock::getBlockedId).toList());
        out.put("reportsFiled", reports.findByReporterIdOrderByCreatedAtDesc(me.getId()).stream()
                .map(r -> Map.of("id", r.getId(), "reportedUserId", String.valueOf(r.getReportedId()),
                        "reason", r.getReason(), "status", r.getStatus(),
                        "createdAt", String.valueOf(r.getCreatedAt())))
                .toList());

        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"hobbybuddy-my-data.json\"")
                .contentType(MediaType.APPLICATION_JSON)
                .body(out);
    }

    // ── Delete my account (password + typed confirmation) ────────────

    @DeleteMapping("/me")
    @Transactional
    public ResponseEntity<?> deleteMyAccount(@RequestBody(required = false) Map<String, Object> body,
                                             Authentication auth) {
        User me = currentUser(auth);
        if (me == null) return unauthorized();
        String password = body != null && body.get("password") instanceof String s ? s : "";
        String confirmation = body != null && body.get("confirmation") instanceof String s ? s.trim() : "";
        if (!"DELETE".equals(confirmation)) {
            return ResponseEntity.badRequest()
                    .body(Map.of("error", "Type DELETE to confirm account deletion"));
        }
        boolean passwordOk = me.getPassword() != null
                && (passwordEncoder.matches(password, me.getPassword())
                    || (!me.getPassword().startsWith("$2") && me.getPassword().equals(password)));
        if (!passwordOk) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("error", "Password is incorrect"));
        }
        Long id = me.getId();
        deleteAllUserData(id);
        logger.info("[SAFETY] Account {} deleted by its owner", id);
        return ResponseEntity.ok(Map.of("deleted", true));
    }

    /**
     * FK-safe hard delete. Native statements in dependency order so it works
     * whether or not the live schema has ON DELETE CASCADE everywhere
     * (Hibernate-created tables in tests do not). Reports survive anonymised
     * (reporter/reported set to NULL) for moderation history.
     */
    private void deleteAllUserData(Long id) {
        String[] statements = {
            "DELETE FROM comments WHERE author_id = :id OR post_id IN (SELECT id FROM posts WHERE author_id = :id)",
            "DELETE FROM post_likes WHERE user_id = :id OR post_id IN (SELECT id FROM posts WHERE author_id = :id)",
            "DELETE FROM posts WHERE author_id = :id",
            "DELETE FROM match_request_feedback WHERE author_id = :id OR match_request_id IN "
                    + "(SELECT id FROM match_requests WHERE requester_id = :id OR candidate_id = :id)",
            "DELETE FROM match_requests WHERE requester_id = :id OR candidate_id = :id",
            "DELETE FROM messages WHERE sender_id = :id OR receiver_id = :id",
            "DELETE FROM event_participants WHERE user_id = :id OR event_id IN (SELECT id FROM events WHERE created_by_id = :id)",
            "DELETE FROM events WHERE created_by_id = :id",
            "DELETE FROM invite_tokens WHERE inviter_id = :id",
            "DELETE FROM password_reset_tokens WHERE user_id = :id",
            "DELETE FROM user_activity WHERE user_id = :id",
            "DELETE FROM user_blocks WHERE blocker_id = :id OR blocked_id = :id",
            "UPDATE user_reports SET reporter_id = NULL WHERE reporter_id = :id",
            "UPDATE user_reports SET reported_id = NULL WHERE reported_id = :id",
            "UPDATE users SET referred_by = NULL WHERE referred_by = :id",
            "DELETE FROM users WHERE id = :id",
        };
        for (String sql : statements) {
            entityManager.createNativeQuery(sql).setParameter("id", id).executeUpdate();
        }
        entityManager.flush();
        entityManager.clear();
    }

    private ResponseEntity<Map<String, String>> unauthorized() {
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Authentication required"));
    }
}
