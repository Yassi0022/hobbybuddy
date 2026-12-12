-- Flyway migration V13: unique (event_id, user_id) on event_participants.
--
-- V7 creates this join table with a composite PRIMARY KEY, but the live
-- table predates Flyway enforcement (Hibernate ddl-auto=update created
-- schema in production), so the uniqueness the join flow relies on may
-- not actually exist there. Without it, two concurrent joins by the
-- same user can insert duplicate participation rows (check-then-save
-- race in EventsController.joinEvent).
--
-- Guarded with IF NOT EXISTS (TiDB syntax, same approach as V12) so it
-- is a no-op where an equivalent index/key already exists. If duplicate
-- rows somehow already exist, this migration will fail loudly instead
-- of silently keeping corrupt participations — dedupe first, then
-- repair. Fresh-database caveat: a from-scratch Flyway run still fails
-- earlier at V11 (its UPDATE assumes events.location, created in V12);
-- that pre-existing issue needs a Flyway repair/baseline decision and
-- V11 must not be edited (checksum). Live TiDB is unaffected.

CREATE UNIQUE INDEX IF NOT EXISTS uk_event_participants_event_user
    ON event_participants (event_id, user_id);
