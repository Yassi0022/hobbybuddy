package com.example.demo.controller;

import org.springframework.web.bind.annotation.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.http.HttpStatus;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.core.Authentication;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.dao.DataIntegrityViolationException;

import com.example.demo.dto.LoginRequestDTO;
import com.example.demo.dto.MatchResponseDTO;
import com.example.demo.dto.UserResponseDTO;
import com.example.demo.model.InviteToken;
import com.example.demo.model.PasswordResetToken;
import com.example.demo.model.User;
import com.example.demo.model.MatchRequest;
import com.example.demo.repository.InviteTokenRepository;
import com.example.demo.repository.PasswordResetTokenRepository;
import com.example.demo.repository.UserRepository;
import com.example.demo.repository.MatchRequestRepository;
import com.example.demo.service.BlockService;
import com.example.demo.service.MatchingService;
import com.example.demo.service.PasswordResetService;
import com.example.demo.service.UserService;
import com.example.demo.security.JwtUtil;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.validation.annotation.Validated;

@RestController
@Validated
@RequestMapping("/api/users")
public class UserController {

    private static final Logger logger = LoggerFactory.getLogger(UserController.class);

    @Autowired
    private JwtUtil jwtUtil;

    @Autowired
    private UserService userService;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private MatchRequestRepository matchRequestRepository;

    @Autowired
    private AuthenticationManager authenticationManager;

    @Autowired
    private com.example.demo.service.ArchetypeService archetypeService;

    @Autowired
    private com.example.demo.service.LocationService locationService;

    @Autowired
    private MatchingService matchingService;

    @Autowired
    private InviteTokenRepository inviteTokenRepository;

    @Autowired
    private PasswordResetTokenRepository passwordResetTokenRepository;

    @Autowired
    private PasswordResetService passwordResetService;

    @Autowired
    private JavaMailSender javaMailSender;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private BlockService blockService;

    /** Base URL for constructing verification links. */
    @Value("${app.frontend-url:http://localhost:3000}")
    private String frontendUrl;

    /** Envelope "From" address for all outgoing emails. */
    @Value("${app.email.from:noreply@hobbybuddy.com}")
    private String emailFrom;

    /** When false, users are auto-verified on registration and the email-verification gate is skipped. */
    @Value("${app.email.verification.required:false}")
    private boolean emailVerificationRequired;

    private void addJwtCookie(HttpServletResponse response, String token) {
        jakarta.servlet.http.HttpServletRequest req =
                ((org.springframework.web.context.request.ServletRequestAttributes)
                        org.springframework.web.context.request.RequestContextHolder.currentRequestAttributes())
                        .getRequest();
        String forwardedProto = req.getHeader("X-Forwarded-Proto");
        boolean isSecure = "https".equalsIgnoreCase(forwardedProto) || req.isSecure();
        String value = "jwt=" + token
                + "; Path=/; HttpOnly; Max-Age=86400; SameSite=None"
                + (isSecure ? "; Secure" : "");
        response.addHeader("Set-Cookie", value);
    }

    /**
     * Send an email, swallowing exceptions so the caller's flow is never broken.
     * Logs success and failure clearly so operators can verify email delivery.
     */
    private void sendMailSafely(String to, String subject, String text, String tag) {
        try {
            SimpleMailMessage msg = new SimpleMailMessage();
            msg.setFrom(emailFrom);
            msg.setTo(to);
            msg.setSubject(subject);
            msg.setText(text);
            javaMailSender.send(msg);
            logger.info("[EMAIL][{}] Sent to {} — subject: {}", tag, to, subject);
        } catch (Exception e) {
            logger.error("[EMAIL][{}] FAILED to send to {} — {}: {}. "
                    + "Check EMAIL_HOST / EMAIL_PORT / EMAIL_USERNAME / EMAIL_PASSWORD.",
                    tag, to, e.getClass().getSimpleName(), e.getMessage());
        }
    }

    // ── Registration ───────────────────────────────────────────────────

