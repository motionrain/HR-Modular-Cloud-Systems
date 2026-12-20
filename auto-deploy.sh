#!/usr/bin/env bash
set -euo pipefail

APP_DIR="/home/hansnuc/hr-modular-cloud"
REPO="motionrain/hr-modular-cloud-systems"
BRANCH="main"

STAGING_DIR="$HOME/.hr-deploy-staging"
ROLLBACK_DIR="$HOME/.hr-deploy-rollback"
LOCK_FILE="$HOME/.hr-deploy.lock"
FAILED_SHA_FILE="$APP_DIR/.hr-deploy-failed-sha"
STATE_FILE="$APP_DIR/.hr-update-state.json"

FORCE_MODE=0
MARK_SYNCED=0
for arg in "$@"; do
  case "$arg" in
    --force) FORCE_MODE=1 ;;
    --mark-synced) MARK_SYNCED=1 ;;
  esac
done

log() { echo "[$(date '+%Y-%m-%d %H:%M:%S')] $*"; }

# Parallele Deployments sicher verhindern
exec 9>"$LOCK_FILE"
if ! flock -n 9; then
  log "Ein anderes Deployment laeuft bereits – ueberspringe."
  exit 0
fi

# Optionalen GitHub-Token aus .env.local laden (fuer private Repos / hoeheres API-Limit)
GITHUB_TOKEN=""
if [ -f "$APP_DIR/.env.local" ]; then
  GITHUB_TOKEN=$(grep -E '^GITHUB_DEPLOY_TOKEN=' "$APP_DIR/.env.local" | tail -n1 | cut -d'=' -f2- | tr -d '"' | tr -d "'" || true)
fi

CURL_AUTH=()
if [ -n "$GITHUB_TOKEN" ]; then
  CURL_AUTH=(-H "Authorization: Bearer ${GITHUB_TOKEN}")
fi

# 1. Aktuellen Commit-Stand auf GitHub abfragen
API_URL="https://api.github.com/repos/${REPO}/commits/${BRANCH}"
HTTP_BODY_FILE="$(mktemp)"
HTTP_CODE=$(curl -sS -m 15 -w "%{http_code}" -o "$HTTP_BODY_FILE" \
  -H "Accept: application/vnd.github+json" \
  -H "User-Agent: HR-Cloud-AutoDeploy/1.0" \
  "${CURL_AUTH[@]}" "$API_URL" || echo "000")

if [ "$HTTP_CODE" != "200" ]; then
  rm -f "$HTTP_BODY_FILE"
  log "FEHLER: GitHub-Abfrage fehlgeschlagen (HTTP ${HTTP_CODE}). Falls das Repo privat ist, GITHUB_DEPLOY_TOKEN in .env.local setzen."
  exit 1
fi

REMOTE_SHA=$(node -e "const d=JSON.parse(require('fs').readFileSync(process.argv[1],'utf8')); console.log(d.sha||'')" "$HTTP_BODY_FILE")
COMMIT_MSG=$(node -e "const d=JSON.parse(require('fs').readFileSync(process.argv[1],'utf8')); console.log(((d.commit&&d.commit.message)||'').split('\n')[0].slice(0,100))" "$HTTP_BODY_FILE")
rm -f "$HTTP_BODY_FILE"

if [ -z "$REMOTE_SHA" ]; then
  log "FEHLER: Konnte Commit-SHA von GitHub nicht auslesen."
  exit 1
fi

INSTALLED_SHA=""
if [ -f "$STATE_FILE" ]; then
  INSTALLED_SHA=$(node -e "try{const d=JSON.parse(require('fs').readFileSync(process.argv[1],'utf8')); console.log(d.installedSha||'')}catch{}" "$STATE_FILE")
fi

if [ "$MARK_SYNCED" -eq 1 ]; then
  NEW_VER=$(node -e "console.log(JSON.parse(require('fs').readFileSync(process.argv[1],'utf8')).version||'1.0.0')" "$APP_DIR/package.json")
  node -e "
    const fs=require('fs');
    fs.writeFileSync(process.argv[1], JSON.stringify({
      installedSha: process.argv[2],
      installedTag: null,
      installedVersion: process.argv[3],
      installedAt: new Date().toISOString()
    }, null, 2));
  " "$STATE_FILE" "$REMOTE_SHA" "$NEW_VER"
  rm -f "$FAILED_SHA_FILE"
  log "Aktueller Stand (${REMOTE_SHA:0:7}, v${NEW_VER}) als synchronisiert markiert."
  exit 0
