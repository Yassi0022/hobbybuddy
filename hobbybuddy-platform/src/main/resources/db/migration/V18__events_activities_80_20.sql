-- V18: events rethink 27/12/2026 (Yassine): 80% activities to DO
-- together, 20% culture to watch/visit. The V16 seed was mostly
-- theatre/concerts: wrong for HobbyBuddy.
-- 1) kind/activity facts/archived columns. Community rows default to
--    activity; seed culture classified explicitly below.
-- 2) Excess theatre/concert seed ARCHIVED (not deleted: audit/rollback),
--    kept culture = 3 exhibitions + Palermo-Empoli; cucina stays as the
--    one do-together seed. Result in feed: 17 activity / 4 culture.
-- 3) 16 weekly "cerca compagni" activity proposals for Palermo. Honest
--    model: no organizer, no invented participants; joining means
--    "ci sono". Slots roll weekly in EventsController.
-- Idempotent: inserts guarded by external_id, updates by external_id.
ALTER TABLE events ADD COLUMN IF NOT EXISTS kind VARCHAR(16) NOT NULL DEFAULT 'activity';
ALTER TABLE events ADD COLUMN IF NOT EXISTS archived BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE events ADD COLUMN IF NOT EXISTS level_label VARCHAR(64) NULL;
ALTER TABLE events ADD COLUMN IF NOT EXISTS duration_label VARCHAR(64) NULL;
ALTER TABLE events ADD COLUMN IF NOT EXISTS bring_label VARCHAR(255) NULL;
ALTER TABLE events ADD COLUMN IF NOT EXISTS recurring_label VARCHAR(128) NULL;

-- Classify V16 seed: everything culture except the cooking class.
UPDATE events SET kind = 'culture' WHERE external_id LIKE 'seed:%';
UPDATE events SET kind = 'activity', level_label = 'Tutti i livelli',
  duration_label = '~2 ore e mezza', bring_label = 'Solo appetito',
  recurring_label = NULL
  WHERE external_id = 'seed:pa-20270119-cucina-vegetale';

-- Archive excess theatre/concerts (kept: Miro, Mastroianni, Doisneau,
-- Palermo-Empoli). Archived rows never list; detail returns 404.
UPDATE events SET archived = TRUE WHERE external_id IN (
  'seed:pa-20270101-capodanno-politeama',
  'seed:pa-20270101-capodanno-massimo',
  'seed:pa-20270103-voci-di-donna',
  'seed:pa-20270108-prospettive-sonore',
  'seed:pa-20270109-non-dirmi-che-hai-paura',
  'seed:pa-20270115-memoria-modernita',
  'seed:pa-20270117-fabio-biondi',
  'seed:pa-20270120-pupo',
  'seed:pa-20270205-macbeth',
  'seed:pa-20270214-recital',
  'seed:pa-20270220-despinosa'
);


INSERT INTO events (title, description, hobby_category, location, city, date, max_participants, created_by_id, created_at, external_id, source_name, external_url, meeting_point, price_label, attribution, kind, archived, level_label, duration_label, bring_label, recurring_label)
SELECT 'Corsa insieme al Foro Italico', 'Giro facile sul lungomare, si corre insieme e si chiacchiera: nessuno resta indietro. Proposta HobbyBuddy ''cerca compagni'': non c''è un organizzatore, chi si unisce si coordina con gli altri. Slot settimanale: se passa, si rinnova alla settimana dopo.', 'Running', 'Foro Italico, Palermo', 'Palermo', '2027-01-02 09:00:00', 20, NULL, CURRENT_TIMESTAMP, 'proposal:pa-corsa-foro-italico', 'Proposta HobbyBuddy — cerca compagni', NULL, 'Ingresso Foro Italico lato Cala, 9:00', 'Gratis', 'Proposta della community, nessun organizzatore', 'activity', FALSE, 'Tutti i livelli, ritmo conversazione', '~1 ora', 'Scarpe da corsa, acqua', 'Ogni sabato 9:00'
WHERE NOT EXISTS (SELECT 1 FROM events WHERE external_id = 'proposal:pa-corsa-foro-italico');

