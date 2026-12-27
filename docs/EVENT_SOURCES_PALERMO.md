# HobbyBuddy — Fonti eventi Palermo: aggregazione legale

Regola madre (27/12/2026): feed **Attività 80 / Serate 10 / Cultura 10**.
Attività = fare insieme. Serate = live/DJ/aperitivo (18+, nessuna
promozione di alcol ai minori, punto d'incontro sicuro). Cultura =
mostre/teatro/concerti da spettatori, cappata.

**Nessuno scraping in violazione dei ToS. Nessuna custodia di credenziali
utenti. Solo API ufficiali, feed RSS/iCal pubblicati per la syndication,
o permessi scritti del locale/club.** Ogni riga importata porta link alla
fonte e attribuzione; dedupe per `external_id` stabile; sync throttled;
moderazione prima della pubblicazione per le proposte dei locali.

## Matrice fonti

Legenda stato: **FEED** = feed/API legale verificato, adapter pronto ·
**MANUALE** = link curato a mano, nessun feed verificato ·
**PERMESSO** = serve account/chiave/permesso del proprietario ·
**NO** = non usare (ToS/chiuso).

| Fonte | Copertura Palermo | Legalità / accesso | Costo | Chiave | Cadenza | Stato |
|---|---|---|---|---|---|---|
| Proposte community HobbyBuddy | Attività/serate create dagli utenti + slot settimanali "cerca compagni" | Dati nostri, nessun organizzatore inventato | 0 | — | Roll settimanale automatico | **FEED** (interno) |
| Feed RSS/iCal locali e club (allowlist `EVENT_FEEDS`) | Qualsiasi locale/club con calendario ufficiale: live club, running club, CAI, padel, arrampicata, danza, giochi, lingue, associazioni universitarie | Solo feed pubblicati per syndication o con permesso; owner verifica prima di allowlistare | 0 | No | Max 2 sync/giorno per feed, UA identificativo | **FEED** (adapter `FeedEventsProvider`, inerte finché allowlist vuota) |
| Claim-your-venue (`/api/venue-claims`) | Locali/club propongono il proprio feed | Submission moderata `pending`, mai auto-publish | 0 | — | Review manuale | **FEED** (form live in PR) |
| JamBase Concert Data API v3 | Concerti/live Palermo (I Candelai, Monkey Pub area, festival) | API ufficiale; free Developer non commerciale, attribuzione obbligatoria, link biglietti come ritornato | Free 1.000/mese (cap interno 800), overage a pagamento: cap duro nostro | Sì, owner su data.jambase.com → Render `JAMBASE_API_KEY` | Max 2 sync/giorno/città, perPage 8, max 4 futuri visibili/città | **PERMESSO** (adapter pronto, inerte senza chiave) |
| Ticketmaster Discovery API | Grandi concerti/sport bigliettati, Palermo povera d'inverno | API ufficiale; niente ricavi dall'API, cache solo periodi ragionevoli, link all'evento | Free 5.000/giorno | Sì, owner (registrazione bloccata in passato) | Cache 30 min | **PERMESSO** (adapter esistente, inerte) |
| AllEvents API | Ampia: serate, attività, cultura Palermo | API ufficiale su richiesta/trial, prezzi non pubblici | Trial crediti, poi ignoto | Sì, approvazione manuale | Da contratto | **PERMESSO** (backlog: richiesta owner prezzo/quota/licenza) |
| Eventbrite | Corsi, cucina, workshop Palermo | Ricerca pubblica API chiusa dal 2019; API solo per la propria org; scraping vietato dai ToS | — | OAuth solo org propria | — | **NO** discovery; **MANUALE** singoli eventi verificati con link |
| Meetup | Gruppi hobby/lingue/running | API GraphQL solo con abbonamento Pro a pagamento + approvazione | Pro a pagamento | OAuth Pro | — | **NO** finché non si paga; **MANUALE** link gruppi |
| Facebook / Instagram (Meta Graph API) | Pagine locali/club, Palermo Cultura | Solo asset propri o con permessi concessi dal proprietario + app review; niente scraping profili/pagine altrui | 0 + review | Token proprietario pagina | — | **PERMESSO** solo con consenso del locale; altrimenti **NO** |
| Comune di Palermo / Palermo Cultura | Cultura ufficiale settimanale | Nessun feed/API eventi verificato; open data cultura fermo al 2016; comunicazione via social | 0 | — | Settimanale manuale | **MANUALE** (curatela con link ufficiale) |
| Università di Palermo (UniPa) | Eventi, associazioni studentesche, sport universitario | Calendario web pubblico, nessun RSS/iCal verificato | 0 | — | Manuale / chiedere feed | **MANUALE**; chiedere iCal a UniPa/associazioni |
| FIDAL Sicilia | Gare running ufficiali Palermo/Sicilia (10K, mezze, trail) | Calendario web ufficiale, nessun feed verificato | 0 | — | Manuale stagionale | **MANUALE**; chiedere feed/permesso a FIDAL Sicilia |
| parkrun (Uditore, Foro Italico) | 5 km gratis ogni sabato | Pagina ufficiale evento; nessun feed pubblico verificato | 0 | — | Settimanale ricorrente | **MANUALE** (seed curato con link ufficiale, verifica annullamenti lì) |
| Running club locali (es. Sicilia Running Team, Universitas Palermo, altri) | Allenamenti di gruppo, gare | Siti/social propri: feed solo se pubblicato o permesso | 0 | — | Da feed | **PERMESSO/MANUALE** via claim-your-venue |
| Strava club/eventi | Club running/cycling | API ufficiale OAuth per dati dell'atleta autenticato; endpoint club rimossi 2026, dati mostrati solo all'utente stesso: non adatta a feed pubblico | Abbonamento per app nuove | OAuth utente | — | **NO** per aggregazione pubblica; solo link manuale al club |
| Garmin | — | Nessuna API pubblica eventi; scraping vietato | — | — | — | **NO** |
| CAI Palermo / Caccamo | Escursioni guidate, trekking | Programma web/social; alcuni riservati ai soci; feed non verificato | Quote soci per alcune | — | Manuale mensile | **MANUALE**; chiedere iCal alla sezione |
| Cycling / padel / tennis / arrampicata / danza / giochi da tavolo / lingue | Club e palestre Palermo | Calendari propri: RSS/iCal se pubblicati, altrimenti permesso | 0 | — | Da feed | **PERMESSO** via claim-your-venue; venue da OSM |
| OpenStreetMap / Overpass | Venue: bar, club, palestre, campi, parchi (non eventi) | Dati ODbL con attribuzione "© OpenStreetMap contributors"; Overpass pubblico con limiti: query rare e cachate, UA identificativo, niente backend pesante | 0 | No | Refresh mensile cachato | **FEED** per venue (backlog adapter), non eventi |
| Google Places / Maps | Venue e orari | API a pagamento, cache molto limitata dai termini | A pagamento | Sì | — | **NO** finché free-tier è la regola |

## Architettura

1. **Adapter per fonte** (`ExternalEventsProvider`): JamBase, Ticketmaster,
   Feed RSS/iCal. Inerti senza chiave/allowlist. Chiavi solo in Render env,
   mai in chat/repo.
2. **Normalizzazione**: titolo, data Europe/Rome, luogo, città, `kind`
   (activity/nightlife/culture), link fonte, attribuzione, prezzo solo se
   verificato.
3. **Dedupe**: `external_id` stabile per fonte (`jambase:`, `feed:<hash>`,
   `seed:`, `proposal:`); stesso evento da due fonti = una card, preferita
   la fonte ufficiale del venue.
4. **Freshness**: sync max 2/giorno per fonte/città; eventi passati fuori
   dal feed; proposte settimanali rollano; concerti JamBase max 4 futuri
   visibili per città, eccesso archiviato.
5. **Moderazione**: claim venue `pending` → verifica permesso/ToS →
   allowlist `EVENT_FEEDS`. Report/block esistenti valgono anche qui.
6. **Sicurezza serate**: 18+ dichiarato, punto d'incontro pubblico,
   nessuna promozione alcol, rientro sicuro nel copy.

## Passi owner (in ordine)

1. JamBase: account free data.jambase.com, chiave solo in Render
   `JAMBASE_API_KEY`. Sblocca serate live reali.
2. AllEvents: richiesta trial/prezzo/quota/licenza (testo da preparare).
3. Claim-your-venue: condividere il form con 5–10 realtà palermitane
   (live club, running club, CAI, padel, arrampicata) chiedendo feed iCal.
4. `ADMIN_EMAILS` su Render per la coda moderazione.
5. Mai: scraping Instagram/Facebook/Eventbrite/Meetup/Strava/Garmin.
