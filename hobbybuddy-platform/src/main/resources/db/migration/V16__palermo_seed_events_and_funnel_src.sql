-- V16: Batch 2 — catchy Palermo landing + core event utility.
-- 1) Curated seed events (verified 27/12/2026, see SEED_EVENTI_PALERMO.md)
--    become first-class rows: public detail page, RSVP in app, meeting
--    point, official ticket/info link. HobbyBuddy never sells tickets.
--    Otello (Teatro Biondo) is deliberately NOT seeded: its first-replica
--    time was not confirmed on the official theatre site.
--    Prices are published only where verified on an official/ticketing
--    source; otherwise price_label is NULL and the UI says to check the
--    official site (Pupo included).
-- 2) events.created_by_id becomes nullable: seed/external rows have no
--    user host, and inventing one would fake a host face.
-- 3) users.event_visibility_consent: a participant's first name is shown
--    on an event only after they join with the in-app notice (consent),
--    never for pre-existing rows by default.
-- 4) funnel_events.src: privacy-safe acquisition channel (?src=...),
--    allowlisted/sanitized in FunnelController, no query string stored.
-- 5) external_api_usage: hard monthly call cap for external providers
--    (JamBase internal cap 800/month, below the 1,000 free tier).
ALTER TABLE events MODIFY created_by_id BIGINT NULL;
ALTER TABLE events ADD COLUMN IF NOT EXISTS external_id VARCHAR(128) NULL;
ALTER TABLE events ADD COLUMN IF NOT EXISTS source_name VARCHAR(255) NULL;
ALTER TABLE events ADD COLUMN IF NOT EXISTS external_url VARCHAR(1024) NULL;
ALTER TABLE events ADD COLUMN IF NOT EXISTS meeting_point VARCHAR(255) NULL;
ALTER TABLE events ADD COLUMN IF NOT EXISTS price_label VARCHAR(128) NULL;
ALTER TABLE events ADD COLUMN IF NOT EXISTS attribution VARCHAR(255) NULL;
CREATE INDEX idx_events_external_id ON events (external_id);
ALTER TABLE users ADD COLUMN IF NOT EXISTS event_visibility_consent BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE funnel_events ADD COLUMN IF NOT EXISTS src VARCHAR(64) NULL;
CREATE TABLE IF NOT EXISTS external_api_usage (
    provider VARCHAR(64) NOT NULL,
    period_yyyy_mm VARCHAR(7) NOT NULL,
    calls INT NOT NULL DEFAULT 0,
    PRIMARY KEY (provider, period_yyyy_mm)
);

INSERT INTO events (title, description, hobby_category, location, city, date, max_participants, created_by_id, created_at, external_id, source_name, external_url, meeting_point, price_label, attribution)
SELECT 'Joan Miró: per poi arrivare all''anima (mostra)', 'Mostra al Real Albergo delle Povere, aperta fino al 14 marzo 2027 (mar-ven 9-18, sab/festivi 9-13, lun chiuso). Questo è il ritrovo di gruppo proposto su HobbyBuddy: l''orario della mostra è quello del museo. Biglietti e info sul sito ufficiale: HobbyBuddy non vende biglietti.', 'Arte e mostre', 'Real Albergo delle Povere, Corso Calatafimi 217, Palermo', 'Palermo', '2027-01-10 10:30:00', 20, NULL, CURRENT_TIMESTAMP, 'seed:pa-20270110-miro', 'RISO Museo regionale', 'https://www.museoartecontemporanea.it/event/joan-miro/', 'Ritrovo 10:30 all''ingresso del Real Albergo delle Povere', 'da 8 €', 'Fonte: RISO Museo regionale'
WHERE NOT EXISTS (SELECT 1 FROM events WHERE external_id = 'seed:pa-20270110-miro');