INSERT INTO events (title, description, hobby_category, location, city, date, max_participants, created_by_id, created_at, external_id, source_name, external_url, meeting_point, price_label, attribution, kind, archived, level_label, duration_label, bring_label, recurring_label)
SELECT 'Camminata a Monte Pellegrino', 'Salita tranquilla e vista su Palermo, passo da passeggiata. Proposta HobbyBuddy ''cerca compagni'': non c''è un organizzatore, chi si unisce si coordina con gli altri. Slot settimanale: se passa, si rinnova alla settimana dopo.', 'Hiking', 'Monte Pellegrino, Palermo', 'Palermo', '2027-01-03 10:00:00', 20, NULL, CURRENT_TIMESTAMP, 'proposal:pa-camminata-monte-pellegrino', 'Proposta HobbyBuddy — cerca compagni', NULL, 'Parcheggio Santuario Santa Rosalia, 10:00', 'Gratis', 'Proposta della community, nessun organizzatore', 'activity', FALSE, 'Facile', '~2 ore', 'Scarpe comode, acqua, cappello', 'Ogni domenica 10:00'
WHERE NOT EXISTS (SELECT 1 FROM events WHERE external_id = 'proposal:pa-camminata-monte-pellegrino');

INSERT INTO events (title, description, hobby_category, location, city, date, max_participants, created_by_id, created_at, external_id, source_name, external_url, meeting_point, price_label, attribution, kind, archived, level_label, duration_label, bring_label, recurring_label)
SELECT 'Padel: cerco compagni di campo', 'Proposta per formare un gruppo padel settimanale: campo e orario si decidono insieme. Proposta HobbyBuddy ''cerca compagni'': non c''è un organizzatore, chi si unisce si coordina con gli altri. Slot settimanale: se passa, si rinnova alla settimana dopo.', 'Padel', 'Campi da padel da concordare, Palermo', 'Palermo', '2027-01-04 19:00:00', 20, NULL, CURRENT_TIMESTAMP, 'proposal:pa-padel-cerca-compagni', 'Proposta HobbyBuddy — cerca compagni', NULL, 'Da concordare tra chi si unisce', 'Campo diviso tra i giocatori', 'Proposta della community, nessun organizzatore', 'activity', FALSE, 'Principianti benvenuti', '~1 ora e mezza', 'Racchetta se ce l''hai, scarpe da campo', 'Ogni lunedì 19:00'
WHERE NOT EXISTS (SELECT 1 FROM events WHERE external_id = 'proposal:pa-padel-cerca-compagni');

INSERT INTO events (title, description, hobby_category, location, city, date, max_participants, created_by_id, created_at, external_id, source_name, external_url, meeting_point, price_label, attribution, kind, archived, level_label, duration_label, bring_label, recurring_label)
SELECT 'Calcetto: cerco compagni', 'Partitella senza agonismo: serve solo la voglia di giocare insieme. Proposta HobbyBuddy ''cerca compagni'': non c''è un organizzatore, chi si unisce si coordina con gli altri. Slot settimanale: se passa, si rinnova alla settimana dopo.', 'Calcio', 'Campetto da concordare, Palermo', 'Palermo', '2027-01-05 20:00:00', 20, NULL, CURRENT_TIMESTAMP, 'proposal:pa-calcetto-cerca-compagni', 'Proposta HobbyBuddy — cerca compagni', NULL, 'Da concordare tra chi si unisce', 'Campo diviso tra i giocatori', 'Proposta della community, nessun organizzatore', 'activity', FALSE, 'Tutti i livelli', '~1 ora', 'Scarpette, acqua', 'Ogni martedì 20:00'
WHERE NOT EXISTS (SELECT 1 FROM events WHERE external_id = 'proposal:pa-calcetto-cerca-compagni');

