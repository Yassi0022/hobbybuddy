package com.example.demo.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * Body for POST /api/messages (P1 item 4).
 *
 * <p>Only the fields a client may legitimately set. The old signature bound
 * the {@code Message} entity directly: sender was overwritten from auth,
 * but a client could still set attachment fields, {@code messageType}
 * (IMAGE/FILE), an arbitrary {@code timestamp} and {@code id} (which JPA
 * could merge over an existing row). Server-owned fields (id, senderId,
 * timestamp, messageType, readAt, attachment fields) are now always set
 * by the server. Attachments go through POST /api/messages/attachment.
 */
public record SendMessageRequest(
        @NotNull(message = "Receiver ID is required")
        Long receiverId,

        @NotBlank(message = "Message content cannot be empty")
        @Size(max = 5000, message = "Message is too long")
        String content
) {
}