INSERT INTO events (title, description, hobby_category, location, city, date, max_participants, created_by_id, created_at, external_id, source_name, external_url, meeting_point, price_label, attribution)
SELECT 'Concerto di Capodanno — Orchestra Sinfonica Siciliana', 'Concerto di Capodanno dell''Orchestra Sinfonica Siciliana, dir. Christian Arming, al Teatro Politeama Garibaldi. Biglietti e info sul sito ufficiale: HobbyBuddy non vende biglietti.', 'Musica classica', 'Teatro Politeama Garibaldi, Via Turati 2, Palermo', 'Palermo', '2027-01-01 18:00:00', 20, NULL, CURRENT_TIMESTAMP, 'seed:pa-20270101-capodanno-politeama', 'Orchestra Sinfonica Siciliana', 'https://orchestrasinfonicasiciliana.it/en', 'Ritrovo 17:30 nel foyer', NULL, 'Fonte: Orchestra Sinfonica Siciliana'
WHERE NOT EXISTS (SELECT 1 FROM events WHERE external_id = 'seed:pa-20270101-capodanno-politeama');

INSERT INTO events (title, description, hobby_category, location, city, date, max_participants, created_by_id, created_at, external_id, source_name, external_url, meeting_point, price_label, attribution)
SELECT 'Concerto di Capodanno — Teatro Massimo', 'Concerto di Capodanno di Orchestra e Coro del Teatro Massimo, dir. Diego Matheuz. Biglietti e info sul sito ufficiale: HobbyBuddy non vende biglietti.', 'Musica classica', 'Teatro Massimo (Sala Grande), Piazza Verdi, Palermo', 'Palermo', '2027-01-01 18:30:00', 20, NULL, CURRENT_TIMESTAMP, 'seed:pa-20270101-capodanno-massimo', 'Teatro Massimo', 'https://www.teatromassimo.it/la-stagione-2026-27/', 'Ritrovo 18:00 in piazza Verdi', 'da 35 €', 'Fonte: Teatro Massimo'
WHERE NOT EXISTS (SELECT 1 FROM events WHERE external_id = 'seed:pa-20270101-capodanno-massimo');

INSERT INTO events (title, description, hobby_category, location, city, date, max_participants, created_by_id, created_at, external_id, source_name, external_url, meeting_point, price_label, attribution)
SELECT 'Family Concert: Voci di donna — La forza di scegliere', 'Family Concert della rassegna Cori di Luce al Teatro Politeama Garibaldi. Biglietti e info sul sito ufficiale: HobbyBuddy non vende biglietti.', 'Musica corale', 'Teatro Politeama Garibaldi, Via Turati 2, Palermo', 'Palermo', '2027-01-03 18:30:00', 20, NULL, CURRENT_TIMESTAMP, 'seed:pa-20270103-voci-di-donna', 'Orchestra Sinfonica Siciliana', 'https://orchestrasinfonicasiciliana.it/it/attivita/giovani-e-scuole-altre-attivita/family-concert-2', 'Ritrovo 18:00 nel foyer', NULL, 'Fonte: Orchestra Sinfonica Siciliana'
WHERE NOT EXISTS (SELECT 1 FROM events WHERE external_id = 'seed:pa-20270103-voci-di-donna');

INSERT INTO events (title, description, hobby_category, location, city, date, max_participants, created_by_id, created_at, external_id, source_name, external_url, meeting_point, price_label, attribution)
SELECT 'Prospettive Sonore — Squeo, Nakariakov, Siravo', 'Concerto dell''Orchestra Sinfonica Siciliana con Daniele Squeo, Sergei Nakariakov (tromba) ed Edoardo Siravo. Replica il 9 gennaio alle 17:30. Biglietti e info sul sito ufficiale.', 'Musica classica', 'Teatro Politeama Garibaldi, Via Turati 2, Palermo', 'Palermo', '2027-01-08 20:30:00', 20, NULL, CURRENT_TIMESTAMP, 'seed:pa-20270108-prospettive-sonore', 'Orchestra Sinfonica Siciliana', 'https://orchestrasinfonicasiciliana.it/en', 'Ritrovo 20:00 nel foyer', NULL, 'Fonte: Orchestra Sinfonica Siciliana'
WHERE NOT EXISTS (SELECT 1 FROM events WHERE external_id = 'seed:pa-20270108-prospettive-sonore');

