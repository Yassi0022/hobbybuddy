-- Flyway migration V9: read receipts + attachments on messages (Tranche 2)
-- Additive only; existing rows get message_type='TEXT' and read_at NULL (unread).

ALTER TABLE messages
    ADD COLUMN read_at DATETIME NULL,
    ADD COLUMN message_type VARCHAR(20) NOT NULL DEFAULT 'TEXT',
    ADD COLUMN attachment_url VARCHAR(1024) NULL,
    ADD COLUMN attachment_name VARCHAR(255) NULL,
    ADD COLUMN attachment_content_type VARCHAR(128) NULL,
    ADD COLUMN attachment_size BIGINT NULL;

-- Fast unread-count look-ups per receiver (inbox badges, read receipts)
CREATE INDEX idx_messages_receiver_unread ON messages (receiver_id, read_at);
CREATE INDEX idx_messages_receiver_sender ON messages (receiver_id, sender_id, read_at);
