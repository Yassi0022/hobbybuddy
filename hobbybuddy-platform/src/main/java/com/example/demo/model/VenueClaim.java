package com.example.demo.model;

import jakarta.persistence.*;
import java.time.LocalDateTime;

/** Venue/club feed submission. Always PENDING until owner review. */
@Entity
@Table(name = "venue_claims")
public class VenueClaim {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(name = "venue_name", nullable = false) private String venueName;
    @Column(nullable = false) private String city;
    @Column(nullable = false, length = 16) private String kind = "activity";
    @Column(name = "feed_url", length = 1024) private String feedUrl;
    @Column(name = "website_url", length = 1024) private String websiteUrl;
    @Column(name = "contact_email", nullable = false) private String contactEmail;
    @Column(columnDefinition = "TEXT") private String message;
    @Column(nullable = false, length = 16) private String status = "pending";
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    public Long getId() { return id; }
    public String getVenueName() { return venueName; }
    public void setVenueName(String v) { this.venueName = v; }
    public String getCity() { return city; }
    public void setCity(String v) { this.city = v; }
    public String getKind() { return kind; }
    public void setKind(String v) { this.kind = v; }
    public String getFeedUrl() { return feedUrl; }
    public void setFeedUrl(String v) { this.feedUrl = v; }
    public String getWebsiteUrl() { return websiteUrl; }
    public void setWebsiteUrl(String v) { this.websiteUrl = v; }
    public String getContactEmail() { return contactEmail; }
    public void setContactEmail(String v) { this.contactEmail = v; }
    public String getMessage() { return message; }
    public void setMessage(String v) { this.message = v; }
    public String getStatus() { return status; }
    public void setStatus(String v) { this.status = v; }
    public LocalDateTime getCreatedAt() { return createdAt; }
}