INSERT INTO events (title, description, hobby_category, location, city, date, max_participants, created_by_id, created_at, external_id, source_name, external_url, meeting_point, price_label, attribution, kind, archived, level_label, duration_label, bring_label, recurring_label)
SELECT 'Beach volley a Mondello', 'Due palleggi sulla sabbia e bagno se il tempo regge. Proposta HobbyBuddy ''cerca compagni'': non c''è un organizzatore, chi si unisce si coordina con gli altri. Slot settimanale: se passa, si rinnova alla settimana dopo.', 'Beach volley', 'Spiaggia di Mondello, Palermo', 'Palermo', '2027-01-09 11:00:00', 20, NULL, CURRENT_TIMESTAMP, 'proposal:pa-beach-volley-mondello', 'Proposta HobbyBuddy — cerca compagni', NULL, 'Lato Charleston, spiaggia di Mondello, 11:00', 'Gratis', 'Proposta della community, nessun organizzatore', 'activity', FALSE, 'Principianti benvenuti', '~2 ore', 'Costume o pantaloncini, acqua, crema solare', 'Ogni sabato 11:00'
WHERE NOT EXISTS (SELECT 1 FROM events WHERE external_id = 'proposal:pa-beach-volley-mondello');

INSERT INTO events (title, description, hobby_category, location, city, date, max_participants, created_by_id, created_at, external_id, source_name, external_url, meeting_point, price_label, attribution, kind, archived, level_label, duration_label, bring_label, recurring_label)
SELECT 'Bouldering insieme', 'Si prova insieme, ci si incoraggia a vicenda: prima volta perfetta. Proposta HobbyBuddy ''cerca compagni'': non c''è un organizzatore, chi si unisce si coordina con gli altri. Slot settimanale: se passa, si rinnova alla settimana dopo.', 'Arrampicata', 'Palestra boulder da concordare, Palermo', 'Palermo', '2027-01-06 18:30:00', 20, NULL, CURRENT_TIMESTAMP, 'proposal:pa-bouldering-insieme', 'Proposta HobbyBuddy — cerca compagni', NULL, 'Ingresso palestra, da concordare', 'Ingresso palestra a carico proprio', 'Proposta della community, nessun organizzatore', 'activity', FALSE, 'Principianti benvenuti', '~2 ore', 'Abbigliamento comodo; scarpette noleggiabili', 'Ogni mercoledì 18:30'
WHERE NOT EXISTS (SELECT 1 FROM events WHERE external_id = 'proposal:pa-bouldering-insieme');

INSERT INTO events (title, description, hobby_category, location, city, date, max_participants, created_by_id, created_at, external_id, source_name, external_url, meeting_point, price_label, attribution, kind, archived, level_label, duration_label, bring_label, recurring_label)
SELECT 'Yoga al parco', 'Pratica dolce all''aperto, senza maestro: si segue insieme una sequenza semplice. Proposta HobbyBuddy ''cerca compagni'': non c''è un organizzatore, chi si unisce si coordina con gli altri. Slot settimanale: se passa, si rinnova alla settimana dopo.', 'Yoga', 'Villa Giulia, Palermo', 'Palermo', '2027-01-10 10:00:00', 20, NULL, CURRENT_TIMESTAMP, 'proposal:pa-yoga-parco', 'Proposta HobbyBuddy — cerca compagni', NULL, 'Ingresso Villa Giulia, 10:00', 'Gratis', 'Proposta della community, nessun organizzatore', 'activity', FALSE, 'Tutti i livelli', '~1 ora', 'Tappetino o asciugamano, acqua', 'Ogni domenica 10:00'
WHERE NOT EXISTS (SELECT 1 FROM events WHERE external_id = 'proposal:pa-yoga-parco');