INSERT INTO events (title, description, hobby_category, location, city, date, max_participants, created_by_id, created_at, external_id, source_name, external_url, meeting_point, price_label, attribution)
SELECT 'Palermo–Empoli (Serie B)', 'Palermo-Empoli, 20a giornata di Serie B, allo Stadio Renzo Barbera. Biglietti nominativi: ognuno compra il proprio sul canale ufficiale del Palermo FC.', 'Sport e calcio', 'Stadio Renzo Barbera, Viale del Fante, Palermo', 'Palermo', '2027-01-09 17:15:00', 20, NULL, CURRENT_TIMESTAMP, 'seed:pa-20270109-palermo-empoli', 'Palermo FC', 'https://www.palermofc.com/it/news/palermo-empoli-info-biglietti-2', 'Ritrovo 16:15 fuori dallo stadio', 'da 23 €', 'Fonte: Palermo FC'
WHERE NOT EXISTS (SELECT 1 FROM events WHERE external_id = 'seed:pa-20270109-palermo-empoli');

INSERT INTO events (title, description, hobby_category, location, city, date, max_participants, created_by_id, created_at, external_id, source_name, external_url, meeting_point, price_label, attribution)
SELECT 'Non dirmi che hai paura (teatro musicale e danza)', 'Teatro musicale e danza con musiche di Peter Gabriel al Teatro Massimo. Repliche il 10 e 12 gennaio. Biglietti sul canale ufficiale: HobbyBuddy non vende biglietti.', 'Teatro e danza', 'Teatro Massimo (Sala Grande), Piazza Verdi, Palermo', 'Palermo', '2027-01-09 20:00:00', 20, NULL, CURRENT_TIMESTAMP, 'seed:pa-20270109-non-dirmi-che-hai-paura', 'Teatro Massimo / TicketOne', 'https://www.ticketone.it/event/non-dirmi-che-hai-paura-teatro-massimo-di-palermo-teatro-massimo-22431753/?inApp=true', 'Ritrovo 19:30 in piazza Verdi', 'da 19,80 €', 'Fonte: Teatro Massimo / TicketOne'
WHERE NOT EXISTS (SELECT 1 FROM events WHERE external_id = 'seed:pa-20270109-non-dirmi-che-hai-paura');

INSERT INTO events (title, description, hobby_category, location, city, date, max_participants, created_by_id, created_at, external_id, source_name, external_url, meeting_point, price_label, attribution)
SELECT 'Memoria e Modernità — Mastrangelo, Moon', 'Concerto dell''Orchestra Sinfonica Siciliana: Fabio Mastrangelo e Arsenii Moon al pianoforte. Biglietti e info sul sito ufficiale.', 'Musica classica', 'Teatro Politeama Garibaldi, Via Turati 2, Palermo', 'Palermo', '2027-01-15 20:30:00', 20, NULL, CURRENT_TIMESTAMP, 'seed:pa-20270115-memoria-modernita', 'Orchestra Sinfonica Siciliana', 'https://orchestrasinfonicasiciliana.it/en', 'Ritrovo 20:00 nel foyer', NULL, 'Fonte: Orchestra Sinfonica Siciliana'
WHERE NOT EXISTS (SELECT 1 FROM events WHERE external_id = 'seed:pa-20270115-memoria-modernita');

