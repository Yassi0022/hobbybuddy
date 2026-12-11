package com.example.demo.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Body for POST /api/posts (P1 item 4).
 *
 * <p>Only the fields a client may legitimately set. The old signature bound
 * the {@code Post} entity directly, so a client could set
 * {@code likesCount}, {@code commentsCount}, {@code createdAt},
 * {@code imageUrl} and {@code hobbyCategory} (and {@code author}) to
 * arbitrary values. Server-owned fields (id, author, createdAt, counts)
 * are now always set by the server.
 */
public record CreatePostRequest(
        @NotBlank(message = "Content cannot be empty")
        @Size(max = 5000, message = "Content is too long")
        String content,

        @Size(max = 1024, message = "Image URL is too long")
        String imageUrl,

        @Size(max = 100, message = "Hobby category is too long")
        String hobbyCategory
) {
}