INSERT INTO events (title, description, hobby_category, location, city, date, max_participants, created_by_id, created_at, external_id, source_name, external_url, meeting_point, price_label, attribution, kind, archived, level_label, duration_label, bring_label, recurring_label)
SELECT 'Serata giochi da tavolo', 'Giochi leggeri e risate: porta il tuo preferito o scoprine uno nuovo. Proposta HobbyBuddy ''cerca compagni'': non c''è un organizzatore, chi si unisce si coordina con gli altri. Slot settimanale: se passa, si rinnova alla settimana dopo.', 'Board Games', 'Locale o casa da concordare, Palermo', 'Palermo', '2027-01-07 20:30:00', 20, NULL, CURRENT_TIMESTAMP, 'proposal:pa-giochi-da-tavolo', 'Proposta HobbyBuddy — cerca compagni', NULL, 'Da concordare tra chi si unisce', 'Gratis o consumazione', 'Proposta della community, nessun organizzatore', 'activity', FALSE, 'Tutti i livelli', '~2-3 ore', 'Un gioco se ne hai uno', 'Ogni giovedì 20:30'
WHERE NOT EXISTS (SELECT 1 FROM events WHERE external_id = 'proposal:pa-giochi-da-tavolo');

INSERT INTO events (title, description, hobby_category, location, city, date, max_participants, created_by_id, created_at, external_id, source_name, external_url, meeting_point, price_label, attribution, kind, archived, level_label, duration_label, bring_label, recurring_label)
SELECT 'Scambio lingue italiano/inglese', 'Metà tempo italiano, metà inglese, passeggiando o davanti a un caffè. Proposta HobbyBuddy ''cerca compagni'': non c''è un organizzatore, chi si unisce si coordina con gli altri. Slot settimanale: se passa, si rinnova alla settimana dopo.', 'Lingue', 'Centro storico, Palermo', 'Palermo', '2027-01-08 18:30:00', 20, NULL, CURRENT_TIMESTAMP, 'proposal:pa-scambio-lingue', 'Proposta HobbyBuddy — cerca compagni', NULL, 'Piazza Verdi, davanti al Teatro Massimo, 18:30', 'Gratis o caffè', 'Proposta della community, nessun organizzatore', 'activity', FALSE, 'Da B1 in su, senza vergogna', '~1 ora e mezza', 'Solo voglia di parlare', 'Ogni venerdì 18:30'
WHERE NOT EXISTS (SELECT 1 FROM events WHERE external_id = 'proposal:pa-scambio-lingue');

INSERT INTO events (title, description, hobby_category, location, city, date, max_participants, created_by_id, created_at, external_id, source_name, external_url, meeting_point, price_label, attribution, kind, archived, level_label, duration_label, bring_label, recurring_label)
SELECT 'Fotografia street in centro', 'Giro fotografico tra mercati e vicoli: si scatta e ci si scambia consigli. Proposta HobbyBuddy ''cerca compagni'': non c''è un organizzatore, chi si unisce si coordina con gli altri. Slot settimanale: se passa, si rinnova alla settimana dopo.', 'Photography', 'Centro storico, Palermo', 'Palermo', '2027-01-09 16:00:00', 20, NULL, CURRENT_TIMESTAMP, 'proposal:pa-fotografia-street', 'Proposta HobbyBuddy — cerca compagni', NULL, 'Quattro Canti, 16:00', 'Gratis', 'Proposta della community, nessun organizzatore', 'activity', FALSE, 'Telefono o fotocamera, tutti i livelli', '~2 ore', 'Telefono o fotocamera, scarpe comode', 'Ogni sabato 16:00'
WHERE NOT EXISTS (SELECT 1 FROM events WHERE external_id = 'proposal:pa-fotografia-street');

