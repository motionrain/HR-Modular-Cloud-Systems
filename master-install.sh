#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")"

echo "============================================================"
echo "   HR Modular Cloud Systems - MASTER INSTALLER v8 (Linux)"
echo "   Security-Upgrade (Next 16, MongoDB 7, Zod 4, 0 CVEs)"
echo "   + Echtzeit-SSE + Web Push (VAPID) + Backup + Craft Suite"
echo "============================================================"
echo ""

if [ ! -f "package.json" ] || [ ! -d "src/app" ]; then
  echo "[FEHLER] Bitte lege master-install.sh direkt in deinen entpackten Ordner 'hr-modular-cloud'!"
  exit 1
fi

echo "[1/9] Pruefe Module & bereinige Altlasten..."
[ -f "src/components/CloudShell.tsx" ] && echo "  [OK] Basis & Studio Layout + Handy-Stall-App" || echo "  [--] Basis fehlt!"
[ -f "src/components/modules/PonyPlanModule.tsx" ] && echo "  [OK] Pony-Planer, Fuetterung, Pflege-Doku & Historie" || echo "  [--] Pony-Planer fehlt!"
[ -f "src/app/api/shift-events/route.ts" ] && echo "  [OK] Eventplaner (Bereiche, Posten, Feste Zuteilung, Druckliste)" || echo "  [--] Eventplaner fehlt!"
[ -f "src/app/api/realtime/stream/route.ts" ] && echo "  [OK] Echtzeit-Synchronisierung (SSE) & Benachrichtigungs-Glocke" || echo "  [--] Echtzeit-SSE fehlt!"
[ -f "src/lib/web-push.ts" ] && echo "  [OK] Echtes Web Push (VAPID) fuer geschlossene Smartphones" || echo "  [--] Web Push Modul nicht vorhanden"
[ -f "src/lib/backup.ts" ] && echo "  [OK] Hybrid Backup & Restore Center (28 Collections + Storage)" || echo "  [--] Backup-Modul fehlt!"
rm -rf plugins/collabora-office plugins/mailcraft-web public/mailcraft src/app/api/wopi src/app/office src/components/office \
       install.bat install.sh build-wordcraft.bat build-wordcraft.sh build-gridcraft.bat build-gridcraft.sh 2>/dev/null || true
echo "  [OK] Altlasten bereinigt."

SUDO=""
if [ "$(id -u)" -ne 0 ] && command -v sudo >/dev/null 2>&1; then SUDO="sudo"; fi

PKG_MGR="unknown"
if command -v apt-get >/dev/null 2>&1; then PKG_MGR="apt"
elif command -v dnf >/dev/null 2>&1; then PKG_MGR="dnf"
elif command -v pacman >/dev/null 2>&1; then PKG_MGR="pacman"
elif command -v zypper >/dev/null 2>&1; then PKG_MGR="zypper"
fi

APT_UPDATED=0
apt_update_once() { [ "$APT_UPDATED" -eq 0 ] && { $SUDO apt-get update -qq; APT_UPDATED=1; }; }
install_pkg() {
  case "$PKG_MGR" in
    apt) apt_update_once; DEBIAN_FRONTEND=noninteractive $SUDO apt-get install -y "$@" ;;
    dnf) $SUDO dnf install -y "$@" ;;
    pacman) $SUDO pacman -Sy --noconfirm "$@" ;;
    zypper) $SUDO zypper --non-interactive install "$@" ;;
    *) return 1 ;;
  esac
}

echo "[2/9] Pruefe & installiere Laufzeiten (Node.js 22 LTS / >=20.19, Python 3, Java JDK)..."
for tool in curl unzip openssl; do
  command -v "$tool" >/dev/null 2>&1 || install_pkg "$tool" ca-certificates gnupg || true
done

NEED_NODE=0
if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
  NEED_NODE=1
else
  MAJ="$(node -v | sed 's/^v//' | cut -d. -f1)"
  MIN="$(node -v | sed 's/^v//' | cut -d. -f2)"
  if [ "${MAJ:-0}" -lt 20 ] || { [ "${MAJ:-0}" -eq 20 ] && [ "${MIN:-0}" -lt 19 ]; }; then
    NEED_NODE=1
  fi
fi
if [ "$NEED_NODE" -eq 1 ]; then
  if [ "$PKG_MGR" = "apt" ]; then
    curl -fsSL https://deb.nodesource.com/setup_22.x | $SUDO -E bash -
    DEBIAN_FRONTEND=noninteractive $SUDO apt-get install -y nodejs
  elif [ "$PKG_MGR" = "dnf" ]; then
    curl -fsSL https://rpm.nodesource.com/setup_22.x | $SUDO bash -
    $SUDO dnf install -y nodejs
  else
    install_pkg nodejs npm
  fi
fi
echo "  [OK] Node.js: $(node -v) (npm $(npm -v))"

command -v python3 >/dev/null 2>&1 || install_pkg python3 || true
command -v java >/dev/null 2>&1 && command -v javac >/dev/null 2>&1 || {
  [ "$PKG_MGR" = "apt" ] && { apt_update_once; DEBIAN_FRONTEND=noninteractive $SUDO apt-get install -y openjdk-21-jdk-headless || DEBIAN_FRONTEND=noninteractive $SUDO apt-get install -y openjdk-17-jdk-headless || true; }
  [ "$PKG_MGR" = "dnf" ] && { $SUDO dnf install -y java-21-openjdk-devel || true; }
  [ "$PKG_MGR" = "pacman" ] && { $SUDO pacman -Sy --noconfirm jdk-openjdk || true; }
}

