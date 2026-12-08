# Tranche 1 — Viral UX v1 (`improve/viral-ux-v1`)

Branch locale, nessun push, nessun deploy. Base: `main` @ 53b4d99.

## Verifiche reali (sandbox, 2026-12-08)
- Frontend `npm run lint`: **21 errori, 4 warning → 0 errori, 0 warning**
- Frontend `npm run build`: PASS. Chunk iniziale 509 kB → **271,70 kB** (gzip 87,10 kB) via route-level lazy loading; nessun warning.
- Dev server `npm run dev`: `/`, `/quiz`, `/dashboard`, `/discover`, `/messages`, `/invite`, `/welcome-tour` → **HTTP 200** (dopo aver rimosso il proxy errato `/quiz → localhost:8080` da `vite.config.js`; `/quiz` è una rotta SPA, il submit va su `/api/users/{id}/quiz-submit`).
- Backend `mvn test`: **NON eseguibile in questa sandbox.** Evidenza: `mvn` non riesce a scaricare il parent POM da Maven Central; `openssl s_client` via proxy funziona e mostra un certificato Let's Encrypt valido, `curl` scarica da Central, ma la JVM riceve il messaggio di blocco sandbox ("Other TCP connections is turned off … switch other_tcp from Deny to Ask"). È un limite dell'ambiente, non del repo. Da eseguire su macchina di Yassine / CI: `./mvnw test` (attenzione: `mvnw` in repo non era eseguibile — reso eseguibile in questo branch; inoltre manca `.mvn/wrapper/maven-wrapper.properties`, quindi da clone pulito `./mvnw` fallisce finché non si rigenera il wrapper con `mvn wrapper:wrapper`).

## Cosa è cambiato
- **Lint/design**: corretti tutti gli errori (refs in render, useEffect deps, variabili morte, `ProfileView` `initial` indefinito, resend verification in `Register` prima irraggiungibile ora collegato a un bottone vero). `variables.css`: spacing, touch target 44px, focus ring visibile, `prefers-reduced-motion`. `AuthContext` spezzato in `auth-context.js` + `useAuth.js`.
- **Onboarding 3 passi** (`WelcomeTour.jsx` riscritto, `Quiz.jsx` con CTA "Continue setup — 3 quick steps"): profilo/foto → 3 hobby → primi match; progress bar, skip non bloccante, flag in localStorage.
- **Dashboard**: toast quando un match viene confermato (solo su aumento, mai al primo load), banner onboarding dismissibile, link a `/invite`, componente `WeeklyStreak`.
- **Messages**: lista conversazioni a sinistra verificata e tenuta (spinner / errore con Retry / vuoto → Discover); `loadConversation`/`connectWebSocket` in `useCallback` prima dell'effect; `userId` ora state, non ref in render.
- **Virale**: `InviteFriends.jsx` riscritto — link one-time server (POST /api/invites), share nativa/WhatsApp/Telegram/X, badge 1/3/5; **nuovo endpoint backend `GET /api/invites/stats`** (`InviteController` + `countByInviter`/`countByInviterAndUsed` in `InviteTokenRepository`) che restituisce `{referralCount, invitesSent, invitesJoined, invitesPending}`; la pagina usa i totali server quando disponibili, con fallback locale onesto. 4 nuovi test in `InviteReferralIT` (statistiche a zero, 401 senza auth, dopo generazione, dopo join). `WeeklyStreak.jsx` (nuovo): giorni attivi lun–dom da localStorage, etichetta "on this device".
- **SEO**: canonico/OG/JSON-LD/sitemap/robots su `https://hobbybuddy.vercel.app` (hobbybuddy.app risulta inattivo — vedi commento in `index.html`); sitemap con sole 10 pagine pubbliche; robots con `Disallow` per `/dashboard /messages /profile /api/`; salvata `frontend_v2/public/cookie-policy.html`.
- **Pulizia root**: i 7 file `C:…` NON erano duplicati identici (hash diversi). Salvati i 2 contenuti unici (`CHANGELOG.md`, `public/cookie-policy.html`); eliminati i 5 più vecchi/corti (i file puliti sono più completi). `.env` assente e non tracciato — ok.
- **Sicurezza/config**: `render.yaml` ora dichiara esplicitamente `APP_EMAIL_VERIFICATION_REQUIRED=false` con commento (nessun cambio di comportamento). **Verifica email in produzione è OFF di default** (`application-prod.properties:75`, default `false`, Render non imposta la variabile): i documenti di lancio dicevano "ripristinata", il codice dice il contrario — decisione da prendere con Yassine prima di attivarla (serve SMTP funzionante).

## Cosa resta NON pronto al 100%
1. Test backend non eseguiti qui (vedi sopra) — vanno lanciati fuori dalla sandbox prima di qualsiasi deploy.
2. Nessuna verifica end-to-end con account reali (registrazione → quiz → match → chat) e nessun test SMTP in produzione.
3. Chat: niente read receipt, niente immagini/file (limiti noti da HANDOFF). PWA/service worker minimo.
4. Render piano gratuito: warm-up lento (health 000 transitorio) — rischio affidabilità per un lancio a massa.
5. Dominio finale da confermare (vercel.app vs hobbybuddy.app) e indirizzi email `@hobbybuddy.app` in Landing/Privacy/Terms/CookiePolicy da confermare.
6. Streak e contatore share locali sono "on this device" — per streak cross-device serve un campo backend (non implementato di proposito in questo tranche).