    @PostMapping
    public ResponseEntity<?> createUser(@RequestBody User user, HttpServletResponse response) {
        logger.info("Registration attempt: {}", user.getEmail());
        // Registration-only validation (login is untouched, so existing
        // accounts keep working). Clean 400s instead of DB/constraint 500s.
        if (user.getName() == null || user.getName().isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Name is required"));
        }
        if (user.getEmail() == null
                || !user.getEmail().trim().matches("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$")) {
            return ResponseEntity.badRequest().body(Map.of("error", "A valid email address is required"));
        }
        if (user.getPassword() == null || user.getPassword().length() < 8) {
            return ResponseEntity.badRequest().body(Map.of("error", "Password must be at least 8 characters"));
        }
        if (user.getAge() != null && (user.getAge() < 18 || user.getAge() > 120)) {
            return ResponseEntity.badRequest().body(Map.of("error", "Age must be between 18 and 120"));
        }
        user.setName(user.getName().trim());
        user.setEmail(user.getEmail().trim().toLowerCase(java.util.Locale.ROOT));
        // Registration binds the User entity, so never trust client-set
        // server fields (id, verified flag, auth version, referral credit).
        user.setId(null);
        user.setEmailVerified(false);
        user.setAuthVersion(0);
        user.setReferralCount(0);
        user.setPriorityMatchAvailable(false);
        user.setArchetype(null);
        // Guest quiz funnel: a visitor can finish the quiz before creating
        // an account; the answers travel with registration and are attached
        // here. All five traits + GDPR consent are required, values are
        // range-checked, and the archetype is computed server-side (never
        // trusted from the client). Partial trait sets are dropped, not
        // half-saved.
        boolean hasAnyTrait = user.getOpenness() != null || user.getConscientiousness() != null
                || user.getExtraversion() != null || user.getAgreeableness() != null
                || user.getNeuroticism() != null;
        if (hasAnyTrait) {
            Double[] traits = {user.getOpenness(), user.getConscientiousness(), user.getExtraversion(),
                    user.getAgreeableness(), user.getNeuroticism()};
            boolean complete = Boolean.TRUE.equals(user.getGdprConsent());
            for (Double trait : traits) {
                if (trait == null || trait.isNaN() || trait < 0 || trait > 100) complete = false;
            }
            if (!complete) {
                return ResponseEntity.badRequest()
                        .body(Map.of("error", "Quiz answers are incomplete or consent is missing"));
            }
            if (user.getHobbies() != null && user.getHobbies().length() > 500) {
                user.setHobbies(user.getHobbies().substring(0, 500));
            }
            user.setArchetype(archetypeService.calculateArchetype(
                    traits[0], traits[1], traits[2], traits[3], traits[4]));
        }
        try {
            // Resolve invite token before saving (token -> inviter mapping).
            // P1 item 5: invite tokens are stored as SHA-256 hashes, so the
            // raw token from the registration form must be hashed for lookup.
            User resolvedInviter = null;
            if (user.getInviteToken() != null && !user.getInviteToken().isBlank()) {
                InviteToken invite = inviteTokenRepository
                        .findByTokenHash(passwordResetService.sha256Hex(user.getInviteToken())).orElse(null);
                if (invite != null && !invite.isUsed() && invite.getExpiry().isAfter(LocalDateTime.now())) {
                    resolvedInviter = invite.getInviter();
                    user.setReferredBy(resolvedInviter.getId());
                }
            }

            userService.saveUser(user);

            // Handle referral: increment count and mark token as used
            if (user.getReferredBy() != null) {
                final User inviter = resolvedInviter;
                userRepository.findById(user.getReferredBy()).ifPresent(referrer -> {
                    referrer.setReferralCount(referrer.getReferralCount() + 1);
                    userRepository.save(referrer);
                });
                if (user.getInviteToken() != null) {
                    inviteTokenRepository
                            .findByTokenHash(passwordResetService.sha256Hex(user.getInviteToken())).ifPresent(inv -> {
                        inv.setUsed(true);
                        inviteTokenRepository.save(inv);
                    });
                }
            }

            logger.info("[REGISTRATION] User registered — id={} email={} verificationRequired={}",
                    user.getId(), user.getEmail(), emailVerificationRequired);

            if (emailVerificationRequired) {
                // ── Normal flow: require email verification before API access ──
                // Generate email verification token — store only SHA-256 hash
                byte[] verifyBytes = new byte[32];
                try {
                    SecureRandom.getInstanceStrong().nextBytes(verifyBytes);
                } catch (java.security.NoSuchAlgorithmException e) {
                    new SecureRandom().nextBytes(verifyBytes);
                }
                String rawVerifyToken = Base64.getUrlEncoder().withoutPadding().encodeToString(verifyBytes);
                PasswordResetToken verificationToken = new PasswordResetToken(
                        passwordResetService.sha256Hex(rawVerifyToken), user, LocalDateTime.now().plusHours(24));
                passwordResetTokenRepository.save(verificationToken);

                // Send verification email (best-effort; don't fail registration if email fails)
                logger.info("[EMAIL][VERIFY_ATTEMPT] Attempting verification email to {}", user.getEmail());
                sendMailSafely(user.getEmail(), "Verify your HobbyBuddy account",
                        "Welcome to HobbyBuddy! Click the link to verify your email:\n"
                                + frontendUrl + "/verify?token=" + rawVerifyToken,
                        "VERIFY");

                // Do NOT issue JWT until email is verified
                Map<String, Object> body = new java.util.LinkedHashMap<>();
                body.put("id", user.getId());
                body.put("email", user.getEmail());
                body.put("name", user.getName() != null ? user.getName() : "");
                body.put("message", "Registration successful. Please check your email to verify your account.");
                body.put("quizCompleted", user.isQuizCompleted());
                body.put("archetype", user.getArchetype() != null ? user.getArchetype() : "");
                return ResponseEntity.status(HttpStatus.CREATED).body(body);
            } else {
                // ── Bypass flow: auto-verify user when verification is not required ──
                user.setEmailVerified(true);
                userRepository.save(user);

                logger.info("[REGISTRATION][VERIFICATION_SKIPPED] User {} auto-verified — "
                        + "app.email.verification.required=false", user.getId());

                // Issue JWT immediately so user can access the API right away
                String token = jwtUtil.generateToken(user.getEmail(), user.getAuthVersion());
                addJwtCookie(response, token);

                Map<String, Object> body = new java.util.LinkedHashMap<>();
                body.put("id", user.getId());
                body.put("email", user.getEmail());
                body.put("name", user.getName() != null ? user.getName() : "");
                body.put("message", "Registration successful. Your account is ready!");
                body.put("token", token);
                body.put("quizCompleted", user.isQuizCompleted());
                body.put("archetype", user.getArchetype() != null ? user.getArchetype() : "");
                return ResponseEntity.status(HttpStatus.CREATED).body(body);
            }
        } catch (DataIntegrityViolationException e) {
            logger.warn("Registration conflict: email {} already exists", user.getEmail());
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", "Email already registered"));
        } catch (RuntimeException e) {
            if ("Email already exists".equals(e.getMessage())) {
                return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", "Email already registered"));
            }
            throw e;
        } catch (Exception e) {
            logger.error("Registration failure for {}: {}", user.getEmail(), e.getMessage(), e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(Map.of(
                "error", "Server connectivity error. Please try again in a few moments."
            ));
        }
    }

    // ── Login ──────────────────────────────────────────────────────────

    @PostMapping("/login")
    public ResponseEntity<?> login(@RequestBody LoginRequestDTO loginRequest, HttpServletResponse response) {
        String email = loginRequest.getEmail();
        String password = loginRequest.getPassword();
        logger.info("Login attempt: {}", email);

        try {
            if (email == null || password == null) {
                return ResponseEntity.badRequest().body(Map.of("error", "Email/password required"));
            }

            try {
                authenticationManager.authenticate(new UsernamePasswordAuthenticationToken(email, password));
            } catch (org.springframework.security.authentication.BadCredentialsException e) {
                // LAZY MIGRATION
                User user = userRepository.findByEmail(email).orElseThrow(() -> e);
                if (user.getPassword() != null && !user.getPassword().startsWith("$2a$") && user.getPassword().equals(password)) {
                    logger.info("Migrating user password for: {}", email);
                    userService.saveUser(user);
                } else {
                    throw e;
                }
            }

            User user = userRepository.findByEmail(email).orElseThrow();

            // Block login if email is not verified (only when verification is required)
            if (emailVerificationRequired && !user.isEmailVerified()) {
                logger.warn("[AUTH] Login blocked — email not verified: {}", email);
                return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of(
                        "error", "EMAIL_NOT_VERIFIED",
                        "message", "Please verify your email before logging in. Check your inbox or request a new verification email."
                ));
            } else if (!user.isEmailVerified()) {
                // Auto-verify user when email verification is disabled
                user.setEmailVerified(true);
                userRepository.save(user);
            }

            // Include authVersion in JWT so we can invalidate on password change
            String token = jwtUtil.generateToken(user.getEmail(), user.getAuthVersion());
            addJwtCookie(response, token);

            Map<String, Object> resp = new HashMap<>();
            resp.put("token", token);
            resp.put("userId", user.getId());
            resp.put("id", user.getId());
            resp.put("email", user.getEmail());
            resp.put("name", user.getName());
            resp.put("quizCompleted", user.isQuizCompleted());
            resp.put("archetype", user.getArchetype() != null ? user.getArchetype() : "");
            resp.put("hobbies", user.getHobbies() != null ? user.getHobbies() : "");
            resp.put("prompt1", user.getPrompt1() != null ? user.getPrompt1() : "");
            resp.put("prompt2", user.getPrompt2() != null ? user.getPrompt2() : "");
            resp.put("prompt3", user.getPrompt3() != null ? user.getPrompt3() : "");
            resp.put("city", user.getCity() != null ? user.getCity() : "");
            resp.put("age", user.getAge() != null ? user.getAge() : "");
            resp.put("personalityTagline", user.getPersonalityTagline() != null ? user.getPersonalityTagline() : "");
            resp.put("photosJson", user.getPhotosJson() != null ? user.getPhotosJson() : "[]");
            resp.put("referralCount", user.getReferralCount());
            return ResponseEntity.ok(resp);
        } catch (org.springframework.security.core.AuthenticationException e) {
            logger.warn("Authentication failed for: {}", email);
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Invalid credentials"));
        } catch (Exception e) {
            logger.error("Unexpected login error for {}: {}", email, e.getMessage(), e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(Map.of("error", "Server error"));
        }
    }

    @PostMapping("/register")
    public ResponseEntity<?> register(@RequestBody User user, HttpServletResponse response) {
        return createUser(user, response);
    }

    // ── Password Reset ─────────────────────────────────────────────────

    /**
     * Request a password reset link by email.
     * Always returns a neutral 200 response to prevent email enumeration.
     * Rate-limited by RateLimitFilter (10 req / 15 min per IP + per email).
     */
    @PostMapping("/forgot-password")
    public ResponseEntity<?> forgotPassword(@RequestBody Map<String, String> body) {
        String email = body.get("email");
        if (email == null || email.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Email is required"));
        }

        passwordResetService.requestReset(email.trim());

        // Neutral response — same whether or not the email exists
        return ResponseEntity.ok(Map.of(
                "message", "If the email exists, a password reset link has been sent."
        ));
    }

    /**
     * Reset password using the token from the email link.
     * On success, the user's authVersion is incremented, invalidating all prior JWTs.
     */
    @PostMapping("/reset-password")
    public ResponseEntity<?> resetPassword(@RequestBody Map<String, String> body) {
        String token = body.get("token");
        String newPassword = body.get("newPassword");

        if (token == null || token.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Reset token is required"));
        }
        if (newPassword == null || newPassword.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "New password is required"));
        }
        if (newPassword.length() < 6) {
            return ResponseEntity.badRequest().body(Map.of("error", "Password must be at least 6 characters"));
        }

