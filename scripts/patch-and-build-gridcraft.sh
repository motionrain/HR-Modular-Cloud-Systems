#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."
PROJECT_ROOT="$(pwd)"

SRC_ROOT=""
for cand in ./gridcraft-src ./gridcraft ./gridcraft-*; do
  if [ -f "$cand/apps/gridcraft-web/Cargo.toml" ]; then
    SRC_ROOT="$cand"
    break
  fi
done

if [ -z "$SRC_ROOT" ]; then
  echo "[1/5] Lade offiziellen storytold/gridcraft Quellcode von GitHub..."
  TMP_DIR="$(mktemp -d)"
  trap 'rm -rf "$TMP_DIR"' EXIT
  curl -fSL -o "$TMP_DIR/gc.zip" "https://github.com/storytold/gridcraft/archive/refs/tags/v0.20.0.zip" \
    || curl -fSL -o "$TMP_DIR/gc.zip" "https://github.com/storytold/gridcraft/archive/refs/heads/main.zip"
  unzip -oq "$TMP_DIR/gc.zip" -d "$TMP_DIR/ext"
  CARGO_WEB="$(find "$TMP_DIR/ext" -path "*/apps/gridcraft-web/Cargo.toml" | head -n 1)"
  EXTRACTED_ROOT="$(dirname "$(dirname "$(dirname "$CARGO_WEB")")")"
  rm -rf "$PROJECT_ROOT/gridcraft-src"
  mv "$EXTRACTED_ROOT" "$PROJECT_ROOT/gridcraft-src"
  SRC_ROOT="$PROJECT_ROOT/gridcraft-src"
  echo "  [OK] Quellcode bereit in: $SRC_ROOT"
fi

WASM_FONTS="$SRC_ROOT/crates/ui-egui/wasm-fonts"
mkdir -p "$WASM_FONTS"
for fn in Inter-Regular.ttf Inter-Bold.ttf Inter-Italic.ttf Inter-BoldItalic.ttf; do
  [ -f "$PROJECT_ROOT/public/fonts/$fn" ] && cp "$PROJECT_ROOT/public/fonts/$fn" "$WASM_FONTS/$fn"
done

python3 - "$SRC_ROOT/crates/ui-egui/src/theme/font_setup.rs" "$SRC_ROOT/crates/ui-egui/src/grid/quadrant.rs" <<'PYEOF'
import sys

fs_path, q_path = sys.argv[1], sys.argv[2]
fs = open(fs_path, encoding="utf-8").read()
if "wasm_embedded_role_font" not in fs:
    helper = (
        '#[cfg(target_arch = "wasm32")]\n'
        'fn wasm_embedded_role_font(role: &str) -> Option<FontData> {\n'
        '    match role {\n'
        '        UI | CELL => Some(FontData::from_static(include_bytes!("../../wasm-fonts/Inter-Regular.ttf"))),\n'
        '        UI_BOLD | CELL_BOLD => Some(FontData::from_static(include_bytes!("../../wasm-fonts/Inter-Bold.ttf"))),\n'
        '        CELL_ITALIC => Some(FontData::from_static(include_bytes!("../../wasm-fonts/Inter-Italic.ttf"))),\n'
        '        CELL_BOLD_ITALIC => Some(FontData::from_static(include_bytes!("../../wasm-fonts/Inter-BoldItalic.ttf"))),\n'
        '        _ => None,\n'
        '    }\n'
        '}\n\n'
        '#[cfg(not(target_arch = "wasm32"))]\n'
        'fn wasm_embedded_role_font(_role: &str) -> Option<FontData> {\n'
        '    None\n'
        '}\n\n'
    )
    needle = "    let loaded = if system { try_load(&refs) } else { None };"
    repl = "    let loaded = wasm_embedded_role_font(role).or_else(|| if system { try_load(&refs) } else { None });"
    if needle in fs:
        fs = fs.replace("fn build_role_chain(", helper + "fn build_role_chain(", 1).replace(needle, repl, 1)
        open(fs_path, "w", encoding="utf-8").write(fs)
        print("[OK] Echte Inter Regular/Bold/Italic/BoldItalic in font_setup.rs eingebettet.")

q = open(q_path, encoding="utf-8").read()
if 'matches!(&fam, FontFamily::Name(' in q:
    q = q.replace('matches!(&fam, FontFamily::Name(', 'matches!(&fam, egui::FontFamily::Name(')
    open(q_path, "w", encoding="utf-8").write(q)
elif 'cfg!(target_arch = "wasm32")' not in q and 'crate::fonts::is_emboldened(&st.font.name, st.font.italic)' in q:
    q = q.replace(
        'let slant = st.font.italic && crate::fonts::is_slanted(&st.font.name, st.font.bold);',
        'let slant = st.font.italic && (crate::fonts::is_slanted(&st.font.name, st.font.bold) || (cfg!(target_arch = "wasm32") && matches!(&fam, egui::FontFamily::Name(n) if n.as_ref() == "mono" || n.as_ref() == "serif")));'
    ).replace(
        'let embolden = st.font.bold && crate::fonts::is_emboldened(&st.font.name, st.font.italic);',
        'let embolden = st.font.bold && (crate::fonts::is_emboldened(&st.font.name, st.font.italic) || (cfg!(target_arch = "wasm32") && matches!(&fam, egui::FontFamily::Name(n) if n.as_ref() == "mono" || n.as_ref() == "serif")));'
    )
    open(q_path, "w", encoding="utf-8").write(q)
    print("[OK] Mono/Serif Fallback in quadrant.rs eingepatcht.")
PYEOF

if ! command -v cargo >/dev/null 2>&1; then
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y
  # shellcheck disable=SC1091
  source "$HOME/.cargo/env"
fi
rustup update stable
rustup target add wasm32-unknown-unknown
command -v trunk >/dev/null 2>&1 || cargo install --locked trunk

(cd "$SRC_ROOT/apps/gridcraft-web" && trunk build --release)

mkdir -p "$PROJECT_ROOT/public/gridcraft"
rm -f "$PROJECT_ROOT/public/gridcraft"/*.wasm "$PROJECT_ROOT/public/gridcraft"/*.js "$PROJECT_ROOT/public/gridcraft"/index.html
cp -r "$SRC_ROOT/dist/web"/* "$PROJECT_ROOT/public/gridcraft/"
echo "[OK] Gepatchtes GridCraft mit echten Inter Bold/Italic Schriften installiert!"
