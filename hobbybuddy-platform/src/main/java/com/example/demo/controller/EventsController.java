package com.example.demo.controller;

import com.example.demo.dto.*;
import com.example.demo.model.Event;
import com.example.demo.model.User;
import com.example.demo.repository.EventRepository;
import com.example.demo.repository.UserRepository;
import com.example.demo.service.ExternalEventsProvider;
import com.example.demo.service.BlockService;
import com.example.demo.service.LocationService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.*;

/**
 * Events — dedicated event browsing and creation surface.
 *
 * GET    /api/events          → paginated event listing (internal + external)
 * POST   /api/events          → create a new event
 * POST   /api/events/{id}/join → join an event
 * DELETE /api/events/{id}/join → leave an event (own participation only)
 * DELETE /api/events/{id}     → delete an event (creator only)
 *
 * Query params for listing:
 *   city   — filter by city (optional)
 *   hobby  — filter by hobby category (optional)
 *   source — "internal" | "external" | "all" (default: all)
 *   when   — "upcoming" (default) | "past". The main list never mixes in
 *            finished events; past events live in their own section.
 *   kind   — "activity" (do together) | "culture" (watch/visit) | absent
 *            = mixed 80/20 feed, activities first, culture capped.
 *   page   — page number (default: 0)
 *   size   — page size (default: 12, max: 50)
 */
@RestController
@RequestMapping("/api/events")
public class EventsController {

    private static final Logger logger = LoggerFactory.getLogger(EventsController.class);
    private static final int DEFAULT_PAGE_SIZE = 12;
    private static final int MAX_PAGE_SIZE = 50;

    @Autowired
    private EventRepository eventRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private LocationService locationService;

    // All external providers (Ticketmaster, JamBase): each is inert until
    // its server-side key exists, so an unconfigured one is skipped.
    @Autowired
    private List<ExternalEventsProvider> externalEventsProviders;

    @Autowired
    private BlockService blockService;

    @Autowired
    private com.example.demo.repository.EventFeedbackRepository eventFeedbackRepository;

    // ── List events ──────────────────────────────────────────────────

