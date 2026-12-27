package com.example.demo.repository;
import com.example.demo.model.AppNotification;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
public interface AppNotificationRepository extends JpaRepository<AppNotification,Long>{
 boolean existsByDedupKey(String dedupKey);
 List<AppNotification> findTop50ByUserIdOrderByCreatedAtDesc(Long userId);
 long countByUserIdAndReadAtIsNull(Long userId);
}
