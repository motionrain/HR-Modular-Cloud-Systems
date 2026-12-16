# HR Modular Cloud — Update v38: Eigene Wetter-Standortverwaltung

## Neu in v38
- **Separate Standort-Liste direkt in der Wetter-App** (unabhaengig vom Profil-Standort, gespeichert pro Benutzerkonto in MongoDB → automatisch synchron zwischen PC & Smartphone).
- **Live-Ortsuche (Autocomplete)** ueber `/api/weather/search` (findet Orte, Ortsteile wie Karsau/Nollingen und PLZ inkl. Bundesland & Land — Tippfehler wie „Rheinfeden“ koennen nicht mehr passieren).
- **Exakte Koordinaten-Abfrage** in `/api/weather` (unterscheidet sauber zwischen gleichnamigen Orten wie Rheinfelden DE vs. Rheinfelden CH).
- **1-Klick-Schnellauswahlleiste** direkt oben im Wetter-Banner fuer alle gespeicherten Orte (inkl. eigener Kurznamen wie „Ponyhof“ oder „Zuhause“, Standard-Ort per Stern-Symbol ★, Sortierung und Loeschen).
- **Kein Aussperren mehr im Fehlerfall:** Die Standortleiste und „Orte verwalten“ bleiben immer sichtbar.

## Einspielen
1. Entpacke dieses ZIP direkt in deinen Cloud-Projektordner (`hr-modular-cloud`, neben `package.json`) und ueberschreibe die bestehenden Dateien.
2. Starte `install-update-v38.bat` (Windows) bzw. `bash install-update-v38.sh` (Linux) — oder `npm run build`.
3. Cloud neu starten. Keine neuen npm-Pakete und keine Datenbank-Migration noetig.
