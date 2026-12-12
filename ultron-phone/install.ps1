# Ultron one-line installer for Windows. Open PowerShell, paste this line and press Enter:
#   irm https://raw.githubusercontent.com/genestjan/genestjan/claude/plugin-installation-5r36f2/ultron-phone/install.ps1 | iex
# It downloads Ultron into C:\Users\<you>\Ultron, keeping your own settings and voices, then runs setup.ps1.
# Plain ASCII and Windows PowerShell 5.1 syntax only.
& {
    $ErrorActionPreference = "Continue"
    $ProgressPreference = "SilentlyContinue"
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
    $Branch = "claude/plugin-installation-5r36f2"
    $Base = "https://raw.githubusercontent.com/genestjan/genestjan/" + $Branch + "/ultron-phone/"
    $Dest = Join-Path $env:USERPROFILE "Ultron"
    $Files = @(
        "setup.ps1"
        "Start-Ultron.bat"
        "Allow-Ultron-Firewall.bat"
        "START-HERE.txt"
        "VOICE-ACTOR-BRIEF.txt"
        "app/index.html"
        "app/app.js"
        "app/ringmod.js"
        "app/style.css"
        "app/sw.js"
        "app/manifest.webmanifest"
        "app/icon.svg"
        "app/icon-192.png"
        "app/icon-512.png"
        "server/ultron_server.py"
        "server/ultron_voice.py"
        "server/requirements.txt"
        "server/config.example.json"
        "server/voices/designed.safetensors"
        "server/voices/README.txt"
    )
    Write-Host ""
    Write-Host ("Downloading Ultron into " + $Dest + " ...") -ForegroundColor Cyan
    foreach ($f in $Files) {
        $out = Join-Path $Dest ($f -replace "/", "\")
        New-Item -ItemType Directory -Force -Path (Split-Path -Parent $out) | Out-Null
        $ok = $false
        for ($i = 1; $i -le 4 -and -not $ok; $i++) {
            try {
                Invoke-WebRequest -Uri ($Base + $f) -OutFile ($out + ".part") -UseBasicParsing -ErrorAction Stop
                Move-Item ($out + ".part") $out -Force
                $ok = $true
            } catch { Start-Sleep -Seconds (2 * $i) }
        }
        if (-not $ok) {
            Write-Host ("Could not download " + $f + ". Check the internet connection, then paste the line again.") -ForegroundColor Red
            return
        }
    }
    Write-Host "Downloaded. Starting the setup..." -ForegroundColor Cyan
    & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $Dest "setup.ps1")
}
