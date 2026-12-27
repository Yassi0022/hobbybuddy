package com.example.demo.repository;

import com.example.demo.model.VenueClaim;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface VenueClaimRepository extends JpaRepository<VenueClaim, Long> {
    List<VenueClaim> findByStatusOrderByCreatedAtAsc(String status);
}
