# HR Modular Cloud — Update v36: Smartphone-Belegscanner & Admin-Tresor

## Neu in v36
1. **Smartphone-Beleg- & Dokumentenscanner (nur fuer Admins auf dem Smartphone)**
   - Sichtbar im **Finanzplaner** (`Beleg scannen` in der Kopfleiste, im Tab `Admin-Tresor` und im Buchungsformular) sowie im **Dateimanager** (im Tab `Admin-Tresor`).
   - Nutzt ueber HTTPS (`https://ponycloud.info`) direkt die Smartphone-Rueckkamera oder die Galerie.
   - **Mehrseiten-Scan** mit 90°-Drehen, Seiten-Sortierung und 4 lokalen Dokumenten-Filtern (**Thermobon S/W**, **Beleg Klar**, **Graustufen**, **Original**).
   - Standard-Ausgabeformat **A4-PDF** (ohne Fremd-Bibliothek direkt im Browser erzeugt), alternativ **JPG** bei Einzelseiten.
   - Im Finanzplaner direkt wahlweise **„Im Tresor speichern & direkt verbuchen“** (oeffnet die Buchungsmaske mit verknuepftem Beleg) oder **„Nur im Tresor ablegen“**.

2. **Harter Admin-Tresor (strikt `role === 'admin'`)**
   - Eigener Tab **„Admin-Tresor“** im Dateimanager & im Finanzplaner — komplett unsichtbar fuer normale Benutzer, Kinderkonten, Manager und Verwaltung.
   - Automatische Ablage in `Admin-Tresor / Finanzbelege / JJJJ / JJJJ-MM` bzw. `Admin-Tresor / Dokumente / JJJJ`.
   - Serverseitige 403-Sperre in `getNodeAccess()`, absolutes Verbot fuer interne/oeffentliche Freigaben und Chat-Anhaenge.
   - Manager & Verwaltung sehen im Buchungsjournal bei verknuepften Tresor-Belegen nur ein Schloss-Badge (`Beleg im Admin-Tresor`) ohne Download-Moeglichkeit.
   - **Kassenpruefer-ZIP-Export** (`/api/finance/vault/export`) exportiert alle Belege eines Jahres inkl. `Beleg-Index_JJJJ.csv` als ZIP.
   - Alle Tresor-Dateien werden automatisch in jedem normalen Vollbackup (`storage/files/`) mitgesichert.

## Installation (Windows & Linux)
1. Entpacke dieses ZIP-Archiv direkt in deinen Cloud-Projektordner (`hr-modular-cloud`, dort wo `package.json` liegt) und ueberschreibe die bestehenden Dateien im `src`-Ordner.
2. Starte `install-update-v36.bat` (Windows) bzw. `bash install-update-v36.sh` (Linux) — oder fuehre im Projektordner `npm run build` aus.
3. Starte die HR Modular Cloud neu (Caddy laeuft einfach weiter). Keine neuen `npm install`-Pakete und keine Datenbank-Migration erforderlich!
