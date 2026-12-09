-- Flyway migration V10: cross-device activity streak (Tranche 2)
-- One row per (user, day). Replaces the localStorage-only streak ("on this device").

CREATE TABLE user_activity (
    id          BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id     BIGINT NOT NULL,
    active_date DATE   NOT NULL,

    CONSTRAINT fk_user_activity_user
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,

    -- Idempotent ping: a user can only have one row per day
    CONSTRAINT uq_user_activity UNIQUE (user_id, active_date)
);

CREATE INDEX idx_user_activity_user_date ON user_activity (user_id, active_date);
