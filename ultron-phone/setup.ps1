# Ultron setup for Windows. Safe to run again: it skips whatever is already done.
# install.ps1 downloads Ultron and runs this for you. To run it by hand:
#   powershell -NoProfile -ExecutionPolicy Bypass -File setup.ps1
# Plain ASCII only, and Windows PowerShell 5.1 syntax only (no PowerShell 7 extras).

# "Continue", not "Stop": in Windows PowerShell 5.1 a warning printed by pip, Claude or Tailscale would
# otherwise stop the whole script. Every step checks its own result instead.
$ErrorActionPreference = "Continue"
$ProgressPreference = "SilentlyContinue"   # downloads are very slow with the progress bar on
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Server = Join-Path $Root "server"
$Venv = Join-Path $Server ".venv"
$VPy = Join-Path $Venv "Scripts\python.exe"
$ServerPy = Join-Path $Server "ultron_server.py"
$Port = 8765
$TsExe = Join-Path $env:ProgramFiles "Tailscale\tailscale.exe"

$KokoroUrl = "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/"
$KokoroFiles = @{
    "kokoro-v1.0.onnx" = "7d5df8ecf7d4b1878015a32686053fd0eebe2bc377234608764cc0ef3636a6c5"
    "voices-v1.0.bin"  = "bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d"
}

# ---------------------------------------------------------------- helpers
function Step($n, $text) { Write-Host ""; Write-Host ("STEP {0} of 7. {1}" -f $n, $text) -ForegroundColor Cyan }
function Say($text) { Write-Host ("  " + $text) }
function Good($text) { Write-Host ("  OK   " + $text) -ForegroundColor Green }
function Warn($text) { Write-Host ("  NOTE " + $text) -ForegroundColor Yellow }
function Fail($text) {
    Write-Host ""
    Write-Host ("STOPPED: " + $text) -ForegroundColor Red
    Write-Host "Take a photo of this window and send it to Claude."
    Read-Host "Press Enter to close" | Out-Null
    exit 1
}
function AskYes($question, $default) {
    $hint = "[y/N]"
    if ($default) { $hint = "[Y/n]" }
    while ($true) {
        $a = (Read-Host ("  " + $question + " " + $hint + " ")).Trim().ToLower()
        if ($a -eq "") { return $default }
        if ($a -eq "y" -or $a -eq "yes") { return $true }
        if ($a -eq "n" -or $a -eq "no") { return $false }
    }
}
function Refresh-Path {
    $m = [Environment]::GetEnvironmentVariable("Path", "Machine")
    $u = [Environment]::GetEnvironmentVariable("Path", "User")
    $env:Path = (@($m, $u) | Where-Object { $_ }) -join ";"
}
function Has-Winget { return [bool](Get-Command winget -ErrorAction SilentlyContinue) }
function Winget-Install($id) {
    & winget install -e --id $id --accept-package-agreements --accept-source-agreements --silent
    return $LASTEXITCODE
}
function Get-File($url, $dest, $sha256) {
    if ((Test-Path $dest) -and ((Get-FileHash $dest -Algorithm SHA256).Hash -eq $sha256.ToUpper())) { return }
    $tmp = $dest + ".part"
    for ($i = 1; $i -le 4; $i++) {
        try { Invoke-WebRequest -Uri $url -OutFile $tmp -UseBasicParsing -ErrorAction Stop; break }
        catch { if ($i -eq 4) { throw }; Start-Sleep -Seconds (3 * $i) }
    }
    if ((Get-FileHash $tmp -Algorithm SHA256).Hash -ne $sha256.ToUpper()) {
        Remove-Item $tmp -Force
        throw ("The download of " + (Split-Path -Leaf $dest) + " was damaged. Run the setup again.")
    }
    Move-Item $tmp $dest -Force
}
function Find-Python {
    # The Python launcher first (3.12, then 3.13, 3.11, 3.10), then python on the PATH.
    $tries = @(@("py", "-3.12"), @("py", "-3.13"), @("py", "-3.11"), @("py", "-3.10"), @("python"))
    foreach ($t in $tries) {
        if (-not (Get-Command $t[0] -ErrorAction SilentlyContinue)) { continue }
        $extra = @()
        if ($t.Count -gt 1) { $extra = @($t[1]) }
        try { $out = & $t[0] @extra -c "import sys; print('%d.%d|%s' % (sys.version_info[0], sys.version_info[1], sys.executable))" 2>$null }
        catch { continue }
        if ($LASTEXITCODE -ne 0 -or -not $out) { continue }
        $parts = ("" + $out).Trim().Split("|")
        $minor = [int]($parts[0].Split(".")[1])
        if ($parts[0].StartsWith("3.") -and $minor -ge 10 -and $minor -le 13) { return $parts[1] }
    }
    $own = Join-Path $env:LOCALAPPDATA "Programs\Python\Python312\python.exe"
    if (Test-Path $own) { return $own }
    return $null
}
function Find-Claude {
    $c = Get-Command claude -ErrorAction SilentlyContinue
    if ($c) { return $c.Source }
    $p = Join-Path $env:USERPROFILE ".local\bin\claude.exe"
    if (Test-Path $p) { return $p }
    return $null
}
function Ultron($argList) {
    # Runs ultron_server.py with the Ultron Python and returns its output lines.
    $out = & $VPy $ServerPy @argList 2>&1
    return $out
}
function Ts-Status {
    if (-not (Test-Path $TsExe)) { return $null }
    try { return ((& $TsExe status --json 2>$null) | Out-String | ConvertFrom-Json -ErrorAction Stop) } catch { return $null }
}
function Job-Text($job) {
    # Each line as plain text (stderr lines come back as error records, which Out-String would decorate and wrap).
    return ((Receive-Job $job -Keep 2>$null) | ForEach-Object { "" + $_ }) -join "`n"
}
function Wait-Health($seconds) {
    $deadline = (Get-Date).AddSeconds($seconds)
    while ((Get-Date) -lt $deadline) {
        try { return (Invoke-RestMethod -Uri ("http://127.0.0.1:{0}/api/health" -f $Port) -TimeoutSec 5 -ErrorAction Stop) } catch { Start-Sleep -Seconds 2 }
    }
    return $null
}

