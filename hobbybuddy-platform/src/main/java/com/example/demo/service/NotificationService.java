package com.example.demo.service;

import com.example.demo.model.AppNotification;
import com.example.demo.model.AutomationLog;
import com.example.demo.model.User;
import com.example.demo.repository.AppNotificationRepository;
import com.example.demo.repository.AutomationLogRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;

/**
 * Batch3 automations channel rules (anti-spam by construction):
 * - In-app notification: default channel, one per dedupKey, ever.
 * - Email: ONLY if the user opted in (emailNotificationsOptIn, or
 *   weeklyDigestOptIn for digest kinds), one per dedupKey, and a hard
 *   frequency cap of {@value #EMAIL_CAP_PER_WEEK} automation emails per
 *   rolling 7 days. Transactional mail (verify/reset) is untouched.
 * Never throws into callers: a failed notification must not fail a match,
 * a message or an RSVP.
 */
@Service
public class NotificationService {
    private static final Logger logger = LoggerFactory.getLogger(NotificationService.class);
    static final int EMAIL_CAP_PER_WEEK = 4;

    private final AppNotificationRepository notifications;
    private final AutomationLogRepository automationLog;
    private final JavaMailSender mailSender;

    @Value("${app.email.from:noreply@hobbybuddy.com}")
    private String emailFrom;
    @Value("${app.frontend-url:https://hobbybuddy.vercel.app}")
    private String frontendUrl;

    public NotificationService(AppNotificationRepository notifications,
                               AutomationLogRepository automationLog,
                               JavaMailSender mailSender) {
        this.notifications = notifications;
        this.automationLog = automationLog;
        this.mailSender = mailSender;
    }

    /** In-app only. Returns true if newly created. */
    public boolean notifyInApp(User user, String type, String title, String body, String link, String dedupKey) {
        try {
            if (user == null || user.isSuspended() || notifications.existsByDedupKey(dedupKey)) return false;
            notifications.save(new AppNotification(user.getId(), type, title, body, link, dedupKey));
            return true;
        } catch (Exception e) {
            logger.warn("[Notify] in-app failed type={} user={}: {}", type, user == null ? null : user.getId(), e.getMessage());
            return false;
        }
    }

    /** In-app + email when opted in and under the weekly cap. */
    public void notify(User user, String type, String title, String body, String link, String dedupKey) {
        notifyInApp(user, type, title, body, link, dedupKey);
        emailIfAllowed(user, type, title, body, link, dedupKey, false);
    }

    /** Digest kinds additionally require the weekly-digest opt-in. */
    public void notifyDigest(User user, String type, String title, String body, String link, String dedupKey) {
        notifyInApp(user, type, title, body, link, dedupKey);
        emailIfAllowed(user, type, title, body, link, dedupKey, true);
    }

    private void emailIfAllowed(User user, String kind, String title, String body, String link,
                                String dedupKey, boolean digest) {
        try {
            if (user == null || user.isSuspended() || !user.isEmailVerified()) return;
            if (!user.isEmailNotificationsOptIn()) return;
            if (digest && !user.isWeeklyDigestOptIn()) return;
            String emailKey = "email:" + dedupKey;
            if (automationLog.existsByDedupKey(emailKey)) return;
            long sentThisWeek = automationLog.countByUserIdAndSentAtAfter(
                    user.getId(), LocalDateTime.now().minusDays(7));
            if (sentThisWeek >= EMAIL_CAP_PER_WEEK) {
                logger.info("[Notify] email cap reached user={} kind={}", user.getId(), kind);
                return;
            }
            SimpleMailMessage msg = new SimpleMailMessage();
            msg.setFrom(emailFrom);
            msg.setTo(user.getEmail());
            msg.setSubject(title + " — HobbyBuddy");
            msg.setText((body == null ? "" : body + "\n\n")
                    + frontendUrl + (link == null ? "" : link)
                    + "\n\nRicevi questa email perché hai attivato le notifiche in HobbyBuddy. "
                    + "Puoi disattivarle dal tuo profilo.");
            mailSender.send(msg);
            automationLog.save(new AutomationLog(user.getId(), kind, emailKey));
        } catch (Exception e) {
            logger.warn("[Notify] email failed kind={} user={}: {}", kind, user == null ? null : user.getId(), e.getMessage());
        }
    }
}