INSERT INTO events (title, description, hobby_category, location, city, date, max_participants, created_by_id, created_at, external_id, source_name, external_url, meeting_point, price_label, attribution, kind, archived, level_label, duration_label, bring_label, recurring_label)
SELECT 'Club del libro', 'Ognuno racconta cosa sta leggendo: niente compiti, solo consigli veri. Proposta HobbyBuddy ''cerca compagni'': non c''è un organizzatore, chi si unisce si coordina con gli altri. Slot settimanale: se passa, si rinnova alla settimana dopo.', 'Reading', 'Libreria o caffè da concordare, Palermo', 'Palermo', '2027-01-06 19:00:00', 20, NULL, CURRENT_TIMESTAMP, 'proposal:pa-club-del-libro', 'Proposta HobbyBuddy — cerca compagni', NULL, 'Da concordare tra chi si unisce', 'Gratis o caffè', 'Proposta della community, nessun organizzatore', 'activity', FALSE, 'Chiunque legga', '~1 ora e mezza', 'Il libro che stai leggendo', 'Ogni mercoledì 19:00'
WHERE NOT EXISTS (SELECT 1 FROM events WHERE external_id = 'proposal:pa-club-del-libro');

INSERT INTO events (title, description, hobby_category, location, city, date, max_participants, created_by_id, created_at, external_id, source_name, external_url, meeting_point, price_label, attribution, kind, archived, level_label, duration_label, bring_label, recurring_label)
SELECT 'Sessione studio e coding insieme', 'Si lavora fianco a fianco ognuno sul suo, pause insieme: concentrazione senza isolamento. Proposta HobbyBuddy ''cerca compagni'': non c''è un organizzatore, chi si unisce si coordina con gli altri. Slot settimanale: se passa, si rinnova alla settimana dopo.', 'Coding', 'Biblioteca o caffè da concordare, Palermo', 'Palermo', '2027-01-04 17:00:00', 20, NULL, CURRENT_TIMESTAMP, 'proposal:pa-studio-coding', 'Proposta HobbyBuddy — cerca compagni', NULL, 'Da concordare tra chi si unisce', 'Gratis o caffè', 'Proposta della community, nessun organizzatore', 'activity', FALSE, 'Studenti e autodidatti', '~2 ore', 'Portatile e il tuo progetto', 'Ogni lunedì 17:00'
WHERE NOT EXISTS (SELECT 1 FROM events WHERE external_id = 'proposal:pa-studio-coding');

INSERT INTO events (title, description, hobby_category, location, city, date, max_participants, created_by_id, created_at, external_id, source_name, external_url, meeting_point, price_label, attribution, kind, archived, level_label, duration_label, bring_label, recurring_label)
SELECT 'Pulizia spiaggia insieme', 'Un''ora per lasciare Mondello più pulita e conoscere gente con la stessa testa. Proposta HobbyBuddy ''cerca compagni'': non c''è un organizzatore, chi si unisce si coordina con gli altri. Slot settimanale: se passa, si rinnova alla settimana dopo.', 'Volunteering', 'Spiaggia di Mondello, Palermo', 'Palermo', '2027-01-10 09:30:00', 20, NULL, CURRENT_TIMESTAMP, 'proposal:pa-pulizia-spiaggia', 'Proposta HobbyBuddy — cerca compagni', NULL, 'Lato Charleston, Mondello, 9:30', 'Gratis', 'Proposta della community, nessun organizzatore', 'activity', FALSE, 'Tutti', '~1 ora e mezza', 'Guanti se li hai, acqua', 'Ogni domenica 9:30'
WHERE NOT EXISTS (SELECT 1 FROM events WHERE external_id = 'proposal:pa-pulizia-spiaggia');

INSERT INTO events (title, description, hobby_category, location, city, date, max_participants, created_by_id, created_at, external_id, source_name, external_url, meeting_point, price_label, attribution, kind, archived, level_label, duration_label, bring_label, recurring_label)
SELECT 'Giro mercatini vintage', 'Caccia al tesoro tra bancarelle: si gira insieme e ci si consiglia. Proposta HobbyBuddy ''cerca compagni'': non c''è un organizzatore, chi si unisce si coordina con gli altri. Slot settimanale: se passa, si rinnova alla settimana dopo.', 'Vintage', 'Mercato delle Pulci, Palermo', 'Palermo', '2027-01-03 10:30:00', 20, NULL, CURRENT_TIMESTAMP, 'proposal:pa-mercatini-vintage', 'Proposta HobbyBuddy — cerca compagni', NULL, 'Ingresso Mercato delle Pulci, 10:30', 'Gratis, acquisti a scelta', 'Proposta della community, nessun organizzatore', 'activity', FALSE, 'Tutti', '~2 ore', 'Occhio per gli affari', 'Ogni domenica 10:30'
WHERE NOT EXISTS (SELECT 1 FROM events WHERE external_id = 'proposal:pa-mercatini-vintage');

