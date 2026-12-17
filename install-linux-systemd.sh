#!/usr/bin/env bash
set -euo pipefail

if [ "$(id -u)" -ne 0 ]; then
  echo "[FEHLER] Bitte mit Root-Rechten ausfuehren: sudo bash install-linux-systemd.sh"
  exit 1
fi

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RUN_USER="${SUDO_USER:-$(stat -c '%U' "$APP_DIR")}"

# npm auch finden, wenn Node.js unter /usr/local/bin liegt
NPM_BIN="$(command -v npm || true)"
if [ -z "$NPM_BIN" ] && [ -x "/usr/local/bin/npm" ]; then
  NPM_BIN="/usr/local/bin/npm"
fi
if [ -z "$NPM_BIN" ] || [ ! -x "$NPM_BIN" ]; then
  echo "[FEHLER] npm wurde nicht gefunden! Bitte zuerst Node.js (ab Version 20.19) installieren."
  exit 1
fi

NODE_BIN_DIR="$(dirname "$NPM_BIN")"
PY_BIN="$(command -v python3 || true)"

if [ ! -f "$APP_DIR/package.json" ]; then
  echo "[FEHLER] package.json in $APP_DIR nicht gefunden."
  exit 1
fi

if [ ! -f "$APP_DIR/.next/BUILD_ID" ]; then
  echo "[FEHLER] Es wurde noch kein Produktions-Build (.next) erstellt!"
  echo "         Bitte zuerst als Benutzer '$RUN_USER' im Ordner '$APP_DIR' ausfuehren:"
  echo "         npm install && npm run build"
  exit 1
fi

echo "===================================================================="
echo " HR Modular Cloud - Linux 24/7 systemd-Autostart (Cloudflare Tunnel)"
echo "===================================================================="
echo " Projektordner : $APP_DIR"
echo " Benutzer      : $RUN_USER"
echo " npm           : $NPM_BIN"
echo ""

# 1. HR Modular Cloud Dienst (inkl. Auto-Restart bei Exit-Code 42 nach GitHub-Update)
cat > /etc/systemd/system/hr-cloud.service <<EOF
[Unit]
Description=HR Modular Cloud (Next.js)
After=network-online.target mongod.service
Wants=network-online.target

[Service]
Type=simple
User=${RUN_USER}
WorkingDirectory=${APP_DIR}
ExecStart=${NPM_BIN} run start
Restart=always
RestartSec=3
Environment=NODE_ENV=production
Environment=PATH=${NODE_BIN_DIR}:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
SuccessExitStatus=0 42

[Install]
WantedBy=multi-user.target
EOF
echo "[OK] /etc/systemd/system/hr-cloud.service erstellt."

# 2. Python-Plugin Dienst (Port 8101)
if [ -f "$APP_DIR/plugins/python-file-analyzer/service.py" ] && [ -n "$PY_BIN" ] && [ -x "$PY_BIN" ]; then
  cat > /etc/systemd/system/hr-cloud-python.service <<EOF
[Unit]
Description=HR Modular Cloud - Python Plugin (Port 8101)
After=network.target

[Service]
Type=simple
User=${RUN_USER}
WorkingDirectory=${APP_DIR}
ExecStart=${PY_BIN} "${APP_DIR}/plugins/python-file-analyzer/service.py"
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF
  echo "[OK] /etc/systemd/system/hr-cloud-python.service erstellt."
else
  echo "[HINWEIS] Python-Plugin oder python3 nicht vorhanden - uebersprungen."
fi

systemctl daemon-reload
systemctl enable --now hr-cloud.service
if [ -f /etc/systemd/system/hr-cloud-python.service ]; then
  systemctl enable --now hr-cloud-python.service
fi

echo ""
if systemctl is-active --quiet cloudflared 2>/dev/null; then
  echo "[OK] cloudflared-Dienst laeuft bereits."
else
  echo "[HINWEIS] Cloudflare Tunnel noch auf diesem Linux-PC verbinden:"
  echo "          sudo cloudflared service install DEIN_TOKEN_AUS_CLOUDFLARE"
fi

echo ""
echo "===================================================================="
echo " Fertig! Cloud und Plugins laufen jetzt 24/7 (ohne Caddy)."
echo " Status pruefen: sudo systemctl status hr-cloud hr-cloud-python cloudflared"
echo " Live-Log      : journalctl -u hr-cloud -f"
echo "===================================================================="
