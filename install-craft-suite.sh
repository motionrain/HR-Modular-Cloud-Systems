#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")"
FORCE=0
for arg in "$@"; do
  [ "$arg" = "--force" ] && FORCE=1
done

echo "============================================================"
echo "   HR Modular Cloud - Craft Office Suite Installer (Linux)"
echo "   WordCraft + GridCraft + DeckCraft + MailCraft (WebAssembly)"
echo "============================================================"
echo ""

extract_zip() {
  local zip_path="$1"
  local dest_dir="$2"
  if command -v unzip >/dev/null 2>&1; then
    unzip -oq "$zip_path" -d "$dest_dir"
  elif command -v python3 >/dev/null 2>&1; then
    python3 - "$zip_path" "$dest_dir" <<'PYEOF'
import sys, zipfile
with zipfile.ZipFile(sys.argv[1], 'r') as zf:
    zf.extractall(sys.argv[2])
PYEOF
  else
    echo "[FEHLER] Weder 'unzip' noch 'python3' gefunden."
    exit 1
  fi
}

install_craft_app() {
  local app_key="$1"
  local repo="$2"
  local display="$3"
  local target_dir="./public/${app_key}"
  mkdir -p "$target_dir"

  echo "------------------------------------------------------------"
  echo "[*] ${display} (${repo}) -> ${target_dir}"

  if [ "$FORCE" -eq 0 ] && [ -f "${target_dir}/index.html" ] && ls "${target_dir}"/*.wasm >/dev/null 2>&1; then
    echo "  [OK] Bereits installiert - uebersprungen (Neuinstallation mit --force)."
    return 0
  fi

  local local_zip=""
  shopt -s nullglob
  local local_matches=("./${app_key}-web-"*.zip "./${app_key}-web"*.zip)
  shopt -u nullglob
  if [ "${#local_matches[@]}" -gt 0 ]; then
    local_zip="${local_matches[0]}"
    echo "  [OK] Lokales Release-ZIP gefunden: $(basename "$local_zip")"
  fi

  local tmp_dir
  tmp_dir="$(mktemp -d)"
  local zip_to_extract="$local_zip"

  if [ -z "$zip_to_extract" ]; then
    echo "  [...] Suche neuestes WebAssembly-Release auf GitHub..."
    local api_url="https://api.github.com/repos/${repo}/releases/latest"
    local dl_url=""
    if command -v python3 >/dev/null 2>&1; then
      dl_url="$(curl -fsSL --max-time 20 -H "User-Agent: HR-Modular-Cloud-Installer" "$api_url" \
        | python3 -c "import sys, json; d=json.load(sys.stdin); assets=d.get('assets',[]); m=[a['browser_download_url'] for a in assets if '${app_key}-web' in a['name'].lower() and a['name'].lower().endswith('.zip')]; print(m[0] if m else '')" 2>/dev/null || true)"
    else
      dl_url="$(curl -fsSL --max-time 20 -H "User-Agent: HR-Modular-Cloud-Installer" "$api_url" \
        | grep -oE "https://github\\.com/${repo}/releases/download/[^\"]*${app_key}-web[^\"]*\\.zip" | head -n 1 || true)"
    fi

    if [ -z "$dl_url" ]; then
      echo "  [WARNUNG] Konnte Download-URL fuer ${display} nicht ermitteln."
      echo "  Manuell laden: https://github.com/${repo}/releases"
      rm -rf "$tmp_dir"
      return 1
    fi

    zip_to_extract="${tmp_dir}/${app_key}-web.zip"
    echo "  [...] Lade herunter: $(basename "$dl_url")"
    if ! curl -fSL --progress-bar --max-time 180 -o "$zip_to_extract" "$dl_url"; then
      echo "  [FEHLER] Download fehlgeschlagen fuer ${display}."
      rm -rf "$tmp_dir"
      return 1
    fi
  fi

  local unpack_dir="${tmp_dir}/unpacked"
  mkdir -p "$unpack_dir"
  extract_zip "$zip_to_extract" "$unpack_dir"

  local index_found
  index_found="$(find "$unpack_dir" -name "index.html" | head -n 1 || true)"
  if [ -z "$index_found" ]; then
    echo "  [FEHLER] Keine index.html im ${display}-Archiv gefunden!"
    rm -rf "$tmp_dir"
    return 1
  fi

  local src_dir
  src_dir="$(dirname "$index_found")"
  rm -f "${target_dir}"/*.wasm "${target_dir}"/*.js "${target_dir}"/index.html
  cp -r "${src_dir}"/* "${target_dir}/"
  rm -rf "$tmp_dir"
  echo "  [OK] ${display} erfolgreich installiert!"
}

FAILED=0
install_craft_app "wordcraft" "storytold/wordcraft" "WordCraft (Textdokumente)" || FAILED=1
install_craft_app "gridcraft" "storytold/gridcraft" "GridCraft (Tabellenkalkulation)" || FAILED=1
install_craft_app "deckcraft" "storytold/deckcraft" "DeckCraft (Praesentationen)" || FAILED=1
install_craft_app "mailcraft" "UCSLabs/mailcraft" "MailCraft (E-Mail / JMAP)" || FAILED=1

echo ""
echo "============================================================"
if [ "$FAILED" -eq 0 ]; then
  echo "   ALLE 4 CRAFT SUITE APPS BEREIT!"
else
  echo "   Setup abgeschlossen (einzelne Apps ggf. manuell pruefen)."
fi
echo "============================================================"
