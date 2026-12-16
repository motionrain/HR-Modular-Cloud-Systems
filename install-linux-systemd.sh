#!/usr/bin/env bash
set -euo pipefail

if [ "$(id -u)" -ne 0 ]; then
  echo "[FEHLER] Bitte mit Root-Rechten ausfuehren: sudo bash install-linux-systemd.sh"
  exit 1
fi

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RUN_USER="${SUDO_USER:-$(stat -c '%U' "$APP_DIR")}"
NPM_BIN="$(command -v npm || echo /usr/bin/npm)"
PY_BIN="$(command -v python3 || echo /usr/bin/python3)"
CADDY_BIN="$(command -v caddy || true)"

if [ ! -f "$APP_DIR/package.json" ]; then
  echo "[FEHLER] package.json in $APP_DIR nicht gefunden."
  exit 1
fi

echo "===================================================================="
echo " HR Modular Cloud - Linux 24/7 systemd-Autostart einrichten"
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
SuccessExitStatus=0 42

[Install]
WantedBy=multi-user.target
EOF
echo "[OK] /etc/systemd/system/hr-cloud.service erstellt."

# 2. Python-Plugin Dienst (Port 8101)
if [ -f "$APP_DIR/plugins/python-file-analyzer/service.py" ]; then
  cat > /etc/systemd/system/hr-cloud-python.service <<EOF
[Unit]
Description=HR Modular Cloud - Python Plugin (Port 8101)
After=network.target

[Service]
Type=simple
User=${RUN_USER}
WorkingDirectory=${APP_DIR}
ExecStart=${PY_BIN} ${APP_DIR}/plugins/python-file-analyzer/service.py
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF
  echo "[OK] /etc/systemd/system/hr-cloud-python.service erstellt."
fi

# 3. Caddy-Dienst (falls Caddy installiert & lokales Caddyfile vorhanden)
if [ -n "$CADDY_BIN" ] && [ -f "$APP_DIR/Caddyfile" ]; then
  if systemctl list-unit-files caddy.service >/dev/null 2>&1; then
    cp "$APP_DIR/Caddyfile" /etc/caddy/Caddyfile
    systemctl enable --now caddy.service
    systemctl reload caddy.service || systemctl restart caddy.service
    echo "[OK] Offizieller caddy.service mit $APP_DIR/Caddyfile aktiviert."
  else
    setcap 'cap_net_bind_service=+ep' "$CADDY_BIN" || true
    cat > /etc/systemd/system/hr-cloud-caddy.service <<EOF
[Unit]
Description=HR Modular Cloud - Caddy HTTPS Proxy
After=network-online.target hr-cloud.service
Wants=network-online.target

[Service]
Type=simple
User=${RUN_USER}
WorkingDirectory=${APP_DIR}
ExecStart=${CADDY_BIN} run --config ${APP_DIR}/Caddyfile
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF
    systemctl enable --now hr-cloud-caddy.service
    echo "[OK] /etc/systemd/system/hr-cloud-caddy.service erstellt & gestartet."
  fi
fi

systemctl daemon-reload
systemctl enable --now hr-cloud.service
if [ -f /etc/systemd/system/hr-cloud-python.service ]; then
  systemctl enable --now hr-cloud-python.service
fi

echo ""
echo "===================================================================="
echo " Fertig! Alle Dienste laufen jetzt 24/7 und starten nach jedem Reboot."
echo " Status pruefen: systemctl status hr-cloud hr-cloud-python caddy"
echo " Live-Log      : journalctl -u hr-cloud -f"
echo "===================================================================="
