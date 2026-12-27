package com.example.demo.repository;

import com.example.demo.model.Message;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface MessageRepository extends JpaRepository<Message, Long> {

    @Query("SELECT m FROM Message m WHERE (m.senderId = :user1 AND m.receiverId = :user2) OR (m.senderId = :user2 AND m.receiverId = :user1) ORDER BY m.timestamp ASC")
    List<Message> findConversation(@Param("user1") Long user1, @Param("user2") Long user2);

    /** All messages where the given user is sender or receiver, newest first. */
    @Query("SELECT m FROM Message m WHERE m.senderId = :userId OR m.receiverId = :userId ORDER BY m.timestamp DESC")
    List<Message> findAllForUser(@Param("userId") Long userId);

    /** Total unread messages for a user (inbox badge). */
    long countByReceiverIdAndReadAtIsNull(Long receiverId);

    /** Unread messages from one partner (per-conversation badge). */
    long countByReceiverIdAndSenderIdAndReadAtIsNull(Long receiverId, Long senderId);

    /**
     * Mark as read every unread message a partner sent to the current user.
     * Returns the number of rows updated.
     */
    @org.springframework.data.jpa.repository.Modifying
    @org.springframework.transaction.annotation.Transactional
    @Query("UPDATE Message m SET m.readAt = CURRENT_TIMESTAMP WHERE m.receiverId = :receiverId AND m.senderId = :senderId AND m.readAt IS NULL")
    int markConversationAsRead(@Param("receiverId") Long receiverId, @Param("senderId") Long senderId);

    boolean existsBySenderIdAndReceiverId(Long senderId, Long receiverId);
    java.util.List<Message> findByReadAtIsNullAndTimestampBefore(java.time.LocalDateTime before);
    void deleteBySenderId(Long senderId);
    void deleteByReceiverId(Long receiverId);
}