INSERT INTO events (title, description, hobby_category, location, city, date, max_participants, created_by_id, created_at, external_id, source_name, external_url, meeting_point, price_label, attribution, kind, archived, level_label, duration_label, bring_label, recurring_label)
SELECT 'Salsa per principianti, insieme', 'Primi passi senza imbarazzo: si impara in gruppo, errori inclusi. Proposta HobbyBuddy ''cerca compagni'': non c''è un organizzatore, chi si unisce si coordina con gli altri. Slot settimanale: se passa, si rinnova alla settimana dopo.', 'Dancing', 'Scuola o locale da concordare, Palermo', 'Palermo', '2027-01-08 20:00:00', 20, NULL, CURRENT_TIMESTAMP, 'proposal:pa-salsa-principianti', 'Proposta HobbyBuddy — cerca compagni', NULL, 'Da concordare tra chi si unisce', 'Lezione a carico proprio se in scuola', 'Proposta della community, nessun organizzatore', 'activity', FALSE, 'Principianti veri', '~1 ora e mezza', 'Scarpe comode', 'Ogni venerdì 20:00'
WHERE NOT EXISTS (SELECT 1 FROM events WHERE external_id = 'proposal:pa-salsa-principianti');

INSERT INTO events (title, description, hobby_category, location, city, date, max_participants, created_by_id, created_at, external_id, source_name, external_url, meeting_point, price_label, attribution, kind, archived, level_label, duration_label, bring_label, recurring_label)
SELECT 'Escursione Riserva Capo Gallo', 'Sentiero sul mare fino al faro: natura a due passi dalla città. Proposta HobbyBuddy ''cerca compagni'': non c''è un organizzatore, chi si unisce si coordina con gli altri. Slot settimanale: se passa, si rinnova alla settimana dopo.', 'Hiking', 'Riserva Naturale Capo Gallo, Palermo', 'Palermo', '2027-01-02 10:00:00', 20, NULL, CURRENT_TIMESTAMP, 'proposal:pa-escursione-capo-gallo', 'Proposta HobbyBuddy — cerca compagni', NULL, 'Ingresso riserva lato Mondello, 10:00', 'Gratis', 'Proposta della community, nessun organizzatore', 'activity', FALSE, 'Facile-medio', '~3 ore', 'Scarpe da trekking, acqua, snack', 'Ogni sabato 10:00'
WHERE NOT EXISTS (SELECT 1 FROM events WHERE external_id = 'proposal:pa-escursione-capo-gallo');

-- Serate (nightlife) proposals: real Palermo areas/venues, honest
-- "cerca compagni" model, 18+, no alcohol promotion, programme always
-- checked on the venue's official page before going.
INSERT INTO events (title, description, hobby_category, location, city, date, max_participants, created_by_id, created_at, external_id, source_name, external_url, meeting_point, price_label, attribution, kind, archived, level_label, duration_label, bring_label, recurring_label)
SELECT 'Aperitivo insieme in Kalsa', 'Proposta HobbyBuddy ''cerca compagni'': ci si ritrova in Piazza Sant''Anna e si sceglie insieme dove sedersi tra i locali della Kalsa. Nessun organizzatore e nessuna consumazione obbligatoria: vale anche un analcolico. Solo maggiorenni, rientro in gruppo o taxi se si fa tardi.', 'Serate', 'Piazza Sant''Anna, Kalsa, Palermo', 'Palermo', '2027-01-08 19:00:00', 20, NULL, CURRENT_TIMESTAMP, 'proposal:pa-aperitivo-kalsa', 'Proposta HobbyBuddy — cerca compagni', NULL, 'Piazza Sant''Anna, 19:00', 'Consumazione a scelta', 'Proposta della community, nessun organizzatore', 'nightlife', FALSE, '18+', '~2 ore', 'Documento', 'Ogni venerdì 19:00'
WHERE NOT EXISTS (SELECT 1 FROM events WHERE external_id = 'proposal:pa-aperitivo-kalsa');