        // Encode the new password before passing to service
        String encodedPassword = passwordEncoder.encode(newPassword);
        PasswordResetService.ResetResult result = passwordResetService.resetPassword(token, encodedPassword);

        switch (result) {
            case SUCCESS:
                return ResponseEntity.ok(Map.of(
                        "message", "Password reset successfully. You can now log in with your new password."
                ));
            case TOKEN_EXPIRED:
            case INVALID_TOKEN:
            case TOKEN_REUSED:
                return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                        .body(Map.of("error", "Invalid or expired reset token"));
            default:
                return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                        .body(Map.of("error", "Invalid or expired reset token"));
        }
    }

    // ── Email Verification ─────────────────────────────────────────────

    /**
     * Verify email using the token sent via email.
     * Tokens are SHA-256-hashed; we look up by hash.
     * P1 item 1: @Transactional — {@code PasswordResetToken.user} is LAZY
     * and open-in-view is false in prod, so {@code matchedToken.getUser()}
     * used to throw LazyInitializationException (HTTP 500).
     */
    @GetMapping("/verify")
    @Transactional
    public ResponseEntity<?> verifyEmail(@RequestParam("token") String rawToken) {
        String sha256Hash = passwordResetService.sha256Hex(rawToken);
        PasswordResetToken matchedToken = passwordResetTokenRepository.findByTokenHashSha256(sha256Hash).orElse(null);

        if (matchedToken == null || matchedToken.isExpired()) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                    .body(Map.of("error", "Invalid or expired verification token"));
        }

        if (matchedToken.isUsed()) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                    .body(Map.of("error", "Invalid or expired verification token"));
        }

        // Mark token as used
        matchedToken.markUsed();
        passwordResetTokenRepository.save(matchedToken);

        User user = matchedToken.getUser();
        user.setEmailVerified(true);
        userRepository.save(user);

        // Grant priority-match credit to the inviter (if referred)
        boolean priorityGranted = false;
        if (user.getReferredBy() != null) {
            userRepository.findById(user.getReferredBy()).ifPresent(inviter -> {
                inviter.setPriorityMatchAvailable(true);
                userRepository.save(inviter);
                logger.info("[REFERRAL] User {} verified — granted priority match to inviter {}",
                        user.getId(), inviter.getId());
            });
            priorityGranted = true;
        }

        return ResponseEntity.ok(Map.of(
                "verified", true,
                "email", user.getEmail(),
                "message", "Email verified successfully!"
                    + (priorityGranted ? " Your inviter received a priority match credit!" : "")
        ));
    }

    /**
     * Re-send verification email (for users who lost the first email).
     */
    @PostMapping("/send-verification")
    @Transactional // markAllActiveAsUsed is a @Modifying query — without a
                   // transaction it throws InvalidDataAccessApiUsageException (500)
    public ResponseEntity<?> sendVerification(@RequestBody Map<String, String> body) {
        String email = body.get("email");
        if (email == null || email.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Email is required"));
        }

        // Always return success to prevent email enumeration
        User user = userRepository.findByEmail(email).orElse(null);
        if (user == null || user.isEmailVerified()) {
            return ResponseEntity.ok(Map.of("message", "If the email exists and is unverified, a verification link has been sent."));
        }

        // Invalidate any existing tokens for this user
        passwordResetTokenRepository.markAllActiveAsUsed(user);

        // Generate new verification token — store only SHA-256 hash
        byte[] verifyBytes = new byte[32];
        try {
            SecureRandom.getInstanceStrong().nextBytes(verifyBytes);
        } catch (java.security.NoSuchAlgorithmException e) {
            new SecureRandom().nextBytes(verifyBytes);
        }
        String rawVerifyToken = Base64.getUrlEncoder().withoutPadding().encodeToString(verifyBytes);
        PasswordResetToken verificationToken = new PasswordResetToken(
                passwordResetService.sha256Hex(rawVerifyToken), user, LocalDateTime.now().plusHours(24));
        passwordResetTokenRepository.save(verificationToken);

        // Send email (best-effort)
        sendMailSafely(user.getEmail(), "Verify your HobbyBuddy account",
                "Click the link to verify your email:\n"
                        + frontendUrl + "/verify?token=" + rawVerifyToken,
                "VERIFY");

        return ResponseEntity.ok(Map.of("message", "If the email exists and is unverified, a verification link has been sent."));
    }

    // ── User CRUD (unchanged) ──────────────────────────────────────────

    @GetMapping("/me")
    public ResponseEntity<?> getCurrentUser(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated() || "anonymousUser".equals(authentication.getPrincipal())) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Not authenticated"));
        }
        String email = authentication.getName();
        Optional<User> userOpt = userRepository.findByEmail(email);
        if (userOpt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "User not found"));
        }
        User user = userOpt.get();
        Map<String, Object> resp = new HashMap<>();
        resp.put("id", user.getId());
        resp.put("email", user.getEmail());
        resp.put("name", user.getName());
        resp.put("archetype", user.getArchetype() != null ? user.getArchetype() : "");
        resp.put("hobbies", user.getHobbies() != null ? user.getHobbies() : "");
        resp.put("prompt1", user.getPrompt1() != null ? user.getPrompt1() : "");
        resp.put("prompt2", user.getPrompt2() != null ? user.getPrompt2() : "");
        resp.put("prompt3", user.getPrompt3() != null ? user.getPrompt3() : "");
        resp.put("city", user.getCity() != null ? user.getCity() : "");
        resp.put("age", user.getAge() != null ? user.getAge() : "");
        resp.put("personalityTagline", user.getPersonalityTagline() != null ? user.getPersonalityTagline() : "");
        resp.put("photosJson", user.getPhotosJson() != null ? user.getPhotosJson() : "[]");
        resp.put("referralCount", user.getReferralCount());
        return ResponseEntity.ok(resp);
    }

    @GetMapping("/{id}/profile")
    public ResponseEntity<?> getProfile(@PathVariable("id") java.lang.Long id,
                                        Authentication authentication) {
        User currentUser = getAuthenticatedUser(authentication);
        if (currentUser == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("error", "Authentication required"));
        }
        if (!currentUser.getId().equals(id)) {
            logger.warn("[AUTHZ] User {} attempted to view profile of user {}", currentUser.getId(), id);
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("error", "You can only view your own profile"));
        }
        Map<String, Object> resp = new HashMap<>();
        resp.put("id", currentUser.getId());
        resp.put("email", currentUser.getEmail());
        resp.put("name", currentUser.getName());
        resp.put("archetype", currentUser.getArchetype() != null ? currentUser.getArchetype() : "");
        resp.put("hobbies", currentUser.getHobbies() != null ? currentUser.getHobbies() : "");
        resp.put("prompt1", currentUser.getPrompt1() != null ? currentUser.getPrompt1() : "");
        resp.put("prompt2", currentUser.getPrompt2() != null ? currentUser.getPrompt2() : "");
        resp.put("prompt3", currentUser.getPrompt3() != null ? currentUser.getPrompt3() : "");
        resp.put("city", currentUser.getCity() != null ? currentUser.getCity() : "");
        resp.put("age", currentUser.getAge() != null ? currentUser.getAge() : "");
        resp.put("personalityTagline", currentUser.getPersonalityTagline() != null ? currentUser.getPersonalityTagline() : "");
        resp.put("photosJson", currentUser.getPhotosJson() != null ? currentUser.getPhotosJson() : "[]");
        resp.put("referralCount", currentUser.getReferralCount());
        resp.put("quizCompleted", currentUser.isQuizCompleted());
        return ResponseEntity.ok(resp);
    }

    @PutMapping("/{id}/profile")
    public ResponseEntity<?> updateProfile(@PathVariable("id") java.lang.Long id,
                                           @RequestBody Map<String, Object> payload,
                                           Authentication authentication) {
        User currentUser = getAuthenticatedUser(authentication);
        if (currentUser == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Authentication required"));
        }
        if (!currentUser.getId().equals(id)) {
            logger.warn("[AUTHZ] User {} attempted to update profile of user {}", currentUser.getId(), id);
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "You can only update your own profile"));
        }
        User user = currentUser;
        // P1 item 2: typed coercion — the old unchecked (String)/(Integer)
        // casts 500'd (ClassCastException) on e.g. age sent as "28".
        // A wrong-typed value is now a 400, never a 500.
        if (payload.containsKey("name")) user.setName(requireString(payload, "name"));
        if (payload.containsKey("prompt1")) user.setPrompt1(requireString(payload, "prompt1"));
        if (payload.containsKey("prompt2")) user.setPrompt2(requireString(payload, "prompt2"));
        if (payload.containsKey("prompt3")) user.setPrompt3(requireString(payload, "prompt3"));
        // Normalize the city at write time ("Roma" -> "Rome") so stored
        // cities match the normalized form every query and boost compares
        // against. Legacy rows with raw names are still handled by
        // normalizing on comparison (see MatchingService / DiscoverController).
        if (payload.containsKey("city")) user.setCity(locationService.normalizeCity(requireString(payload, "city")));
        if (payload.containsKey("age")) user.setAge(requireAge(payload.get("age")));
        if (payload.containsKey("personalityTagline")) user.setPersonalityTagline(requireString(payload, "personalityTagline"));
        if (payload.containsKey("hobbies")) user.setHobbies(requireString(payload, "hobbies"));
        if (payload.containsKey("photosJson")) user.setPhotosJson(requireString(payload, "photosJson"));
        userRepository.save(user);
        return ResponseEntity.ok(Map.of("message", "Profile updated successfully"));
    }

    /**
     * P1 item 2 — typed coercion helpers for {@code Map<String, Object>}
     * request bodies. Jackson deserialises JSON numbers as Integer/Double
     * and JSON strings as String; a client sending the other shape used to
     * crash the controller with a ClassCastException (HTTP 500).
     * Wrong types / out-of-range values throw IllegalArgumentException,
     * which {@link GlobalExceptionHandler} maps to a clean 400.
     */
    private static String requireString(Map<String, Object> payload, String field) {
        Object v = payload.get(field);
        if (v == null) return null;
        if (v instanceof String s) return s;
        throw new IllegalArgumentException("Field '" + field + "' must be a string");
    }

    private static Integer requireAge(Object v) {
        if (v == null) return null;
        int age;
        if (v instanceof Number n) {
            age = n.intValue();
        } else if (v instanceof String s) {
            try {
                age = Integer.parseInt(s.trim());
            } catch (NumberFormatException e) {
                throw new IllegalArgumentException("Field 'age' must be an integer");
            }
        } else {
            throw new IllegalArgumentException("Field 'age' must be an integer");
        }
        if (age < 13 || age > 120) {
            throw new IllegalArgumentException("Field 'age' must be between 13 and 120");
        }
        return age;
    }

    /** Required Big Five trait: present, numeric, in 0–100. */
    private static double requireTrait(Map<String, Object> payload, String field) {
        Object v = payload.get(field);
        if (v == null) {
            throw new IllegalArgumentException("Field '" + field + "' is required");
        }
        double d;
        if (v instanceof Number n) {
            d = n.doubleValue();
        } else if (v instanceof String s) {
            try {
                d = Double.parseDouble(s.trim());
            } catch (NumberFormatException e) {
                throw new IllegalArgumentException("Field '" + field + "' must be a number");
            }
        } else {
            throw new IllegalArgumentException("Field '" + field + "' must be a number");
        }
        if (Double.isNaN(d) || d < 0 || d > 100) {
            throw new IllegalArgumentException("Field '" + field + "' must be between 0 and 100");
        }
        return d;
    }

    @PostMapping("/{id}/quiz-submit")
    @Transactional
    public ResponseEntity<?> submitQuiz(@PathVariable("id") java.lang.Long id,
                                        @RequestBody Map<String, Object> payload,
                                        Authentication authentication) {
        User currentUser = getAuthenticatedUser(authentication);
        if (currentUser == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Authentication required"));
        }
        if (!currentUser.getId().equals(id)) {
            logger.warn("[AUTHZ] User {} attempted to submit quiz for user {}", currentUser.getId(), id);
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "You can only submit the quiz for your own account"));
        }
        if (!payload.containsKey("gdprConsent") || !Boolean.TRUE.equals(payload.get("gdprConsent"))) {
            return ResponseEntity.status(400).body(Map.of("error", "GDPR consent required"));
        }
        User user = currentUser;
        // P1 item 2: the old Double.valueOf(payload.get(...).toString())
        // NPE'd (500) on a missing trait key. Missing / non-numeric /
        // out-of-range traits are now a 400 via requireTrait.
        Double o = requireTrait(payload, "openness");
        Double c = requireTrait(payload, "conscientiousness");
        Double e = requireTrait(payload, "extraversion");
        Double a = requireTrait(payload, "agreeableness");
        Double n = requireTrait(payload, "neuroticism");
        user.setOpenness(o);
        user.setConscientiousness(c);
        user.setExtraversion(e);
        user.setAgreeableness(a);
        user.setNeuroticism(n);
        String archetype = archetypeService.calculateArchetype(o, c, e, a, n);
        user.setArchetype(archetype);
        if (payload.containsKey("hobbies")) user.setHobbies(requireString(payload, "hobbies"));
        userRepository.save(user);
        System.out.println("[QUIZ] Archetype persisted for user " + id + ": " + user.getArchetype());
        return ResponseEntity.ok(Map.of("message", "Quiz results saved", "archetype", user.getArchetype()));
    }

    @GetMapping("/{id}")
    public ResponseEntity<?> getUserById(@PathVariable("id") java.lang.Long id, Authentication authentication) {
        User currentUser = getAuthenticatedUser(authentication);
        if (currentUser == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Authentication required"));
        }
        if (!currentUser.getId().equals(id)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "You can only view your own profile"));
        }
        Map<String, Object> resp = new HashMap<>();
        resp.put("id", currentUser.getId());
        resp.put("email", currentUser.getEmail());
        resp.put("name", currentUser.getName());
        resp.put("archetype", currentUser.getArchetype() != null ? currentUser.getArchetype() : "");
        resp.put("hobbies", currentUser.getHobbies() != null ? currentUser.getHobbies() : "");
        resp.put("prompt1", currentUser.getPrompt1() != null ? currentUser.getPrompt1() : "");
        resp.put("prompt2", currentUser.getPrompt2() != null ? currentUser.getPrompt2() : "");
        resp.put("prompt3", currentUser.getPrompt3() != null ? currentUser.getPrompt3() : "");
        resp.put("city", currentUser.getCity() != null ? currentUser.getCity() : "");
        resp.put("age", currentUser.getAge() != null ? currentUser.getAge() : "");
        resp.put("personalityTagline", currentUser.getPersonalityTagline() != null ? currentUser.getPersonalityTagline() : "");
        resp.put("photosJson", currentUser.getPhotosJson() != null ? currentUser.getPhotosJson() : "[]");
        resp.put("referralCount", currentUser.getReferralCount());
        resp.put("quizCompleted", currentUser.isQuizCompleted());
        return ResponseEntity.ok(resp);
    }

    /**
     * Public (authenticated-only) profile of ANY user — sanitized view used by
     * Discover -> profile and the Matches surfaces. Never exposes email, traits,
     * tokens, authVersion, or internal matching fields.
     *
     * Includes the connection status relative to the authenticated viewer so the
     * UI can render the correct CTA (Connect / Pending / Accept / Decline / Message).
     */
    @GetMapping("/{id}/public")
    public ResponseEntity<?> getPublicProfile(@PathVariable("id") java.lang.Long id,
                                              Authentication authentication) {
        User currentUser = getAuthenticatedUser(authentication);
        if (currentUser == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Authentication required"));
        }

        User target = userRepository.findById(id).orElse(null);
        if (target == null) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "User not found"));
        }
        // If they blocked the viewer, the profile simply does not exist for
        // them. If the viewer blocked them, return a minimal card with
        // blockedByMe so the UI can offer unblock — no prompts/photos.
        if (blockService.hasBlocked(target.getId(), currentUser.getId())) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "User not found"));
        }
        if (blockService.hasBlocked(currentUser.getId(), target.getId())) {
            Map<String, Object> blocked = new LinkedHashMap<>();
            blocked.put("id", target.getId());
            blocked.put("name", target.getName() != null ? target.getName() : "");
            blocked.put("blockedByMe", true);
            blocked.put("connectionStatus", "blocked");
            return ResponseEntity.ok(blocked);
        }

        // Connection status relative to the viewer:
        //  none           -> no request, or a previously DECLINED request (re-openable)
        //  pending_sent   -> viewer requested; awaiting the other's response
        //  pending_received -> viewer is the recipient; can accept/decline
        //  confirmed      -> CONFIRMED (or DONE) match; can message
        String connectionStatus = "none";
        Long matchRequestId = null;
        String matchRole = null;
        java.util.Optional<MatchRequest> between = matchRequestRepository.findBetween(currentUser, target);
        if (between.isPresent()) {
            MatchRequest mr = between.get();
            boolean iAmRequester = mr.getRequester().getId().equals(currentUser.getId());
            matchRequestId = mr.getId();
            matchRole = iAmRequester ? "requester" : "candidate";
            switch (mr.getStatus()) {
                case CONFIRMED:
                case DONE:
                    connectionStatus = "confirmed";
                    break;
                case PENDING:
                    connectionStatus = iAmRequester ? "pending_sent" : "pending_received";
                    break;
                case DECLINED:
                default:
                    connectionStatus = "none";
                    matchRequestId = null;
                    matchRole = null;
                    break;
            }
        }

        Map<String, Object> resp = new LinkedHashMap<>();
        resp.put("id", target.getId());
        resp.put("name", target.getName() != null ? target.getName() : "");
        resp.put("archetype", target.getArchetype() != null ? target.getArchetype() : "");
        resp.put("archetypeEmoji", matchingService.getArchetypeEmoji(target.getArchetype()));
        resp.put("hobbies", target.getHobbies() != null ? target.getHobbies() : "");
        resp.put("city", target.getCity() != null ? target.getCity() : "");
        resp.put("age", target.getAge());
        resp.put("personalityTagline", target.getPersonalityTagline() != null ? target.getPersonalityTagline() : "");
        resp.put("photosJson", target.getPhotosJson() != null ? target.getPhotosJson() : "[]");
        resp.put("prompt1", target.getPrompt1() != null ? target.getPrompt1() : "");
        resp.put("prompt2", target.getPrompt2() != null ? target.getPrompt2() : "");
        resp.put("prompt3", target.getPrompt3() != null ? target.getPrompt3() : "");
        resp.put("blockedByMe", false);
        resp.put("connectionStatus", connectionStatus);
        resp.put("matchRequestId", matchRequestId);
        resp.put("matchRole", matchRole);
        return ResponseEntity.ok(resp);
    }

    @GetMapping("/{id}/find-buddy")
    public ResponseEntity<?> findBuddy(@PathVariable("id") java.lang.Long id, Authentication authentication) {
        User currentUser = getAuthenticatedUser(authentication);
        if (currentUser == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Authentication required"));
        }
        if (!currentUser.getId().equals(id)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "You can only find buddies for your own account"));
        }
        if (currentUser.getOpenness() == null) {
            return ResponseEntity.ok(Map.of("matches", List.of()));
        }
        java.util.Set<Long> hidden = blockService.hiddenUserIds(id);
        List<User> allUsers = userRepository.findAll();
        List<User> otherUsers = allUsers.stream()
                .filter(u -> !u.getId().equals(id))
                .filter(u -> !hidden.contains(u.getId()))
                .collect(java.util.stream.Collectors.toList());
        List<MatchResponseDTO> matches = matchingService.calculateMatches(currentUser, otherUsers);
        Map<Long, User> userById = allUsers.stream()
                .collect(java.util.stream.Collectors.toMap(User::getId, java.util.function.Function.identity()));
        List<Map<String, Object>> richMatches = new ArrayList<>();
        for (MatchResponseDTO match : matches) {
            Map<String, Object> m = new HashMap<>();
            m.put("id", match.getId());
            m.put("name", match.getName());
            m.put("archetype", match.getArchetype());
            m.put("hobbies", match.getHobbies());
            // Qualitative only — never a matching number/percentage.
            m.put("matchLabel", match.getMatchLabel());
            m.put("sharedStrengths", match.getSharedStrengths());
            m.put("complementaryTraits", match.getComplementaryTraits());
            // Enrich by user id, never by name: duplicate display names
            // (e.g. several demo accounts) must not cross-wire profiles.
            java.util.Optional.ofNullable(userById.get(match.getId()))
                .ifPresent(u -> {
                    m.put("id", u.getId());
                    m.put("age", u.getAge());
                    m.put("photosJson", u.getPhotosJson() != null ? u.getPhotosJson() : "[]");
                    m.put("personalityTagline", u.getPersonalityTagline() != null ? u.getPersonalityTagline() : "");
                    m.put("city", u.getCity() != null ? u.getCity() : "");
                });
            richMatches.add(m);
        }
        return ResponseEntity.ok(Map.of("matches", richMatches));
    }

    private User getAuthenticatedUser(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()
                || "anonymousUser".equals(authentication.getPrincipal())) {
            return null;
        }
        return userRepository.findByEmail(authentication.getName()).orElse(null);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> deleteUser(@PathVariable("id") java.lang.Long id, Authentication authentication) {
        User currentUser = getAuthenticatedUser(authentication);
        if (currentUser == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Authentication required"));
        }
        if (!currentUser.getId().equals(id)) {
            logger.warn("[AUTHZ] User {} attempted to delete user {}", currentUser.getId(), id);
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "You can only delete your own account"));
        }
        logger.info("[DEBUG-AUTH] Deletion request for user id: " + id);
        try {
            userService.deleteUser(id);
            return ResponseEntity.ok(Map.of("message", "User and all associated data deleted successfully"));
        } catch (Exception e) {
            logger.error("[DEBUG-AUTH] Deletion failed: ", e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(Map.of("error", "Failed to delete user"));
        }
    }
}
