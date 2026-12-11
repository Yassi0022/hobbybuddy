package com.example.demo.repository;

import com.example.demo.model.Comment;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface CommentRepository extends JpaRepository<Comment, Long> {

    /**
     * P1 item 1: JOIN FETCH author + post — both are LAZY and
     * open-in-view=false in prod, so the plain derived query 500'd with
     * LazyInitializationException when the controller read them for the DTO.
     */
    @Query("SELECT c FROM Comment c JOIN FETCH c.author JOIN FETCH c.post "
            + "WHERE c.post.id = :postId ORDER BY c.createdAt ASC")
    List<Comment> findByPostIdOrderByCreatedAtAsc(@Param("postId") Long postId);

    long countByPostId(Long postId);
}
