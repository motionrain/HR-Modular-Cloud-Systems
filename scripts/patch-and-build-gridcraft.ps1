$ErrorActionPreference = 'Stop'
$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectRoot

Write-Host "============================================================"
Write-Host "   GridCraft 1-Klick Bold/Italic Real-Fonts Patcher (Win)"
Write-Host "   Bettet echte Inter Regular/Bold/Italic/BoldItalic ein!"
Write-Host "============================================================"
Write-Host ""

$srcRoot = $null
foreach ($cand in @('gridcraft-src', 'gridcraft')) {
    $p = Join-Path $ProjectRoot $cand
    if (Test-Path (Join-Path $p 'apps\gridcraft-web\Cargo.toml')) { $srcRoot = $p; break }
}
if (-not $srcRoot) {
    $found = Get-ChildItem -Path $ProjectRoot -Directory -Filter 'gridcraft-*' -ErrorAction SilentlyContinue | Where-Object {
        Test-Path (Join-Path $_.FullName 'apps\gridcraft-web\Cargo.toml')
    } | Select-Object -First 1
    if ($found) { $srcRoot = $found.FullName }
}

# Falls gridcraft-src fehlt -> automatisch offiziellen storytold/gridcraft Quellcode von GitHub laden!
if (-not $srcRoot) {
    Write-Host "[1/5] Lade offiziellen GridCraft-Quellcode von GitHub (storytold/gridcraft)..." -ForegroundColor Cyan
    $tmpZip = Join-Path $env:TEMP ("gridcraft_src_" + (Get-Random) + ".zip")
    $tmpExtract = Join-Path $env:TEMP ("gridcraft_src_ext_" + (Get-Random))
    $ProgressPreference = 'SilentlyContinue'
    $headers = @{ 'User-Agent' = 'HR-Modular-Cloud-Patcher' }
    $downloaded = $false
    foreach ($url in @(
        'https://github.com/storytold/gridcraft/archive/refs/tags/v0.20.0.zip',
        'https://github.com/storytold/gridcraft/archive/refs/heads/main.zip'
    )) {
        try {
            Write-Host "  [...] Download: $url"
            Invoke-WebRequest -Uri $url -OutFile $tmpZip -Headers $headers -TimeoutSec 180
            $downloaded = $true
            break
        } catch {
            Write-Host "  [INFO] Alternative URL wird versucht..." -ForegroundColor Yellow
        }
    }
    if (-not $downloaded) {
        Write-Host "[FEHLER] Konnte GridCraft-Quellcode nicht von GitHub laden." -ForegroundColor Red
        exit 1
    }
    Write-Host "  [...] Entpacke nach gridcraft-src\..."
    Expand-Archive -LiteralPath $tmpZip -DestinationPath $tmpExtract -Force
    $cargoFile = Get-ChildItem -Path $tmpExtract -Filter 'Cargo.toml' -Recurse | Where-Object {
        $_.FullName -like '*apps\gridcraft-web\Cargo.toml'
    } | Select-Object -First 1
    if (-not $cargoFile) {
        throw "apps\gridcraft-web\Cargo.toml im heruntergeladenen Archiv nicht gefunden!"
    }
    $extractedRoot = Split-Path -Parent (Split-Path -Parent $cargoFile.DirectoryName)
    $destSrc = Join-Path $ProjectRoot 'gridcraft-src'
    if (Test-Path $destSrc) { Remove-Item -Path $destSrc -Recurse -Force }
    Move-Item -Path $extractedRoot -Destination $destSrc
    Remove-Item -Path $tmpZip -Force -ErrorAction SilentlyContinue
    Remove-Item -Path $tmpExtract -Recurse -Force -ErrorAction SilentlyContinue
    $srcRoot = $destSrc
    Write-Host "  [OK] Quellcode bereit in: $srcRoot" -ForegroundColor Green
} else {
    Write-Host "[1/5] Quellcode gefunden: $srcRoot" -ForegroundColor Cyan
}

