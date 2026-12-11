package com.example.demo.repository;

import com.example.demo.model.UserActivity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.List;

@Repository
public interface UserActivityRepository extends JpaRepository<UserActivity, Long> {

    boolean existsByUserIdAndActiveDate(Long userId, LocalDate activeDate);

    /** All active days for a user, newest first — used to compute streaks. */
    List<UserActivity> findByUserIdOrderByActiveDateDesc(Long userId);

    /** Active days of a given week (inclusive), for the weekly streak view. */
    List<UserActivity> findByUserIdAndActiveDateBetween(Long userId, LocalDate from, LocalDate to);
}
