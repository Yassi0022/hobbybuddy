package com.example.demo.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDateTime;

/**
 * Privacy-safe funnel measurement: event name + SHA-256 of a random
 * per-browser-session id + path. No IP, email or user id is stored.
 */
@Entity
@Table(name = "funnel_events")
public class FunnelEvent {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "event_name", nullable = false, length = 64)
    private String eventName;

    @Column(name = "session_hash", nullable = false, length = 64)
    private String sessionHash;

    @Column(length = 255)
    private String path;

    /** Acquisition channel from ?src= (sanitized, e.g. whatsapp, qr-unipa). */
    @Column(length = 64)
    private String src;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    public FunnelEvent() {}
    public FunnelEvent(String eventName, String sessionHash, String path) {
        this(eventName, sessionHash, path, null);
    }
    public FunnelEvent(String eventName, String sessionHash, String path, String src) {
        this.eventName = eventName;
        this.sessionHash = sessionHash;
        this.path = path;
        this.src = src;
    }
    public Long getId() { return id; }
    public String getEventName() { return eventName; }
    public String getSessionHash() { return sessionHash; }
    public String getPath() { return path; }
    public String getSrc() { return src; }
    public LocalDateTime getCreatedAt() { return createdAt; }
}
