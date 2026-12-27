package com.example.demo.controller;

import com.example.demo.model.InviteToken;
import com.example.demo.model.User;
import com.example.demo.repository.InviteTokenRepository;
import com.example.demo.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.Map;
import java.util.UUID;

/**
 * Minimal referral / invite flow.
 * Verified users can generate a one-time invite token.
 * When a new user registers with that token and verifies their email,
 * the inviter receives a priority-match credit.
 */
@RestController
@RequestMapping("/api/invites")
public class InviteController {

    private static final Logger logger = LoggerFactory.getLogger(InviteController.class);

    private final InviteTokenRepository inviteTokenRepository;
    private final UserRepository userRepository;

    /** Base URL for constructing invite links (e.g. https://hobbybuddy.app). */
    @Value("${app.frontend-url:http://localhost:3000}")
    private String frontendUrl;

    public InviteController(InviteTokenRepository inviteTokenRepository,
                            UserRepository userRepository) {
        this.inviteTokenRepository = inviteTokenRepository;
        this.userRepository = userRepository;
    }

    /**
     * Generate a one-time invite token for the authenticated user.
     * Returns a shareable link the inviter can send to friends.
     */
    @PostMapping
    public ResponseEntity<?> generate(@RequestBody(required = false) Map<String, Object> body, Authentication auth) {
        User inviter = userRepository.findByEmail(auth.getName())
                .orElseThrow(() -> new IllegalStateException("Authenticated user not found"));

        // Generate a random UUID as the raw token.
        String rawToken = UUID.randomUUID().toString();

        // Only the SHA-256 hash is stored (P1 item 5) — the raw value is
        // returned once in the link and never persisted, exactly like
        // password-reset tokens. Previously the raw token was stored
        // verbatim; anyone reading the table could redeem any invite.
        InviteToken invite = new InviteToken();
        invite.setTokenHash(com.example.demo.service.PasswordResetService.sha256Hex(rawToken));
        invite.setInviter(inviter);
        invite.setExpiry(LocalDateTime.now().plusDays(7));
        invite.setUsed(false);
        // Batch3: tracked landing — the friend lands on the quiz or on the
        // event itself (value first), with src for funnel attribution; the
        // token rides along and is redeemed at registration.
        String landing = body != null && body.get("landing") != null
                ? String.valueOf(body.get("landing")) : "quiz";
        Long eventId = null;
        if (body != null && body.get("eventId") instanceof Number n) eventId = n.longValue();
        if (!landing.equals("event") || eventId == null) { landing = "quiz"; eventId = null; }
        invite.setLanding(landing);
        invite.setEventId(eventId);
        inviteTokenRepository.save(invite);

        String inviteLink = "event".equals(landing)
                ? frontendUrl + "/events/" + eventId + "?src=invite&token=" + rawToken
                : frontendUrl + "/quiz?src=invite&token=" + rawToken;

        logger.info("[REFERRAL] User {} generated invite token {}", inviter.getId(), invite.getId());

        return ResponseEntity.ok(Map.of(
                "inviteLink", inviteLink,
                "landing", landing,
                "token", rawToken,
                "expiresAt", invite.getExpiry().toString()
        ));
    }

    /**
     * Referral stats for the authenticated user, used by the Invite Friends
     * page (counter + progress badges). Counts come from the server — no
     * client-side guessing. {@code invitesJoined} counts friends who
     * registered with one of this user's tokens; {@code referralCount} is
     * the same number as stored on the user (kept in sync at registration).
     */
    @GetMapping("/stats")
    public ResponseEntity<?> stats(Authentication auth) {
        User inviter = userRepository.findByEmail(auth.getName())
                .orElseThrow(() -> new IllegalStateException("Authenticated user not found"));

        long invitesSent = inviteTokenRepository.countByInviter(inviter);
        long invitesJoined = inviteTokenRepository.countByInviterAndUsed(inviter, true);

        return ResponseEntity.ok(Map.of(
                "referralCount", inviter.getReferralCount(),
                "invitesSent", invitesSent,
                "invitesJoined", invitesJoined,
                "invitesPending", invitesSent - invitesJoined
        ));
    }
}
