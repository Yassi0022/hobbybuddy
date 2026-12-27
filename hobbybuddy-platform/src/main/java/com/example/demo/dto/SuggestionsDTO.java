package com.example.demo.dto;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Smart local suggestions for the Discover page. Qualitative only: no
 * user/event counters while numbers are low (they read as "empty" and
 * hurt more than they help). Booleans + a warm tip instead.
 */
public class SuggestionsDTO {

    private boolean hasPeopleInCity;
    private boolean hasUpcomingEventsInCity;
    private String trendingHobby;
    private String localTip;

    public SuggestionsDTO() {}

    public SuggestionsDTO(boolean hasPeopleInCity, boolean hasUpcomingEventsInCity,
                          String trendingHobby, String localTip) {
        this.hasPeopleInCity = hasPeopleInCity;
        this.hasUpcomingEventsInCity = hasUpcomingEventsInCity;
        this.trendingHobby = trendingHobby;
        this.localTip = localTip;
    }

    /** Serialize to a clean map, omitting null/empty fields */
    public Map<String, Object> toMap() {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("hasPeopleInCity", hasPeopleInCity);
        map.put("hasUpcomingEventsInCity", hasUpcomingEventsInCity);
        if (trendingHobby != null && !trendingHobby.isBlank()) map.put("trendingHobby", trendingHobby);
        if (localTip != null && !localTip.isBlank()) map.put("localTip", localTip);
        return map;
    }

    public boolean isHasPeopleInCity() { return hasPeopleInCity; }
    public void setHasPeopleInCity(boolean hasPeopleInCity) { this.hasPeopleInCity = hasPeopleInCity; }

    public boolean isHasUpcomingEventsInCity() { return hasUpcomingEventsInCity; }
    public void setHasUpcomingEventsInCity(boolean hasUpcomingEventsInCity) {
        this.hasUpcomingEventsInCity = hasUpcomingEventsInCity;
    }

    public String getTrendingHobby() { return trendingHobby; }
    public void setTrendingHobby(String trendingHobby) { this.trendingHobby = trendingHobby; }

    public String getLocalTip() { return localTip; }
    public void setLocalTip(String localTip) { this.localTip = localTip; }
}
