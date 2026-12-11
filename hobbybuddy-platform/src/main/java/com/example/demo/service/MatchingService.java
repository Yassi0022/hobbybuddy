package com.example.demo.service;

import com.example.demo.dto.MatchRequestDTO;
import com.example.demo.dto.MatchResponseDTO;
import com.example.demo.dto.PythonMatchResponseDTO;
import com.example.demo.dto.UserTraitsDTO;
import com.example.demo.model.User;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.web.client.RestTemplateBuilder;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class MatchingService {

    private static final Logger logger = LoggerFactory.getLogger(MatchingService.class);

    /** URL of the Python FastAPI matching engine, e.g. http://localhost:8001 or https://matching-engine.onrender.com */
    private final String fastapiUrl;

    /**
     * Shared secret for the matching engine (P1 item 10). The engine is a
     * public Render web service and its /calculate-match endpoint used to
     * accept unauthenticated calls from anyone. When this is set, the
     * engine requires the same value as its MATCHING_API_KEY env var in
     * the X-Matching-Api-Key header. Unset = no header sent (local dev).
     * The value itself is set in the Render dashboard, never in the repo.
     */
    private final String fastapiApiKey;

    private final LocationService locationService;

    private final RestTemplate restTemplate;

    private static final String[] TRAIT_NAMES = {
            "openness", "conscientiousness", "extraversion", "agreeableness", "neuroticism"
    };

    /** Vibe display names, matching the Python engine (TRAIT_VIBE_NAMES). */
    private static final String[] TRAIT_VIBE_NAMES = {
            "Curiosity", "Steadiness", "Energy", "Empathy", "Calm"
    };

    // ── Canonical scorer (P1 item 10) ────────────────────────────────────────
    //
    // ONE scorer, ported 1:1 from matching-engine/main.py (compute_final_score):
    // weighted Manhattan distance → saturating gap penalties on the
    // high-importance traits → tiny complementarity bonuses → clamp →
    // calibration curve (power 1.15) → 0–100 int. The old Java fallback was
    // unweighted Euclidean, so the same pair scored differently depending
    // on whether the Python engine was reachable (uniform 10-pt gap:
    // Python 92, Java 90). Both calculateMatchesJava and discoverMatches
    // now use this. Scores stay internal-only: they drive ranking, and the
    // UI shows only the qualitative label (never a number).
    //
    // Trait vector layout (same as Python _to_vector and getTraitsArray):
    //   [0] openness, [1] conscientiousness, [2] extraversion,
    //   [3] agreeableness, [4] calm = 100 - neuroticism.

    /** Manhattan weights per trait index (Python MANHATTAN_WEIGHTS). */
    private static final double[] MANHATTAN_WEIGHTS = {0.14, 0.24, 0.16, 0.24, 0.22};

    /** Gap penalties: {trait index, gap threshold, max penalty} (Python GAP_PENALTIES). */
    private static final double[][] GAP_PENALTIES = {
            {3, 35, 0.10},  // Empathy
            {4, 35, 0.12},  // Calm
            {1, 40, 0.08},  // Steadiness
            {0, 45, 0.05},  // Curiosity
            {2, 45, 0.05},  // Energy
    };

    /** Complementarity bonuses: {trait index, gap min, gap max, max bonus} (Python COMPLEMENTARITY_BONUSES). */
    private static final double[][] COMPLEMENTARITY_BONUSES = {
            {2, 8, 18, 0.03},  // Energy
            {0, 6, 16, 0.02},  // Curiosity
    };

    private static final double CALIBRATION_POWER = 1.15;

    /** Canonical 0–100 score for two trait vectors (Python compute_final_score). */
    static int computeCanonicalScore(double[] t1, double[] t2) {
        double weightedAbsDiffSum = 0.0;
        for (int i = 0; i < TRAIT_NAMES.length; i++) {
            weightedAbsDiffSum += MANHATTAN_WEIGHTS[i] * Math.abs(t1[i] - t2[i]) / 100.0;
        }
        double baseSimilarity = 1.0 - weightedAbsDiffSum;

        double totalPenalty = 0.0;
        for (double[] p : GAP_PENALTIES) {
            int idx = (int) p[0];
            totalPenalty += saturatingPenalty(Math.abs(t1[idx] - t2[idx]), p[1], p[2]);
        }

        double totalBonus = 0.0;
        for (double[] b : COMPLEMENTARITY_BONUSES) {
            int idx = (int) b[0];
            totalBonus += complementarityBonus(Math.abs(t1[idx] - t2[idx]), b[1], b[2], b[3]);
        }

        double raw = baseSimilarity - totalPenalty + totalBonus;
        double clamped = Math.max(0.0, Math.min(1.0, raw));
        return (int) Math.round(Math.pow(clamped, CALIBRATION_POWER) * 100);
    }

    private static double saturatingPenalty(double gap, double threshold, double maxPenalty) {
        if (gap <= threshold) return 0.0;
        double excess = gap - threshold;
        if (excess >= 20.0) return maxPenalty;
        double t = excess / 20.0;
        return maxPenalty * (t * t);
    }

    private static double complementarityBonus(double gap, double gapMin, double gapMax, double maxBonus) {
        if (gap < gapMin || gap > gapMax) return 0.0;
        double midpoint = (gapMin + gapMax) / 2.0;
        double halfWidth = (gapMax - gapMin) / 2.0;
        double dist = Math.abs(gap - midpoint) / halfWidth;
        return maxBonus * 0.5 * (1.0 + Math.cos(Math.PI * dist));
    }

    /**
     * THE one label set (Python MATCH_LABEL_THRESHOLDS). Every surface —
     * Matches, find-buddy and Discover — labels a score with this scale,
     * so the same pair can no longer be "Perfect vibe" in one place and
     * "Top match" in another.
     */
    static String scoreToLabel(int score) {
        if (score >= 90) return "Perfect vibe";
        if (score >= 78) return "Top match";
        if (score >= 62) return "Strong fit";
        if (score >= 45) return "Good energy";
        return "Different vibe";
    }

    /** Connect and read timeouts in milliseconds for outbound matching-engine calls. */
    private static final int CONNECT_TIMEOUT_MS = 3000;
    private static final int READ_TIMEOUT_MS = 5000;

    public MatchingService(RestTemplateBuilder restTemplateBuilder,
                           @Value("${fastapi.url}") String fastapiUrl,
                           @Value("${fastapi.api.key:}") String fastapiApiKey,
                           LocationService locationService) {
        this.fastapiUrl = fastapiUrl;
        this.fastapiApiKey = fastapiApiKey;
        this.locationService = locationService;
        this.restTemplate = restTemplateBuilder
                .requestFactory(() -> {
                    SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
                    factory.setConnectTimeout(CONNECT_TIMEOUT_MS);
                    factory.setReadTimeout(READ_TIMEOUT_MS);
                    return factory;
                })
                .build();
    }

    // ── Public API ────────────────────────────────────────────────────────────

    /**
     * Find the best matches for {@code currentUser} among {@code allUsers}.
     * <p>
     * Delegates to the Python FastAPI matching engine when available.
     * Falls back to the pure-Java canonical implementation if the engine is unreachable.
     *
     * @return top 5 matches, sorted by compatibility percentage descending
     */
    public List<MatchResponseDTO> calculateMatches(User currentUser, List<User> allUsers) {
        if (currentUser.getOpenness() == null) return new ArrayList<>();

        List<User> validCandidates = allUsers.stream()
                .filter(u -> !u.getId().equals(currentUser.getId()))
                .filter(u -> u.getOpenness() != null)
                .collect(Collectors.toList());

        if (validCandidates.isEmpty()) return new ArrayList<>();

        try {
            List<MatchResponseDTO> pythonMatches = callPythonEngine(currentUser, validCandidates);
            if (!pythonMatches.isEmpty()) {
                return pythonMatches;
            }
        } catch (Exception e) {
            logger.warn("[Matching] Python engine unavailable ({}), using Java fallback", e.getMessage());
        }

        return calculateMatchesJava(currentUser, validCandidates);
    }

    // ── Python FastAPI integration ────────────────────────────────────────────

    /**
     * POST the target user and candidates to the FastAPI /calculate-match endpoint
     * and map the Python response into our internal {@link MatchResponseDTO}.
     * <p>
     * Contract (FastAPI → Spring Boot):
     * <pre>
     *   { "best_match_id": int,
     *     "compatibility_score": int,
     *     "match_label": str,
     *     "shared_strengths": [str],
     *     "complementary_traits": [str],
     *     "trait_breakdowns": [{trait, userScore, matchScore, matchQuality}] }
     * </pre>
     */
    List<MatchResponseDTO> callPythonEngine(User currentUser, List<User> validCandidates) {
        MatchRequestDTO requestDTO = new MatchRequestDTO();
        requestDTO.setTargetUser(convertToTraitsDTO(currentUser));
        requestDTO.setPotentialMatches(
                validCandidates.stream().map(this::convertToTraitsDTO).collect(Collectors.toList())
        );

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        if (fastapiApiKey != null && !fastapiApiKey.isBlank()) {
            headers.set("X-Matching-Api-Key", fastapiApiKey);
        }
        HttpEntity<MatchRequestDTO> entity = new HttpEntity<>(requestDTO, headers);

        ResponseEntity<PythonMatchResponseDTO[]> response = restTemplate.postForEntity(
                fastapiUrl + "/calculate-match",
                entity,
                PythonMatchResponseDTO[].class
        );

        PythonMatchResponseDTO[] body = response.getBody();
        if (body == null || body.length == 0) return new ArrayList<>();

        Map<Long, User> userMap = validCandidates.stream()
                .collect(Collectors.toMap(User::getId, Function.identity()));

        List<MatchResponseDTO> matches = new ArrayList<>();
        for (PythonMatchResponseDTO py : body) {
            User matchUser = userMap.get(py.getBestMatchId());
            if (matchUser == null) continue;

            MatchResponseDTO dto = new MatchResponseDTO(
                    matchUser.getName() != null ? matchUser.getName() : "Buddy",
                    matchUser.getArchetype() != null ? matchUser.getArchetype() : "Explorer",
                    matchUser.getHobbies() != null ? matchUser.getHobbies() : "General",
                    py.getCompatibilityScore()
            );
            dto.setId(matchUser.getId());
            // Label is derived from the score with the one canonical scale,
            // not trusted from the engine's string (same thresholds today,
            // but the scale must stay single-sourced here).
            dto.setMatchLabel(scoreToLabel(py.getCompatibilityScore()));
            dto.setSharedStrengths(py.getSharedStrengths());
            dto.setComplementaryTraits(py.getComplementaryTraits());
            dto.setTraitBreakdowns(py.getTraitBreakdowns());
            matches.add(dto);
        }

        matches.sort((a, b) -> Integer.compare(b.getCompatibilityPercentage(), a.getCompatibilityPercentage()));
        return matches.subList(0, Math.min(5, matches.size()));
    }

    // ── Java fallback: canonical scorer (Python formula ported) ─────────────

    /**
     * Pure-Java fallback when the Python engine is unreachable.
     * Uses the canonical weighted-Manhattan scorer (see computeCanonicalScore),
     * NOT the old unweighted Euclidean distance — the fallback must score a
     * pair identically to the engine.
     */
    private List<MatchResponseDTO> calculateMatchesJava(User currentUser, List<User> candidates) {
        double[] currentTraits = getTraitsArray(currentUser);

        List<Map.Entry<User, Integer>> scored = candidates.stream()
                .map(c -> Map.entry(c, computeCanonicalScore(currentTraits, getTraitsArray(c))))
                .sorted((a, b) -> Integer.compare(b.getValue(), a.getValue()))
                .collect(Collectors.toList());

        int limit = Math.min(5, scored.size());
        List<MatchResponseDTO> matches = new ArrayList<>();
        for (int i = 0; i < limit; i++) {
            User u = scored.get(i).getKey();
            int pct = scored.get(i).getValue();
            double[] candidateTraits = getTraitsArray(u);

            MatchResponseDTO dto = new MatchResponseDTO(
                    u.getName() != null ? u.getName() : "Buddy",
                    u.getArchetype() != null ? u.getArchetype() : "Explorer",
                    u.getHobbies() != null ? u.getHobbies() : "General",
                    pct
            );
            dto.setId(u.getId());
            dto.setMatchLabel(scoreToLabel(pct));
            dto.setSharedStrengths(computeSharedStrengths(currentTraits, candidateTraits));
            dto.setComplementaryTraits(computeComplementaryTraits(currentTraits, candidateTraits));
            dto.setTraitBreakdowns(computeTraitBreakdowns(currentTraits, candidateTraits));
            matches.add(dto);
        }
        return matches;
    }

    // ── Trait helpers ─────────────────────────────────────────────────────────

    private double[] getTraitsArray(User user) {
        return new double[]{
                nz(user.getOpenness()),
                nz(user.getConscientiousness()),
                nz(user.getExtraversion()),
                nz(user.getAgreeableness()),
                100.0 - nz(user.getNeuroticism())   // invert to "calm"
        };
    }

    private double nz(Double v) { return v != null ? v : 0.0; }

    // ── Shared strengths / complements / breakdowns (Java fallback) ──────────

    private List<String> computeSharedStrengths(double[] a, double[] b) {
        List<String> out = new ArrayList<>();
        for (int i = 0; i < TRAIT_NAMES.length; i++) {
            if (a[i] >= 60 && b[i] >= 60) out.add(TRAIT_VIBE_NAMES[i]);
        }
        if (out.size() >= 4) out.add("Exceptional alignment");
        else if (out.size() >= 2) out.add("Strong overlap");
        return out;
    }

    private List<String> computeComplementaryTraits(double[] a, double[] b) {
        List<String> out = new ArrayList<>();
        for (int i = 0; i < TRAIT_NAMES.length; i++) {
            if (a[i] >= 65 && b[i] >= 30 && b[i] < 65) out.add(TRAIT_VIBE_NAMES[i] + " balance");
            else if (b[i] >= 65 && a[i] >= 30 && a[i] < 65) out.add(TRAIT_VIBE_NAMES[i] + " complement");
        }
        return out;
    }

    private List<Map<String, Object>> computeTraitBreakdowns(double[] a, double[] b) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (int i = 0; i < TRAIT_NAMES.length; i++) {
            Map<String, Object> e = new LinkedHashMap<>();
            e.put("trait", TRAIT_VIBE_NAMES[i]);
            e.put("userScore", (int) Math.round(a[i]));
            e.put("matchScore", (int) Math.round(b[i]));
            int diff = (int) Math.abs(a[i] - b[i]);
            e.put("matchQuality", diff <= 10 ? "Very High" : diff <= 25 ? "High" : diff <= 45 ? "Moderate" : "Low");
            out.add(e);
        }
        return out;
    }

    // ── Discover: personality + city boost + hobby overlap ─────────────────────

    /**
     * Enhanced matching for the Discover page.
     * <p>
     * Scoring: canonical personality score (same formula as the Python
     * engine and the Matches fallback) + city boost (+10) + hobby overlap
     * (+5 each, max +15), capped at 100. Label uses the one canonical
     * scale (scoreToLabel) — the old Discover-only label set
     * ("Top match" ≥85, "Strong fit" ≥70, ...) is gone.
     *
     * @return sorted list limited to {@code limit} entries, ready for JSON serialisation.
     */
    public List<Map<String, Object>> discoverMatches(User currentUser, List<User> candidates,
                                                     String city, int limit) {
        if (currentUser.getOpenness() == null || candidates == null || candidates.isEmpty()) {
            return new ArrayList<>();
        }

        double[] currentTraits = getTraitsArray(currentUser);
        // City boost: compare NORMALIZED cities. Profiles store the city as
        // typed ("Roma") while the resolved city is normalized ("Rome") — a
        // raw comparison never matched, so the +10 boost never applied.
        // Prefer the resolved city passed in (it already reflects an explicit
        // ?city= override); fall back to the profile city.
        String boostCity = city != null
                ? locationService.normalizeCity(city)
                : locationService.normalizeCity(currentUser.getCity());
        List<String> currentUserHobbies = parseHobbies(currentUser.getHobbies());

        List<Map<String, Object>> results = new ArrayList<>();

        for (User candidate : candidates) {
            if (candidate.getId().equals(currentUser.getId())) continue;
            if (candidate.getOpenness() == null) continue;

            double[] candidateTraits = getTraitsArray(candidate);
            double baseScore = computeCanonicalScore(currentTraits, candidateTraits);

            double cityBoost = 0;
            if (boostCity != null && boostCity.equals(locationService.normalizeCity(candidate.getCity()))) {
                cityBoost = 10;
            }

            long hobbyOverlap = currentUserHobbies.stream()
                    .filter(h -> parseHobbies(candidate.getHobbies()).stream()
                            .anyMatch(ch -> ch.equalsIgnoreCase(h)))
                    .count();
            double hobbyBonus = Math.min(hobbyOverlap * 5, 15);

            int score = (int) Math.round(Math.max(0, Math.min(100, baseScore + cityBoost + hobbyBonus)));

            Map<String, Object> entry = new LinkedHashMap<>();
            entry.put("id", candidate.getId());
            entry.put("name", n(candidate.getName(), "Buddy"));
            entry.put("archetype", n(candidate.getArchetype(), "Explorer"));
            entry.put("archetypeEmoji", getArchetypeEmoji(candidate.getArchetype()));
            entry.put("hobbies", n(candidate.getHobbies(), ""));
            entry.put("city", candidate.getCity());
            entry.put("age", candidate.getAge());
            entry.put("personalityTagline", candidate.getPersonalityTagline());
            entry.put("photosJson", n(candidate.getPhotosJson(), "[]"));
            entry.put("matchLabel", scoreToLabel(score));
            entry.put("matchScore", score);
            entry.put("sharedStrengths", computeSharedStrengths(currentTraits, candidateTraits));
            entry.put("complementaryTraits", computeComplementaryTraits(currentTraits, candidateTraits));
            entry.put("hobbyOverlapCount", (int) hobbyOverlap);
            entry.put("sameCity", cityBoost > 0);
            entry.put("distanceKm", null);
            results.add(entry);
        }

        results.sort((a, b) -> {
            int cmp = Integer.compare((int) b.get("matchScore"), (int) a.get("matchScore"));
            if (cmp != 0) return cmp;
            cmp = Integer.compare((int) b.get("hobbyOverlapCount"), (int) a.get("hobbyOverlapCount"));
            return cmp != 0 ? cmp : String.valueOf(a.get("name")).compareTo(String.valueOf(b.get("name")));
        });

        return results.stream().limit(Math.min(limit, results.size())).collect(Collectors.toList());
    }

    // ── Misc helpers ──────────────────────────────────────────────────────────

    private List<String> parseHobbies(String s) {
        if (s == null || s.isBlank()) return new ArrayList<>();
        return Arrays.stream(s.split(","))
                .map(String::trim)
                .filter(p -> !p.isEmpty())
                .collect(Collectors.toList());
    }

    private String n(String value, String fallback) {
        return value != null ? value : fallback;
    }

    public String getArchetypeEmoji(String archetype) {
        if (archetype == null) return "🧭";
        return switch (archetype) {
            case "The Visionary" -> "🔮";
            case "The Champion"  -> "🏆";
            case "The Guardian"  -> "🛡️";
            case "The Diplomat"  -> "🕊️";
            case "The Analyst"   -> "🔬";
            case "The Explorer"  -> "🧭";
            case "The Anchor"    -> "⚓";
            case "The Catalyst"  -> "⚡";
            default              -> "🧭";
        };
    }

    private UserTraitsDTO convertToTraitsDTO(User user) {
        UserTraitsDTO dto = new UserTraitsDTO();
        dto.setId(user.getId());
        dto.setOpenness(user.getOpenness());
        dto.setConscientiousness(user.getConscientiousness());
        dto.setExtraversion(user.getExtraversion());
        dto.setAgreeableness(user.getAgreeableness());
        dto.setNeuroticism(user.getNeuroticism());
        return dto;
    }
}