    @GetMapping
    public ResponseEntity<EventsResponseDTO> listEvents(
            @RequestParam(required = false) String city,
            @RequestParam(required = false) String hobby,
            @RequestParam(defaultValue = "all") String source,
            @RequestParam(defaultValue = "upcoming") String when,
            @RequestParam(required = false) String kind,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "12") int size,
            Authentication authentication) {

        EventsResponseDTO response = new EventsResponseDTO();

        // Resolve city: explicit param → user profile
        String profileCity = null;
        User currentUser = null;
        Long currentUserId = null;
        if (authentication != null && authentication.isAuthenticated()
                && !"anonymousUser".equals(authentication.getPrincipal())) {
            currentUser = userRepository.findByEmail(authentication.getName()).orElse(null);
            if (currentUser != null) {
                profileCity = currentUser.getCity();
                currentUserId = currentUser.getId();
            }
        }

        String resolvedCity = locationService.resolveCity(city, profileCity);
        boolean hasCoordinates = false;

        LocationDTO locationDTO = new LocationDTO(resolvedCity, city != null ? "manual" : "profile", hasCoordinates);
        response.setLocation(locationDTO);

        // Pagination
        int effectiveSize = Math.min(Math.max(size, 1), MAX_PAGE_SIZE);
        int effectivePage = Math.max(page, 0);
        Pageable pageable = PageRequest.of(effectivePage, effectiveSize);

        boolean past = "past".equalsIgnoreCase(when);
        String kindFilter = "activity".equalsIgnoreCase(kind) ? "activity"
                : "culture".equalsIgnoreCase(kind) ? "culture"
                : "nightlife".equalsIgnoreCase(kind) ? "nightlife" : null;
        if (!past) rollWeeklyProposals();
        java.time.LocalDateTime now = java.time.LocalDateTime.now();
        List<EventDTO> allEvents = new ArrayList<>();
        List<EventDTO> externalDtos = new ArrayList<>();

        // External providers run FIRST: JamBase syncs rows into the events
        // table (throttled, capped), so a fresh sync is already visible in
        // the internal listing below. Ticketmaster returns detached cards,
        // appended after. Upcoming only: a stale external row must never
        // leak into either section.
        if (!past && !"activity".equals(kindFilter)
                && ("all".equals(source) || "external".equals(source)) && resolvedCity != null) {
            for (ExternalEventsProvider provider : externalEventsProviders) {
                if (!provider.isConfigured()) continue;
                try {
                    List<Map<String, Object>> external = provider.searchEvents(resolvedCity, hobby, effectiveSize);
                    for (Map<String, Object> ext : external) {
                        EventDTO dto = EventDTO.fromExternal(ext);
                        if (isUpcoming(dto.getDate(), now)) externalDtos.add(dto);
                    }
                } catch (Exception e) {
                    logger.warn("[Events] External provider failed: {}", e.getMessage());
                }
            }
        }

        // Internal events
        if ("all".equals(source) || "internal".equals(source)) {
            try {
                String hobbyFilter = hobby != null && !hobby.isBlank() ? hobby : null;
                Page<Event> internalPage = eventRepository.findPageByFiltersAndWindow(
                        resolvedCity, hobbyFilter, kindFilter, past, now, pageable);
                long totalInternal = eventRepository.countByFiltersAndWindow(
                        resolvedCity, hobbyFilter, kindFilter, past, now);

                for (Event event : internalPage.getContent()) {
                    allEvents.add(EventDTO.fromInternal(event, currentUserId));
                }

                response.setPagination(Map.of(
                        "page", effectivePage,
                        "size", effectiveSize,
                        "totalElements", totalInternal,
                        "totalPages", (int) Math.ceil((double) totalInternal / effectiveSize)
                ));
            } catch (Exception e) {
                logger.warn("[Events] Failed to fetch internal events: {}", e.getMessage());
                response.setPagination(Map.of(
                        "page", 0, "size", effectiveSize, "totalElements", 0, "totalPages", 0
                ));
            }
        }

        allEvents.addAll(externalDtos);
        // 80/10/10 rule on the mixed feed: activities dominate; serate
        // and culture each get at most one card per eight activities
        // (min 1 each when activities are present). Trimmed cards stay
        // reachable via kind=nightlife / kind=culture.
        if (!past && kindFilter == null) {
            long activities = allEvents.stream()
                    .filter(e -> "activity".equals(e.getKind())).count();
            if (activities > 0) {
                long eachAllowed = Math.max(1, activities / 8);
                java.util.Map<String, Long> seen = new java.util.HashMap<>();
                allEvents.removeIf(e -> {
                    if ("activity".equals(e.getKind())) return false;
                    long n = seen.merge(e.getKind(), 1L, Long::sum);
                    return n > eachAllowed;
                });
            }
        }

        // Blocked people never appear as faces to the viewer.
        if (currentUserId != null) {
            java.util.Set<Long> hidden = blockService.hiddenUserIds(currentUserId);
            if (!hidden.isEmpty()) {
                for (EventDTO dto : allEvents) {
                    dto.getParticipants().removeIf(face -> hidden.contains(face.get("id")));
                }
            }
        }

        response.setEvents(allEvents);
        java.util.HashMap<String, Object> filters = new java.util.HashMap<>();
        filters.put("city", resolvedCity != null ? resolvedCity : "");
        filters.put("hobby", hobby != null ? hobby : "");
        filters.put("source", source);
        filters.put("when", past ? "past" : "upcoming");
        filters.put("kind", kindFilter != null ? kindFilter : "all");
        response.setFilters(filters);

        // Fallback
        if (allEvents.isEmpty()) {
            if (resolvedCity == null) {
                response.setFallback(FallbackDTO.noLocation());
            } else {
                response.setFallback(FallbackDTO.noEvents(resolvedCity));
            }
        }

        logger.info("[Events] city={} | hobby={} | source={} | results={}",
                resolvedCity, hobby, source, allEvents.size());

        return ResponseEntity.ok(response);
    }

    /**
     * Weekly "cerca compagni" proposals roll to their next weekly slot
     * once passed, clearing last week's joiners: a new occurrence, not a
     * stale card. No organizer is invented; joining means "ci sono".
     */
    private void rollWeeklyProposals() {
        try {
            java.time.LocalDateTime now = java.time.LocalDateTime.now();
            for (Event proposal : eventRepository
                    .findByExternalIdStartingWithAndArchivedFalseAndDateBefore("proposal:", now)) {
                java.time.LocalDateTime next = proposal.getDate();
                while (next.isBefore(now)) next = next.plusWeeks(1);
                proposal.setDate(next);
                if (proposal.getParticipants() != null) proposal.getParticipants().clear();
                eventRepository.save(proposal);
            }
        } catch (Exception e) {
            logger.warn("[Events] Proposal roll failed: {}", e.getMessage());
        }
    }

    private static boolean isUpcoming(String isoDate, java.time.LocalDateTime now) {
        if (isoDate == null || isoDate.isBlank()) return false;
        try {
            return !java.time.LocalDateTime.parse(isoDate).isBefore(now);
        } catch (Exception e) {
            try {
                return !java.time.OffsetDateTime.parse(isoDate).toLocalDateTime().isBefore(now);
            } catch (Exception ignored) {
                return false;
            }
        }
    }

    // ── Public event detail (shareable link, no account to look) ────
    // Privacy-safe: first names of consenting participants only, no email,
    // no counters, no score. RSVP (join) still requires a verified account.

    @GetMapping("/{id}")
    public ResponseEntity<?> getEvent(@PathVariable Long id, Authentication authentication) {
        Event event = eventRepository.findById(id).orElse(null);
        if (event == null || event.isArchived()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("error", "Event not found"));
        }
        Long currentUserId = null;
        if (authentication != null && authentication.isAuthenticated()
                && !"anonymousUser".equals(authentication.getPrincipal())) {
            currentUserId = userRepository.findByEmail(authentication.getName())
                    .map(User::getId).orElse(null);
        }
        EventDTO dto = EventDTO.fromInternal(event, currentUserId);
        if (currentUserId != null) {
            java.util.Set<Long> hidden = blockService.hiddenUserIds(currentUserId);
            dto.getParticipants().removeIf(face -> hidden.contains(face.get("id")));
        }
        return ResponseEntity.ok(dto);
    }

    // ── Create event ─────────────────────────────────────────────────

    @PostMapping
    public ResponseEntity<?> createEvent(@RequestBody Map<String, Object> payload, Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Authentication required"));
        }

        String title = (String) payload.get("title");
        String location = (String) payload.get("location");
        if (title == null || title.isBlank() || location == null || location.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Title and location are required"));
        }

        try {
            User creator = userRepository.findByEmail(authentication.getName())
                    .orElseThrow(() -> new RuntimeException("User not found"));

            Event event = new Event();
            event.setTitle(title);
            event.setDescription((String) payload.getOrDefault("description", ""));
            event.setLocation(location);
            // City is stored separately from the venue (location): the city
            // is what all listings filter on, so it must be the normalized
            // city, not the venue text. Prefer the city sent by the form,
            // fall back to the creator's profile city.
            String city = locationService.normalizeCity((String) payload.get("city"));
            if (city == null) {
                city = locationService.normalizeCity(creator.getCity());
            }
            if (city == null) {
                return ResponseEntity.badRequest().body(Map.of("error", "City is required — set your city in your profile or in the event form"));
            }
            event.setCity(city);
            event.setHobbyCategory((String) payload.getOrDefault("hobbyCategory", "Social"));
            String requestedKind = String.valueOf(payload.get("kind"));
            event.setKind("culture".equalsIgnoreCase(requestedKind) ? "culture"
                    : "nightlife".equalsIgnoreCase(requestedKind) ? "nightlife" : "activity");
            event.setMeetingPoint((String) payload.get("meetingPoint"));
            event.setPriceLabel((String) payload.get("priceLabel"));
            event.setLevelLabel((String) payload.get("levelLabel"));
            event.setDurationLabel((String) payload.get("durationLabel"));
            event.setBringLabel((String) payload.get("bringLabel"));
            event.setRecurringLabel((String) payload.get("recurringLabel"));
            event.setMaxParticipants(payload.get("maxParticipants") != null ?
                    ((Number) payload.get("maxParticipants")).intValue() : 20);
            event.setCreatedBy(creator);

            // Parse date if provided
            String dateStr = (String) payload.get("date");
            if (dateStr != null && !dateStr.isBlank()) {
                event.setDate(java.time.LocalDateTime.parse(dateStr));
            } else {
                event.setDate(java.time.LocalDateTime.now().plusDays(7)); // default: 1 week from now
            }

            event.setParticipants(new ArrayList<>());
            event.getParticipants().add(creator); // creator auto-joins
            // Creating shows the same visibility notice as joining.
            if (!creator.isEventVisibilityConsent()) {
                creator.setEventVisibilityConsent(true);
                userRepository.save(creator);
            }

            eventRepository.save(event);
            logger.info("[Events] Created event '{}' in {} by user {}", title, location, creator.getId());

            return ResponseEntity.status(HttpStatus.CREATED).body(
                    Map.of("message", "Event created", "id", event.getId()));
        } catch (Exception e) {
            logger.error("[Events] Failed to create event: {}", e.getMessage());
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Failed to create event"));
        }
    }

    // ── Join event ───────────────────────────────────────────────────

    @PostMapping("/{id}/join")
    public ResponseEntity<?> joinEvent(@PathVariable Long id, Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Authentication required"));
        }

        try {
            Event event = eventRepository.findById(id)
                    .orElseThrow(() -> new RuntimeException("Event not found"));
            User user = userRepository.findByEmail(authentication.getName())
                    .orElseThrow(() -> new RuntimeException("User not found"));

            // RSVP requires a verified account: looking is public, joining
            // a real-life group is not anonymous.
            if (!user.isEmailVerified()) {
                return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of(
                        "error", "Verifica la tua email per partecipare a un evento",
                        "code", "email_not_verified"));
            }

            if (event.getParticipants() == null) {
                event.setParticipants(new ArrayList<>());
            }

            if (event.getDate() != null && event.getDate().isBefore(java.time.LocalDateTime.now())) {
                return ResponseEntity.badRequest().body(Map.of("error", "This event has already happened"));
            }

            boolean alreadyJoined = event.getParticipants().stream()
                    .anyMatch(p -> p.getId().equals(user.getId()));

            if (alreadyJoined) {
                return ResponseEntity.ok(Map.of("message", "Already joined", "joined", true));
            }

            if (event.getMaxParticipants() != null
                    && event.getParticipants().size() >= event.getMaxParticipants()) {
                return ResponseEntity.badRequest().body(Map.of("error", "Event is full"));
            }

            event.getParticipants().add(user);
            eventRepository.save(event);
            // The join UI tells the user their first name will be visible
            // among the attendees: that tap is the consent.
            if (!user.isEventVisibilityConsent()) {
                user.setEventVisibilityConsent(true);
                userRepository.save(user);
            }

            logger.info("[Events] User {} joined event {}", user.getId(), id);
            return ResponseEntity.ok(Map.of("message", "Joined event", "joined", true));
        } catch (RuntimeException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            logger.error("[Events] Failed to join event {}: {}", id, e.getMessage());
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Failed to join event"));
        }
    }

    // ── Leave event (own participation only) ─────────────────────────

    @DeleteMapping("/{id}/join")
    public ResponseEntity<?> leaveEvent(@PathVariable Long id, Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()
                || "anonymousUser".equals(authentication.getPrincipal())) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Authentication required"));
        }

        Event event = eventRepository.findById(id).orElse(null);
        if (event == null) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "Event not found"));
        }
        User user = userRepository.findByEmail(authentication.getName()).orElse(null);
        if (user == null) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "User not found"));
        }

        boolean removed = event.getParticipants() != null
                && event.getParticipants().removeIf(p -> p.getId().equals(user.getId()));
        if (!removed) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of("error", "You have not joined this event", "joined", false));
        }

        eventRepository.save(event);
        logger.info("[Events] User {} left event {}", user.getId(), id);
        return ResponseEntity.ok(Map.of("message", "Left event", "joined", false));
    }

    // ── Delete event (creator only) ──────────────────────────────────

    // There was no way to remove an event at all — not even for its
    // creator — so duplicate test events could only be cleaned up by
    // hand. Only the creator may delete; participants are cleared first
    // so the join-table rows go with the event.
    @DeleteMapping("/{id}")
    public ResponseEntity<?> deleteEvent(@PathVariable Long id, Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Authentication required"));
        }

        try {
            Event event = eventRepository.findById(id)
                    .orElseThrow(() -> new RuntimeException("Event not found"));
            User user = userRepository.findByEmail(authentication.getName())
                    .orElseThrow(() -> new RuntimeException("User not found"));

            if (event.getCreatedBy() == null || !event.getCreatedBy().getId().equals(user.getId())) {
                return ResponseEntity.status(HttpStatus.FORBIDDEN)
                        .body(Map.of("error", "Only the event creator can delete it"));
            }

            event.getParticipants().clear();
            eventRepository.delete(event);

            logger.info("[Events] User {} deleted event {}", user.getId(), id);
            return ResponseEntity.ok(Map.of("message", "Event deleted"));
        } catch (RuntimeException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            logger.error("[Events] Failed to delete event {}: {}", id, e.getMessage());
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Failed to delete event"));
        }
    }

    /**
     * Batch3 series: next similar events (same hobby + city) and, when the
     * same consenting people are going, their first names — qualitative
     * "con le stesse persone", never counters.
     */
    @GetMapping("/{id}/series")
    public ResponseEntity<?> series(@PathVariable Long id) {
        Event base = eventRepository.findById(id).orElse(null);
        if (base == null) return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "Event not found"));
        java.time.LocalDateTime now = java.time.LocalDateTime.now(java.time.ZoneId.of("Europe/Rome"));
        java.util.Set<Long> basePeople = new java.util.HashSet<>();
        base.getParticipants().forEach(p -> basePeople.add(p.getId()));
        List<Map<String, Object>> out = new ArrayList<>();
        for (Event e : eventRepository.findByDateBetweenOrderByDateAsc(now, now.plusDays(60))) {
            if (e.getId().equals(base.getId())) continue;
            if (!java.util.Objects.equals(e.getHobbyCategory(), base.getHobbyCategory())) continue;
            if (base.getCity() != null && !base.getCity().equalsIgnoreCase(String.valueOf(e.getCity()))) continue;
            List<String> samePeople = e.getParticipants().stream()
                    .filter(p -> basePeople.contains(p.getId()) && p.isEventVisibilityConsent()
                            && p.getName() != null)
                    .map(p -> p.getName().trim().split("\\s+")[0]).distinct().limit(4).toList();
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", e.getId()); m.put("title", e.getTitle());
            m.put("date", String.valueOf(e.getDate())); m.put("location", e.getLocation());
            m.put("hobbyCategory", e.getHobbyCategory()); m.put("samePeople", samePeople);
            out.add(m);
            if (out.size() >= 3) break;
        }
        return ResponseEntity.ok(Map.of("series", out));
    }

    /** Batch3 one-tap post-event feedback (participants, after the event). */
    @PostMapping("/{id}/feedback")
    public ResponseEntity<?> feedback(@PathVariable Long id,
                                       @RequestBody Map<String, Object> body,
                                       Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Authentication required"));
        }
        Event event = eventRepository.findById(id).orElse(null);
        if (event == null) return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "Event not found"));
        User user = userRepository.findByEmail(authentication.getName()).orElse(null);
        if (user == null) return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        boolean attended = event.getParticipants().stream().anyMatch(p -> p.getId().equals(user.getId()))
                || (event.getCreatedBy() != null && event.getCreatedBy().getId().equals(user.getId()));
        if (!attended) return ResponseEntity.status(HttpStatus.FORBIDDEN)
                .body(Map.of("error", "Solo chi ha partecipato può dare un feedback"));
        if (event.getDate().isAfter(java.time.LocalDateTime.now(java.time.ZoneId.of("Europe/Rome")))) {
            return ResponseEntity.badRequest().body(Map.of("error", "L'evento non è ancora avvenuto"));
        }
        String rating = body != null && body.get("rating") != null ? String.valueOf(body.get("rating")) : "";
        if (!java.util.Set.of("great", "ok", "not_for_me").contains(rating)) {
            return ResponseEntity.badRequest().body(Map.of("error", "rating non valido"));
        }
        var existing = eventFeedbackRepository.findByEventIdAndUserId(id, user.getId());
        if (existing.isPresent()) {
            existing.get().setRating(rating);
            eventFeedbackRepository.save(existing.get());
        } else {
            eventFeedbackRepository.save(new com.example.demo.model.EventFeedback(id, user.getId(), rating));
        }
        return ResponseEntity.ok(Map.of("saved", true, "rating", rating));
    }
}
