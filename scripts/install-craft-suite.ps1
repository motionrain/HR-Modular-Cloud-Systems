param(
    [switch]$Force
)

$ErrorActionPreference = 'Stop'
$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectRoot

Write-Host "============================================================"
Write-Host "   HR Modular Cloud - Craft Office Suite Installer (Windows)"
Write-Host "   WordCraft + GridCraft + DeckCraft + MailCraft (WebAssembly)"
Write-Host "============================================================"
Write-Host ""

$apps = @(
    @{ Key = 'wordcraft'; Repo = 'storytold/wordcraft'; Label = 'WordCraft (Textdokumente)' },
    @{ Key = 'gridcraft'; Repo = 'storytold/gridcraft'; Label = 'GridCraft (Tabellenkalkulation)' },
    @{ Key = 'deckcraft'; Repo = 'storytold/deckcraft'; Label = 'DeckCraft (Praesentationen)' },
    @{ Key = 'mailcraft'; Repo = 'UCSLabs/mailcraft'; Label = 'MailCraft (E-Mail / JMAP)' }
)

$headers = @{ 'User-Agent' = 'HR-Modular-Cloud-Installer' }

foreach ($item in $apps) {
    $app = $item.Key
    $repo = $item.Repo
    $label = $item.Label
    $target = Join-Path $ProjectRoot ("public\" + $app)
    New-Item -ItemType Directory -Force -Path $target | Out-Null

    Write-Host "------------------------------------------------------------"
    Write-Host "[*] $label ($repo) -> public\$app" -ForegroundColor Cyan

    # Bereits installiert? (index.html + *.wasm vorhanden) -> nur bei -Force neu laden
    $existingIndex = Test-Path (Join-Path $target 'index.html')
    $existingWasm = Get-ChildItem -Path $target -Filter '*.wasm' -File -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($existingIndex -and $existingWasm -and (-not $Force)) {
        $sizeMb = [math]::Round($existingWasm.Length / 1MB, 1)
        Write-Host "  [OK] Bereits installiert ($($existingWasm.Name), $sizeMb MB) - uebersprungen." -ForegroundColor Green
        continue
    }

    $tmp = Join-Path $env:TEMP ("hr_craft_" + $app + "_" + (Get-Random))
    New-Item -ItemType Directory -Force -Path $tmp | Out-Null

    try {
        $localZip = Get-ChildItem -Path $ProjectRoot -Filter ($app + '-web*.zip') -File -ErrorAction SilentlyContinue | Select-Object -First 1
        if ($localZip) {
            $zipFile = $localZip.FullName
            Write-Host "  [OK] Lokales Release-ZIP gefunden: $($localZip.Name)" -ForegroundColor Green
        } else {
            Write-Host "  [...] Suche neuestes WebAssembly-Release auf GitHub..."
            $rel = Invoke-RestMethod -Uri ("https://api.github.com/repos/" + $repo + "/releases/latest") -Headers $headers -TimeoutSec 20
            $pattern = $app + '-web.*\.zip$'
            $asset = $rel.assets | Where-Object { $_.name -match $pattern } | Select-Object -First 1
            if (-not $asset) {
                throw ("Kein " + $app + "-web-*.zip im aktuellen Release gefunden.")
            }
            $zipFile = Join-Path $tmp $asset.name
            $mb = [math]::Round($asset.size / 1MB, 1)
            Write-Host "  [...] Lade herunter: $($asset.name) ($mb MB)..."
            $ProgressPreference = 'SilentlyContinue'
            Invoke-WebRequest -Uri $asset.browser_download_url -OutFile $zipFile -Headers $headers -TimeoutSec 180
        }

        $unpacked = Join-Path $tmp 'unpacked'
        Expand-Archive -LiteralPath $zipFile -DestinationPath $unpacked -Force
        $idx = Get-ChildItem -Path $unpacked -Filter 'index.html' -Recurse -File | Select-Object -First 1
        if (-not $idx) {
            throw "Keine index.html im Archiv gefunden."
        }

        Get-ChildItem -Path $target -Include *.wasm,*.js,index.html -File -ErrorAction SilentlyContinue | Remove-Item -Force -ErrorAction SilentlyContinue
        Copy-Item -Path (Join-Path $idx.DirectoryName '*') -Destination $target -Recurse -Force

        $installedWasm = Get-ChildItem -Path $target -Filter '*.wasm' -File -ErrorAction SilentlyContinue | Select-Object -First 1
        $installedMb = if ($installedWasm) { [math]::Round($installedWasm.Length / 1MB, 1) } else { 0 }
        Write-Host "  [OK] $app erfolgreich nach public\$app installiert ($installedMb MB)!" -ForegroundColor Green
    } catch {
        Write-Host "  [WARNUNG] $app konnte nicht geladen werden: $($_.Exception.Message)" -ForegroundColor Yellow
        Write-Host "  Manueller Download: https://github.com/$repo/releases" -ForegroundColor Gray
    } finally {
        Remove-Item -Path $tmp -Recurse -Force -ErrorAction SilentlyContinue
    }
}

Write-Host ""
Write-Host "============================================================"
Write-Host "   CRAFT OFFICE SUITE SETUP ABGESCHLOSSEN" -ForegroundColor Green
Write-Host "   - WordCraft: public\wordcraft\"
Write-Host "   - GridCraft: public\gridcraft\"
Write-Host "   - DeckCraft: public\deckcraft\"
Write-Host "   - MailCraft: public\mailcraft\"
Write-Host "============================================================"
exit 0
