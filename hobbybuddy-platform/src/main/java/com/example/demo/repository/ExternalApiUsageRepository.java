package com.example.demo.repository;

import com.example.demo.model.ExternalApiUsage;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ExternalApiUsageRepository
        extends JpaRepository<ExternalApiUsage, ExternalApiUsage.Key> {
}
