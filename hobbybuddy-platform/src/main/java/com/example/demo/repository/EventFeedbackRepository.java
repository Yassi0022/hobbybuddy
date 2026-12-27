package com.example.demo.repository;
import com.example.demo.model.EventFeedback;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;
public interface EventFeedbackRepository extends JpaRepository<EventFeedback,Long>{
 Optional<EventFeedback> findByEventIdAndUserId(Long eventId,Long userId);
}
