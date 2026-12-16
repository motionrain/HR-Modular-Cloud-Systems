# HR Modular Cloud — 1-Klick-Startskripte (Windows & Linux)

Alle Dateien einfach direkt in deinen Hauptordner `hr-modular-cloud` (neben `package.json` und `Caddyfile`) kopieren.

## Windows (jetzt direkt nutzbar)
- **`start-ponycloud-komplett.bat`**: Doppelklick startet in einem Zug:
  1. MongoDB-Dienst (Port `27017`, falls noch nicht aktiv)
  2. Python-Plugin (Port `8101`, minimiert) & optional Java-Plugin (Port `8102`)
  3. Caddy HTTPS-Proxy fuer `https://ponycloud.info` (Port `80`/`443`, minimiert)
  4. HR Modular Cloud (Port `3000`) in einer **Auto-Restart-Schleife** fuer 1-Klick- & Nacht-Updates aus GitHub (Exit-Code `42`)
- **`stop-ponycloud-komplett.bat`**: Beendet Cloud, Plugins und Caddy per Doppelklick sauber.

## Linux (fuer den kommenden Mini-PC)
- **Direktstart im Terminal (1-Klick / Test):**
  ```bash
  chmod +x start-ponycloud-komplett.sh install-linux-systemd.sh
  ./start-ponycloud-komplett.sh
  ```
  Startet Python-Plugin, Caddy und die Cloud inkl. Auto-Update-Schleife und beendet alle Hintergrundprozesse bei `Strg + C` sauber mit.
- **Echter 24/7-Hintergrundbetrieb (`systemd` nach Neustart/Stromausfall):**
  ```bash
  sudo bash install-linux-systemd.sh
  ```
  Richtet `hr-cloud.service`, `hr-cloud-python.service` und Caddy als echte Linux-Systemdienste mit Autostart und automatischem Neustart nach GitHub-Updates (`SuccessExitStatus=0 42`) ein.

## Tipp fuer den GitHub-Updater
Trage unter **Admin → System-Updates → Zusaetzlich geschuetzte Dateien** optional ein:
`start-ponycloud-komplett.bat, stop-ponycloud-komplett.bat, start-ponycloud-komplett.sh, install-linux-systemd.sh`
