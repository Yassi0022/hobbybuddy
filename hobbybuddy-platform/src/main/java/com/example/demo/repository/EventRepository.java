package com.example.demo.repository;

import com.example.demo.model.Event;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface EventRepository extends JpaRepository<Event, Long> {

    // NOTE: city filtering always uses e.city (the normalized city column),
    // never e.location (free-text venue). Filtering on location made events
    // undiscoverable the moment the venue differed from the city name.
    @Query("SELECT e FROM Event e WHERE (:city IS NULL OR e.city = :city) AND (:hobby IS NULL OR e.hobbyCategory = :hobby) ORDER BY e.date ASC")
    List<Event> findByFilters(@Param("city") String city, @Param("hobby") String hobby);

    /**
     * Paginated upcoming events in a city (date >= now), sorted ascending.
     */
    @Query("SELECT e FROM Event e WHERE e.city = :city AND e.date >= CURRENT_TIMESTAMP ORDER BY e.date ASC")
    Page<Event> findUpcomingByCity(@Param("city") String city, Pageable pageable);

    /**
     * Count upcoming events in a city.
     */
    @Query("SELECT COUNT(e) FROM Event e WHERE e.city = :city AND e.date >= CURRENT_TIMESTAMP")
    long countUpcomingByCity(@Param("city") String city);

    /**
     * Count distinct users who created events in a city.
     */
    @Query("SELECT COUNT(DISTINCT e.createdBy.id) FROM Event e WHERE e.city = :city")
    int countDistinctUsersInCity(@Param("city") String city);

    /**
     * Paginated events by city and hobby category.
     */
    @Query("SELECT e FROM Event e WHERE (:city IS NULL OR e.city = :city) AND (:hobby IS NULL OR e.hobbyCategory = :hobby) ORDER BY e.date ASC")
    Page<Event> findPageByFilters(@Param("city") String city, @Param("hobby") String hobby, Pageable pageable);

    /**
     * Count events matching city + hobby filter.
     */
    @Query("SELECT COUNT(e) FROM Event e WHERE (:city IS NULL OR e.city = :city) AND (:hobby IS NULL OR e.hobbyCategory = :hobby)")
    long countByFilters(@Param("city") String city, @Param("hobby") String hobby);

    /**
     * Paginated events by city/hobby/kind and time window. Archived rows
     * (excess culture seed) never list. Upcoming default feed is
     * activities first, then culture, each by date: the 80/20 mix is a
     * product rule, not a sort accident. Past stays most-recent first.
     */
    @Query("SELECT e FROM Event e WHERE e.archived = false "
            + "AND (:city IS NULL OR e.city = :city) "
            + "AND (:hobby IS NULL OR e.hobbyCategory = :hobby) "
            + "AND (:kind IS NULL OR e.kind = :kind) "
            + "AND ((:past = false AND e.date >= :now) OR (:past = true AND e.date < :now)) "
            + "ORDER BY CASE WHEN :past = true THEN e.date END DESC, "
            + "CASE WHEN :past = false AND e.kind = 'nightlife' THEN 1 WHEN :past = false AND e.kind = 'culture' THEN 2 ELSE 0 END ASC, "
            + "CASE WHEN :past = false THEN e.date END ASC")
    Page<Event> findPageByFiltersAndWindow(@Param("city") String city, @Param("hobby") String hobby,
                                           @Param("kind") String kind,
                                           @Param("past") boolean past,
                                           @Param("now") java.time.LocalDateTime now,
                                           Pageable pageable);

    @Query("SELECT COUNT(e) FROM Event e WHERE e.archived = false "
            + "AND (:city IS NULL OR e.city = :city) "
            + "AND (:hobby IS NULL OR e.hobbyCategory = :hobby) "
            + "AND (:kind IS NULL OR e.kind = :kind) "
            + "AND ((:past = false AND e.date >= :now) OR (:past = true AND e.date < :now))")
    long countByFiltersAndWindow(@Param("city") String city, @Param("hobby") String hobby,
                                 @Param("kind") String kind,
                                 @Param("past") boolean past,
                                 @Param("now") java.time.LocalDateTime now);

    void deleteByCreatedBy(com.example.demo.model.User user);

    java.util.Optional<Event> findByExternalId(String externalId);
    List<Event> findByDateBetweenOrderByDateAsc(java.time.LocalDateTime from, java.time.LocalDateTime to);
    List<Event> findByCityAndDateBetweenOrderByDateAsc(String city, java.time.LocalDateTime from, java.time.LocalDateTime to);

    // Weekly "cerca compagni" proposals that need rolling to next week.
    List<Event> findByExternalIdStartingWithAndArchivedFalseAndDateBefore(
            String externalIdPrefix, java.time.LocalDateTime before);

    List<Event> findByExternalIdStartingWithAndCityAndArchivedFalseAndDateGreaterThanEqualOrderByDateAsc(
            String externalIdPrefix, String city, java.time.LocalDateTime from);
}
