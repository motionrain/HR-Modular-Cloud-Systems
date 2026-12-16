#!/usr/bin/env bash
set -euo pipefail

echo "===================================================================="
echo " HR Modular Cloud - Update v36: Smartphone-Belegscanner & Admin-Tresor"
echo "===================================================================="

if [ ! -f "package.json" ]; then
  echo "[FEHLER] Bitte dieses Update direkt in den Hauptordner deiner HR Modular Cloud (neben package.json) entpacken."
  exit 1
fi

echo "[1/2] Starte Next.js Produktions-Build..."
npm run build

echo "[2/2] Fertig! Starte nun den Cloud-Dienst neu."
