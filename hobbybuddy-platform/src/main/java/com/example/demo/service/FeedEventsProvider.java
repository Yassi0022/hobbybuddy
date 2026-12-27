package com.example.demo.service;

import com.example.demo.model.Event;
import com.example.demo.repository.EventRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.web.client.RestTemplateBuilder;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpMethod;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Legal aggregation adapter for official RSS / iCal feeds only.
 *
 * A feed is imported ONLY if the owner allowlisted it in EVENT_FEEDS
 * after verifying the venue/club publishes it for syndication (or gave
 * permission). No scraping, no ToS bypass, no credential custody:
 * format per entry, semicolon-separated:
 *   name|kind|city|https://venue.example/events.ics
 * kind is activity|nightlife|culture. Sync is throttled to twice a day
 * per feed, identifies itself with a User-Agent, keeps the source link
 * and attribution on every row, and dedupes by stable external_id.
 * Inert until EVENT_FEEDS is set.
 */
@Service
public class FeedEventsProvider implements ExternalEventsProvider {

    private static final Logger logger = LoggerFactory.getLogger(FeedEventsProvider.class);
    private static final Duration SYNC_INTERVAL = Duration.ofHours(12);
    private static final int MAX_ITEMS_PER_FEED = 30;

    @Value("${event.feeds:}")
    private String feedsConfig;

    private final RestTemplate restTemplate;
    private final EventRepository eventRepository;
    private final Map<String, Instant> lastSyncByFeed = new HashMap<>();

    public FeedEventsProvider(RestTemplateBuilder builder, EventRepository eventRepository) {
        this.restTemplate = builder.requestFactory(() -> {
            SimpleClientHttpRequestFactory f = new SimpleClientHttpRequestFactory();
            f.setConnectTimeout(Duration.ofSeconds(3));
            f.setReadTimeout(Duration.ofSeconds(8));
            return f;
        }).build();
        this.eventRepository = eventRepository;
    }

    record Feed(String name, String kind, String city, String url) {}

    List<Feed> parseConfig() {
        List<Feed> feeds = new ArrayList<>();
        if (feedsConfig == null || feedsConfig.isBlank()) return feeds;
        for (String entry : feedsConfig.split(";")) {
            String[] parts = entry.trim().split("\\|", 4);
            if (parts.length == 4 && parts[3].trim().startsWith("https://")) {
                String kind = Set.of("activity", "nightlife", "culture")
                        .contains(parts[1].trim()) ? parts[1].trim() : "activity";
                feeds.add(new Feed(parts[0].trim(), kind, parts[2].trim(), parts[3].trim()));
            }
        }
        return feeds;
    }

    @Override
    public boolean isConfigured() {
        return !parseConfig().isEmpty();
    }

    @Override
    public synchronized List<Map<String, Object>> searchEvents(String city, String keyword, int size) {
        for (Feed feed : parseConfig()) {
            if (city != null && !feed.city().equalsIgnoreCase(city)) continue;
            Instant last = lastSyncByFeed.get(feed.url());
            if (last != null && Instant.now().isBefore(last.plus(SYNC_INTERVAL))) continue;
            lastSyncByFeed.put(feed.url(), Instant.now());
            try {
                HttpHeaders headers = new HttpHeaders();
                headers.set(HttpHeaders.USER_AGENT,
                        "HobbyBuddy/1.0 (+https://hobbybuddy.vercel.app; feed reader)");
                headers.set(HttpHeaders.ACCEPT, "text/calendar, application/rss+xml, application/xml, text/xml");
                String body = restTemplate.exchange(feed.url(), HttpMethod.GET,
                        new HttpEntity<>(headers), String.class).getBody();
                if (body != null) {
                    int n = importFeed(feed, body);
                    logger.info("[Feeds] {} imported {} events", feed.name(), n);
                }
            } catch (Exception e) {
                logger.warn("[Feeds] {} sync failed: {}", feed.name(), e.getMessage());
            }
        }
        return Collections.emptyList(); // rows read back via internal listing
    }

