# Tranche 2 — Read receipts, attachments, cross-device streak, frontend tests, PWA (`improve/tranche-2`)

Branch locale, nessun push, nessun merge, nessun deploy. Base: `improve/viral-ux-v1` @ 139dbca.
Approvazione esplicita di Yassine (2026-12-09 00:44 CET) a eseguire build/test/modifiche in locale sul Tranche 2.
Dominio finale confermato: **https://hobbybuddy.vercel.app** — niente dominio custom, niente spese
(no piano Render a pagamento, no dominio a pagamento) finché non ci sono utenti.

## Verifiche reali (sandbox, 2026-12-09)
- Frontend `npm run lint`: **0 errori, 0 warning**
- Frontend `npm run build`: **PASS** (chunk iniziale invariato: 271,70 kB, gzip 87,09 kB; `dist/offline.html` e `dist/service-worker.js` presenti)
- Frontend `npm test`: **18 test verdi, 5 file** (archetype 5, share 3, WeeklyStreak 3, InviteFriends 4, MessagesPage 3).
  Prima run: 3 fallimenti, tutti nei test stessi, non nel codice — 2 aspettative sbagliate sui punteggi
  archetipo (a parità di punteggio vince il primo in lista) e 1 test del thread che non impostava
  `window.location.search` (la pagina legge `?with=` da lì, non dal router). Corretti e riverificati.
- Backend `mvn test`: **NON eseguibile in questa sandbox — non c'è nemmeno un JDK** (`java: command not found`,
  niente `mvn`). Non è un problema del repo. I test backend vanno lanciati in CI (vedi `.github/workflows/ci.yml`,
  creato in questo tranche) o sulla macchina di Yassine. Da eseguire prima di merge/deploy:
  `MessageControllerIT` (22 test, inclusi 10 nuovi) e `ActivityControllerIT` (7 test nuovi) +
  i 4 test `InviteReferralIT` del Tranche 1.
- `.mvn/wrapper/maven-wrapper.properties` è ancora assente (né in root né in `hobbybuddy-platform/.mvn/`).
  Comando esatto da lanciare fuori sandbox, con Maven installato, da `hobbybuddy-platform/`:
  `mvn wrapper:wrapper -Dmaven=3.9.9`
  Fino ad allora la CI usa `mvn` direttamente (vedi commento in `ci.yml`).

## Cosa è cambiato

### 1. Chat — ricevute di lettura + allegati
- `model/Message.java`: `readAt`, `messageType` (TEXT/IMAGE/FILE, default TEXT), `attachmentUrl`,
  `attachmentName`, `attachmentContentType`, `attachmentSize`, con getter/setter.
- `db/migration/V9__message_read_receipts_attachments.sql`: ALTER TABLE messages + indici
  `(receiver_id, read_at)` e `(receiver_id, sender_id, read_at)`.
- `repository/MessageRepository.java`: `countByReceiverIdAndReadAtIsNull`,
  `countByReceiverIdAndSenderIdAndReadAtIsNull`, `markConversationAsRead` (update JPQL).
- `controller/MessageController.java`:
  - `POST /api/messages/{id}/read` — solo il receiver; imposta `readAt`, broadcast del messaggio
    aggiornato su `/topic/chat/{senderId}` così il mittente vede ✓✓ in tempo reale; 401/403/404.
  - `POST /api/messages/{user1}/{user2}/read` — segna letta tutta la conversazione, ritorna `{marked: n}`.
  - `POST /api/messages/attachment` multipart — **501 onesto**: valida tutto (auth, match CONFIRMED,
    file presente, max 5 MB, solo `image/*` e `application/pdf`, 400 per il resto) e poi risponde
    501 "Attachments are not configured yet — Cloudinary storage is not set up. No file was saved."
    `CloudinaryServiceImpl` è ancora uno stub (`UnsupportedOperationException`) e non ci sono credenziali
    Cloudinary: fingere un upload sarebbe una bugia. Serve la decisione di Yassine (vedi sotto).
  - `GET /api/messages/conversations`: ora include `unreadCount` per conversazione e `messageType` /
    `attachmentName` nell'ultimo messaggio.
  - `POST /api/messages` e handler WS: normalizzano `messageType=TEXT` e `readAt=null` per i nuovi messaggi.
- `pages/MessagesPage.jsx`: tick ✓ / ✓✓ con ora di lettura (title) sui propri messaggi; chiamata di
  lettura all'apertura del thread e alla ricezione WS di un messaggio in arrivo; badge non letti in inbox;
  anteprima "📷 Photo" / "📎 nome file" in inbox; rendering immagini (`<img>`) e file (link download
  con nome e dimensione); bottone 📎 + input file con validazione lato client (tipo, 5 MB); su 501
  mostra "Attachments aren't set up yet — photo storage is not configured".

