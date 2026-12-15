<div align="center">

# HR Modular Cloud Systems — Studio Edition

**100 % selbst gehostete, modulare Team-, Vereins- & Stall-Cloud-Plattform**  
*Wochen- & Einsatzplan • Eventplaner • Discord-Style Team-Chat • Cloud-Mail Pro • Craft Office Suite (WASM) • Vereins-Finanzen • Backup & Restore • Installierbare Handy-App (PWA)*

[![License](https://img.shields.io/badge/License-Apache_2.0-1473E6.svg)](LICENSE)
[![Next.js](https://img.shields.io/badge/Next.js-16.5-000000?logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19.2-149ECA?logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![MongoDB](https://img.shields.io/badge/MongoDB-7-47A248?logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![PWA Ready](https://img.shields.io/badge/Mobile-PWA_%26_Wischgesten-16A34A)](#mobile-app-pwa--barrierefreiheit)

</div>

---

## Überblick

**HR Modular Cloud Systems** ist eine vollständig lokal betreibbare (**Local-First / Self-Hosted**) All-in-One-Plattform für Vereine, Reit- und Ponyhöfe, kleine Betriebe und Teams. Statt verstreuter Zettel, unübersichtlicher Messenger-Gruppen und teurer Cloud-Abos vereint das System Einsatzplanung, Kommunikation, Dateiverwaltung, Office-Bearbeitung im Browser, Finanzen und Datensicherung unter einer aufgeräumten **Studio-Oberfläche** (Dunkel- & Hellmodus) – auf dem Desktop wie auf dem Smartphone.

### Kernprinzipien
* **100 % Datensouveränität:** Läuft auf dem eigenen Windows-PC, Linux-Server, Mini-PC oder NAS – kein Vendor-Lock-in, keine laufenden Cloud-Lizenzkosten.
* **Konsequent mobil- & familienfreundlich:** Installierbare **PWA-App** mit schlanker 1-Zeilen-Handy-Navigation, **Seitwärts-Wischen** zwischen den Hauptbereichen, **Sehhilfe (`A+`)** für große Schrift und klaren Kontrast sowie einem kindgerechten **Eltern-Kind-Freigabemodus**.
* **Null externe ZIP-Altlasten:** Eigene native Node.js-ZIP-Engine (`src/lib/zip.ts` auf Basis von `zlib`), modernes Paket-Fundament (**Next.js 16**, **MongoDB 7**, **Zod 4**) und integriertes Hybrid-Backup mit Integritätsprüfung.

---

## Funktionsumfang

### Einsatzplanung & Vereinsorganisation
| Modul | Highlights |
| :--- | :--- |
| **Wochen- / Pony- & Pferde-Einteilungsplan** | 1- bis 6-Wochen-Ansicht mit **Woche A (gerade KW) / Woche B (ungerade KW)**, täglicher Fütterungs-Zeile, Drag-&-Drop-Einteilung, Wiederholungen, kindgerechter **Pflege-Doku** (Aktivitäten & Stimmungs-Emoji), **Pflege-Historie & PDF/Druck-Export** (Admin/Manager) sowie **1-Klick-Zeitraum-Vertretung** bei Krankheit oder Urlaub. |
| **Eventplaner & Schicht-Statistik** | Einheitliche **07:00–22:00 Zeitskala** (30-Min-Raster, 2 Spalten pro Tag, Drag-&-Drop-Verschieben & Kantenziehen), 1/2/4/6-Wochen-Ansichten, farbige Tätigkeitskategorien, Selbst-Beitritt für Helfer, **1-Klick-Einteilung ganzer Zusatz-Rollen**, `.ics`-Export und detaillierte Stunden-, Wochentags- & Team-Paar-Statistik mit CSV-Export. |
| **Eltern-Kind-Modus (Geistereinträge)** | Kinderkonten können sich sicher selbst im Wochen- und Eventplaner eintragen; Buchungen erscheinen zunächst als **Geistereintrag** und senden eine automatische Benachrichtigung an die verknüpften Eltern zur 1-Klick-Bestätigung, Übernahme oder Änderung. |
| **Team-Kalender (`.ics`)** | Gemeinsamer Vereins- & Team-Kalender mit direktem `.ics`-Download für Outlook, Apple Kalender und Google Kalender. |
| **Aufgaben-Board (Kanban)** | Trello-ähnliche Spalten, Drag & Drop, Checklisten, Prioritäten und Team-Zuweisungen. |

### Kommunikation & Zusammenarbeit
* **Discord-Style Team-Chat:** Öffentliche Team-Kanäle (`#Allgemein` u. a.) und 1:1-Direktnachrichten, am Handy mit aufziehbarer linker Kanäle- & Mitglieder-Leiste (**Slide-Over Drawer**), Live-Online-Status, In-Chat-Suche, Zitat-Antworten mit Verbindungslinie, Anpinnen, Markdown (`**fett**`, `*kursiv*`, `` `Code` ``, `@Erwähnungen`), YouTube- & Link-Vorschau, direktem Foto-/Datei-Upload sowie farbigen **Rollen- & Auszeichnungs-Badges**.
* **340+ Emojis & Multi-Provider GIF-Picker:** 9 Emoji-Kategorien (inkl. Pferde-/Stall-Kategorie, *Zuletzt genutzt* & deutscher Live-Suche) sowie integrierter GIF-Picker mit **24 selbst gehosteten animierten Stall- & Team-GIFs**, Cloud-`.gif`-Upload und optionaler Live-Suche über **KLIPY**, **GIPHY** oder **HumorAPI** (mit zentralem Jugendschutzfilter).
* **Cloud-Mail Pro (Lokal & IMAP/SMTP):** Interne Cloud-Postfächer (`benutzer@hr-cloud.local`), Anbindung externer IMAP/SMTP-Konten (AES-256-GCM verschlüsselt), HTML-Signaturen-Manager, flexibles 3-Spalten-/Fokus-Layout am Desktop und Vollbreiten-Ansicht am Handy.
* **Dateien & Craft Office Suite (WebAssembly):** Eigene Ablage + freischaltbarer **Globaler Team-Ordner**, interne & öffentliche Freigabelinks, Bild-/PDF-/Text-Vorschau, ZIP-Ordnerdownload sowie direktes Erstellen und Bearbeiten von **WordCraft (`.docx`/`.odt`)**, **GridCraft (`.xlsx`/`.ods`)** und **DeckCraft (`.pptx`)** vollständig im Browser – ohne Collabora oder Microsoft 365.
* **Vereins-Finanzen & Dashboard:** Einnahmen-/Ausgaben-Buchhaltung (SKR 42), Bankkonten & Barkasse, Kostenstellen, Beleg-Zuordnung sowie eine integrierte **Pro-Wetterstation** mit 7-Tage-Vorhersage, Windrose, 24h-Kurve und Live-Wolken-/Regenradar.

### Administration, Rollen & Datensicherheit
* **Rollenmanager (mit Kontrast-Garantie):** Freie Farb- & Namenswahl für alle 4 System-Rollen (*Admin*, *Manager*, *Verwaltung*, *Benutzer*) mit automatischer WCAG-Kontrastberechnung, beliebig viele eigene **Zusatz-Rollen & Kinder-Auszeichnungen** (ab 1 Zeichen oder Einzel-Emoji wie `🏆`, `🥇`, `⭐`), Mehrfachzuweisung pro Benutzer, optionale Eventplaner-/Pony-Plan-Verwaltungsrechte und Chat-Badges.
* **Hybrid Backup & Restore Center:** 1-Klick-**Vollbackup** (alle 24 MongoDB-Collections + `storage/`-Dateien) oder **Schnell-Backup** (nur DB) direkt im Admin-Center, 48-Stunden-Statusüberwachung, SHA-256- & CRC32-Integritätsprüfung, automatisches Vorab-Sicherheitsbackup (`pre-restore_*.zip`) vor jedem Restore sowie vollautomatische Nacht-Backups via `backup-cloud.bat` / `backup-cloud.sh` mit Rotation (Standard: 14 Archive) und optionaler Spiegelung auf NAS/USB.
* **Admin GIF-API-Manager:** Verschlüsselte Verwaltung von API-Keys (**KLIPY**, **GIPHY**, **HumorAPI**, Tenor-kompatible Endpunkte) direkt in der Weboberfläche inklusive Live-Verbindungstest und Jugendschutz-Stufe.
* **Handy & LAN-Freigabe:** Automatische Erkennung der lokalen WLAN-/LAN-IP, integrierter **Offline-QR-Code** zum sofortigen Abfotografieren und 1-Klick-Firewall-Skript (`lan-freigabe-einrichten.bat` / `.sh`).
* **Plugin-Engine im Admin-Center:** Verwaltung und Live-Health-Checks für optionale Python-3-, Java-JDK-, Next.js- und Webhook-Microservices.

---

## Mobile App (PWA) & Barrierefreiheit

* **Als App installierbar (Android & iOS):** Vollständiges Web-App-Manifest (`public/manifest.webmanifest`), PNG-App-Icons (`192px`, `512px`, `maskable`, `apple-touch-icon`) und schlanker Service Worker (`public/sw.js`).
* **Seitwärts-Wischen:** Auf Smartphones wechselt eine horizontale Wischgeste direkt zwischen **Ponys ↔ Events ↔ Chat ↔ Termine**; im Wochenplan blättert ein Wisch auf der Wochen-Leiste direkt durch die Wochen.
* **Sehhilfe (`A+`):** Ein Tipp auf **`A+`** in der oberen Leiste (oder im *Mehr*-Menü) vergrößert Schriften und Bedienelemente dauerhaft und erhöht den Kontrast – ideal für ältere Nutzer, Kinder und helles Sonnenlicht im Stall.

---

## Technologie-Stack

* **Frontend & API:** Next.js 16 (App Router, Webpack-Build), React 19, TypeScript 5.8, Tailwind CSS 3.4, Lucide Icons
* **Datenbank:** MongoDB 7 (nativer `mongodb` 7.10 Treiber, 24 Collections)
* **Sicherheit & Auth:** HTTP-Only JWT-Session-Cookies (`jose`), Passwort-Hashing (`bcryptjs`), AES-256-GCM-Verschlüsselung für Mail- & API-Secrets, Eingabevalidierung (`zod` v4)
* **Office & ZIP:** WordCraft / GridCraft / DeckCraft (WebAssembly), eigene abhängigkeitsfreie Node.js-ZIP-Engine (`src/lib/zip.ts`)
* **Optionale Plugins:** Python 3 File Analyzer (`Port 8101`), Java JDK 21 Enterprise Bridge (`Port 8102`)

---

## Voraussetzungen

| Komponente | Empfohlen | Hinweis |
| :--- | :--- | :--- |
| **Node.js** | **22 LTS** (mind. `>= 20.19.0`) | Erforderlich für Next.js 16 & MongoDB 7 |
| **MongoDB** | **MongoDB 7** (lokal oder Docker) | `docker-compose.yml` enthalten |
| **Python 3 / Java JDK 21** | Optional | Nur für die Beispiel-Microservice-Plugins nötig |

---

## Schnellstart & Installation

### Option 1: Master Installer v7 (Empfohlen für Windows & Linux)

1. Repository klonen oder als ZIP entpacken:
   ```bash
   git clone https://github.com/motionrain/hr-modular-cloud-systems.git
   cd hr-modular-cloud-systems
   ```
2. **Windows:** Doppelklick auf **`master-install.bat`**  
   **Linux:**
   ```bash
   chmod +x master-install.sh
   ./master-install.sh
   ```
   Der Master Installer prüft automatisch die Laufzeiten, legt die Verzeichnisse und `.env.local` (inkl. sicherem Zufalls-`JWT_SECRET`) an, synchronisiert Schriftarten, lädt bei Bedarf die Craft Office Suite, startet MongoDB, führt `npm install` + `npm audit --omit=dev` + `npm run build` aus und richtet unter Windows auf Wunsch direkt das tägliche **03:00-Uhr-Nachtbackup** ein.

3. **Cloud starten:**
   * **Windows (mit Plugins):** `start-cloud-mit-plugins.bat` (oder nur Cloud: `start-cloud.bat`)
   * **Linux:** `./start-cloud.sh` (oder ohne Plugins: `./start-cloud.sh --no-plugins`)

4. **Im Browser öffnen:** `http://127.0.0.1:3000`
   * **Standard-Admin-Login beim Erststart:** `admin` / `ChangeMeNow!2026`  
     *(Bitte das Admin-Passwort nach dem ersten Login sofort unter **Mein Profil → Passwort** ändern!)*

### Option 2: Manuelle Installation (Entwickler / Server)

```bash
cp .env.example .env.local
# JWT_SECRET in .env.local auf mind. 32 zufaellige Zeichen setzen!

docker compose up -d mongodb
npm install
npm run build
npm run start
```

---

## Umgebungsvariablen (`.env.local`)

Alle Variablen sind in `.env.example` dokumentiert. Die Datei `.env.local` wird niemals ins Git-Repository eingecheckt.

| Variable | Pflicht | Standardwert | Beschreibung |
| :--- | :---: | :--- | :--- |
| `MONGODB_URI` | Ja | `mongodb://127.0.0.1:27017/hr_modular_cloud` | Verbindungs-URI zu MongoDB 7 |
| `JWT_SECRET` | Ja | *(Zufallswert, mind. 32 Zeichen)* | Schlüssel für Session-Tokens sowie AES-256-GCM-Verschlüsselung (Mail- & GIF-API-Keys) |
| `APP_URL` | Optional | `http://127.0.0.1:3000` | Externe Basis-URL; ab `https://...` werden Session-Cookies automatisch mit `Secure` gesetzt |
| `STORAGE_DIR` | Optional | `./storage` | Speicherort für Uploads, Avatare, Mail-Blobs und Backups |
| `BACKUP_DIR` | Optional | `./storage/backups` | Abweichender Zielordner für Cloud-Backups |
| `BACKUP_COPY_DIR` | Optional | *(leer)* | Zweites Backup-Ziel (z. B. USB-Platte / NAS) für `backup-cloud.bat` / `.sh` |
| `BACKUP_KEEP` | Optional | `14` | Anzahl automatischer Backups, die vor der Rotation behalten werden |
| `CLOUD_MAIL_DOMAIN` | Optional | `hr-cloud.local` | Domain für interne Cloud-Mail-Adressen |
| `KLIPY_API_KEY` / `GIPHY_API_KEY` | Optional | *(leer)* | Alternativ bequem und verschlüsselt im Web unter **Admin → GIF-APIs** konfigurierbar |

---

## Lokale WLAN-Freigabe, HTTPS & Backups

### Am Handy im Heim-WLAN testen
1. **Windows:** Einmalig **`lan-freigabe-einrichten.bat`** per Doppelklick starten (öffnet Port `3000` nur für das private Heimnetz).  
   **Linux:** `./lan-freigabe-einrichten.sh` ausführen.
2. Im Browser **Admin → Handy & LAN-Freigabe** öffnen und den dort erzeugten **Offline-QR-Code** mit dem Smartphone scannen.

### Produktivbetrieb mit HTTPS (empfohlen für 1-Klick-PWA-Installation)
Für den externen Zugriff über eine eigene Domain (z. B. `cloud.mein-verein.de`) empfiehlt sich ein schlanker Reverse Proxy wie **Caddy** (automatisches Let's-Encrypt-Zertifikat) vor `127.0.0.1:3000` – dazu `APP_URL=https://cloud.mein-verein.de` in `.env.local` setzen.

### Automatisches Nacht-Backup (CLI)
```bash
# Manuelles CLI-Vollbackup mit Rotation (14 Archive)
npm run backup

# Oder mit direkter Spiegelung auf ein zweites Laufwerk / NAS
node scripts/backup-cloud-node.mjs --keep=14 --copy-to="/mnt/nas/hr-cloud-backups"
```
> **Wichtig (3-2-1-Regel):** Aus Sicherheitsgründen ist `.env.local` bewusst **nicht** im Backup-ZIP enthalten. Bitte bewahre eine Kopie deiner `.env.local` getrennt im Passwort-Manager auf.

---

## Projektstruktur

```text
hr-modular-cloud-systems/
├── src/
│   ├── app/                  # Next.js App Router Seiten & REST-API-Endpunkte (/api/*)
│   ├── components/           # CloudShell, Module (Pony, Events, Chat, Mail, Finanzen, Admin ...)
│   ├── lib/                  # DB, Auth, Rollenmanager, Backup/Restore, native ZIP, QR-Code, Crypto
│   └── types/                # Zentrale TypeScript-Typdefinitionen
├── public/                   # PWA-Manifest, Service Worker, Icons, Craft Office WASM, freie Fonts
├── plugins/                  # Optionale Python-, Java- & Web-Plugin-Manifeste
├── scripts/                  # CLI-Backup, MongoDB-Setup, Font-Sync & Craft-Installer
├── master-install.bat / .sh  # Komplett-Installer v7 (Windows & Linux)
├── start-cloud*.bat / .sh    # Server-Starter (inkl. WLAN-IP-Anzeige)
├── backup-cloud.bat / .sh    # Automatisches Hybrid-Backup (CLI)
├── lan-freigabe-einrichten.* # Firewall-Freigabe fuer lokales WLAN-Testing
├── LICENSE                   # Apache License 2.0 (vollstaendig)
└── NOTICE                    # Urheberrecht, Markenhinweis & Drittanbieter-Lizenzen
```

---

## Lizenz & Rechtliche Hinweise

Dieses Projekt steht unter der **Apache License, Version 2.0** — siehe [`LICENSE`](LICENSE) und [`NOTICE`](NOTICE).

* **Urheberrecht:** Copyright © 2026 **Hans Richter** (`hgr3d@mail.de`).
* **Namensnennung & Marken:** Bei Weitergabe oder Weiterentwicklung muss die Datei [`NOTICE`](NOTICE) erhalten bleiben (Apache-2.0 Abschnitt 4d). Markenname, Logos und Corporate-Identity-Grafiken sind nach Abschnitt 6 der Apache-2.0 nicht für fremdes Rebranding freigegeben.
* **Drittanbieter-Komponenten:** Eingebundene Open-Source-Projekte wie die **Craft Office Suite** (WordCraft, GridCraft, DeckCraft — MIT/Apache-2.0) und freie Schriftarten (Inter, Carlito, Caladea, Liberation) unterliegen ihren jeweiligen Lizenzen (Details siehe [`NOTICE`](NOTICE)).
* **Betreiberverantwortung:** Jeder Self-Hosting-Betreiber ist selbst verantwortlich für DSGVO-Konformität, HTTPS-Absicherung, regelmäßige Backups und eigene API-Schlüssel.
