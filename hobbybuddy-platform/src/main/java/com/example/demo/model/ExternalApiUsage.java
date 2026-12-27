package com.example.demo.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;
import java.io.Serializable;
import java.util.Objects;

/**
 * Monthly call counter for external event providers. Exists so a hard
 * internal cap (JamBase: 800/month, below the 1,000 free tier) survives
 * restarts — an in-memory counter would reset on every Render spin-down
 * and the cap would be theatre.
 */
@Entity
@Table(name = "external_api_usage")
@IdClass(ExternalApiUsage.Key.class)
public class ExternalApiUsage {

    public static class Key implements Serializable {
        private String provider;
        private String periodYyyyMm;
        public Key() {}
        public Key(String provider, String periodYyyyMm) {
            this.provider = provider;
            this.periodYyyyMm = periodYyyyMm;
        }
        @Override public boolean equals(Object o) {
            if (this == o) return true;
            if (!(o instanceof Key other)) return false;
            return Objects.equals(provider, other.provider)
                    && Objects.equals(periodYyyyMm, other.periodYyyyMm);
        }
        @Override public int hashCode() { return Objects.hash(provider, periodYyyyMm); }
    }

    @Id
    @Column(length = 64)
    private String provider;

    @Id
    @Column(name = "period_yyyy_mm", length = 7)
    private String periodYyyyMm;

    @Column(nullable = false)
    private int calls;

    public ExternalApiUsage() {}
    public ExternalApiUsage(String provider, String periodYyyyMm, int calls) {
        this.provider = provider;
        this.periodYyyyMm = periodYyyyMm;
        this.calls = calls;
    }
    public String getProvider() { return provider; }
    public String getPeriodYyyyMm() { return periodYyyyMm; }
    public int getCalls() { return calls; }
    public void setCalls(int calls) { this.calls = calls; }
}
