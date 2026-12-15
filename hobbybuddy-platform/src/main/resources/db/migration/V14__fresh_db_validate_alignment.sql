-- Flyway migration V14: align fresh-database schema with the JPA
-- entities so a from-scratch migrate can boot with ddl-auto=validate.
--
-- Two gaps that only exist on a fresh database (live TiDB was shaped
-- by Hibernate ddl-auto=update and already matches the entities):
--
-- 1. `hobby` table missing. The Hobby entity + HobbyRepository map
--    table `hobby` (id, category, name), but no migration creates it:
--    V1 created a legacy `hobbies` table (id, user_id, name) instead.
--    Live, Hibernate created `hobby`; fresh, Hibernate validate fails
--    with "missing table [hobby]". CREATE TABLE IF NOT EXISTS is a
--    no-op live and creates the table fresh. The legacy `hobbies`
--    table is left in place (harmless orphan, dropping is destructive).
--
-- 2. password_reset_tokens.token_hash_sha256 type. V5 creates it as
--    CHAR(64); the entity maps length=64 String, i.e. VARCHAR(64),
--    which is also what live has (Hibernate-created). Hibernate
--    validate compares JDBC type codes and flags CHAR vs VARCHAR as
--    "wrong column type". MODIFY converges fresh to VARCHAR(64);
--    on live it rewrites the column to its existing definition
--    (metadata-only on TiDB, unique index preserved).

CREATE TABLE IF NOT EXISTS hobby (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    category VARCHAR(255),
    name VARCHAR(255)
);

ALTER TABLE password_reset_tokens
    MODIFY COLUMN token_hash_sha256 VARCHAR(64) NOT NULL;