INSERT INTO events (title, description, hobby_category, location, city, date, max_participants, created_by_id, created_at, external_id, source_name, external_url, meeting_point, price_label, attribution, kind, archived, level_label, duration_label, bring_label, recurring_label)
SELECT 'Musica live insieme ai Candelai', 'Proposta HobbyBuddy ''cerca compagni'' per una serata di musica live in centro: il programma della serata va sempre verificato sul sito ufficiale dei Candelai prima di andare, biglietti sul canale ufficiale. Solo maggiorenni.', 'Musica live', 'I Candelai, Via dei Candelai 65, Palermo', 'Palermo', '2027-01-09 21:30:00', 20, NULL, CURRENT_TIMESTAMP, 'proposal:pa-live-candelai', 'Proposta HobbyBuddy — cerca compagni', 'https://www.candelai.it/', 'Ingresso I Candelai, 21:30', 'Secondo programma ufficiale', 'Proposta della community; programma: sito ufficiale I Candelai', 'nightlife', FALSE, '18+', '~3 ore', 'Documento', 'Ogni sabato 21:30'
WHERE NOT EXISTS (SELECT 1 FROM events WHERE external_id = 'proposal:pa-live-candelai');

-- Curated real recurring activity with official organizer page:
-- Uditore parkrun, free weekly 5 km, Saturdays 9:00 (verify cancellations
-- on the official page). Manual curated link, not a scraped feed.
INSERT INTO events (title, description, hobby_category, location, city, date, max_participants, created_by_id, created_at, external_id, source_name, external_url, meeting_point, price_label, attribution, kind, archived, level_label, duration_label, bring_label, recurring_label)
SELECT 'Uditore parkrun: 5 km insieme', 'Evento settimanale gratuito organizzato dai volontari parkrun: 5 km da correre o camminare al Parco Uditore. Registrazione gratuita una tantum e eventuali annullamenti sulla pagina ufficiale parkrun. Su HobbyBuddy ci si coordina per andarci insieme.', 'Running', 'Parco Uditore, Piazza Einstein, Palermo', 'Palermo', '2027-01-02 09:00:00', 30, NULL, CURRENT_TIMESTAMP, 'proposal:pa-uditore-parkrun', 'parkrun (pagina ufficiale)', 'https://www.parkrun.it/uditore/', 'Parco Uditore, ingresso Piazza Einstein, ritrovo 8:45', 'Gratis', 'Fonte: pagina ufficiale parkrun', 'activity', FALSE, 'Tutti i livelli, anche camminando', '~1 ora', 'Scarpe da corsa, barcode parkrun', 'Ogni sabato 9:00'
WHERE NOT EXISTS (SELECT 1 FROM events WHERE external_id = 'proposal:pa-uditore-parkrun');

-- Claim-your-venue / club feed submissions: a venue or club proposes its
-- official RSS/iCal feed or calendar page. Rows start PENDING and are
-- never auto-published; owner verifies permission/ToS, then allowlists
-- the feed in EVENT_FEEDS (see docs/EVENT_SOURCES_PALERMO.md).
CREATE TABLE IF NOT EXISTS venue_claims (
    id BIGINT NOT NULL AUTO_INCREMENT,
    venue_name VARCHAR(255) NOT NULL,
    city VARCHAR(128) NOT NULL,
    kind VARCHAR(16) NOT NULL DEFAULT 'activity',
    feed_url VARCHAR(1024) NULL,
    website_url VARCHAR(1024) NULL,
    contact_email VARCHAR(255) NOT NULL,
    message TEXT NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'pending',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id)
);
