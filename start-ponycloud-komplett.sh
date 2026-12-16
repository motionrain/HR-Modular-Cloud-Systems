#!/usr/bin/env bash
set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

LOG_DIR="$SCRIPT_DIR/storage/logs"
mkdir -p "$LOG_DIR"

PIDS=()

is_port_listening() {
  local port="$1"
  if command -v ss >/dev/null 2>&1; then
    ss -tln 2>/dev/null | grep -qE "[:.]${port}[[:space:]]"
    return $?
  elif command -v lsof >/dev/null 2>&1; then
    lsof -iTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1
    return $?
  fi
  return 1
}

cleanup() {
  echo ""
  echo "[STOP] Beende gestartete Hintergrunddienste (Caddy & Plugins)..."
  for pid in "${PIDS[@]:-}"; do
    if [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null; then
      kill "$pid" 2>/dev/null || true
    fi
  done
  wait 2>/dev/null || true
  echo "[STOP] Alle gestarteten Dienste sauber beendet."
}

trap cleanup INT TERM EXIT

echo "===================================================================="
echo " HR Modular Cloud - 1-Klick-Start fuer Linux (Cloud + Plugins + Caddy)"
echo " Domain: https://ponycloud.info"
echo "===================================================================="
echo ""

if [ ! -f "package.json" ]; then
  echo "[FEHLER] package.json nicht gefunden! Bitte direkt im Ordner hr-modular-cloud ausfuehren."
  exit 1
fi

if [ ! -f ".next/BUILD_ID" ]; then
  echo "[INFO] Kein Produktions-Build (.next) vorhanden. Starte npm run build..."
  npm run build || exit 1
fi

# --------------------------------------------------------------------
# 1. MongoDB (Port 27017) pruefen
# --------------------------------------------------------------------
echo "[1/4] Pruefe MongoDB (Port 27017)..."
if is_port_listening 27017; then
  echo "      OK: MongoDB laeuft auf Port 27017."
else
  if command -v systemctl >/dev/null 2>&1 && systemctl list-unit-files mongod.service >/dev/null 2>&1; then
    echo "      MongoDB inaktiv - versuche mongod zu starten..."
    sudo -n systemctl start mongod 2>/dev/null || true
  fi
  if is_port_listening 27017; then
    echo "      OK: MongoDB gestartet."
  else
    echo "      [WARNUNG] MongoDB antwortet nicht auf Port 27017."
    echo "                Bitte ggf. starten mit: sudo systemctl start mongod"
  fi
fi

# --------------------------------------------------------------------
# 2. Python-Plugin (Port 8101) & optional Java-Plugin (Port 8102)
# --------------------------------------------------------------------
echo "[2/4] Pruefe Plugins..."
if [ -f "plugins/python-file-analyzer/service.py" ]; then
  if is_port_listening 8101; then
    echo "      OK: Python-Plugin laeuft bereits auf Port 8101."
  elif command -v python3 >/dev/null 2>&1; then
    python3 plugins/python-file-analyzer/service.py >>"$LOG_DIR/python-plugin.log" 2>&1 &
    PIDS+=("$!")
    echo "      OK: Python-Plugin gestartet (PID $!, Log: storage/logs/python-plugin.log)."
  else
    echo "      [HINWEIS] python3 nicht installiert - Python-Plugin uebersprungen."
  fi
fi

if [ -f "plugins/java-enterprise-bridge/PluginServer.java" ]; then
  if is_port_listening 8102; then
    echo "      OK: Java-Plugin laeuft bereits auf Port 8102."
  elif command -v java >/dev/null 2>&1; then
    java plugins/java-enterprise-bridge/PluginServer.java >>"$LOG_DIR/java-plugin.log" 2>&1 &
    PIDS+=("$!")
    echo "      OK: Java-Plugin gestartet (PID $!, Log: storage/logs/java-plugin.log)."
  fi
fi

# --------------------------------------------------------------------
# 3. Caddy HTTPS-Reverse-Proxy (Port 80/443)
# --------------------------------------------------------------------
echo "[3/4] Pruefe Caddy HTTPS-Proxy (Port 443)..."
if [ -f "Caddyfile" ]; then
  if is_port_listening 443; then
    echo "      OK: Port 443 / Caddy laeuft bereits (z. B. als systemd-Dienst)."
  elif command -v caddy >/dev/null 2>&1; then
    # Hinweis falls Caddy als normaler Benutzer ohne cap_net_bind_service startet
    if [ "$(id -u)" -ne 0 ] && command -v getcap >/dev/null 2>&1; then
      CADDY_BIN="$(command -v caddy)"
      if ! getcap "$CADDY_BIN" 2>/dev/null | grep -q "cap_net_bind_service"; then
        echo "      [HINWEIS] Falls Port 80/443 verweigert wird, einmalig ausfuehren:"
        echo "                sudo setcap 'cap_net_bind_service=+ep' $CADDY_BIN"
      fi
    fi
    caddy run --config "$SCRIPT_DIR/Caddyfile" >>"$LOG_DIR/caddy.log" 2>&1 &
    PIDS+=("$!")
    echo "      OK: Caddy gestartet (PID $!, Log: storage/logs/caddy.log)."
  else
    echo "      [WARNUNG] caddy nicht installiert - HTTPS-Proxy uebersprungen."
  fi
else
  echo "      [HINWEIS] Kein Caddyfile im Ordner - Caddy uebersprungen."
fi

# --------------------------------------------------------------------
# 4. HR Modular Cloud (Port 3000) mit Auto-Restart nach GitHub-Updates
# --------------------------------------------------------------------
echo "[4/4] Starte HR Modular Cloud (Port 3000) mit Auto-Update-Schleife..."
echo ""
echo "===================================================================="
echo " Alles bereit! Erreichbar unter: https://ponycloud.info"
echo " Zum sauberen Beenden aller Dienste: Strg + C"
echo "===================================================================="
echo ""

while true; do
  rm -f "$SCRIPT_DIR/.hr-restart-requested"
  echo "[$(date +%H:%M:%S)] Starte Next.js Server (npm run start)..."

  set +e
  npm run start
  EXITCODE=$?
  set -e

  if [ "$EXITCODE" -eq 42 ] || [ -f "$SCRIPT_DIR/.hr-restart-requested" ]; then
    echo ""
    echo "[$(date +%H:%M:%S)] Geplanter Neustart nach GitHub-Update erkannt (Exit-Code $EXITCODE)!"
    echo "[$(date +%H:%M:%S)] Starte neue Version in 3 Sekunden..."
    sleep 3
    continue
  fi

  echo ""
  echo "[$(date +%H:%M:%S)] HR Modular Cloud beendet (Exit-Code $EXITCODE)."
  break
done