# Schritt 2: Echte Inter Regular/Bold/Italic/BoldItalic in crates\ui-egui\wasm-fonts\ kopieren & einpatchen
$wasmFontsDir = Join-Path $srcRoot 'crates\ui-egui\wasm-fonts'
New-Item -ItemType Directory -Force -Path $wasmFontsDir | Out-Null
$hasAllInter = $true
foreach ($fn in @('Inter-Regular.ttf', 'Inter-Bold.ttf', 'Inter-Italic.ttf', 'Inter-BoldItalic.ttf')) {
    $srcFont = Join-Path $ProjectRoot ("public\fonts\" + $fn)
    if (Test-Path $srcFont) {
        Copy-Item -LiteralPath $srcFont -Destination (Join-Path $wasmFontsDir $fn) -Force
    } else {
        $hasAllInter = $false
    }
}

$fontSetupPath = Join-Path $srcRoot 'crates\ui-egui\src\theme\font_setup.rs'
$fontSetup = Get-Content -Path $fontSetupPath -Raw -Encoding UTF8

if ($hasAllInter -and (-not $fontSetup.Contains('wasm_embedded_role_font'))) {
    $wasmHelper = @"
#[cfg(target_arch = "wasm32")]
fn wasm_embedded_role_font(role: &str) -> Option<FontData> {
    match role {
        UI | CELL => Some(FontData::from_static(include_bytes!("../../wasm-fonts/Inter-Regular.ttf"))),
        UI_BOLD | CELL_BOLD => Some(FontData::from_static(include_bytes!("../../wasm-fonts/Inter-Bold.ttf"))),
        CELL_ITALIC => Some(FontData::from_static(include_bytes!("../../wasm-fonts/Inter-Italic.ttf"))),
        CELL_BOLD_ITALIC => Some(FontData::from_static(include_bytes!("../../wasm-fonts/Inter-BoldItalic.ttf"))),
        _ => None,
    }
}

#[cfg(not(target_arch = "wasm32"))]
fn wasm_embedded_role_font(_role: &str) -> Option<FontData> {
    None
}
"@
    $needle = "    let loaded = if system { try_load(&refs) } else { None };"
    $replacement = "    let loaded = wasm_embedded_role_font(role).or_else(|| if system { try_load(&refs) } else { None });"
    if ($fontSetup.Contains($needle)) {
        $fontSetup = $fontSetup.Replace("fn build_role_chain(", $wasmHelper + "`nfn build_role_chain(").Replace($needle, $replacement)
        Set-Content -Path $fontSetupPath -Value $fontSetup -Encoding UTF8 -NoNewline
        Write-Host "  [OK] Echte Inter Regular/Bold/Italic/BoldItalic in font_setup.rs eingebettet!" -ForegroundColor Green
    }
} elseif ($fontSetup.Contains('wasm_embedded_role_font')) {
    Write-Host "  [OK] Inter-Fonts Patch in font_setup.rs bereits aktiv." -ForegroundColor Green
}

# Schritt 3: quadrant.rs -> Fallback mit egui::FontFamily fuer Mono/Serif-Zellen auf wasm32
$quadPath = Join-Path $srcRoot 'crates\ui-egui\src\grid\quadrant.rs'
$quadContent = Get-Content -Path $quadPath -Raw -Encoding UTF8
if ($quadContent.Contains('matches!(&fam, FontFamily::Name(')) {
    # Fix aus v6 falls bereits angewendet: FontFamily -> egui::FontFamily
    $quadContent = $quadContent.Replace('matches!(&fam, FontFamily::Name(', 'matches!(&fam, egui::FontFamily::Name(')
    Set-Content -Path $quadPath -Value $quadContent -Encoding UTF8 -NoNewline
    Write-Host "  [OK] egui::FontFamily in quadrant.rs korrigiert." -ForegroundColor Green
} elseif (-not $quadContent.Contains('cfg!(target_arch = "wasm32")') -and $quadContent.Contains('crate::fonts::is_emboldened(&st.font.name, st.font.italic)')) {
    $quadContent = $quadContent.Replace(
        'let slant = st.font.italic && crate::fonts::is_slanted(&st.font.name, st.font.bold);',
        'let slant = st.font.italic && (crate::fonts::is_slanted(&st.font.name, st.font.bold) || (cfg!(target_arch = "wasm32") && matches!(&fam, egui::FontFamily::Name(n) if n.as_ref() == "mono" || n.as_ref() == "serif")));'
    ).Replace(
        'let embolden = st.font.bold && crate::fonts::is_emboldened(&st.font.name, st.font.italic);',
        'let embolden = st.font.bold && (crate::fonts::is_emboldened(&st.font.name, st.font.italic) || (cfg!(target_arch = "wasm32") && matches!(&fam, egui::FontFamily::Name(n) if n.as_ref() == "mono" || n.as_ref() == "serif")));'
    )
    Set-Content -Path $quadPath -Value $quadContent -Encoding UTF8 -NoNewline
    Write-Host "  [OK] Mono/Serif Bold/Italic Fallback in quadrant.rs eingepatcht!" -ForegroundColor Green
}

Write-Host "[2/5] Pruefe Rust-Toolchain (wasm32) & trunk..." -ForegroundColor Cyan
$cargoBin = Join-Path $env:USERPROFILE '.cargo\bin'
if (Test-Path $cargoBin) { $env:PATH = "$cargoBin;$env:PATH" }

if (-not (Get-Command cargo -ErrorAction SilentlyContinue)) {
    Write-Host "  [...] Installiere Rust (rustup) via winget..." -ForegroundColor Yellow
    & winget install --id Rustlang.Rustup -e --accept-package-agreements --accept-source-agreements
    if (Test-Path $cargoBin) { $env:PATH = "$cargoBin;$env:PATH" }
}
if (-not (Get-Command cargo -ErrorAction SilentlyContinue)) {
    Write-Host "  [INFO] Rust wurde gerade installiert. Bitte dieses Fenster schliessen und patch-gridcraft-styles.bat erneut starten!" -ForegroundColor Yellow
    exit 1
}

& rustup update stable
& rustup target add wasm32-unknown-unknown
if (-not (Get-Command trunk -ErrorAction SilentlyContinue)) {
    Write-Host "  [...] Installiere trunk (einmalig, ca. 1-2 Min)..." -ForegroundColor Cyan
    & cargo install --locked trunk
}

Write-Host "[3/5] Kompiliere gepatchtes GridCraft WebAssembly (trunk build --release, ca. 3-5 Min)..." -ForegroundColor Cyan
Push-Location (Join-Path $srcRoot 'apps\gridcraft-web')
try {
    & trunk build --release
    if ($LASTEXITCODE -ne 0) { throw "trunk build fehlgeschlagen!" }
} finally {
    Pop-Location
}

Write-Host "[4/5] Installiere gepatchtes GridCraft nach public\gridcraft\..." -ForegroundColor Cyan
$targetDir = Join-Path $ProjectRoot 'public\gridcraft'
New-Item -ItemType Directory -Force -Path $targetDir | Out-Null
Get-ChildItem -Path $targetDir -Include *.wasm,*.js,index.html -File -ErrorAction SilentlyContinue | Remove-Item -Force
Copy-Item -Path (Join-Path $srcRoot 'dist\web\*') -Destination $targetDir -Recurse -Force

Write-Host ""
Write-Host "[5/5] FERTIG! Lade GridCraft im Browser neu (Strg+F5) -> Fett & Kursiv sind jetzt gestochen scharf!" -ForegroundColor Green