INSERT INTO events (title, description, hobby_category, location, city, date, max_participants, created_by_id, created_at, external_id, source_name, external_url, meeting_point, price_label, attribution)
SELECT 'Fabio Biondi – Beethoven (Sinfonie n. 4 e n. 6)', 'Fabio Biondi dirige le Sinfonie n. 4 e n. 6 di Beethoven al Teatro Massimo. Biglietti e info sul sito ufficiale: HobbyBuddy non vende biglietti.', 'Musica classica', 'Teatro Massimo, Piazza Verdi, Palermo', 'Palermo', '2027-01-17 20:30:00', 20, NULL, CURRENT_TIMESTAMP, 'seed:pa-20270117-fabio-biondi', 'Teatro Massimo', 'https://www.teatromassimo.it/la-stagione-2026-27/', 'Ritrovo 20:00 in piazza Verdi', NULL, 'Fonte: Teatro Massimo'
WHERE NOT EXISTS (SELECT 1 FROM events WHERE external_id = 'seed:pa-20270117-fabio-biondi');

INSERT INTO events (title, description, hobby_category, location, city, date, max_participants, created_by_id, created_at, external_id, source_name, external_url, meeting_point, price_label, attribution)
SELECT 'Lezione di cucina vegetale + cena condivisa (gyoza)', 'Si cucina insieme e si cena insieme: lezione di cucina vegetale con gyoza da Spinno. Posti limitati, prezzo alto: controlla dettagli e prenotazione sulla pagina dell''organizzatore.', 'Cucina', 'Spinno, Via Marche 12, Palermo', 'Palermo', '2027-01-19 19:30:00', 20, NULL, CURRENT_TIMESTAMP, 'seed:pa-20270119-cucina-vegetale', 'Organizzatore su Eventbrite', 'https://www.eventbrite.com/e/lezione-di-cucina-vegetale-cena-condivisa-tickets-2006856615159?aff=ebdssbdestsearch', 'Ritrovo 19:15 in loco', '65 €', 'Fonte: Organizzatore su Eventbrite'
WHERE NOT EXISTS (SELECT 1 FROM events WHERE external_id = 'seed:pa-20270119-cucina-vegetale');

INSERT INTO events (title, description, hobby_category, location, city, date, max_participants, created_by_id, created_at, external_id, source_name, external_url, meeting_point, price_label, attribution)
SELECT 'Pupo 50… Storia di un equilibrista', 'Pupo live al Teatro al Massimo. Prezzo da verificare sulla pagina ufficiale di biglietteria: HobbyBuddy non vende biglietti.', 'Musica live', 'Teatro al Massimo, Piazza Giuseppe Verdi 9, Palermo', 'Palermo', '2027-01-20 21:00:00', 20, NULL, CURRENT_TIMESTAMP, 'seed:pa-20270120-pupo', 'TicketOne', 'https://www.ticketone.it/en/city/palermo-223/next-month/', 'Ritrovo 20:30 all''ingresso', NULL, 'Fonte: TicketOne'
WHERE NOT EXISTS (SELECT 1 FROM events WHERE external_id = 'seed:pa-20270120-pupo');

INSERT INTO events (title, description, hobby_category, location, city, date, max_participants, created_by_id, created_at, external_id, source_name, external_url, meeting_point, price_label, attribution)
SELECT 'Mastroianni. Ieri, Oggi, Sempre (mostra fotografica)', 'Mostra fotografica con 40 scatti alla GAM, visitabile fino al 31 gennaio 2027 (9:30-18:30, ultimo ingresso 17:30). Questo è il ritrovo di gruppo proposto su HobbyBuddy.', 'Fotografia e mostre', 'GAM — Galleria d''Arte Moderna, Via Sant''Anna 21, Palermo', 'Palermo', '2027-01-24 10:30:00', 20, NULL, CURRENT_TIMESTAMP, 'seed:pa-20270124-mastroianni', 'Comune di Palermo', 'https://turismo.comune.palermo.it/palermo-welcome-new-dettaglio.php?id=43417', 'Ritrovo 10:30 all''ingresso della GAM', 'Inclusa nel biglietto del museo', 'Fonte: Comune di Palermo'
WHERE NOT EXISTS (SELECT 1 FROM events WHERE external_id = 'seed:pa-20270124-mastroianni');

