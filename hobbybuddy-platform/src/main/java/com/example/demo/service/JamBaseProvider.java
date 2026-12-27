package com.example.demo.service;

import com.example.demo.model.Event;
import com.example.demo.model.ExternalApiUsage;
import com.example.demo.repository.EventRepository;
import com.example.demo.repository.ExternalApiUsageRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.web.client.RestTemplateBuilder;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.ResponseEntity;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.util.UriComponentsBuilder;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * JamBase Concert Data API v3 adapter — ready but INERT until the owner
 * creates a JamBase developer account and pastes the key into Render as
 * JAMBASE_API_KEY (server-side only, never in the frontend or the repo).
 * No key is invented or embedded here; without one {@link #isConfigured()}
 * is false and nothing is called.
 *
 * Design (free tier is 1,000 calls/month, then paid overage):
 * - Hard internal cap of 800 calls/month, persisted in external_api_usage
 *   so Render restarts cannot reset it. At the cap, sync stops silently.
 * - Server-side sync at most twice a day per city (in-memory timestamp);
 *   results are upserted into the events table, so synced concerts get a
 *   public detail page and in-app RSVP like seed events. searchEvents
 *   therefore returns an empty list: the rows appear via the internal
 *   listing, not as detached external cards.
 * - Attribution ("Dati evento forniti da JamBase" + link to the JamBase
 *   event page) is stored on every synced row and shown in the UI.
 *
 * API: https://api.data.jambase.com/v3/events — Bearer auth + User-Agent,
 * geoCityName / geoCountryIso2 filters (docs: data.jambase.com).
 */
@Service
public class JamBaseProvider implements ExternalEventsProvider {

    private static final Logger logger = LoggerFactory.getLogger(JamBaseProvider.class);
    static final String BASE_URL = "https://api.data.jambase.com/v3/events";
    static final String PROVIDER = "jambase";
    static final String ATTRIBUTION = "Dati evento forniti da JamBase";
    private static final Duration SYNC_INTERVAL = Duration.ofHours(12);
    private static final Set<String> ITALIAN_CITIES = Set.of(
            "Palermo", "Catania", "Rome", "Milan", "Naples", "Turin",
            "Florence", "Venice", "Bologna", "Padua", "Genoa");

    @Value("${jambase.api.key:}")
    private String apiKey;

    @Value("${jambase.monthly-cap:800}")
    private int monthlyCap;

    private final RestTemplate restTemplate;
    private final EventRepository eventRepository;
    private final ExternalApiUsageRepository usageRepository;
    private final ConcurrentHashMap<String, Instant> lastSyncByCity = new ConcurrentHashMap<>();

    public JamBaseProvider(RestTemplateBuilder restTemplateBuilder,
                           EventRepository eventRepository,
                           ExternalApiUsageRepository usageRepository) {
        this.restTemplate = restTemplateBuilder
                .requestFactory(() -> {
                    SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
                    factory.setConnectTimeout(Duration.ofSeconds(3));
                    factory.setReadTimeout(Duration.ofSeconds(8));
                    return factory;
                })
                .build();
        this.eventRepository = eventRepository;
        this.usageRepository = usageRepository;
    }

    @Override
    public boolean isConfigured() {
        return apiKey != null && !apiKey.isBlank();
    }

    /**
     * Triggers a throttled sync for the city and returns no detached cards:
     * synced rows are read back through the internal events listing.
     */
    @Override
    public synchronized List<Map<String, Object>> searchEvents(String city, String keyword, int size) {
        if (!isConfigured() || city == null || city.isBlank()) {
            return Collections.emptyList();
        }
        Instant last = lastSyncByCity.get(city);
        if (last != null && Instant.now().isBefore(last.plus(SYNC_INTERVAL))) {
            return Collections.emptyList();
        }
        if (!reserveCall()) {
            logger.warn("[JamBase] Monthly internal cap {} reached, sync skipped", monthlyCap);
            // Back off until tomorrow-ish instead of hammering the counter.
            lastSyncByCity.put(city, Instant.now().minus(SYNC_INTERVAL).plus(Duration.ofHours(6)));
            return Collections.emptyList();
        }
        // Mark before the call: a failing API must not be retried on every
        // page view (that is how a free quota dies).
        lastSyncByCity.put(city, Instant.now());
        try {
            syncCity(city);
        } catch (Exception e) {
            logger.warn("[JamBase] Sync failed for city={}: {}", city, e.getMessage());
        }
        return Collections.emptyList();
    }

    /** Atomically (single instance) counts one call if under the cap. */
    synchronized boolean reserveCall() {
        String period = YearMonth.now().toString();
        ExternalApiUsage.Key key = new ExternalApiUsage.Key(PROVIDER, period);
        ExternalApiUsage usage = usageRepository.findById(key)
                .orElseGet(() -> new ExternalApiUsage(PROVIDER, period, 0));
        if (usage.getCalls() >= monthlyCap) return false;
        usage.setCalls(usage.getCalls() + 1);
        usageRepository.save(usage);
        return true;
    }

    @SuppressWarnings("unchecked")
    private void syncCity(String city) {
        UriComponentsBuilder builder = UriComponentsBuilder.fromHttpUrl(BASE_URL)
                .queryParam("geoCityName", city)
                .queryParam("eventDateFrom", LocalDate.now().toString())
                .queryParam("perPage", 8)
                .queryParam("page", 1);
        if (ITALIAN_CITIES.contains(city)) {
            builder.queryParam("geoCountryIso2", "IT");
        }
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(apiKey);
        headers.set(HttpHeaders.USER_AGENT, "HobbyBuddy/1.0 (+https://hobbybuddy.vercel.app)");
        ResponseEntity<Map> response = restTemplate.exchange(
                builder.build().encode().toUri(), HttpMethod.GET, new HttpEntity<>(headers), Map.class);
        Map<String, Object> body = response.getBody();
        if (body == null || !(body.get("events") instanceof List<?> events)) {
            logger.info("[JamBase] No events payload for city={}", city);
            return;
        }
        int upserted = 0;
        for (Object raw : events) {
            if (raw instanceof Map<?, ?> eventMap
                    && upsert((Map<String, Object>) eventMap, city)) {
                upserted++;
            }
        }
        archiveExcessCulture(city);
        logger.info("[JamBase] Synced {} events for city={}", upserted, city);
    }

    /**
     * Keep only the nearest few future JamBase concerts visible per city;
     * archive the rest (kept for audit, excluded from every listing) so a
     * concert sync can never flood the activity-first feed.
     */
    void archiveExcessCulture(String city) {
        try {
            java.util.List<Event> future = eventRepository
                    .findByExternalIdStartingWithAndCityAndArchivedFalseAndDateGreaterThanEqualOrderByDateAsc(
                            "jambase:", city, LocalDateTime.now());
            if (future == null) return;
            for (int i = 4; i < future.size(); i++) {
                future.get(i).setArchived(true);
                eventRepository.save(future.get(i));
            }
        } catch (Exception e) {
            logger.warn("[JamBase] Culture cap failed for city={}: {}", city, e.getMessage());
        }
    }

    /** Upserts one JamBase event; false when it is unusable/past/cancelled. */
    @SuppressWarnings("unchecked")
    boolean upsert(Map<String, Object> data, String fallbackCity) {
        String identifier = asString(data.get("identifier"));
        String name = asString(data.get("name"));
        LocalDateTime start = parseStart(asString(data.get("startDate")));
        String status = asString(data.get("eventStatus"));
        if (identifier == null || name == null || start == null
                || start.isBefore(LocalDateTime.now())
                || (status != null && status.toLowerCase().contains("cancel"))) {
            return false;
        }
        String externalId = identifier.startsWith("jambase:") ? identifier : "jambase:" + identifier;
        Event event = eventRepository.findByExternalId(externalId).orElseGet(Event::new);
        event.setExternalId(externalId);
        event.setTitle(name);
        event.setDate(start);
        event.setHobbyCategory("Musica live");
        // Evening concerts are serate, daytime ones culture: both capped
        // in the activity-first feed, never allowed to dominate.
        event.setKind(start.getHour() >= 18 ? "nightlife" : "culture");
        event.setArchived(false);
        event.setCity(fallbackCity);
        event.setSourceName("JamBase");
        event.setAttribution(ATTRIBUTION);
        if (event.getMaxParticipants() == null) event.setMaxParticipants(20);
        if (event.getParticipants() == null) event.setParticipants(new ArrayList<>());

        String venue = null;
        String locality = null;
        if (data.get("location") instanceof Map<?, ?> location) {
            venue = asString(location.get("name"));
            if (location.get("address") instanceof Map<?, ?> address) {
                locality = asString(address.get("addressLocality"));
                String street = asString(address.get("streetAddress"));
                event.setLocation(joinNonBlank(venue, street, locality));
            }
        }
        if (event.getLocation() == null || event.getLocation().isBlank()) {
            event.setLocation(venue != null ? venue : fallbackCity);
        }
        if (locality != null && !locality.isBlank()) {
            // Keep the requested (normalized) city: JamBase locality spelling
            // must not orphan the row from the city listing.
            event.setCity(fallbackCity);
        }
        event.setMeetingPoint(venue != null
                ? "Punto d'incontro: ingresso di " + venue + ", 30 minuti prima"
                : "Punto d'incontro: ingresso del luogo, 30 minuti prima");

        String genre = asString(data.get("x-genre"));
        event.setDescription("Concerto a " + fallbackCity
                + (genre != null ? " (" + genre + ")" : "")
                + ". Biglietti e dettagli sul link ufficiale: HobbyBuddy non vende biglietti.");

        String eventUrl = asString(data.get("url"));
        String offerUrl = null;
        String priceLabel = null;
        if (data.get("offers") instanceof List<?> offers && !offers.isEmpty()
                && offers.get(0) instanceof Map<?, ?> offer) {
            offerUrl = asString(offer.get("url"));
            if (offer.get("priceSpecification") instanceof Map<?, ?> price
                    && "EUR".equals(asString(price.get("priceCurrency")))
                    && price.get("minPrice") instanceof Number min) {
                priceLabel = "da " + trimNumber(min) + " €";
            }
        }
        event.setExternalUrl(offerUrl != null ? offerUrl : eventUrl);
        event.setPriceLabel(priceLabel);
        eventRepository.save(event);
        return true;
    }

    static LocalDateTime parseStart(String value) {
        if (value == null || value.isBlank()) return null;
        try {
            return OffsetDateTime.parse(value).toLocalDateTime();
        } catch (Exception ignored) {
            try {
                return LocalDateTime.parse(value);
            } catch (Exception ignored2) {
                return null;
            }
        }
    }

    private static String asString(Object value) {
        return value instanceof String s && !s.isBlank() ? s.trim() : null;
    }

    private static String joinNonBlank(String... parts) {
        List<String> kept = new ArrayList<>();
        for (String part : parts) {
            if (part != null && !part.isBlank()) kept.add(part.trim());
        }
        return kept.isEmpty() ? null : String.join(", ", kept);
    }

    private static String trimNumber(Number number) {
        double value = number.doubleValue();
        return value == Math.rint(value)
                ? String.valueOf((long) value)
                : String.valueOf(value).replace('.', ',');
    }
}
