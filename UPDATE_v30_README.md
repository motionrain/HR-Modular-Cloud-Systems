# HR Modular Cloud Systems – Update v30 (Master Installer v7, Security-Upgrade & Hybrid Backup/Restore)

## 1. Security-Upgrade & Master Installer v7 (loest alle 9 npm-audit-Meldungen sauber)
- **`archiver` entfernt -> eigene native Node.js ZIP-Engine (`src/lib/zip.ts`):**
  - Ersetzt `archiver` in `src/lib/access.ts` (Ordner-ZIP-Download) und `src/lib/odf-templates.ts` (WordCraft/GridCraft/DeckCraft Vorlagen) komplett ohne Drittpakete.
  - Beseitigt dauerhaft alle `glob`, `minimatch`, `archiver-utils` und `zip-stream` Sicherheitswarnungen.
- **Aktuelle, bereinigte Kernpakete (`package.json`):**
  - `next` -> `^16.5.1` (behebt alle 4 PostCSS-High-Luecken; nutzt `next build --webpack` fuer 100 % Tailwind-v3-Stabilitaet)
  - `mongodb` -> `^7.10.0` (behebt Critical SRV/OIDC-Luecke)
  - `zod` -> `^4.6.7` (behebt High Memory-DoS-Luecke; inkl. Zod-v4-Anpassung in `plugins/[id]/invoke` & `pony/[id]`)
  - `react` / `react-dom` -> `^19.2.0`, `postcss` -> `^8.5.23`, `tailwindcss` -> `^3.4.19`, `typescript` -> `^5.8.3`
- **Verbesserter `master-install.bat` & `master-install.sh` (v7):**
  - Prueft automatisch Node.js `>= 20.19` (installiert bei Bedarf Node 22 LTS).
  - Bereinigt alte `package-lock.json` mit veraltetem `archiver`/Next 15 automatisch vor `npm install`.
  - Fuehrt `npm audit --omit=dev` als Sicherheits-Check aus.
  - Richtet auf Wunsch direkt die taegliche Windows-Aufgabenplanung (`03:00 Uhr`) fuer das automatische Backup ein.

## 2. Hybrid Backup & Restore System
- **Admin-Center -> Tab „Backup & Restore“ (nur Admin):**
  - **48-Stunden-Ueberwachung:** Zeigt gruenen Status oder Warnung, falls laenger als 48 Stunden kein Backup erstellt wurde.
  - **1-Klick Vollbackup (DB + Dateien)** oder **Schnell-Backup (nur DB):** Sichert alle 24 MongoDB-Collections konsistent inkl. `manifest.json` und SHA-256-Pruefsumme.
  - **Sicherer 1-Klick Restore & ZIP-Upload:** Prueft vorab Manifest + SHA-256 + CRC32 und legt vor jedem Ueberschreiben automatisch ein **`pre-restore_*.zip`** Sicherheits-Backup an.
- **Vollautomatische Nacht-Backups (`backup-cloud.bat`, `backup-cloud.sh`, `scripts/backup-cloud-node.mjs`):**
  - Funktioniert ohne `mongodump` direkt ueber Node.js + MongoDB.
  - Automatische Rotation (Standard: 14 Archive behalten) und optionale Spiegelung auf zweite Festplatte / USB / NAS (`BACKUP_COPY_DIR` in `.env.local` oder `EXTERNES_ZIEL` in `backup-cloud.bat`).
  - Jedes automatische Nacht-Backup erscheint sofort im Admin-Center und ist 1-Klick-Restore-faehig.

## Installation
1. `HR-Modular-Cloud_Update-v30_MasterInstaller-v7-Security-Backup-Restore.zip` direkt in `hr-modular-cloud` entpacken (**alle Dateien ueberschreiben**).
2. Einfach **`master-install.bat`** (Windows) bzw. **`./master-install.sh`** (Linux) ausfuehren — erledigt Paket-Upgrade, Audit-Check, Build und optional die taegliche 03:00-Uhr-Backup-Aufgabe automatisch.