Write-Host ""
Write-Host "=====================================================" -ForegroundColor Red
Write-Host "   ULTRON SETUP" -ForegroundColor Red
Write-Host "=====================================================" -ForegroundColor Red
Say "This takes 10 to 30 minutes the first time (it downloads about 1 GB)."
Say "Keep the laptop plugged in and connected to the internet."
Say "When a question appears, type Y or N and press Enter."

# ---------------------------------------------------------------- 1. Python
Step 1 "Python"
$py = Find-Python
if (-not $py) {
    if (-not (Has-Winget)) {
        Fail "Python is not installed and this laptop has no winget. Install Python 3.12 from python.org (tick 'Add python.exe to PATH'), then run the setup again."
    }
    Say "Installing Python 3.12 (2 to 5 minutes)..."
    Winget-Install "Python.Python.3.12" | Out-Null
    Refresh-Path
    $py = Find-Python
    if (-not $py) { Fail "Python did not install. Restart the laptop and run the setup again." }
}
Good ("Python found: " + $py)

# ---------------------------------------------------------------- 2. Ultron's voice
Step 2 "Ultron's voice (the biggest download)"
# PyTorch, used by the voice engine, needs the Microsoft Visual C++ runtime.
$sys32 = Join-Path $env:WINDIR "System32"
if (-not ((Test-Path (Join-Path $sys32 "msvcp140.dll")) -and (Test-Path (Join-Path $sys32 "vcruntime140_1.dll")))) {
    if (Has-Winget) {
        Say "Installing the Microsoft Visual C++ runtime. If Windows asks 'Do you want to allow...', click Yes."
        Winget-Install "Microsoft.VCRedist.2015+.x64" | Out-Null
    } else {
        Warn "The Microsoft Visual C++ runtime may be missing. If the voice test below fails, install 'vc_redist.x64.exe' from microsoft.com."
    }
}
if (-not (Test-Path $VPy)) {
    Say "Making Ultron's own Python folder..."
    & $py -m venv $Venv
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path $VPy)) { Fail "Could not make Ultron's Python folder (server\.venv)." }
}
Say "Installing the voice engine (about 400 MB, 5 to 20 minutes)..."
& $VPy -m pip install --disable-pip-version-check -q --upgrade pip
$req = Join-Path $Server "requirements.txt"
& $VPy -m pip install --disable-pip-version-check -r $req
if ($LASTEXITCODE -ne 0) {
    Warn "The main voice engine did not install. Installing the rest without it..."
    $slim = Join-Path $env:TEMP "ultron-requirements-backup.txt"
    Get-Content $req | Where-Object { $_ -notmatch "^pocket-tts" } | Set-Content -Path $slim -Encoding ASCII
    & $VPy -m pip install --disable-pip-version-check -r $slim
    if ($LASTEXITCODE -ne 0) { Fail "Ultron's Python parts did not install. Check the internet connection and run the setup again." }
}

