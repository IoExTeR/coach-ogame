# Coach OGame

App Android non ufficiale che legge le pagine di OGame aperte dal giocatore e consiglia la prossima mossa. Non preme nulla e non invia dati di gioco.

- `assets/`: strategia (`engine.js`), interfaccia (`app.js`, `index.html`), lettura delle pagine (`read.js`)
- `src/`, `res/`, `AndroidManifest.xml`: parte Android
- `bundle.json`: aggiornamento firmato che le app installate scaricano da sole

## Pubblicare un aggiornamento

1. Metti `coach.keystore` nella cartella (non è nel repository e non va mai pubblicato).
2. Aumenta `VERSION` in `assets/engine.js`.
3. Esegui `./publish.sh`, poi commit e push di `bundle.json` insieme al codice.

Se cambia la parte Android serve un nuovo APK: `./build.sh`, con Android SDK 34.
