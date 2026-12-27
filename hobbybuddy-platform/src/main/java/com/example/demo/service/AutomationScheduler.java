package com.example.demo.service;

import com.example.demo.model.Event;
import com.example.demo.model.MatchRequest;
import com.example.demo.model.Message;
import com.example.demo.model.User;
import com.example.demo.repository.EventRepository;
import com.example.demo.repository.MatchRequestRepository;
import com.example.demo.repository.MessageRepository;
import com.example.demo.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Batch3 automations, prudent on the free tier: one pass every 30 minutes
 * (Render free sleeps when idle, so passes simply happen while awake;
 * dedup keys make every pass idempotent and catch-up safe). All email goes
 * through NotificationService opt-in + weekly cap. Kill-switch:
 * app.automations.enabled=false.
 */
@Component
public class AutomationScheduler {
    private static final Logger logger = LoggerFactory.getLogger(AutomationScheduler.class);
    private static final ZoneId ROME = ZoneId.of("Europe/Rome");
    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("EEEE d MMMM", Locale.ITALIAN);

    private final EventRepository events;
    private final UserRepository users;
    private final MatchRequestRepository matches;
    private final MessageRepository messages;
    private final NotificationService notify;

    @Value("${app.automations.enabled:true}")
    private boolean enabled;

    public AutomationScheduler(EventRepository events, UserRepository users,
                               MatchRequestRepository matches, MessageRepository messages,
                               NotificationService notify) {
        this.events = events; this.users = users; this.matches = matches;
        this.messages = messages; this.notify = notify;
    }

    @Scheduled(fixedDelay = 30 * 60 * 1000L, initialDelay = 2 * 60 * 1000L)
    @Transactional
    public void run() {
        if (!enabled) return;
        try { rsvpReminders(); } catch (Exception e) { logger.warn("[Auto] rsvp: {}", e.getMessage()); }
        try { postEventFeedback(); } catch (Exception e) { logger.warn("[Auto] feedback: {}", e.getMessage()); }
        try { antiGhosting(); } catch (Exception e) { logger.warn("[Auto] ghosting: {}", e.getMessage()); }
        try { profileNudge(); } catch (Exception e) { logger.warn("[Auto] profile: {}", e.getMessage()); }
        try { unreadDigest(); } catch (Exception e) { logger.warn("[Auto] unread: {}", e.getMessage()); }
        try { weeklyDigestAndWeekend(); } catch (Exception e) { logger.warn("[Auto] digest: {}", e.getMessage()); }
    }

    private Set<User> attendees(Event e) {
        Set<User> out = new HashSet<>(e.getParticipants());
        if (e.getCreatedBy() != null) out.add(e.getCreatedBy());
        return out;
    }

    /** RSVP reminders 24h and 2h before, to people who said "ci vengo". */
    void rsvpReminders() {
        LocalDateTime now = LocalDateTime.now(ROME);
        for (Event e : events.findByDateBetweenOrderByDateAsc(now.plusHours(20), now.plusHours(28))) {
            for (User u : attendees(e)) {
                notify.notify(u, "rsvp_24h", "Domani: " + e.getTitle(),
                        "Ci vediamo " + DAY.format(e.getDate()) + (e.getMeetingPoint() != null
                                ? ". Punto d'incontro: " + e.getMeetingPoint() : "."),
                        "/events/" + e.getId(), "rsvp24:" + e.getId() + ":" + u.getId());
            }
        }
        for (Event e : events.findByDateBetweenOrderByDateAsc(now.plusMinutes(60), now.plusHours(3))) {
            for (User u : attendees(e)) {
                notify.notify(u, "rsvp_2h", "Tra poco: " + e.getTitle(),
                        (e.getMeetingPoint() != null ? "Punto d'incontro: " + e.getMeetingPoint() + ". " : "")
                                + "Porta un amico se vuoi: in compagnia è meglio.",
                        "/events/" + e.getId(), "rsvp2:" + e.getId() + ":" + u.getId());
            }
        }
    }

    /** One gentle feedback prompt after an event you attended. */
    void postEventFeedback() {
        LocalDateTime now = LocalDateTime.now(ROME);
        for (Event e : events.findByDateBetweenOrderByDateAsc(now.minusHours(30), now.minusHours(2))) {
            for (User u : attendees(e)) {
                notify.notifyInApp(u, "post_event_feedback", "Com'è andata a " + e.getTitle() + "?",
                        "Un tocco e ci aiuti a proporti le persone e gli eventi giusti.",
                        "/events/" + e.getId(), "feedback:" + e.getId() + ":" + u.getId());
            }
        }
    }