    int importFeed(Feed feed, String body) {
        List<Map<String, String>> items = body.contains("BEGIN:VEVENT")
                ? parseIcal(body) : parseRss(body);
        int imported = 0;
        for (Map<String, String> item : items) {
            if (imported >= MAX_ITEMS_PER_FEED) break;
            String title = item.get("title");
            LocalDateTime start = parseDate(item.get("date"));
            if (title == null || title.isBlank() || start == null
                    || start.isBefore(LocalDateTime.now())) continue;
            String uid = item.getOrDefault("uid", title + start);
            String externalId = "feed:" + sha256(feed.url() + "|" + uid).substring(0, 32);
            Event event = eventRepository.findByExternalId(externalId).orElseGet(Event::new);
            event.setExternalId(externalId);
            event.setTitle(title.trim());
            event.setDescription(item.getOrDefault("description", ""));
            event.setHobbyCategory("nightlife".equals(feed.kind()) ? "Serate"
                    : "culture".equals(feed.kind()) ? "Cultura" : "Attività");
            event.setKind(feed.kind());
            event.setArchived(false);
            event.setCity(feed.city());
            event.setLocation(item.getOrDefault("location", feed.city()));
            event.setDate(start);
            if (event.getMaxParticipants() == null) event.setMaxParticipants(20);
            if (event.getParticipants() == null) event.setParticipants(new ArrayList<>());
            event.setSourceName(feed.name());
            event.setExternalUrl(item.getOrDefault("link", feed.url()));
            event.setAttribution("Fonte: " + feed.name());
            eventRepository.save(event);
            imported++;
        }
        return imported;
    }

    static List<Map<String, String>> parseIcal(String body) {
        List<Map<String, String>> out = new ArrayList<>();
        String unfolded = body.replaceAll("\r?\n[ \t]", "");
        for (String block : unfolded.split("BEGIN:VEVENT")) {
            if (!block.contains("END:VEVENT")) continue;
            Map<String, String> item = new HashMap<>();
            item.put("title", icalField(block, "SUMMARY"));
            item.put("date", icalField(block, "DTSTART"));
            item.put("uid", icalField(block, "UID"));
            item.put("location", icalField(block, "LOCATION"));
            item.put("description", icalField(block, "DESCRIPTION"));
            item.put("link", icalField(block, "URL"));
            item.values().removeIf(Objects::isNull);
            out.add(item);
        }
        return out;
    }

    private static String icalField(String block, String name) {
        Matcher m = Pattern.compile("(?m)^" + name + "(?:;[^:]*)?:(.*)$").matcher(block);
        return m.find() ? m.group(1).trim().replace("\\,", ",").replace("\\n", " ") : null;
    }

    static List<Map<String, String>> parseRss(String body) {
        List<Map<String, String>> out = new ArrayList<>();
        Matcher items = Pattern.compile("(?s)<item>(.*?)</item>").matcher(body);
        while (items.find()) {
            String block = items.group(1);
            Map<String, String> item = new HashMap<>();
            item.put("title", xmlField(block, "title"));
            item.put("date", xmlField(block, "pubDate"));
            item.put("uid", xmlField(block, "guid"));
            item.put("link", xmlField(block, "link"));
            item.put("description", xmlField(block, "description"));
            item.values().removeIf(Objects::isNull);
            out.add(item);
        }
        return out;
    }

    private static String xmlField(String block, String name) {
        Matcher m = Pattern.compile("(?s)<" + name + ">(?:<!\\[CDATA\\[)?(.*?)(?:\\]\\]>)?</" + name + ">")
                .matcher(block);
        return m.find() ? m.group(1).replaceAll("<[^>]+>", "").trim() : null;
    }

    static LocalDateTime parseDate(String value) {
        if (value == null || value.isBlank()) return null;
        String v = value.trim();
        try { return LocalDateTime.parse(v, DateTimeFormatter.ofPattern("yyyyMMdd'T'HHmmss")); }
        catch (Exception ignored) {}
        try { return OffsetDateTime.parse(v, DateTimeFormatter.ofPattern("yyyyMMdd'T'HHmmssX"))
                .toLocalDateTime(); } catch (Exception ignored) {}
        try { return ZonedDateTime.parse(v, DateTimeFormatter.RFC_1123_DATE_TIME).toLocalDateTime(); }
        catch (Exception ignored) {}
        try { return OffsetDateTime.parse(v).toLocalDateTime(); } catch (Exception ignored) {}
        return null;
    }

    private static String sha256(String value) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(value.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (Exception e) {
            return Integer.toHexString(value.hashCode());
        }
    }
}
