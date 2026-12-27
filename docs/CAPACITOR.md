# Capacitor — rimandato di proposito (Batch3, 27/12/2026)

Decisione: **niente scaffold Capacitor in questo batch**. Motivi concreti:

1. La PWA installabile (manifest, icone maskable, service worker prudente,
   prompt gentile, offline shell) copre già l'uso "come un'app" su Android
   e iPhone senza store, account sviluppatore o spesa.
2. Capacitor senza pubblicazione aggiunge solo peso: dipendenze native,
   cartelle `android/`/`ios/` da mantenere, build native non verificabili
   in CI free — e nessun utente in più finché non ci sono gli account store
   (Apple 99 USD/anno + Google Play, identità e carta del proprietario).
3. Gate già deciso in roadmap: prima retention dimostrata a Palermo
   (W4 ≥ 20% sulla PWA), poi si paga per distribuire.

Quando si farà: `npm i @capacitor/core @capacitor/cli`, `npx cap init`,
`webDir: dist`, stessa codebase React; push native solo dopo (servono
certificati APNs/FCM e account). Nessuna riscrittura prevista.
