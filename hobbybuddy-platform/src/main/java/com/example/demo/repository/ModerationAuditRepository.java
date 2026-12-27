package com.example.demo.repository;
import com.example.demo.model.ModerationAudit;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
public interface ModerationAuditRepository extends JpaRepository<ModerationAudit,Long>{
 List<ModerationAudit> findByReportIdOrderByCreatedAtDesc(Long reportId);
}
