-- Flyway migration V12: schema-drift columns (P1 item 9).
--
-- The V1 schema is missing columns the JPA entities map, so a fresh
-- `ddl-auto=validate` database fails to start. In production the live
-- tables were created by Hibernate with `ddl-auto=update`, so these
-- columns ALREADY EXIST there — every statement below is therefore
-- guarded with IF NOT EXISTS and is a no-op on the live database.
--
-- Syntax note: `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` is supported
-- by TiDB (see the ALTER TABLE grammar: ADD ColumnKeywordOpt IfNotExists)
-- and by H2. Plain MySQL 8 does NOT support IF NOT EXISTS on ADD COLUMN,
-- so this migration must only run against TiDB (production) or H2
-- (tests, where Flyway is disabled anyway). One statement per column:
-- older TiDB versions reject adding several columns in a single ALTER.
--
-- Columns added (12):
--   events   (7): hobby_category, location, latitude, longitude, date,
--                 max_participants, created_at
--   posts    (4): image_url, hobby_category, likes_count, comments_count
--   messages (1): timestamp  (V1 has `sent_at`, a different name; the
--                 Message entity maps `timestamp` with no @Column(name=...))
--
-- NOT NULL columns carry a DEFAULT so existing rows backfill instead of
-- failing. The defaults mirror the values the application already uses
-- when creating rows (Event: hobbyCategory 'Social', maxParticipants 20;
-- Post: counts 0).
--
-- Orphan columns `events.start_time` / `events.end_time` (V1) are NOT
-- dropped here: the entity never had them, they hold no data the app
-- reads, and dropping columns is destructive. They are harmless leftovers.
--
-- Invite-token hash migration (P1 item 5): invite tokens used to be
-- stored raw; they are now stored as SHA-256 hex. Any row still holding
-- a raw UUID (36 chars incl. dashes) is hashed in place so outstanding
-- invite links keep working. Rows already holding a 64-char hex hash
-- are left untouched.

-- ── events ─────────────────────────────────────────────────────────────
ALTER TABLE events ADD COLUMN IF NOT EXISTS hobby_category VARCHAR(255) NOT NULL DEFAULT 'Social';
ALTER TABLE events ADD COLUMN IF NOT EXISTS location VARCHAR(255) NOT NULL DEFAULT '';
ALTER TABLE events ADD COLUMN IF NOT EXISTS latitude DOUBLE NULL;
ALTER TABLE events ADD COLUMN IF NOT EXISTS longitude DOUBLE NULL;
ALTER TABLE events ADD COLUMN IF NOT EXISTS date DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE events ADD COLUMN IF NOT EXISTS max_participants INT NOT NULL DEFAULT 20;
ALTER TABLE events ADD COLUMN IF NOT EXISTS created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- ── posts ──────────────────────────────────────────────────────────────
ALTER TABLE posts ADD COLUMN IF NOT EXISTS image_url VARCHAR(255) NULL;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS hobby_category VARCHAR(255) NULL;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS likes_count INT NOT NULL DEFAULT 0;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS comments_count INT NOT NULL DEFAULT 0;

-- ── messages ───────────────────────────────────────────────────────────
ALTER TABLE messages ADD COLUMN IF NOT EXISTS timestamp DATETIME NULL DEFAULT CURRENT_TIMESTAMP;

-- ── invite tokens: hash any still-raw UUIDs in place ───────────────────
UPDATE invite_tokens
SET token_hash = SHA2(token_hash, 256)
WHERE CHAR_LENGTH(token_hash) = 36;
