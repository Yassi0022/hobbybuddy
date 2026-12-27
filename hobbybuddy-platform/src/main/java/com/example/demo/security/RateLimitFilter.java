package com.example.demo.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;

/**
 * In-memory token-bucket rate limiter for authentication endpoints.
 *
 * <p><b>Deployment model:</b> single-instance in-memory. This means:
 * <ul>
 *   <li>Each Render instance tracks its own counters independently.</li>
 *   <li>Under auto-scaling (multiple instances), limits are per-instance, not global.</li>
 *   <li>For a single Render web service (default), this is effective.</li>
 *   <li>Future upgrade path: swap to a Redis-backed bucket (e.g., Bucket4j + Redis)
 *       for multi-instance consistency.</li>
 * </ul>
 *
 * <p><b>Protected endpoints (P1 item 7 — extended beyond auth):</b>
 * <ul>
 *   <li>{@code POST /api/users/login} — 10 attempts per 5-minute window per IP + email</li>
 *   <li>{@code POST /api/users} (register) — 5 attempts per 15-minute window per IP</li>
 *   <li>{@code POST /api/users/forgot-password} — 10 per 15 min per IP + per email</li>
 *   <li>{@code POST /api/users/reset-password} — 20 per 15 min per IP</li>
 *   <li>{@code POST /api/users/send-verification} — 10 per 15 min per IP</li>
 *   <li>{@code POST /api/match-requests/**} — 60 per 15 min per IP</li>
 *   <li>{@code POST /api/messages} and {@code /api/messages/**} — 60 per 15 min per IP</li>
 *   <li>{@code POST /api/events} and {@code /api/events/**} — 20 per 15 min per IP</li>
 *   <li>{@code POST /api/posts} and {@code /api/posts/**} (incl. likes, comments) — 60 per 15 min per IP</li>
 *   <li>{@code POST /api/invites} — 10 per 15 min per IP</li>
 *   <li>{@code POST /api/photos} — 30 per 15 min per IP (profile photo uploads)</li>
 * </ul>
 * Write endpoints only: GETs are left unthrottled (they are cheap reads
 * and already require auth where they matter).
 *
 * <p><b>Headers on rejection (HTTP 429):</b>
 * <ul>
 *   <li>{@code Retry-After} — seconds until the window resets</li>
 *   <li>{@code X-RateLimit-Limit} — the request limit for this endpoint</li>
 *   <li>{@code X-RateLimit-Remaining} — always 0 when rejected</li>
 *   <li>{@code X-RateLimit-Reset} — epoch seconds when the window resets</li>
 * </ul>
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class RateLimitFilter extends OncePerRequestFilter {

    private static final Logger logger = LoggerFactory.getLogger(RateLimitFilter.class);

    /**
     * Kill-switch for the limiter ({@code app.rate-limit.enabled}, default true).
     * The *IT suites share one JVM and one client IP (127.0.0.1), so the
     * production limits (5 registrations / 15 min, 10 forgot-password /
     * 15 min) would be exhausted by the suite itself and unrelated tests
     * would 429. The test profile disables the filter; the dedicated
     * {@code PasswordResetRateLimitIT} re-enables it explicitly.
     */
    @Value("${app.rate-limit.enabled:true}")
    private boolean enabled;

    // ── Configuration ──────────────────────────────────────────────────

    /** Login: 10 attempts per 5-minute window. */
    private static final int LOGIN_MAX_REQUESTS = 10;
    private static final long LOGIN_WINDOW_MS = TimeUnit.MINUTES.toMillis(5);

    /** Registration: 5 attempts per 15-minute window. */
    private static final int REGISTER_MAX_REQUESTS = 5;
    private static final long REGISTER_WINDOW_MS = TimeUnit.MINUTES.toMillis(15);

    /**
     * Forgot-password: 10 attempts per 15-minute window per IP, and
     * 10 attempts per 15-minute window per email address.
     * (The old comment said "3" while the constant was 10 — the code was
     * the honest value; the comment is now aligned to it.)
     * Two-layer keying prevents a single IP from spamming many emails
     * while still allowing legitimate users behind shared NAT.
     */
    private static final int FORGOT_PASSWORD_MAX_REQUESTS = 10;
    private static final long FORGOT_PASSWORD_WINDOW_MS = TimeUnit.MINUTES.toMillis(15);

    /**
     * Reset-password: 20 attempts per 15-minute window per IP.
     * Deliberately roomier than the auth endpoints: a valid reset still
     * needs the 256-bit token from the email, so this limit is abuse
     * protection, not the security boundary — and the *IT suite alone
     * makes 12 reset-password calls from one IP.
     */
    private static final int RESET_PASSWORD_MAX_REQUESTS = 20;
    private static final long RESET_PASSWORD_WINDOW_MS = TimeUnit.MINUTES.toMillis(15);

    /** Re-send verification email: 10 attempts per 15-minute window per IP. */
    private static final int SEND_VERIFICATION_MAX_REQUESTS = 10;
    private static final long SEND_VERIFICATION_WINDOW_MS = TimeUnit.MINUTES.toMillis(15);

    /**
     * Match requests (create/confirm/decline/feedback): 60 per 15 min per IP.
     * Authenticated actions, so this is abuse protection, not a quota —
     * and the *IT suite alone makes 28 match-request calls from one IP.
     */
    private static final int MATCH_REQUEST_MAX_REQUESTS = 60;
    private static final long MATCH_REQUEST_WINDOW_MS = TimeUnit.MINUTES.toMillis(15);

    /** Messages (send / mark read): 60 per 15 min per IP. */
    private static final int MESSAGE_MAX_REQUESTS = 60;
    private static final long MESSAGE_WINDOW_MS = TimeUnit.MINUTES.toMillis(15);

    /** Events (create / join): 20 per 15 min per IP. */
    private static final int EVENT_MAX_REQUESTS = 20;
    private static final long EVENT_WINDOW_MS = TimeUnit.MINUTES.toMillis(15);

    /** Posts, likes and comments: 60 per 15 min per IP. */
    private static final int POST_MAX_REQUESTS = 60;
    private static final long POST_WINDOW_MS = TimeUnit.MINUTES.toMillis(15);

    /** Invite generation: 10 per 15 min per IP (the *IT suite makes 6). */
    private static final int INVITE_MAX_REQUESTS = 10;
    private static final long INVITE_WINDOW_MS = TimeUnit.MINUTES.toMillis(15);

    /** Profile photo uploads: 30 per 15 min per IP (storage-abuse guard). */
    private static final int PHOTO_MAX_REQUESTS = 30;
    private static final long PHOTO_WINDOW_MS = TimeUnit.MINUTES.toMillis(15);

    /**
     * Hard cap on tracked buckets. The map used to grow forever (one entry
     * per IP/email seen) — a slow memory leak and a trivial DoS vector.
     * Expired buckets are evicted when the cap is approached (see
     * {@link #maybeEvictBuckets()}); if the map is still over the cap the
     * filter fails open for the new key rather than growing unboundedly.
     */
    private static final int MAX_BUCKETS = 10_000;

    // ── State ─────────────────────────────────────────────────────────

    /**
     * Key = {@code "login:<clientIp>:<email}"} or {@code "register:<clientIp>"}
     * Value = mutable bucket tracking count + window start.
     */
    private final ConcurrentHashMap<String, TokenBucket> buckets = new ConcurrentHashMap<>();

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain chain)
            throws ServletException, IOException {

        if (!enabled) {
            chain.doFilter(request, response);
            return;
        }

        if (!"POST".equalsIgnoreCase(request.getMethod())) {
            chain.doFilter(request, response);
            return;
        }

        String path = request.getRequestURI();
        String clientIp = extractClientIp(request);

        // Determine rate-limit policy for this path
        RateLimitPolicy policy = resolvePolicy(path);
        if (policy == null) {
            chain.doFilter(request, response);
            return;
        }

        // Wrap the request so the body can be read multiple times — but ONLY
        // for the email-keyed policies (login, forgot-password), which
        // extract the email from the body. Wrapping anything else would
        // consume the input stream: for multipart requests (message
        // attachments) that breaks getParts() downstream, and for the other
        // policies the body is never read here at all.
        HttpServletRequest wrappedRequest = request;
        if ("login".equals(policy.type) || "forgot-password".equals(policy.type)) {
            wrappedRequest = new CachedBodyHttpServletRequest(request);
        }

        // Build the rate-limit key(s)
        String key = buildKey(policy.type, clientIp, wrappedRequest);

        // For forgot-password, apply two-layer rate limiting: per-IP AND per-email
        if ("forgot-password".equals(policy.type)) {
            String emailKey = buildEmailKey(wrappedRequest);
            if (emailKey != null) {
                TokenBucket emailBucket = buckets.computeIfAbsent(emailKey,
                        k -> new TokenBucket(policy.maxRequests, policy.windowMs));
                BucketResult emailResult = emailBucket.tryAcquire();
                if (!emailResult.allowed) {
                    int retryAfterSeconds = (int) Math.ceil((double) emailResult.retryAfterMs / 1000.0);
                    response.setHeader("Retry-After", String.valueOf(retryAfterSeconds));
                    response.setHeader("X-RateLimit-Limit", String.valueOf(policy.maxRequests));
                    response.setHeader("X-RateLimit-Remaining", "0");
                    response.setHeader("X-RateLimit-Reset", String.valueOf(emailResult.windowResetEpoch));

                    logger.warn("[RATE-LIMIT] Blocked {} from IP {} (email key, retryAfter={}s)",
                            policy.name, clientIp, retryAfterSeconds);

                    writeRateLimitResponse(response, policy, retryAfterSeconds);
                    return;
                }
            }
        }

        // Bound the bucket map (P1 item 7): evict expired buckets first;
        // if the map is still at the cap, fail open for this new key rather
        // than growing the map without bound.
        maybeEvictBuckets();
        if (!buckets.containsKey(key) && buckets.size() >= MAX_BUCKETS) {
            logger.warn("[RATE-LIMIT] Bucket cap reached ({}), failing open for {}", MAX_BUCKETS, policy.name);
            chain.doFilter(wrappedRequest, response);
            return;
        }
        TokenBucket bucket = buckets.computeIfAbsent(key,
                k -> new TokenBucket(policy.maxRequests, policy.windowMs));

        BucketResult result = bucket.tryAcquire();

        // Always set rate-limit headers
        response.setHeader("X-RateLimit-Limit", String.valueOf(policy.maxRequests));
        response.setHeader("X-RateLimit-Remaining",
                String.valueOf(Math.max(0, policy.maxRequests - result.count)));
        response.setHeader("X-RateLimit-Reset", String.valueOf(result.windowResetEpoch));

        if (!result.allowed) {
            int retryAfterSeconds = (int) Math.ceil((double) result.retryAfterMs / 1000.0);
            response.setHeader("Retry-After", String.valueOf(retryAfterSeconds));

            logger.warn("[RATE-LIMIT] Blocked {} from IP {} (key={}, count={}/{}, retryAfter={}s)",
                    policy.name, clientIp, key, result.count, policy.maxRequests, retryAfterSeconds);

            writeRateLimitResponse(response, policy, retryAfterSeconds);
            return;
        }

        chain.doFilter(wrappedRequest, response);
    }

    // ── Policy resolution ──────────────────────────────────────────────

    private RateLimitPolicy resolvePolicy(String path) {
        if ("/api/users/login".equals(path)) {
            return new RateLimitPolicy("login", "login", LOGIN_MAX_REQUESTS, LOGIN_WINDOW_MS);
        }
        if ("/api/users".equals(path) || "/api/users/register".equals(path)) {
            return new RateLimitPolicy("register", "registration", REGISTER_MAX_REQUESTS, REGISTER_WINDOW_MS);
        }
        if ("/api/users/forgot-password".equals(path)) {
            return new RateLimitPolicy("forgot-password", "password reset", FORGOT_PASSWORD_MAX_REQUESTS, FORGOT_PASSWORD_WINDOW_MS);
        }
        if ("/api/users/reset-password".equals(path)) {
            return new RateLimitPolicy("reset-password", "password reset", RESET_PASSWORD_MAX_REQUESTS, RESET_PASSWORD_WINDOW_MS);
        }
        if ("/api/users/send-verification".equals(path)) {
            return new RateLimitPolicy("send-verification", "verification email", SEND_VERIFICATION_MAX_REQUESTS, SEND_VERIFICATION_WINDOW_MS);
        }
        if (path.startsWith("/api/match-requests")) {
            return new RateLimitPolicy("match-request", "match request", MATCH_REQUEST_MAX_REQUESTS, MATCH_REQUEST_WINDOW_MS);
        }
        if (path.startsWith("/api/messages")) {
            return new RateLimitPolicy("message", "message", MESSAGE_MAX_REQUESTS, MESSAGE_WINDOW_MS);
        }
        if (path.startsWith("/api/events")) {
            return new RateLimitPolicy("event", "event", EVENT_MAX_REQUESTS, EVENT_WINDOW_MS);
        }
        if (path.startsWith("/api/posts")) {
            return new RateLimitPolicy("post", "post", POST_MAX_REQUESTS, POST_WINDOW_MS);
        }
        if ("/api/funnel/events".equals(path)) {
            return new RateLimitPolicy("funnel", "funnel event", 120, 15 * 60 * 1000L);
        }
        if (path.startsWith("/api/safety/report")) {
            return new RateLimitPolicy("report", "report", 20, 15 * 60 * 1000L);
        }
        if ("/api/invites".equals(path)) {
            return new RateLimitPolicy("invite", "invite generation", INVITE_MAX_REQUESTS, INVITE_WINDOW_MS);
        }
        if (path.startsWith("/api/photos")) {
            return new RateLimitPolicy("photo", "photo upload", PHOTO_MAX_REQUESTS, PHOTO_WINDOW_MS);
        }
        return null;
    }

    /**
     * Evict buckets whose window has fully expired. Only runs when the map
     * is near the cap, so the common path pays no iteration cost.
     */
    private void maybeEvictBuckets() {
        if (buckets.size() < MAX_BUCKETS) {
            return;
        }
        long now = System.currentTimeMillis();
        buckets.entrySet().removeIf(e -> e.getValue().isExpired(now));
    }

    // ── Key building ──────────────────────────────────────────────────

    /**
     * Build a rate-limit key. For forgot-password we use two-layer keying:
     * one bucket per IP, and a separate bucket per email address.
     * Both must pass for the request to proceed.
     *
     * @return the primary key (caller should also check secondary for forgot-password).
     */
    private String buildKey(String type, String clientIp, HttpServletRequest request) {
        if ("login".equals(type)) {
            String email = extractEmailSafely(request);
            return "login:" + clientIp + ":" + (email != null ? email : "unknown");
        }
        if ("forgot-password".equals(type)) {
            // Primary key is IP-based; the filter will also check email-based key
            return "forgot-pw:ip:" + clientIp;
        }
        if ("register".equals(type)) {
            return "register:" + clientIp;
        }
        return type + ":" + clientIp;
    }

    /**
     * For forgot-password, build the secondary email-based key.
     * Returns null if email cannot be extracted.
     */
    private String buildEmailKey(HttpServletRequest request) {
        String email = extractEmailSafely(request);
        if (email == null) return null;
        return "forgot-pw:email:" + email;
    }

    /**
     * Extract the user's real IP, accounting for the Render reverse proxy.
     * <p>
     * P1 item 7: the old code trusted the FIRST X-Forwarded-For entry
     * blindly — any client can prepend arbitrary entries, so an attacker
     * could rotate a fake IP per request and dodge the limiter entirely.
     * Render appends the real client IP when the request passes through
     * it, so the LAST entry is the one the trusted proxy added (a single
     * entry when the client sent no spoofed header). Entries that are not
     * plausible IPs are ignored. X-Real-IP is only used when there is no
     * X-Forwarded-For at all; otherwise getRemoteAddr (the proxy itself).
     */
    private String extractClientIp(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            String[] parts = forwarded.split(",");
            for (int i = parts.length - 1; i >= 0; i--) {
                String candidate = parts[i].trim();
                if (looksLikeIp(candidate)) {
                    return candidate;
                }
            }
        }
        String realIp = request.getHeader("X-Real-IP");
        if (realIp != null && !realIp.isBlank() && looksLikeIp(realIp.trim())) {
            return realIp.trim();
        }
        return request.getRemoteAddr();
    }

    /** Minimal plausibility check: dotted-quad / IPv6-ish, no spaces or junk. */
    private static boolean looksLikeIp(String value) {
        if (value == null || value.isBlank() || value.length() > 45) return false;
        if (value.contains(" ") || value.contains("\"") || value.contains("'")) return false;
        return value.chars().anyMatch(c -> c == '.' || c == ':');
    }

    /**
     * Extract the email from the cached request body.
     * Only called on the wrapped request, so getBody() is available.
     * Falls back to null (IP-only key) on any error.
     */
    private String extractEmailSafely(HttpServletRequest request) {
        try {
            if (request instanceof CachedBodyHttpServletRequest) {
                String body = ((CachedBodyHttpServletRequest) request).getBody();
                if (body != null && !body.isBlank()) {
                    int idx = body.indexOf("\"email\"");
                    if (idx >= 0) {
                        int colon = body.indexOf(':', idx + 6);
                        int quoteStart = body.indexOf('"', colon + 1);
                        int quoteEnd = body.indexOf('"', quoteStart + 1);
                        if (quoteStart >= 0 && quoteEnd > quoteStart) {
                            return body.substring(quoteStart + 1, quoteEnd).toLowerCase().trim();
                        }
                    }
                }
            }
        } catch (Exception e) {
            logger.debug("[RATE-LIMIT] Could not extract email from body: {}", e.getMessage());
        }
        return null;
    }

    // ── Response helper ────────────────────────────────────────────────

    private void writeRateLimitResponse(HttpServletResponse response, RateLimitPolicy policy, int retryAfterSeconds)
            throws IOException {
        response.setStatus(429);
        response.setContentType("application/json");
        response.setCharacterEncoding("UTF-8");
        String json = String.format(
                "{\"error\":\"Too Many Requests\","
                + "\"message\":\"Rate limit exceeded for %s. Please try again in %d seconds.\","
                + "\"status\":429,"
                + "\"retryAfter\":%d}",
                policy.description, retryAfterSeconds, retryAfterSeconds);
        response.getWriter().write(json);
        response.getWriter().flush();
    }

    // ── Token bucket ──────────────────────────────────────────────────

    private static class BucketResult {
        final boolean allowed;
        final int count;
        final long retryAfterMs;
        final long windowResetEpoch;

        BucketResult(boolean allowed, int count, long retryAfterMs, long windowResetEpoch) {
            this.allowed = allowed;
            this.count = count;
            this.retryAfterMs = retryAfterMs;
            this.windowResetEpoch = windowResetEpoch;
        }
    }

    /**
     * Lightweight token-bucket with a fixed-window approach.
     * Synchronized on the instance for thread safety (one lock per key).
     */
    private static class TokenBucket {
        private final int maxRequests;
        private final long windowMs;
        private long windowStart;
        private int count;

        TokenBucket(int maxRequests, long windowMs) {
            this.maxRequests = maxRequests;
            this.windowMs = windowMs;
            this.windowStart = System.currentTimeMillis();
            this.count = 0;
        }

        synchronized BucketResult tryAcquire() {
            long now = System.currentTimeMillis();

            // Reset window if expired
            if (now - windowStart >= windowMs) {
                windowStart = now;
                count = 0;
            }

            count++;

            if (count > maxRequests) {
                long retryAfterMs = windowStart + windowMs - now;
                long resetEpoch = (windowStart + windowMs) / 1000;
                return new BucketResult(false, count, retryAfterMs, resetEpoch);
            }

            long resetEpoch = (windowStart + windowMs) / 1000;
            return new BucketResult(true, count, 0, resetEpoch);
        }

        /** True when this bucket's window has fully elapsed (safe to evict). */
        synchronized boolean isExpired(long now) {
            return now - windowStart >= windowMs;
        }
    }

    // ── Policy descriptor ──────────────────────────────────────────────

    private static class RateLimitPolicy {
        final String type;
        final String name;
        final int maxRequests;
        final long windowMs;
        final String description;

        RateLimitPolicy(String type, String name, int maxRequests, long windowMs) {
            this.type = type;
            this.name = name;
            this.maxRequests = maxRequests;
            this.windowMs = windowMs;
            this.description = name;
        }
    }
}