### 2. Streak cross-device
- `model/UserActivity.java` + `repository/UserActivityRepository.java`: una riga per (utente, giorno),
  vincolo unico → ping idempotente.
- `db/migration/V10__user_activity.sql`: tabella `user_activity` + indice.
- `controller/ActivityController.java`: `POST /api/activity/ping` (registra oggi, idempotente) e
  `GET /api/activity/streak` → `{currentStreak, longestStreak, activeDaysThisWeek[], source:"server"}`.
  Lo streak corrente conta i giorni consecutivi fino a oggi (o ieri, se oggi non ha ancora fatto ping);
  lo streak più lungo è calcolato su tutto lo storico.
- `components/WeeklyStreak.jsx`: prova prima il server (ping + streak con token `hb_token`); se risponde,
  mostra i giorni server con "synced across devices" e "🔥 N-day streak" se ≥ 2; se non risponde o non
  c'è token, fallback locale onesto con "on this device". I due conteggi non vengono mai mescolati.

### 3. Test frontend (nuovi — prima non ce n'era nessuno)
- `vitest.config.js` (jsdom, setup `./src/test/setup.js`), script `npm test` / `npm test:watch`,
  devDependencies: vitest, @testing-library/react, @testing-library/jest-dom, jsdom.
- `src/utils/archetype.test.js` (5), `src/utils/share.test.js` (3),
  `src/components/WeeklyStreak.test.jsx` (3: fallback locale, server, niente token),
  `src/pages/InviteFriends.test.jsx` (4: rendering, statistiche server, generazione link, copia),
  `src/pages/MessagesPage.test.jsx` (3: inbox server con badge/anteprime, fallback demo, thread con ✓✓
  e chiamata di lettura). STOMP/SockJS mockati come no-op.

### 4. PWA
- `public/service-worker.js`: bump a `hobbybuddy-v4`; precache di `/offline.html`; navigazioni offline →
  fallback a `/offline.html` (prima solo `/index.html` in cache); cache-first anche per `/fonts/` oltre
  a `/images/`, `/assets/`, `/icons/`; `skipWaiting` + `clients.claim` invariati.
- `public/offline.html` (nuovo): pagina offline semplice con bottone "Try again".
- `UpdateBanner.jsx` invariato: l'utente decide, mai auto-reload.

### 5. Pulizia e CI
- File `C:…` in root: **assenti in locale** (verificato con `git ls-files` e lettura directory) — niente
  da eliminare qui. `CHANGELOG.md` e `frontend_v2/public/cookie-policy.html` intatti.
  Restano sul **branch remoto della PR #1** (l'API GitHub rifiuta la cancellazione): da eliminare a mano
  da interfaccia web GitHub o con `git rm` dopo il merge.
- `.github/workflows/ci.yml` (nuovo): job frontend (Node 20, `npm ci`, lint, build, test) e job backend
  (JDK 21 Temurin, cache Maven, `mvn -B test`).

## Cosa resta NON fatto (e perché)
1. **Upload allegati vero: non implementato** — serve Cloudinary configurato (credenziali) o un altro storage.
   L'endpoint c'è, valida tutto e risponde 501 onesto. Senza decisione di Yassine non si può andare oltre.
2. **Test backend non eseguiti qui** — niente JDK in sandbox; li lancia la CI o Yassine fuori sandbox.
3. **Verifica email: non attivata** — resta OFF di default, come da consegna. Serve SMTP verificato + decisione.
4. **Nessun test end-to-end con account reali** (registrazione → quiz → match → chat) e nessun test SMTP.
5. **Render piano gratuito**: warm-up lento invariato; nessuna decisione di spesa presa (corretto: niente
   spese finché non ci sono utenti).

## Cosa serve da Yassine al ritorno
1. **Cloudinary**: ha credenziali Cloudinary attive, o preferisce un altro storage per le immagini in chat?
   Senza risposta, gli allegati restano in 501 onesto.
2. **SMTP / verifica email**: provider e mittente, e se attivare la verifica obbligatoria in produzione
   (solo dopo aver provato che le email arrivano).
3. **Merge PR #1**: lanciare i test backend in CI / fuori sandbox, poi decidere se mergiare la PR #1
   prima o insieme al Tranche 2 (branch separato `improve/tranche-2`, PR non ancora creata).
4. **Render**: resta gratis per ora; decidere più avanti se serve un piano a pagamento per il lancio.
5. **File `C:…` remoti**: eliminarli a mano da GitHub web UI sul branch della PR #1.