$voiceTest = Join-Path $env:TEMP "ultron-voice-test.wav"
$speakTest = "import sys; sys.path.insert(0, sys.argv[1]); import ultron_voice as uv; " +
             "v = uv.Voice(sys.argv[1] + '/models', sys.argv[1] + '/voices'); " +
             "open(sys.argv[2], 'wb').write(v.speak('Good evening. Ultron is online.')); print(v.best())"
$pocketOk = $false
& $VPy -c "import pocket_tts" 2>$null
if ($LASTEXITCODE -eq 0) { $pocketOk = $true }
if (-not $pocketOk) {
    Warn "The main voice engine would not start, so the backup voice engine is used."
    $models = Join-Path $Server "models"
    New-Item -ItemType Directory -Force -Path $models | Out-Null
    foreach ($name in $KokoroFiles.Keys) {
        Say ("Downloading " + $name + "...")
        Get-File ($KokoroUrl + $name) (Join-Path $models $name) $KokoroFiles[$name]
    }
}
Say "Testing the voice (the first time it downloads the voice model, about 250 MB)..."
$best = & $VPy -c $speakTest $Server $voiceTest 2>$null
if ($LASTEXITCODE -eq 0 -and (Test-Path $voiceTest)) {
    Good ("Voice works (" + ("" + $best).Trim() + "). Listen: Ultron is saying hello.")
    try { (New-Object Media.SoundPlayer $voiceTest).PlaySync() } catch { }
} else {
    Warn "The voice test failed. Ultron still works, using the phone's own voice. Send Claude a photo of this window."
}

# ---------------------------------------------------------------- 3. Claude Code
Step 3 "Claude Code (Ultron's brain)"
if (-not (Find-Claude)) {
    Say "Installing Claude Code..."
    try { Invoke-RestMethod -Uri "https://claude.ai/install.ps1" -UseBasicParsing -ErrorAction Stop | Invoke-Expression } catch { Warn $_.Exception.Message }
    Refresh-Path
    $env:Path = $env:Path + ";" + (Join-Path $env:USERPROFILE ".local\bin")
    if (-not (Find-Claude)) { Fail "Claude Code did not install. Restart the laptop and run the setup again." }
}
Good "Claude Code is installed."
for ($try = 1; $try -le 3; $try++) {
    Say "Asking Claude a test question (up to a minute)..."
    $check = (Ultron @("--check") | Out-String)
    if ($LASTEXITCODE -eq 0) { Good "Claude answered. The brain works."; break }
    Warn ("Claude did not answer: " + $check.Trim())
    if ($try -eq 3) { Fail "Claude Code is not signed in. Do START-HERE.txt Part 3, then run the setup again." }
    Say "A new window will open with Claude Code. In that window:"
    Say "   1. If it asks about colours or trusting the folder, press Enter. Then type  /login  and press Enter."
    Say "      Choose 'Claude account with subscription' (your Pro or Max plan)."
    Say "   2. A browser page opens. Sign in and click Authorize."
    Say "   3. If it shows a code, copy it, go back to that window, right-click to paste, press Enter."
    Say "   4. When it says 'Login successful', type  /exit  and press Enter. That window closes."
    Start-Process powershell -ArgumentList @("-NoExit", "-Command", "claude") | Out-Null
    Read-Host "  When you have done that, press Enter here" | Out-Null
}

