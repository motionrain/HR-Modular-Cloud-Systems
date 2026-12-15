#!/usr/bin/env bash
set -euo pipefail
echo "============================================================"
echo "  HR Modular Cloud - Lokale WLAN/LAN-Freigabe (Linux)"
echo "============================================================"

if command -v ufw >/dev/null 2>&1; then
  sudo ufw allow 3000/tcp comment "HR Modular Cloud LAN" || true
  echo "[OK] UFW Port 3000 freigegeben."
elif command -v firewall-cmd >/dev/null 2>&1; then
  sudo firewall-cmd --add-port=3000/tcp --permanent || true
  sudo firewall-cmd --reload || true
  echo "[OK] firewalld Port 3000 freigegeben."
else
  echo "[INFO] Keine aktive Linux-Firewall (ufw/firewalld) erkannt."
fi

echo ""
echo "Deine lokale WLAN/LAN-Adresse(n) fuer das Handy:"
hostname -I 2>/dev/null | tr ' ' '\n' | grep -E '^[0-9]+\.' | while read -r ip; do
  echo "  -> http://${ip}:3000"
done