    /** Match confirmed 3+ days ago, zero messages: one kind nudge, never repeated. */
    void antiGhosting() {
        for (MatchRequest mr : matches.findConfirmedBefore(LocalDateTime.now(ROME).minusDays(3))) {
            Long a = mr.getRequester().getId(), b = mr.getCandidate().getId();
            if (messages.existsBySenderIdAndReceiverId(a, b) || messages.existsBySenderIdAndReceiverId(b, a)) continue;
            notify.notifyInApp(mr.getRequester(), "anti_ghosting",
                    "Un saluto a " + firstName(mr.getCandidate()) + "?",
                    "Avete hobby in comune: un primo messaggio breve basta, senza pressione.",
                    "/messages", "ghost:" + mr.getId() + ":" + a);
            notify.notifyInApp(mr.getCandidate(), "anti_ghosting",
                    "Un saluto a " + firstName(mr.getRequester()) + "?",
                    "Avete hobby in comune: un primo messaggio breve basta, senza pressione.",
                    "/messages", "ghost:" + mr.getId() + ":" + b);
        }
    }

    /** Exactly one nudge, ever, for an incomplete profile. */
    void profileNudge() {
        for (User u : users.findByEmailVerifiedTrueAndSuspendedFalse()) {
            boolean incomplete = u.getCity() == null || u.getCity().isBlank()
                    || u.getHobbies() == null || u.getHobbies().isBlank() || u.getArchetype() == null;
            if (!incomplete) continue;
            notify.notifyInApp(u, "profile_incomplete", "Completa il tuo profilo",
                    "Città, hobby e quiz: è così che troviamo le persone giuste per te a Palermo.",
                    "/profile", "profile-nudge:" + u.getId());
        }
    }

    /** Unread messages older than 4h: at most one digest per day per user. */
    void unreadDigest() {
        Set<Long> receivers = new HashSet<>();
        for (Message m : messages.findByReadAtIsNullAndTimestampBefore(LocalDateTime.now().minusHours(4))) {
            receivers.add(m.getReceiverId());
        }
        String today = LocalDate.now(ROME).toString();
        for (Long id : receivers) {
            users.findById(id).ifPresent(u -> notify.notify(u, "unread_digest",
                    "Hai messaggi da leggere su HobbyBuddy",
                    "Qualcuno ti ha scritto: rispondi quando vuoi, senza fretta.",
                    "/messages", "unread:" + id + ":" + today));
        }
    }

    /**
     * Weekly Palermo digest (Mon morning) and weekend reactivation (Fri
     * afternoon): opt-in only, and ONLY when real upcoming Palermo events
     * exist — no content, no message.
     */
    void weeklyDigestAndWeekend() {
        LocalDateTime now = LocalDateTime.now(ROME);
        boolean monday = now.getDayOfWeek() == DayOfWeek.MONDAY && now.getHour() >= 9 && now.getHour() < 13;
        boolean friday = now.getDayOfWeek() == DayOfWeek.FRIDAY && now.getHour() >= 16 && now.getHour() < 20;
        if (!monday && !friday) return;
        List<Event> upcoming = events.findByCityAndDateBetweenOrderByDateAsc(
                "Palermo", now, now.plusDays(monday ? 7 : 3));
        if (upcoming.isEmpty()) return;
        StringBuilder body = new StringBuilder(monday
                ? "Questa settimana a Palermo:\n" : "Questo weekend a Palermo:\n");
        upcoming.stream().limit(3).forEach(e -> body.append("• ").append(e.getTitle())
                .append(" — ").append(DAY.format(e.getDate())).append("\n"));
        body.append("Trova chi ci va con te.");
        String week = now.getYear() + "-W" + now.get(java.time.temporal.WeekFields.ISO.weekOfWeekBasedYear());
        for (User u : users.findByWeeklyDigestOptInTrueAndEmailVerifiedTrue()) {
            notify.notifyDigest(u, monday ? "weekly_digest" : "weekend_reactivation",
                    monday ? "La tua settimana a Palermo" : "Weekend a Palermo: non andarci da solo",
                    body.toString(), "/events?city=Palermo",
                    (monday ? "digest:" : "weekend:") + week + ":" + u.getId());
        }
    }

    static String firstName(User u) {
        if (u == null || u.getName() == null || u.getName().isBlank()) return "il tuo buddy";
        return u.getName().trim().split("\\s+")[0];
    }
}