echo ""
echo "[3/9] Speicher- & Backup-Verzeichnisse, Rechte & .env.local einrichten..."
mkdir -p storage/files storage/avatars storage/mail-blobs storage/backups storage/temp storage/fonts plugins public/fonts public/wordcraft public/gridcraft public/deckcraft
chmod -R 750 storage
chmod +x install-craft-suite.sh start-cloud.sh backup-cloud.sh install-linux-systemd.sh scripts/backup-cloud-node.mjs scripts/patch-and-build-gridcraft.sh 2>/dev/null || true
chmod +x plugins/python-file-analyzer/service.py plugins/python-file-analyzer/start.sh plugins/java-enterprise-bridge/start.sh 2>/dev/null || true

if [ ! -f ".env.local" ]; then
  if [ -f ".env.example" ]; then
    cp .env.example .env.local
  else
    printf 'MONGODB_URI=mongodb://127.0.0.1:27017/hr_modular_cloud\nJWT_SECRET=BITTE_MIT_ZUFALLSWERT_ERSETZEN_MINDESTENS_32_ZEICHEN\nSTORAGE_DIR=./storage\n' > .env.local
  fi
  RAND_SECRET=$(openssl rand -hex 32 2>/dev/null || head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n')
  sed -i "s|BITTE_MIT_ZUFALLSWERT_ERSETZEN_MINDESTENS_32_ZEICHEN|${RAND_SECRET}|g" .env.local
  echo "  [OK] .env.local erzeugt."
else
  echo "  [OK] Bestehende .env.local bleibt erhalten."
fi

echo ""
echo "[4/9] Synchronisiere Linux Office-Schriftarten..."
if [ -d "/usr/share/fonts" ]; then
  while IFS= read -r fontfile; do
    base="$(basename "$fontfile")"
    [ ! -f "./public/fonts/$base" ] && cp "$fontfile" "./public/fonts/$base" 2>/dev/null || true
  done < <(find /usr/share/fonts -type f \( -iname "Carlito*.ttf" -o -iname "Caladea*.ttf" -o -iname "Liberation*.ttf" -o -iname "DejaVuSans*.ttf" \) 2>/dev/null | head -n 40)
fi

echo ""
echo "[5/9] Craft Office Suite (WordCraft + GridCraft + DeckCraft WebAssembly)..."
[ -f "./install-craft-suite.sh" ] && ./install-craft-suite.sh

echo ""
echo "[6/9] Pruefe / starte MongoDB-Datenbank..."
if (echo >/dev/tcp/127.0.0.1/27017) >/dev/null 2>&1; then
  echo "  [OK] MongoDB laeuft bereits auf Port 27017."
elif command -v systemctl >/dev/null 2>&1 && systemctl list-unit-files mongod.service >/dev/null 2>&1; then
  $SUDO systemctl start mongod || true
elif command -v docker >/dev/null 2>&1 && timeout 5 docker info >/dev/null 2>&1; then
  docker compose up -d mongodb
  echo "  [OK] MongoDB-Container gestartet."
else
  echo "  [INFO] Bitte sicherstellen, dass MongoDB auf Port 27017 laeuft."
fi

echo ""
echo "[7/9] Installiere aktuelle, bereinigte NPM-Pakete (Next 16.5+, MongoDB 7.10+, Zod 4.6+, Web Push)..."
if [ -f "package-lock.json" ] && grep -q '"node_modules/archiver"' package-lock.json 2>/dev/null; then
  echo "  [...] Altes Lockfile erkannt - bereinige fuer sauberes Security-Upgrade..."
  rm -f package-lock.json
  rm -rf node_modules/archiver
fi
npm install --no-fund || { rm -rf package-lock.json node_modules; npm install --no-fund; }

# Sicherstellen, dass web-push fuer Smartphone-Hintergrundbenachrichtigungen in package.json & node_modules vorhanden ist
if [ ! -f "node_modules/web-push/package.json" ] || ! grep -q '"web-push"' package.json 2>/dev/null; then
  echo "  [...] Installiere fehlendes Paket 'web-push' (fuer Smartphone-Hintergrund-Push)..."
  npm install web-push --save --no-fund
  echo "  [OK] Paket 'web-push' installiert und in package.json eingetragen."
else
  echo "  [OK] Paket 'web-push' bereits vorhanden."
fi

echo "  [...] Sicherheitspruefung (npm audit --omit=dev):"
npm audit --omit=dev || true

echo ""
echo "[8/9] Erstelle sauberen Next.js Produktions-Build..."
rm -rf .next
npm run build
echo "  [OK] Produktions-Build abgeschlossen!"

echo ""
echo "[9/9] MASTER-INSTALLATION v8 ABGESCHLOSSEN!"
echo "   Starten:          ./start-cloud.sh"
echo "   Sofort-Backup:    ./backup-cloud.sh"
echo "   Cron-Tipp (3h):   0 3 * * * $(pwd)/backup-cloud.sh >/dev/null 2>&1"
echo "   Weboberflaeche:   http://127.0.0.1:3000"
