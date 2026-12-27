package com.example.demo.repository;

import com.example.demo.model.FunnelEvent;
import org.springframework.data.jpa.repository.JpaRepository;

public interface FunnelEventRepository extends JpaRepository<FunnelEvent, Long> {
    long countByEventName(String eventName);
}
