-- V15: Batch 1 P0 trust & funnel.
-- user_blocks / user_reports: in-app safety for real-life meetings.
-- funnel_events: privacy-safe aggregate funnel measurement. No IP, no
-- email, no user id: only a SHA-256 hash of a random per-session id the
-- browser generates, the event name and the path. Rows are for counting
-- visit -> quiz_start -> quiz_complete -> registration_complete.
CREATE TABLE IF NOT EXISTS user_blocks (
    blocker_id BIGINT NOT NULL,
    blocked_id BIGINT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (blocker_id, blocked_id),
    CONSTRAINT fk_user_blocks_blocker FOREIGN KEY (blocker_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_user_blocks_blocked FOREIGN KEY (blocked_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX idx_user_blocks_blocked ON user_blocks (blocked_id);

CREATE TABLE IF NOT EXISTS user_reports (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    reporter_id BIGINT NULL,
    reported_id BIGINT NULL,
    reason VARCHAR(64) NOT NULL,
    details VARCHAR(1000) NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'OPEN',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_user_reports_reporter FOREIGN KEY (reporter_id) REFERENCES users(id) ON DELETE SET NULL,
    CONSTRAINT fk_user_reports_reported FOREIGN KEY (reported_id) REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX idx_user_reports_reported ON user_reports (reported_id, created_at);
CREATE INDEX idx_user_reports_status ON user_reports (status, created_at);

CREATE TABLE IF NOT EXISTS funnel_events (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    event_name VARCHAR(64) NOT NULL,
    session_hash VARCHAR(64) NOT NULL,
    path VARCHAR(255) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_funnel_events_name_created ON funnel_events (event_name, created_at);
