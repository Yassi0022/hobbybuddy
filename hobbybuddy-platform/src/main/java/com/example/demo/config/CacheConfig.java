package com.example.demo.config;

import com.github.benmanes.caffeine.cache.Caffeine;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cache.CacheManager;
import org.springframework.cache.annotation.EnableCaching;
import org.springframework.cache.caffeine.CaffeineCacheManager;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.concurrent.TimeUnit;

/**
 * Spring Cache configuration with REAL TTLs (P1 item 11).
 *
 * <p>The old {@code ConcurrentMapCacheManager} never expired anything:
 * the "30/5/60 min TTL" comments and the {@code cache.*.ttl} properties
 * were fiction — nothing read them and entries lived until restart.
 * Caffeine now enforces per-cache expiry, honouring the existing
 * {@code cache.<name>.ttl} properties (seconds):
 * <ul>
 *   <li>"external-events" : Ticketmaster API responses (default 30 min)</li>
 *   <li>"event-listings"  : internal event listing queries (default 5 min)</li>
 *   <li>"location-resolve": geolocation/city resolution results (default 60 min)</li>
 * </ul>
 * For production with multiple instances, swap to Redis or a shared cache.
 */
@Configuration
@EnableCaching
public class CacheConfig {

    @Value("${cache.external-events.ttl:1800}")
    private long externalEventsTtlSeconds;

    @Value("${cache.event-listings.ttl:300}")
    private long eventListingsTtlSeconds;

    @Value("${cache.location-resolve.ttl:3600}")
    private long locationResolveTtlSeconds;

    @Bean
    public CacheManager cacheManager() {
        CaffeineCacheManager cacheManager = new CaffeineCacheManager(
                "external-events",
                "event-listings",
                "location-resolve"
        );
        // Per-cache TTLs: register each cache with its own expiry, so the
        // existing cache.*.ttl properties are actually honoured.
        cacheManager.registerCustomCache("external-events",
                Caffeine.newBuilder().maximumSize(1_000)
                        .expireAfterWrite(externalEventsTtlSeconds, TimeUnit.SECONDS).build());
        cacheManager.registerCustomCache("event-listings",
                Caffeine.newBuilder().maximumSize(1_000)
                        .expireAfterWrite(eventListingsTtlSeconds, TimeUnit.SECONDS).build());
        cacheManager.registerCustomCache("location-resolve",
                Caffeine.newBuilder().maximumSize(1_000)
                        .expireAfterWrite(locationResolveTtlSeconds, TimeUnit.SECONDS).build());
        return cacheManager;
    }
}
