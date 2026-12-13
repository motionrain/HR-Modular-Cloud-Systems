param(
    [switch]$StartOnly,
    [switch]$NonInteractive
)

$ErrorActionPreference = 'SilentlyContinue'

function Test-TcpPort {
    param([string]$HostName = '127.0.0.1', [int]$Port = 27017, [int]$TimeoutMs = 1500)
    try {
        $client = New-Object System.Net.Sockets.TcpClient
        $iar = $client.BeginConnect($HostName, $Port, $null, $null)
        $connected = $iar.AsyncWaitHandle.WaitOne($TimeoutMs, $false)
        if ($connected -and $client.Connected) {
            $client.EndConnect($iar)
            $client.Close()
            return $true
        }
        $client.Close()
        return $false
    } catch {
        return $false
    }
}

function Invoke-CommandWithTimeout {
    param([string]$FilePath, [string[]]$ArgumentList, [int]$TimeoutSec = 6)
    try {
        $pinfo = New-Object System.Diagnostics.ProcessStartInfo
        $pinfo.FileName = $FilePath
        $pinfo.Arguments = ($ArgumentList -join ' ')
        $pinfo.RedirectStandardOutput = $true
        $pinfo.RedirectStandardError = $true
        $pinfo.UseShellExecute = $false
        $pinfo.CreateNoWindow = $true
        $proc = New-Object System.Diagnostics.Process
        $proc.StartInfo = $pinfo
        [void]$proc.Start()
        if ($proc.WaitForExit($TimeoutSec * 1000)) {
            return $proc.ExitCode
        } else {
            try { $proc.Kill() } catch {}
            return -999
        }
    } catch {
        return -1
    }
}

# 1. Blitzschneller Port-Check (max. 1,5 Sekunden)
if (Test-TcpPort -Port 27017) {
    Write-Host "  [OK] MongoDB laeuft bereits auf Port 27017." -ForegroundColor Green
    exit 0
}

# 2. Lokalen Windows-Dienst (MongoDB) suchen & starten
$mongoSvc = Get-Service -Name 'MongoDB*' -ErrorAction SilentlyContinue | Select-Object -First 1
if ($mongoSvc) {
    Write-Host "  [...] Lokaler Windows-Dienst '$($mongoSvc.Name)' gefunden (Status: $($mongoSvc.Status)) -> starte Dienst..." -ForegroundColor Cyan
    try {
        Start-Service -Name $mongoSvc.Name -ErrorAction Stop
        for ($i = 0; $i -lt 15; $i++) {
            if (Test-TcpPort -Port 27017 -TimeoutMs 800) {
                Write-Host "  [OK] Lokaler MongoDB-Dienst gestartet (Port 27017 bereit)." -ForegroundColor Green
                exit 0
            }
            Start-Sleep -Seconds 1
        }
    } catch {
        Write-Host "  [WARNUNG] Konnte Windows-Dienst '$($mongoSvc.Name)' nicht ohne Adminrechte starten." -ForegroundColor Yellow
        Write-Host "  Tipp: Starte 'services.msc' -> Rechtsklick auf MongoDB -> Starten (oder master-install.bat als Administrator ausfuehren)." -ForegroundColor Gray
    }
}

# 3. Docker pruefen - MIT HARTEM 6-SEKUNDEN-TIMEOUT (haengt NIE wieder!)
$dockerCmd = Get-Command docker -ErrorAction SilentlyContinue
if ($dockerCmd) {
    Write-Host "  [...] Pruefe Docker-Daemon (max. 6 Sekunden Timeout)..." -ForegroundColor Cyan
    $dockerRc = Invoke-CommandWithTimeout -FilePath $dockerCmd.Source -ArgumentList @('info') -TimeoutSec 6
    if ($dockerRc -eq 0) {
        Write-Host "  [OK] Docker-Daemon antwortet -> starte MongoDB-Container..." -ForegroundColor Green
        & docker compose up -d mongodb
        if ($LASTEXITCODE -eq 0) {
            for ($i = 0; $i -lt 25; $i++) {
                if (Test-TcpPort -Port 27017 -TimeoutMs 800) {
                    Write-Host "  [OK] MongoDB-Container gestartet und bereit auf Port 27017!" -ForegroundColor Green
                    exit 0
                }
                Start-Sleep -Seconds 1
            }
        }
        Write-Host "  [WARNUNG] MongoDB-Container wurde angestossen, Port 27017 antwortet aber noch nicht." -ForegroundColor Yellow
        exit 0
    } elseif ($dockerRc -eq -999) {
        Write-Host "  [WARNUNG] Docker Desktop haengt oder startet gerade noch (6s Timeout erreicht) -> uebersprungen." -ForegroundColor Yellow
    } else {
        Write-Host "  [INFO] Docker ist installiert, aber Docker Desktop laeuft aktuell nicht." -ForegroundColor Yellow
    }
}

if ($StartOnly -or $NonInteractive) {
    Write-Host "  [WARNUNG] MongoDB auf Port 27017 ist noch nicht aktiv (Login benoetigt MongoDB)." -ForegroundColor Yellow
    Write-Host "  Starte entweder Docker Desktop oder den lokalen MongoDB Windows-Dienst." -ForegroundColor Gray
    exit 0
}

# 4. Interaktive Installation anbieten, wenn noch kein MongoDB gefunden wurde
$wingetCmd = Get-Command winget -ErrorAction SilentlyContinue
if (-not $mongoSvc -and $wingetCmd) {
    Write-Host ""
    Write-Host "  MongoDB laeuft aktuell nicht. Da Collabora entfernt wurde, brauchst du kein Docker mehr!" -ForegroundColor Cyan
    Write-Host "  [1] Lokale MongoDB direkt unter Windows installieren (empfohlen, schlank & ohne Docker)"
    Write-Host "  [2] Docker Desktop jetzt starten/ueberspringen (Build laeuft trotzdem weiter)"
    $choice = Read-Host "  Bitte waehlen [1/2, Enter = 2]"
    if ($choice -eq '1') {
        Write-Host "  [...] Installiere MongoDB Community Server via winget..." -ForegroundColor Cyan
        & winget install --id MongoDB.Server -e --accept-package-agreements --accept-source-agreements
        Start-Sleep -Seconds 3
        if (Test-TcpPort -Port 27017 -TimeoutMs 1500) {
            Write-Host "  [OK] Lokale MongoDB installiert und laeuft auf Port 27017!" -ForegroundColor Green
            exit 0
        }
    }
}

Write-Host "  [INFO] Fahre mit dem Build fort. Stelle vor dem Login sicher, dass MongoDB auf Port 27017 laeuft." -ForegroundColor Yellow
exit 0
