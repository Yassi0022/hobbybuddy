-- Flyway migration V11: separate normalized city from free-text venue on events.
--
-- Before this migration the `location` column held whatever the user typed
-- (often a venue name like "Villa Borghese, Roma") while every query filtered
-- with `location = :city` on the normalized city ("Rome"). Any event whose
-- venue text differed from the city name could never appear in any list, so
-- created events vanished after creation.
--
-- `city` is the normalized city used for filtering; `location` stays the
-- venue free text shown to users. Backfill maps the venue text (or the
-- creator's stored city) to the canonical English name for the well-known
-- Italian cities; anything else keeps the location text as-is so no row is
-- left without a city.
ALTER TABLE events ADD COLUMN city VARCHAR(255);

UPDATE events
SET city = CASE
    WHEN LOWER(location) LIKE '%roma%' OR LOWER(location) LIKE '%rome%' THEN 'Rome'
    WHEN LOWER(location) LIKE '%milan%' THEN 'Milan'
    WHEN LOWER(location) LIKE '%napoli%' OR LOWER(location) LIKE '%naples%' THEN 'Naples'
    WHEN LOWER(location) LIKE '%torino%' OR LOWER(location) LIKE '%turin%' THEN 'Turin'
    WHEN LOWER(location) LIKE '%firenze%' OR LOWER(location) LIKE '%florence%' THEN 'Florence'
    WHEN LOWER(location) LIKE '%venezia%' OR LOWER(location) LIKE '%venice%' THEN 'Venice'
    WHEN LOWER(location) LIKE '%bologna%' THEN 'Bologna'
    WHEN LOWER(location) LIKE '%palermo%' THEN 'Palermo'
    WHEN LOWER(location) LIKE '%catania%' THEN 'Catania'
    ELSE location
END;
