package com.example.demo.service;

import com.example.demo.repository.UserBlockRepository;
import org.springframework.stereotype.Service;
import java.util.HashSet;
import java.util.Set;

/** Single place for block checks so every surface hides blocked people the same way. */
@Service
public class BlockService {
    private final UserBlockRepository blocks;

    public BlockService(UserBlockRepository blocks) { this.blocks = blocks; }

    /** True if either user has blocked the other. */
    public boolean isBlockedBetween(Long a, Long b) {
        if (a == null || b == null) return false;
        return blocks.existsByBlockerIdAndBlockedId(a, b)
                || blocks.existsByBlockerIdAndBlockedId(b, a);
    }

    public boolean hasBlocked(Long blockerId, Long blockedId) {
        return blockerId != null && blockedId != null
                && blocks.existsByBlockerIdAndBlockedId(blockerId, blockedId);
    }

    /** Ids that must not appear to {@code userId} in Discover / matches / lists. */
    public Set<Long> hiddenUserIds(Long userId) {
        if (userId == null) return Set.of();
        return new HashSet<>(blocks.findHiddenUserIds(userId));
    }
}
