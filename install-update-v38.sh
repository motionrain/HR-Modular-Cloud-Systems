#!/usr/bin/env bash
set -euo pipefail

echo "===================================================================="
echo " HR Modular Cloud - Update v38: Wetter-Standortverwaltung"
echo "===================================================================="

if [ ! -f "package.json" ]; then
  echo "[FEHLER] Bitte direkt in den Hauptordner (neben package.json) entpacken."
  exit 1
fi

npm run build
echo "Fertig! Starte nun den Cloud-Dienst neu."
