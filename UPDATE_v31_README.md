# HR Modular Cloud Systems – Update v31 (Backup-Tab-Fix, Lokale WLAN/LAN-Freigabe mit QR-Code & PWA „Als App installieren“)

## Was dieses Update bringt
1. **Backup & Restore jetzt sofort sichtbar im Admin-Center (`AdminModule.tsx` + komplettes Backup-System):**
   - Im Admin-Center gibt es jetzt sowohl den Tab **„Backup & Restore“** als auch den Schnell-Button oben rechts — fuer manuelle 1-Klick-Vollbackups (DB + Dateien), Schnell-Backups (nur DB), Download, 48h-Status-Warnung und sicheren 1-Klick-Restore mit automatischer Vorab-Sicherung.
2. **Lokale WLAN/LAN-Freigabe fuer Handy-Tests (`LanPwaPanel.tsx`, `/api/admin/network`, `lan-freigabe-einrichten.bat`):**
   - Neuer Admin-Tab **„Handy & LAN-Freigabe“** mit automatischer Erkennung deiner lokalen WLAN-IP, **Offline-QR-Code** direkt zum Abfotografieren mit der Handy-Kamera und 1-Klick-Link-Kopie.
   - Einmaliger Doppelklick auf **`lan-freigabe-einrichten.bat`** oeffnet sauber Port `3000` in der Windows-Firewall fuer dein Heimnetz.
   - **`start-cloud.bat`** zeigt beim Start jetzt automatisch auch deine **Handy (WLAN)**-Adresse an.
3. **Echte „Als App installieren“-Funktion (PWA, `sw.js`, `manifest.webmanifest`, PNG-Icons, `PwaInstallManager.tsx`):**
   - Enthaelt alle echten CI-App-Icons (`icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png`) und einen schlanken Service Worker (`public/sw.js`).
   - Sichtbarer Button **„Als App installieren“** im mobilen **Mehr**-Menue, im Benutzer-Menue sowie als dezentes Mobil-Banner — inkl. direktem OS-Installationsdialog (Android/Edge/Chrome ueber HTTPS) und gefuehrter Kurzanleitung fuer iPhone Safari & lokales HTTP-Test-WLAN.

## Installation
1. `HR-Modular-Cloud_Update-v31_BackupTabFix-LANFreigabe-PWAAppInstall.zip` direkt in `hr-modular-cloud` entpacken (**alle Dateien ueberschreiben**).
2. Einmal **`npm run build`** ausfuehren.
3. Einmal **`lan-freigabe-einrichten.bat`** per Doppelklick starten (oeffnet Port 3000 im Heim-WLAN).
4. Cloud starten (`start-cloud-mit-plugins.bat`), unter **Admin -> Handy & LAN-Freigabe** den QR-Code mit dem Handy scannen und testen!