fi

if [ "$FORCE_MODE" -eq 0 ] && [ "$REMOTE_SHA" = "$INSTALLED_SHA" ]; then
  exit 0
fi

if [ "$FORCE_MODE" -eq 0 ] && [ -f "$FAILED_SHA_FILE" ] && [ "$(cat "$FAILED_SHA_FILE")" = "$REMOTE_SHA" ]; then
  log "Commit ${REMOTE_SHA:0:7} ist zuvor fehlgeschlagen – warte auf neueren Commit (oder --force nutzen)."
  exit 0
fi

log "Neues Update erkannt: ${INSTALLED_SHA:0:7} -> ${REMOTE_SHA:0:7} (${COMMIT_MSG})"

# 2. Sicherheits-Backup vor dem Update (Datenbank)
if [ -f "$APP_DIR/scripts/backup-cloud-node.mjs" ]; then
  log "Erstelle Pre-Update Datenbank-Backup..."
  (cd "$APP_DIR" && node scripts/backup-cloud-node.mjs --db-only --keep=14) || log "WARNUNG: Pre-Update Backup meldete einen Fehler – fahre vorsichtig mit Staging fort."
fi

# 3. Isolierten Staging-Ordner vorbereiten & GitHub-Archiv entpacken
rm -rf "$STAGING_DIR"
mkdir -p "$STAGING_DIR/src"
TARBALL="$STAGING_DIR/release.tar.gz"

log "Lade GitHub-Archiv fuer ${REMOTE_SHA:0:7}..."
curl -fsSL -m 120 \
  -H "Accept: application/vnd.github+json" \
  -H "User-Agent: HR-Cloud-AutoDeploy/1.0" \
  "${CURL_AUTH[@]}" \
  "https://api.github.com/repos/${REPO}/tarball/${REMOTE_SHA}" \
  -o "$TARBALL"

tar -xzf "$TARBALL" -C "$STAGING_DIR/src" --strip-components=1
rm -f "$TARBALL"

if [ ! -f "$STAGING_DIR/src/package.json" ] || [ ! -d "$STAGING_DIR/src/src" ]; then
  log "FEHLER: Archiv enthaelt kein gueltiges Next.js-Projekt. Live-System bleibt unberuehrt."
  rm -rf "$STAGING_DIR"
  exit 1
fi

# .env.local fuer den Build ins Staging kopieren
[ -f "$APP_DIR/.env.local" ] && cp "$APP_DIR/.env.local" "$STAGING_DIR/src/.env.local"

# Pruefen, ob sich Abhaengigkeiten geaendert haben
DEPS_CHANGED=0
for f in package.json package-lock.json; do
  h_old=$([ -f "$APP_DIR/$f" ] && sha256sum "$APP_DIR/$f" | awk '{print $1}' || echo "")
  h_new=$([ -f "$STAGING_DIR/src/$f" ] && sha256sum "$STAGING_DIR/src/$f" | awk '{print $1}' || echo "")
  if [ "$h_old" != "$h_new" ]; then
    DEPS_CHANGED=1
  fi
done

# Bestehende node_modules fuer schnellen, isolierten Staging-Build uebernehmen
if [ -d "$APP_DIR/node_modules" ]; then
  cp -a "$APP_DIR/node_modules" "$STAGING_DIR/src/node_modules"
else
  DEPS_CHANGED=1
fi

if [ "$DEPS_CHANGED" -eq 1 ]; then
  log "Paket-Aenderung erkannt -> fuehre npm install --include=dev im Staging aus..."
  if ! (cd "$STAGING_DIR/src" && env -u NODE_ENV npm install --include=dev --no-audit --no-fund); then
    log "FEHLER: npm install fehlgeschlagen! Live-Cloud wurde nicht angefasst."
    echo "$REMOTE_SHA" > "$FAILED_SHA_FILE"
    rm -rf "$STAGING_DIR"
    exit 1
  fi
else
  log "Keine Paket-Aenderung -> ueberspringe npm install."
fi

