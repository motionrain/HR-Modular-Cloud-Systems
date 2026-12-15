#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

WITH_PLUGINS=1
for arg in "$@"; do [ "$arg" = "--no-plugins" ] && WITH_PLUGINS=0; done

PIDS=()
cleanup() {
  for pid in "${PIDS[@]:-}"; do kill "$pid" 2>/dev/null || true; done
}
trap cleanup EXIT INT TERM

if ! (echo >/dev/tcp/127.0.0.1/27017) >/dev/null 2>&1; then
  if command -v docker >/dev/null 2>&1 && timeout 5 docker info >/dev/null 2>&1; then
    docker compose up -d mongodb >/dev/null 2>&1 || true
    echo "[OK] MongoDB-Container gestartet."
  else
    echo "[WARNUNG] MongoDB auf Port 27017 antwortet noch nicht."
  fi
else
  echo "[OK] MongoDB auf Port 27017 erreichbar."
fi

if [ "$WITH_PLUGINS" -eq 1 ]; then
  if [ -f "plugins/python-file-analyzer/service.py" ] && command -v python3 >/dev/null 2>&1; then
    python3 plugins/python-file-analyzer/service.py &
    PIDS+=($!)
    echo "[OK] Python-Plugin aktiv (http://127.0.0.1:8101)"
  fi
  if [ -f "plugins/java-enterprise-bridge/PluginServer.java" ] && command -v java >/dev/null 2>&1; then
    java plugins/java-enterprise-bridge/PluginServer.java &
    PIDS+=($!)
    echo "[OK] Java-Plugin aktiv (http://127.0.0.1:8102)"
  fi
fi

LAN_IP="$(hostname -I 2>/dev/null | awk '{print $1}')"
echo "[START] HR Modular Cloud Systems -> http://127.0.0.1:3000"
[ -n "${LAN_IP:-}" ] && echo "[INFO]  Handy (WLAN)             -> http://${LAN_IP}:3000"
if [ -f ".next/BUILD_ID" ]; then npm run start; else npm run dev; fi
