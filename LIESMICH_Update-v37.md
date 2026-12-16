# HR Modular Cloud — Update v37: Automatisierter GitHub-Updater (ZIP-Modus)

Dieses Update baut direkt auf **v36** auf (alle v36-Eintraege in `types/index.ts` und `AdminModule.tsx` bleiben vollstaendig erhalten) und funktioniert **ohne Git-Clone** direkt fuer normal entpackte Projektordner auf Windows und Linux.

## Funktionen im Admin-Panel -> Tab „System-Updates“ (nur fuer Admins)
1. **Manuelle Update-Pruefung (`Jetzt nach Updates suchen`)**
   - Vergleicht deinen lokalen Stand ueber die GitHub-API mit einem **Branch** (z. B. `main`) oder **GitHub Releases** (`releases/latest`).
   - Zeigt die neuesten Commits bzw. Release-Notes direkt im Admin-Panel an.
   - Fuer bereits entpackte Ordner gibt es den Button **„Aktuellen Stand als Basis uebernehmen“**, damit der Updater beim ersten Einrichten deinen aktuellen Stand kennt.
2. **Manuelles 1-Klick-Update (`Update jetzt installieren`)**
   - Erstellt vorher automatisch ein **Sicherheits-Backup** (Datenbank-Backup oder Vollbackup).
   - Laedt das aktuelle GitHub-Archiv direkt als ZIP herunter, prueft es per CRC32 & ZIP-Slip-Schutz und entpackt nur Projektdateien.
   - **Strikter Dateischutz:** `.env.local`, `Caddyfile`, `storage/` (alle Cloud-Dateien, Admin-Tresor & Backups), `node_modules/` und eigene optionale Ausnahmen werden **niemals** ueberschrieben.
   - Fuehrt `npm install` nur aus, wenn sich `package.json` / `package-lock.json` geaendert haben, baut danach automatisch `npm run build` mit Live-Terminal-Protokoll.
   - **Automatisches Rollback:** Schlaegt `npm install` oder `npm run build` fehl, stellt der Updater sofort die vorherigen funktionierenden Dateien wieder her.
3. **Taeglicher Auto-Updater**
   - Frei waehlbare Uhrzeit (Standard `03:30 Uhr`).
   - Wahlweise **„Nur 1x taeglich pruefen“** oder **„Automatisch herunterladen & installieren“**.
   - Unterstuetzt oeffentliche und private GitHub-Repositories (Token wird mit AES-256-GCM verschluesselt in MongoDB gespeichert).

## Einspielen (Windows & Linux)
1. Entpacke dieses ZIP direkt in deinen Cloud-Ordner (`hr-modular-cloud`, neben `package.json`) und ueberschreibe die bestehenden Dateien.
2. Starte `install-update-v37.bat` (Windows) bzw. `bash install-update-v37.sh` (Linux) — oder `npm run build`.
3. Fuer automatischen Neustart nach einem Update:
   - **Windows:** Starte die Cloud ueber die neue **`start-cloud-auto-update.bat`** (Caddy laeuft parallel einfach weiter).
   - **Linux (spaeter):** Nutze die beiliegende **`hr-cloud.service.example`** fuer `systemd`.