# ---------------------------------------------------------------- 4. Secure address (Tailscale)
Step 4 "A secure address for your phone (Tailscale)"
Say "Tailscale gives Ultron a private https address that only your own devices can open,"
Say "at home or away. It is free for personal use. You sign in with your Google account."
$publicUrl = ""
if (AskYes "Set up Tailscale? (recommended)" $true) {
    if (-not (Test-Path $TsExe)) {
        if (-not (Has-Winget)) { Fail "winget is missing. Install Tailscale from tailscale.com/download, then run the setup again." }
        Say "Installing Tailscale. If Windows asks 'Do you want to allow...', click Yes."
        Winget-Install "Tailscale.Tailscale" | Out-Null
        Start-Sleep -Seconds 5
        if (-not (Test-Path $TsExe)) { Fail "Tailscale did not install. Install it from tailscale.com/download, then run the setup again." }
    }
    $st = Ts-Status
    if (-not $st -or $st.BackendState -ne "Running") {
        Say "A Tailscale sign-in page will open in your browser. Sign in with Google (the same account"
        Say "you will use on your phone) and click Connect. Waiting up to 10 minutes..."
        $job = Start-Job -ScriptBlock { param($exe) & $exe up 2>&1 } -ArgumentList $TsExe
        $opened = $false
        $deadline = (Get-Date).AddMinutes(10)
        while ((Get-Date) -lt $deadline) {
            $st = Ts-Status
            if ($st -and $st.BackendState -eq "Running") { break }
            if ($job.State -ne "Running" -and -not $opened) {
                Remove-Job $job -Force -ErrorAction SilentlyContinue
                Start-Sleep -Seconds 5
                $job = Start-Job -ScriptBlock { param($exe) & $exe up 2>&1 } -ArgumentList $TsExe
            }
            if (-not $opened) {
                $text = Job-Text $job
                if ($text -match "https://login\.tailscale\.com/\S+") { Start-Process $Matches[0]; $opened = $true }
            }
            Start-Sleep -Seconds 3
        }
        Stop-Job $job -ErrorAction SilentlyContinue
        Remove-Job $job -Force -ErrorAction SilentlyContinue
        $st = Ts-Status
        if (-not $st -or $st.BackendState -ne "Running") { Fail "Tailscale is not signed in. Click the Tailscale icon near the clock, choose Log in, then run the setup again." }
    }
    Good "Tailscale is connected."
    Say "Turning on Ultron's https address. If a page opens asking to enable HTTPS or Serve, click Enable."
    $job = Start-Job -ScriptBlock { param($exe, $port) & $exe serve --bg $port 2>&1 } -ArgumentList $TsExe, $Port
    $opened = $false
    $deadline = (Get-Date).AddMinutes(5)
    while ((Get-Date) -lt $deadline -and $job.State -eq "Running") {
        if (-not $opened) {
            $text = Job-Text $job
            if ($text -match "https://login\.tailscale\.com/\S+") { Start-Process $Matches[0]; $opened = $true }
        }
        Start-Sleep -Seconds 2
    }
    $serveOut = Job-Text $job
    Stop-Job $job -ErrorAction SilentlyContinue
    Remove-Job $job -Force -ErrorAction SilentlyContinue
    $serveStatus = ((& $TsExe serve status --json 2>$null) | Out-String)
    if ($serveStatus -notmatch ("127\.0\.0\.1:" + $Port)) {
        Fail ("Tailscale did not turn on Ultron's https address. It said: " + $serveOut.Trim())
    }
    $dns = ("" + $st.Self.DNSName).TrimEnd(".")
    if (-not $dns) { Fail "Tailscale did not give this laptop a name. Run the setup again." }
    $publicUrl = "https://" + $dns + "/"
    Ultron @("--configure", "host=127.0.0.1", ("public_url=" + $publicUrl)) | Out-Null
    Good ("Ultron's address: " + $publicUrl)
} else {
    Warn "No Tailscale: Ultron will only work on your home Wi-Fi, and the microphone needs the Chrome step in START-HERE Part 6."
    Ultron @("--configure", "host=0.0.0.0", "public_url=") | Out-Null
    Say "Letting your phone reach the laptop on your home Wi-Fi. Click Yes if Windows asks."
    try { Start-Process -FilePath (Join-Path $Root "Allow-Ultron-Firewall.bat") -Verb RunAs -Wait } catch { Warn "Skipped. Do START-HERE Part 6 later." }
}

