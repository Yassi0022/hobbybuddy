package com.example.demo.dto;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Unified event representation for both internal (user-created) and external
 * (Ticketmaster / third-party) events. Used in both Discover teasers and
 * the full Events listing.
 *
 * Fields that don't apply to a source are null (e.g. external events have
 * no internal "id" or "createdBy"; internal events have no "externalUrl").
 */
public class EventDTO {

    private Long id;                    // null for external events
    private String title;
    private String description;
    private String hobbyCategory;
    private String location;            // venue / area name
    private String city;
    private String date;                // ISO-8601 string
    private int maxParticipants;
    // No participant counter in the payload: low numbers read as "empty"
    // and hurt more than they help. Faces are real participants only
    // (id + first name, capped), plus a qualitative full flag.
    private boolean full;
    private List<Map<String, Object>> participants = new ArrayList<>();
    private boolean joined;
    private String source;              // "internal" | "external"
    private String externalUrl;         // null for internal events
    private boolean teaser;             // true when shown as a teaser in Discover
    private Map<String, Object> createdBy; // {id, name} for internal events
    private String origin;              // "community" | "seed" | "jambase" | "external"
    private String sourceName;          // official source, seed/external rows
    private String meetingPoint;        // where the group meets, if known
    private String priceLabel;          // verified price label, null if unverified
    private String attribution;         // source attribution line, if required
    private String kind;                // "activity" | "nightlife" (serate) | "culture"
    private String levelLabel;
    private String durationLabel;
    private String bringLabel;
    private String recurringLabel;
    private boolean proposal;           // honest "cerca compagni" slot, no organizer

    public EventDTO() {}

    // ── Factory: internal event from entity ──

    public static EventDTO fromInternal(com.example.demo.model.Event entity, Long currentUserId) {
        EventDTO dto = new EventDTO();
        dto.setId(entity.getId());
        dto.setTitle(entity.getTitle());
        dto.setDescription(entity.getDescription());
        dto.setHobbyCategory(entity.getHobbyCategory());
        dto.setLocation(entity.getLocation());
        // City comes from the normalized city column; fall back to the venue
        // text only for legacy rows created before the city column existed.
        dto.setCity(entity.getCity() != null ? entity.getCity() : entity.getLocation());
        dto.setDate(entity.getDate() != null ? entity.getDate().toString() : null);
        dto.setMaxParticipants(entity.getMaxParticipants() != null ? entity.getMaxParticipants() : 50);
        int participantCount = entity.getParticipants() != null ? entity.getParticipants().size() : 0;
        dto.setFull(participantCount >= dto.getMaxParticipants());
        if (entity.getParticipants() != null) {
            // Faces are real participants WITH consent only: joining shows a
            // notice that the first name becomes visible on the event.
            entity.getParticipants().stream()
                    .filter(participant -> participant.isEventVisibilityConsent())
                    .limit(8).forEach(participant -> {
                Map<String, Object> face = new LinkedHashMap<>();
                face.put("id", participant.getId());
                String name = participant.getName() != null ? participant.getName().trim() : "";
                face.put("name", name.isEmpty() ? "" : name.split("\\s+")[0]);
                dto.getParticipants().add(face);
            });
        }
        dto.setJoined(currentUserId != null && entity.getParticipants() != null &&
                entity.getParticipants().stream().anyMatch(p -> p.getId().equals(currentUserId)));
        dto.setSource("internal");
        dto.setExternalUrl(entity.getExternalUrl());
        dto.setOrigin(entity.getExternalId() == null ? "community"
                : entity.getExternalId().startsWith("jambase:") ? "jambase" : "seed");
        dto.setSourceName(entity.getSourceName());
        dto.setMeetingPoint(entity.getMeetingPoint());
        dto.setPriceLabel(entity.getPriceLabel());
        dto.setAttribution(entity.getAttribution());
        dto.setKind(entity.getKind() != null ? entity.getKind() : "activity");
        dto.setLevelLabel(entity.getLevelLabel());
        dto.setDurationLabel(entity.getDurationLabel());
        dto.setBringLabel(entity.getBringLabel());
        dto.setRecurringLabel(entity.getRecurringLabel());
        dto.setProposal(entity.getExternalId() != null
                && entity.getExternalId().startsWith("proposal:"));
        dto.setTeaser(false);
        if (entity.getCreatedBy() != null) {
            Map<String, Object> cb = new LinkedHashMap<>();
            cb.put("id", entity.getCreatedBy().getId());
            String hostName = entity.getCreatedBy().getName() != null
                    ? entity.getCreatedBy().getName().trim() : "";
            cb.put("name", hostName.isEmpty() ? "" : hostName.split("\\s+")[0]);
            dto.setCreatedBy(cb);
        }
        return dto;
    }

