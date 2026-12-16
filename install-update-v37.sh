#!/usr/bin/env bash
set -euo pipefail

echo "===================================================================="
echo " HR Modular Cloud - Update v37: Automatisierter GitHub-Updater"
echo "===================================================================="

if [ ! -f "package.json" ]; then
  echo "[FEHLER] Bitte direkt in den Hauptordner (neben package.json) entpacken."
  exit 1
fi

echo "[1/2] Starte Next.js Produktions-Build..."
npm run build

echo "[2/2] Fertig! Starte nun den Cloud-Dienst (z. B. sudo systemctl restart hr-cloud) neu."
