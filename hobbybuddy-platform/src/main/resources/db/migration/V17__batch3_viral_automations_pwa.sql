-- Batch3: public profile opt-in, notification prefs, moderation suspension,
-- in-app notifications + automation dedup/cap log, moderation audit,
-- post-event feedback, invite landing (quiz/event).
ALTER TABLE users ADD COLUMN public_profile_opt_in BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE users ADD COLUMN public_slug VARCHAR(80) NULL;
ALTER TABLE users ADD UNIQUE KEY uq_users_public_slug (public_slug);
ALTER TABLE users ADD COLUMN email_notifications_opt_in BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE users ADD COLUMN weekly_digest_opt_in BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE users ADD COLUMN suspended BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE invite_tokens ADD COLUMN landing VARCHAR(24) NULL;
ALTER TABLE invite_tokens ADD COLUMN event_id BIGINT NULL;
CREATE TABLE app_notifications (
  id BIGINT AUTO_INCREMENT PRIMARY KEY, user_id BIGINT NOT NULL,
  type VARCHAR(48) NOT NULL, title VARCHAR(160) NOT NULL, body VARCHAR(600) NULL,
  link VARCHAR(300) NULL, dedup_key VARCHAR(200) NOT NULL UNIQUE,
  read_at DATETIME NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_notif_user (user_id, created_at));
CREATE TABLE automation_log (
  id BIGINT AUTO_INCREMENT PRIMARY KEY, user_id BIGINT NOT NULL,
  kind VARCHAR(48) NOT NULL, dedup_key VARCHAR(200) NOT NULL UNIQUE,
  sent_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_auto_user (user_id, sent_at));
CREATE TABLE moderation_audit (
  id BIGINT AUTO_INCREMENT PRIMARY KEY, report_id BIGINT NOT NULL, admin_id BIGINT NOT NULL,
  action VARCHAR(48) NOT NULL, note VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE event_feedback (
  id BIGINT AUTO_INCREMENT PRIMARY KEY, event_id BIGINT NOT NULL, user_id BIGINT NOT NULL,
  rating VARCHAR(24) NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_event_feedback (event_id, user_id));
