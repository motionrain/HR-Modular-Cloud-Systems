#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")"

echo "============================================================"
echo "   HR Modular Cloud Systems - MASTER INSTALLER v6 (Linux)"
echo "   Komplett-Setup: Cloud + Schriften + Craft Suite + MongoDB"
echo "   (WordCraft + GridCraft + DeckCraft - OHNE Collabora!)"
echo "============================================================"
echo ""

if [ ! -f "package.json" ] || [ ! -d "src/app" ]; then
  echo "[FEHLER] Bitte lege master-install.sh direkt in deinen entpackten Ordner 'hr-modular-cloud'!"
  exit 1
fi

echo "[1/8] Pruefe Module & bereinige Altlasten..."
rm -rf plugins/collabora-office plugins/mailcraft-web public/mailcraft src/app/api/wopi src/app/office src/components/office \
       install.bat install.sh build-wordcraft.bat build-wordcraft.sh build-gridcraft.bat build-gridcraft.sh 2>/dev/null || true
echo "  [OK] Collabora-/WOPI-Altlasten bereinigt."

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

echo "[2/8] Pruefe & installiere Laufzeiten (Node.js 20+, Python 3, Java JDK)..."
for tool in curl unzip openssl; do
  command -v "$tool" >/dev/null 2>&1 || install_pkg "$tool" ca-certificates gnupg || true
done

NEED_NODE=0
if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
  NEED_NODE=1
else
  MAJ="$(node -v | sed 's/^v//' | cut -d. -f1)"
  [ "${MAJ:-0}" -lt 20 ] && NEED_NODE=1
fi
if [ "$NEED_NODE" -eq 1 ]; then
  if [ "$PKG_MGR" = "apt" ]; then
    curl -fsSL https://deb.nodesource.com/setup_20.x | $SUDO -E bash -
    DEBIAN_FRONTEND=noninteractive $SUDO apt-get install -y nodejs
  elif [ "$PKG_MGR" = "dnf" ]; then
    curl -fsSL https://rpm.nodesource.com/setup_20.x | $SUDO bash -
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
echo "[3/8] Speicherverzeichnisse, Rechte & .env.local einrichten..."
mkdir -p storage/files storage/avatars storage/temp storage/fonts plugins public/fonts public/wordcraft public/gridcraft public/deckcraft
chmod -R 750 storage
chmod +x install-craft-suite.sh start-cloud.sh scripts/patch-and-build-gridcraft.sh 2>/dev/null || true
chmod +x plugins/python-file-analyzer/service.py plugins/python-file-analyzer/start.sh plugins/java-enterprise-bridge/start.sh 2>/dev/null || true

if [ ! -f ".env.local" ]; then
  cp .env.example .env.local
  RAND_SECRET=$(openssl rand -hex 32 2>/dev/null || head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n')
  sed -i "s|BITTE_MIT_ZUFALLSWERT_ERSETZEN_MINDESTENS_32_ZEICHEN|${RAND_SECRET}|g" .env.local
  echo "  [OK] .env.local erzeugt."
else
  echo "  [OK] Bestehende .env.local bleibt erhalten."
fi

echo ""
echo "[4/8] Synchronisiere Linux Office-Schriftarten (Carlito, Caladea, Liberation)..."
if [ -d "/usr/share/fonts" ]; then
  while IFS= read -r fontfile; do
    base="$(basename "$fontfile")"
    [ ! -f "./public/fonts/$base" ] && cp "$fontfile" "./public/fonts/$base" 2>/dev/null || true
  done < <(find /usr/share/fonts -type f \( -iname "Carlito*.ttf" -o -iname "Caladea*.ttf" -o -iname "Liberation*.ttf" -o -iname "DejaVuSans*.ttf" \) 2>/dev/null | head -n 40)
fi
echo "  [OK] $(find ./public/fonts -type f \( -iname '*.ttf' -o -iname '*.otf' -o -iname '*.ttc' \) | wc -l) Schriftdateien in public/fonts/ bereit."

echo ""
echo "[5/8] Craft Office Suite (WordCraft + GridCraft + DeckCraft WebAssembly)..."
[ -f "./install-craft-suite.sh" ] && ./install-craft-suite.sh
if [ -f "./gridcraft-src/apps/gridcraft-web/Cargo.toml" ]; then
  read -r -p "Entpackter GridCraft-Quellcode gefunden! Echte Fett/Kursiv-Schriften einpatchen & bauen? [j/N]: " DO_GP
  [[ "$DO_GP" =~ ^[JjYy]$ ]] && ./scripts/patch-and-build-gridcraft.sh
fi

echo ""
echo "[6/8] Pruefe / starte MongoDB-Datenbank (mit Timeout-Schutz)..."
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
echo "[7/8] Installiere NPM-Pakete & erstelle sauberen Next.js Produktions-Build..."
npm install
rm -rf .next
npm run build
echo "  [OK] Produktions-Build abgeschlossen!"

echo ""
echo "[8/8] MASTER-INSTALLATION v6 ABGESCHLOSSEN!"
echo "   Starten:          ./start-cloud.sh"
echo "   Weboberflaeche:   http://127.0.0.1:3000"
echo "   Admin-Login:      admin / ChangeMeNow!2026"
