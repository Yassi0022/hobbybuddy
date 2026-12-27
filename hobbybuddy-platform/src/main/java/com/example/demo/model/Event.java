package com.example.demo.model;

import jakarta.persistence.*;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "events")
public class Event {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String title;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(nullable = false)
    private String hobbyCategory;

    @Column(nullable = false)
    private String location; // Venue / area free text (e.g. "Villa Borghese, Roma")

    /**
     * Normalized city this event belongs to (e.g. "Rome"), used for all
     * city filtering. Kept separate from {@link #location}: the venue text
     * a user types must never be used as the city filter, or the event
     * becomes undiscoverable the moment the venue differs from the city.
     */
    @Column
    private String city;

    @Column
    private Double latitude;

    @Column
    private Double longitude;

    @Column(nullable = false)
    private LocalDateTime date;

    @Column(nullable = false)
    private Integer maxParticipants;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "created_by_id", nullable = true)
    private User createdBy;

    @ManyToMany(fetch = FetchType.EAGER)
    @JoinTable(
        name = "event_participants",
        joinColumns = @JoinColumn(name = "event_id"),
        inverseJoinColumns = @JoinColumn(name = "user_id")
    )
    private List<User> participants = new ArrayList<>();

    @Column(nullable = false, updatable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    // Curated seed / external-provider rows: stable external identity for
    // idempotent sync, official source link, meeting point, verified price
    // label (null = not verified, UI points to the official site) and the
    // attribution line the source requires. Null for community events.
    @Column(name = "external_id", length = 128)
    private String externalId;

    @Column(name = "source_name")
    private String sourceName;

    @Column(name = "external_url", length = 1024)
    private String externalUrl;

    @Column(name = "meeting_point")
    private String meetingPoint;

    @Column(name = "price_label", length = 128)
    private String priceLabel;

    @Column
    private String attribution;

    // 80/20 feed model (27/12/2026): "activity" = do together (default,
    // community + proposals), "culture" = watch/visit (theatre, concerts,
    // exhibitions, spectator sport). Culture is capped in the main feed.
    @Column(nullable = false, length = 16)
    private String kind = "activity";

    // Archived rows (excess culture seed) never appear in any listing but
    // are kept for audit/rollback instead of being deleted.
    @Column(nullable = false)
    private boolean archived = false;

    // Activity-card facts: level, duration, what to bring, weekly slot.
    @Column(name = "level_label", length = 64)
    private String levelLabel;
    @Column(name = "duration_label", length = 64)
    private String durationLabel;
    @Column(name = "bring_label", length = 255)
    private String bringLabel;
    @Column(name = "recurring_label", length = 128)
    private String recurringLabel;

    public Event() {}

    // Getters and Setters

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    public String getHobbyCategory() {
        return hobbyCategory;
    }

    public void setHobbyCategory(String hobbyCategory) {
        this.hobbyCategory = hobbyCategory;
    }

    public String getLocation() {
        return location;
    }

    public void setLocation(String location) {
        this.location = location;
    }

    public String getCity() {
        return city;
    }

    public void setCity(String city) {
        this.city = city;
    }

    public Double getLatitude() {
        return latitude;
    }

    public void setLatitude(Double latitude) {
        this.latitude = latitude;
    }

    public Double getLongitude() {
        return longitude;
    }

    public void setLongitude(Double longitude) {
        this.longitude = longitude;
    }

    public LocalDateTime getDate() {
        return date;
    }

    public void setDate(LocalDateTime date) {
        this.date = date;
    }

    public Integer getMaxParticipants() {
        return maxParticipants;
    }

    public void setMaxParticipants(Integer maxParticipants) {
        this.maxParticipants = maxParticipants;
    }

    public User getCreatedBy() {
        return createdBy;
    }

    public void setCreatedBy(User createdBy) {
        this.createdBy = createdBy;
    }

    public List<User> getParticipants() {
        return participants;
    }

    public void setParticipants(List<User> participants) {
        this.participants = participants;
    }

    public String getExternalId() { return externalId; }
    public void setExternalId(String externalId) { this.externalId = externalId; }
    public String getSourceName() { return sourceName; }
    public void setSourceName(String sourceName) { this.sourceName = sourceName; }
    public String getExternalUrl() { return externalUrl; }
    public void setExternalUrl(String externalUrl) { this.externalUrl = externalUrl; }
    public String getMeetingPoint() { return meetingPoint; }
    public void setMeetingPoint(String meetingPoint) { this.meetingPoint = meetingPoint; }
    public String getPriceLabel() { return priceLabel; }
    public void setPriceLabel(String priceLabel) { this.priceLabel = priceLabel; }
    public String getAttribution() { return attribution; }
    public void setAttribution(String attribution) { this.attribution = attribution; }
    public String getKind() { return kind; }
    public void setKind(String kind) { this.kind = kind; }
    public boolean isArchived() { return archived; }
    public void setArchived(boolean archived) { this.archived = archived; }
    public String getLevelLabel() { return levelLabel; }
    public void setLevelLabel(String levelLabel) { this.levelLabel = levelLabel; }
    public String getDurationLabel() { return durationLabel; }
    public void setDurationLabel(String durationLabel) { this.durationLabel = durationLabel; }
    public String getBringLabel() { return bringLabel; }
    public void setBringLabel(String bringLabel) { this.bringLabel = bringLabel; }
    public String getRecurringLabel() { return recurringLabel; }
    public void setRecurringLabel(String recurringLabel) { this.recurringLabel = recurringLabel; }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }
}