INSERT INTO events (title, description, hobby_category, location, city, date, max_participants, created_by_id, created_at, external_id, source_name, external_url, meeting_point, price_label, attribution)
SELECT 'Robert Doisneau — retrospettiva fotografica', 'Retrospettiva fotografica di Robert Doisneau a Palazzo Reale, visitabile fino al 5 aprile 2027. Questo è il ritrovo di gruppo proposto su HobbyBuddy. Biglietti sul canale ufficiale.', 'Fotografia e mostre', 'Palazzo Reale (Sale Duca di Montalto), Piazza del Parlamento 1, Palermo', 'Palermo', '2027-01-31 10:00:00', 20, NULL, CURRENT_TIMESTAMP, 'seed:pa-20270131-doisneau', 'Fondazione Federico II', 'https://www.federicosecondo.org/robert-doisneau-comunicato-stampa/', 'Ritrovo 10:00 all''ingresso di Palazzo Reale', NULL, 'Fonte: Fondazione Federico II'
WHERE NOT EXISTS (SELECT 1 FROM events WHERE external_id = 'seed:pa-20270131-doisneau');

INSERT INTO events (title, description, hobby_category, location, city, date, max_participants, created_by_id, created_at, external_id, source_name, external_url, meeting_point, price_label, attribution)
SELECT 'Macbeth di Verdi (dir. Riccardo Muti)', 'Macbeth di Verdi diretto da Riccardo Muti al Teatro Massimo, Turno Prime. Repliche il 7, 9, 11 e 13 febbraio. Biglietti sul canale ufficiale: HobbyBuddy non vende biglietti.', 'Opera', 'Teatro Massimo (Sala Grande), Piazza Verdi, Palermo', 'Palermo', '2027-02-05 19:00:00', 20, NULL, CURRENT_TIMESTAMP, 'seed:pa-20270205-macbeth', 'Teatro Massimo / TicketOne', 'https://www.ticketone.it/noapp/event/macbeth-teatro-massimo-di-palermo-teatro-massimo-22447107/', 'Ritrovo 18:30 in piazza Verdi', 'da 38,50 €', 'Fonte: Teatro Massimo / TicketOne'
WHERE NOT EXISTS (SELECT 1 FROM events WHERE external_id = 'seed:pa-20270205-macbeth');

INSERT INTO events (title, description, hobby_category, location, city, date, max_participants, created_by_id, created_at, external_id, source_name, external_url, meeting_point, price_label, attribution)
SELECT 'Recital Minasyan – Brownlee', 'Recital Minasyan-Brownlee al Teatro Massimo. Biglietti e info sul sito ufficiale: HobbyBuddy non vende biglietti.', 'Musica classica', 'Teatro Massimo, Piazza Verdi, Palermo', 'Palermo', '2027-02-14 20:30:00', 20, NULL, CURRENT_TIMESTAMP, 'seed:pa-20270214-recital', 'Teatro Massimo', 'https://www.teatromassimo.it/la-stagione-2026-27/', 'Ritrovo 20:00 in piazza Verdi', NULL, 'Fonte: Teatro Massimo'
WHERE NOT EXISTS (SELECT 1 FROM events WHERE external_id = 'seed:pa-20270214-recital');

INSERT INTO events (title, description, hobby_category, location, city, date, max_participants, created_by_id, created_at, external_id, source_name, external_url, meeting_point, price_label, attribution)
SELECT 'Gaetano D''Espinosa – Beethoven', 'Gaetano D''Espinosa dirige Beethoven al Teatro Massimo. Biglietti e info sul sito ufficiale: HobbyBuddy non vende biglietti.', 'Musica classica', 'Teatro Massimo, Piazza Verdi, Palermo', 'Palermo', '2027-02-20 20:30:00', 20, NULL, CURRENT_TIMESTAMP, 'seed:pa-20270220-despinosa', 'Teatro Massimo', 'https://www.teatromassimo.it/la-stagione-2026-27/', 'Ritrovo 20:00 in piazza Verdi', NULL, 'Fonte: Teatro Massimo'
WHERE NOT EXISTS (SELECT 1 FROM events WHERE external_id = 'seed:pa-20270220-despinosa');