    // ── Factory: external event from provider map ──

    @SuppressWarnings("unchecked")
    public static EventDTO fromExternal(Map<String, Object> data) {
        EventDTO dto = new EventDTO();
        dto.setId(null);
        dto.setTitle((String) data.getOrDefault("title", ""));
        dto.setDescription((String) data.getOrDefault("description", ""));
        dto.setHobbyCategory((String) data.getOrDefault("hobbyCategory", "Social"));
        dto.setLocation((String) data.getOrDefault("location", ""));
        dto.setCity((String) data.getOrDefault("city", ""));
        dto.setDate((String) data.get("date"));
        dto.setMaxParticipants((int) data.getOrDefault("maxParticipants", 50));
        dto.setFull(false);
        dto.setJoined(false);
        dto.setSource("external");
        dto.setOrigin("external");
        dto.setExternalUrl((String) data.get("externalUrl"));
        dto.setSourceName((String) data.get("sourceName"));
        dto.setMeetingPoint((String) data.get("meetingPoint"));
        dto.setPriceLabel((String) data.get("priceLabel"));
        dto.setAttribution((String) data.get("attribution"));
        dto.setKind((String) data.getOrDefault("kind", "culture"));
        dto.setTeaser(false);
        dto.setCreatedBy(null);
        return dto;
    }

    // ── Mark as teaser (for Discover page) ──

    public EventDTO asTeaser() {
        this.teaser = true;
        return this;
    }

    // Getters/setters

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }

    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }

    public String getHobbyCategory() { return hobbyCategory; }
    public void setHobbyCategory(String hobbyCategory) { this.hobbyCategory = hobbyCategory; }

    public String getLocation() { return location; }
    public void setLocation(String location) { this.location = location; }

    public String getCity() { return city; }
    public void setCity(String city) { this.city = city; }

    public String getDate() { return date; }
    public void setDate(String date) { this.date = date; }

    public int getMaxParticipants() { return maxParticipants; }
    public void setMaxParticipants(int maxParticipants) { this.maxParticipants = maxParticipants; }

    public boolean isFull() { return full; }
    public void setFull(boolean full) { this.full = full; }

    public List<Map<String, Object>> getParticipants() { return participants; }
    public void setParticipants(List<Map<String, Object>> participants) { this.participants = participants; }

    public boolean isJoined() { return joined; }
    public void setJoined(boolean joined) { this.joined = joined; }

    public String getSource() { return source; }
    public void setSource(String source) { this.source = source; }

    public String getExternalUrl() { return externalUrl; }
    public void setExternalUrl(String externalUrl) { this.externalUrl = externalUrl; }

    public boolean isTeaser() { return teaser; }
    public void setTeaser(boolean teaser) { this.teaser = teaser; }

    public Map<String, Object> getCreatedBy() { return createdBy; }
    public void setCreatedBy(Map<String, Object> createdBy) { this.createdBy = createdBy; }

    public String getOrigin() { return origin; }
    public void setOrigin(String origin) { this.origin = origin; }
    public String getSourceName() { return sourceName; }
    public void setSourceName(String sourceName) { this.sourceName = sourceName; }
    public String getMeetingPoint() { return meetingPoint; }
    public void setMeetingPoint(String meetingPoint) { this.meetingPoint = meetingPoint; }
    public String getPriceLabel() { return priceLabel; }
    public void setPriceLabel(String priceLabel) { this.priceLabel = priceLabel; }
    public String getAttribution() { return attribution; }
    public void setAttribution(String attribution) { this.attribution = attribution; }
    public String getKind() { return kind; }
    public void setKind(String kind) { this.kind = kind; }
    public String getLevelLabel() { return levelLabel; }
    public void setLevelLabel(String levelLabel) { this.levelLabel = levelLabel; }
    public String getDurationLabel() { return durationLabel; }
    public void setDurationLabel(String durationLabel) { this.durationLabel = durationLabel; }
    public String getBringLabel() { return bringLabel; }
    public void setBringLabel(String bringLabel) { this.bringLabel = bringLabel; }
    public String getRecurringLabel() { return recurringLabel; }
    public void setRecurringLabel(String recurringLabel) { this.recurringLabel = recurringLabel; }
    public boolean isProposal() { return proposal; }
    public void setProposal(boolean proposal) { this.proposal = proposal; }
}
