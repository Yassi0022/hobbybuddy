package com.example.demo.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import java.time.LocalDate;

/**
 * One row per (user, day) the user was active. Tranche 2: cross-device streak.
 * The unique constraint makes POST /api/activity/ping idempotent — pinging
 * twice on the same day creates a single row.
 */
@Entity
@Table(name = "user_activity",
        uniqueConstraints = @UniqueConstraint(columnNames = {"userId", "activeDate"}))
public class UserActivity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private Long userId;

    @Column(nullable = false)
    private LocalDate activeDate;

    public UserActivity() {
    }

    public UserActivity(Long userId, LocalDate activeDate) {
        this.userId = userId;
        this.activeDate = activeDate;
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public Long getUserId() {
        return userId;
    }

    public void setUserId(Long userId) {
        this.userId = userId;
    }

    public LocalDate getActiveDate() {
        return activeDate;
    }

    public void setActiveDate(LocalDate activeDate) {
        this.activeDate = activeDate;
    }
}