# ---------------------------------------------------------------- 5. Start with Windows
Step 5 "Start Ultron when the laptop starts"
$startup = [Environment]::GetFolderPath("Startup")
$lnk = Join-Path $startup "Ultron.lnk"
if (AskYes "Start Ultron automatically when you turn on the laptop?" $true) {
    $shell = New-Object -ComObject WScript.Shell
    $s = $shell.CreateShortcut($lnk)
    $s.TargetPath = Join-Path $Root "Start-Ultron.bat"
    $s.WorkingDirectory = $Root
    $s.WindowStyle = 7
    $s.Save()
    Good "Ultron will start by itself (in a small window at the bottom of the screen)."
} elseif (Test-Path $lnk) {
    Remove-Item $lnk -Force
}
if (AskYes "Keep the laptop awake while it is plugged in, even with the lid closed? (Ultron cannot answer while it sleeps)" $true) {
    # Only the plugged-in ("ac") settings change: on battery the laptop still sleeps as before.
    & powercfg /change standby-timeout-ac 0
    $sleepOk = ($LASTEXITCODE -eq 0)
    & powercfg /setacvalueindex SCHEME_CURRENT SUB_BUTTONS LIDACTION 0
    $lidOk = ($LASTEXITCODE -eq 0)
    & powercfg /setactive SCHEME_CURRENT
    if ($sleepOk -and $lidOk) {
        Good "While plugged in, the laptop stays awake, even with the lid closed. The screen still switches off."
    } else {
        Warn "Windows did not accept every power setting. Keep the laptop plugged in with the lid open."
    }
}

# ---------------------------------------------------------------- 6. Start Ultron
Step 6 "Starting Ultron"
$owners = @(Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique)
foreach ($procId in $owners) {
    $proc = Get-CimInstance Win32_Process -Filter ("ProcessId=" + $procId) -ErrorAction SilentlyContinue
    if (-not $proc) { continue }
    $isUltron = (("" + $proc.CommandLine) -match "ultron_server") -or ((-not $proc.CommandLine) -and $proc.Name -like "python*")
    if (-not $isUltron) {
        Fail ("Another program (" + $proc.Name + ") is using port " + $Port + ", which Ultron needs. Restart the laptop, then run the setup again.")
    }
    Say "Restarting the Ultron that was already running..."
    # Also close its old "Ultron server" window (cmd.exe running Start-Ultron.bat, above Python's venv
    # launcher), which would otherwise stay open saying "Press any key to continue".
    $chain = @($proc)
    $p = $proc
    for ($i = 0; $i -lt 3; $i++) {
        $p = Get-CimInstance Win32_Process -Filter ("ProcessId=" + $p.ParentProcessId) -ErrorAction SilentlyContinue
        if (-not $p) { break }
        if ($p.Name -eq "cmd.exe") {
            if (("" + $p.CommandLine) -match "Start-Ultron") { $chain += $p }
            break
        }
        if ($p.Name -notlike "python*" -and $p.Name -ne "py.exe") { break }
        $chain += $p
    }
    foreach ($q in $chain) { Stop-Process -Id $q.ProcessId -Force -ErrorAction SilentlyContinue }
}
Start-Sleep -Seconds 1
Start-Process -FilePath (Join-Path $Root "Start-Ultron.bat") -WorkingDirectory $Root -WindowStyle Minimized
$health = Wait-Health 90
if (-not $health) { Fail "Ultron did not start. Open Start-Ultron.bat and read the black window." }
Good "Ultron is running."

