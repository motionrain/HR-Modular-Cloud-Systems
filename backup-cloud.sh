#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"

# Optionales zweites Backup-Ziel (z. B. USB-Platte / NAS / gemounteter Ordner)
# Oder direkt BACKUP_COPY_DIR=/mnt/backup/hr-cloud in .env.local setzen!
EXTERNES_ZIEL="${BACKUP_COPY_DIR:-}"
BEHALTE_ANZAHL="${BACKUP_KEEP:-14}"

if [ -n "$EXTERNES_ZIEL" ]; then
  node scripts/backup-cloud-node.mjs --keep="$BEHALTE_ANZAHL" --copy-to="$EXTERNES_ZIEL"
else
  node scripts/backup-cloud-node.mjs --keep="$BEHALTE_ANZAHL"
fi