# 4. Produktions-Build komplett isoliert im Staging erstellen
log "Erstelle Next.js Produktions-Build im Staging..."
if ! (cd "$STAGING_DIR/src" && NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 npm run build); then
  log "FEHLER: npm run build fehlgeschlagen! Live-Cloud laeuft unveraendert weiter."
  echo "$REMOTE_SHA" > "$FAILED_SHA_FILE"
  rm -rf "$STAGING_DIR"
  exit 1
fi

if [ ! -f "$STAGING_DIR/src/.next/BUILD_ID" ]; then
  log "FEHLER: .next/BUILD_ID fehlt nach dem Build! Abbruch ohne Aenderung am Live-System."
  echo "$REMOTE_SHA" > "$FAILED_SHA_FILE"
  rm -rf "$STAGING_DIR"
  exit 1
fi

# 5. Vollstaendigen Rollback-Snapshot sichern (Code + funktionierendes .next)
log "Build erfolgreich! Erstelle Rollback-Snapshot (inkl. aktuellem .next)..."
rm -rf "$ROLLBACK_DIR"
mkdir -p "$ROLLBACK_DIR"
RSYNC_EXCLUDES=(
  --exclude='.env'
  --exclude='.env.*'
  --exclude='storage/'
  --exclude='.git/'
  --exclude='Caddyfile'
  --exclude='cloud-monitor.sh'
  --exclude='auto-deploy.sh'
  --exclude='.hr-update-state.json'
  --exclude='.hr-deploy-*'
  --exclude='*.wasm'
)
if [ "$DEPS_CHANGED" -eq 0 ]; then
  RSYNC_EXCLUDES+=(--exclude='node_modules/')
fi

rsync -a "${RSYNC_EXCLUDES[@]}" "$APP_DIR/" "$ROLLBACK_DIR/"

# 6. Geprueften Staging-Stand in den Live-Ordner uebernehmen
log "Uebernehme neuen Stand ins Live-Verzeichnis..."
rsync -a --delete "${RSYNC_EXCLUDES[@]}" "$STAGING_DIR/src/" "$APP_DIR/"
chmod +x "$APP_DIR/backup-cloud.sh" "$APP_DIR/auto-deploy.sh" 2>/dev/null || true

# 7. Cloud neu starten & Health-Check durchfuehren (max. 30 Sekunden)
log "Starte hr-cloud.service neu und pruefe Erreichbarkeit..."
sudo systemctl restart hr-cloud

HEALTHY=0
for i in $(seq 1 15); do
  sleep 2
  CODE=$(curl -sS -o /dev/null -m 3 -w "%{http_code}" "http://127.0.0.1:3000" 2>/dev/null || echo "000")
  if [[ "$CODE" =~ ^(200|301|302|307|308)$ ]]; then
    HEALTHY=1
    break
  fi
done

if [ "$HEALTHY" -eq 1 ]; then
  NEW_VER=$(node -e "console.log(JSON.parse(require('fs').readFileSync(process.argv[1],'utf8')).version||'1.0.0')" "$APP_DIR/package.json")
  node -e "
    const fs=require('fs');
    fs.writeFileSync(process.argv[1], JSON.stringify({
      installedSha: process.argv[2],
      installedTag: null,
      installedVersion: process.argv[3],
      installedAt: new Date().toISOString()
    }, null, 2));
  " "$STATE_FILE" "$REMOTE_SHA" "$NEW_VER"
  rm -f "$FAILED_SHA_FILE"
  rm -rf "$STAGING_DIR"
  log "ERFOLG: Update auf ${REMOTE_SHA:0:7} (v${NEW_VER}) ist live und antwortet mit HTTP ${CODE}!"
  exit 0
fi

# 8. Automatisches Voll-Rollback bei fehlgeschlagenem Health-Check
log "KRITISCH: Neue Version antwortet nach 30s nicht (HTTP ${CODE:-000}) -> starte automatisches Rollback!"
rsync -a --delete "${RSYNC_EXCLUDES[@]}" "$ROLLBACK_DIR/" "$APP_DIR/"
sudo systemctl restart hr-cloud
echo "$REMOTE_SHA" > "$FAILED_SHA_FILE"
rm -rf "$STAGING_DIR"
log "ROLLBACK ABGESCHLOSSEN: Vorherige Version inkl. .next wurde wiederhergestellt."
exit 1
