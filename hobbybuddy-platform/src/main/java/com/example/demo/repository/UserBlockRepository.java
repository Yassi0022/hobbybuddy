package com.example.demo.repository;

import com.example.demo.model.UserBlock;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;

public interface UserBlockRepository extends JpaRepository<UserBlock, UserBlock.Key> {
    boolean existsByBlockerIdAndBlockedId(Long blockerId, Long blockedId);
    List<UserBlock> findByBlockerIdOrderByCreatedAtDesc(Long blockerId);
    void deleteByBlockerIdAndBlockedId(Long blockerId, Long blockedId);

    /** Ids hidden from {@code userId}: people they blocked + people who blocked them. */
    @Query("SELECT CASE WHEN b.blockerId = :userId THEN b.blockedId ELSE b.blockerId END "
            + "FROM UserBlock b WHERE b.blockerId = :userId OR b.blockedId = :userId")
    List<Long> findHiddenUserIds(@Param("userId") Long userId);
}
