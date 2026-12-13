$ErrorActionPreference = 'SilentlyContinue'
$ProjectRoot = Split-Path -Parent $PSScriptRoot
$TargetDir = Join-Path $ProjectRoot 'public\fonts'
New-Item -ItemType Directory -Force -Path $TargetDir | Out-Null

$winFonts = Join-Path $env:WINDIR 'Fonts'
$userFonts = Join-Path $env:LOCALAPPDATA 'Microsoft\Windows\Fonts'

$patterns = @(
    'arial.ttf', 'arialbd.ttf', 'ariali.ttf', 'arialbi.ttf',
    'calibri.ttf', 'calibrib.ttf', 'calibrii.ttf', 'calibriz.ttf',
    'cambria.ttc', 'cambriab.ttf', 'cambriai.ttf', 'cambriaz.ttf',
    'times.ttf', 'timesbd.ttf', 'timesi.ttf', 'timesbi.ttf',
    'cour.ttf', 'courbd.ttf', 'couri.ttf', 'courbi.ttf',
    'georgia.ttf', 'georgiab.ttf', 'georgiai.ttf', 'georgiaz.ttf',
    'verdana.ttf', 'verdanab.ttf', 'verdanai.ttf', 'verdanaz.ttf',
    'tahoma.ttf', 'tahomabd.ttf',
    'segoeui.ttf', 'segoeuib.ttf', 'segoeuii.ttf', 'segoeuiz.ttf',
    'aptos*.ttf', 'carlito*.ttf', 'caladea*.ttf', 'liberation*.ttf'
)

$copied = 0
foreach ($srcDir in @($winFonts, $userFonts)) {
    if (-not (Test-Path $srcDir)) { continue }
    foreach ($pat in $patterns) {
        $matches = Get-ChildItem -Path $srcDir -Filter $pat -File -ErrorAction SilentlyContinue
        foreach ($f in $matches) {
            $dest = Join-Path $TargetDir $f.Name
            if (-not (Test-Path $dest)) {
                Copy-Item -LiteralPath $f.FullName -Destination $dest -Force -ErrorAction SilentlyContinue
                if (Test-Path $dest) { $copied++ }
            }
        }
    }
}

$total = (Get-ChildItem -Path $TargetDir -Include *.ttf,*.otf,*.ttc -File -ErrorAction SilentlyContinue | Measure-Object).Count
Write-Host "  [OK] Cloud-Schriftarten bereit: $total Schriftdateien in public\fonts\ ($copied neu uebernommen)." -ForegroundColor Green
exit 0