# ---------------------------------------------------------------- 7. Phone
Step 7 "Open Ultron on your phone"
$pin = ("" + (Ultron @("--show", "pin") | Select-Object -Last 1)).Trim()
$url = $publicUrl
if (-not $url) {
    $ip = ("" + (& $VPy -c "import sys; sys.path.insert(0, sys.argv[1]); import ultron_server as u; print((u.lan_ips() or [''])[0])" $Server)).Trim()
    $url = "http://" + $ip + ":" + $Port + "/"
}
$page = Join-Path $Root "Open-on-phone.html"
$svg = Join-Path $env:TEMP "ultron-qr.svg"
& $VPy -c "import sys, qrcode, qrcode.image.svg; qrcode.make(sys.argv[1], image_factory=qrcode.image.svg.SvgPathImage, box_size=12).save(sys.argv[2])" $url $svg
$qr = ""
if (Test-Path $svg) { $qr = [IO.File]::ReadAllText($svg) -replace "<\?xml[^>]*\?>", "" }
$tsStep = ""
if ($publicUrl) { $tsStep = "<li>On the phone, install <b>Tailscale</b> from the Play Store, open it and sign in with the <b>same Google account</b>. Leave it switched on.</li>" }
$html = @"
<!DOCTYPE html><html><head><meta charset="utf-8"><title>Open Ultron on your phone</title>
<style>body{font-family:Segoe UI,Arial,sans-serif;background:#0b0710;color:#fff0ee;max-width:720px;margin:40px auto;padding:0 20px}
h1{color:#ff2a3d}.qr{background:#fff;display:inline-block;padding:16px;border-radius:12px}.qr svg{width:300px;height:300px}
.pin{font-size:44px;letter-spacing:.3em;color:#ff2a3d;font-weight:bold}code{background:#221420;padding:4px 8px;border-radius:6px}li{margin:10px 0}</style></head>
<body><h1>Open Ultron on your phone</h1>
<ol>$tsStep
<li>Open the phone's camera and point it at this square. Tap the link that appears. (Or type <code>$url</code> into Chrome.)</li>
<li><div class="qr">$qr</div></li>
<li>Type this PIN and tap <b>Unlock</b>: <div class="pin">$pin</div></li>
<li>In Chrome, tap the three dots at the top right, then <b>Install app</b> (or <b>Add to home screen</b>), then <b>Install</b>. Ultron now has its own icon.</li>
<li>Tap the big red orb and allow the microphone. Say: <i>Good evening, Ultron.</i></li>
</ol><p>Keep this page private: the PIN is your password. You can close it once the phone works.</p></body></html>
"@
Set-Content -Path $page -Value $html -Encoding UTF8
Start-Process $page

Write-Host ""
Write-Host "=====================================================" -ForegroundColor Green
Write-Host "   ULTRON IS READY" -ForegroundColor Green
Write-Host "=====================================================" -ForegroundColor Green
Say ("Address: " + $url)
Say ("PIN:     " + $pin)
Say "A page with a QR code has opened. Follow it on your phone."
Say "Every day: Ultron starts when you sign in to the laptop. On the phone, tap the Ultron icon and talk."
Read-Host "Press Enter to close this window" | Out-Null
