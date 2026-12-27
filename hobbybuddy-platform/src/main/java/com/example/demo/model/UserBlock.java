package com.example.demo.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;
import java.io.Serializable;
import java.time.LocalDateTime;
import java.util.Objects;

/** A one-way block: blocker no longer sees / can contact blocked, and vice versa. */
@Entity
@Table(name = "user_blocks")
@IdClass(UserBlock.Key.class)
public class UserBlock {

    public static class Key implements Serializable {
        private Long blockerId;
        private Long blockedId;
        public Key() {}
        public Key(Long blockerId, Long blockedId) { this.blockerId = blockerId; this.blockedId = blockedId; }
        @Override public boolean equals(Object o) {
            return o instanceof Key k && Objects.equals(blockerId, k.blockerId) && Objects.equals(blockedId, k.blockedId);
        }
        @Override public int hashCode() { return Objects.hash(blockerId, blockedId); }
    }

    @Id
    @Column(name = "blocker_id", nullable = false)
    private Long blockerId;

    @Id
    @Column(name = "blocked_id", nullable = false)
    private Long blockedId;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    public UserBlock() {}
    public UserBlock(Long blockerId, Long blockedId) { this.blockerId = blockerId; this.blockedId = blockedId; }
    public Long getBlockerId() { return blockerId; }
    public Long getBlockedId() { return blockedId; }
    public LocalDateTime getCreatedAt() { return createdAt; }
}
