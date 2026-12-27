package com.example.demo.repository;
import com.example.demo.model.AutomationLog;
import org.springframework.data.jpa.repository.JpaRepository;
import java.time.LocalDateTime;
public interface AutomationLogRepository extends JpaRepository<AutomationLog,Long>{
 boolean existsByDedupKey(String dedupKey);
 long countByUserIdAndSentAtAfter(Long userId,LocalDateTime after);
}
