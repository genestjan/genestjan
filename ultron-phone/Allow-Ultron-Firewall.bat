@echo off
rem Run this ONCE: right-click it, then "Run as administrator".
rem It lets in only devices on your home Wi-Fi and your own Tailscale devices, on port 8765.
netsh advfirewall firewall delete rule name="Ultron 8765" >nul 2>nul
netsh advfirewall firewall delete rule name="Ultron 8765 Tailscale" >nul 2>nul
netsh advfirewall firewall add rule name="Ultron 8765" dir=in action=allow protocol=TCP localport=8765 profile=private remoteip=localsubnet
if errorlevel 1 goto failed
netsh advfirewall firewall add rule name="Ultron 8765 Tailscale" dir=in action=allow protocol=TCP localport=8765 remoteip=100.64.0.0/10
if errorlevel 1 goto failed
echo.
echo Done. Your phone can now reach Ultron on your home Wi-Fi, or through Tailscale.
pause
exit /b 0
:failed
echo.
echo IT DID NOT WORK. Close this window. Right-click Allow-Ultron-Firewall.bat
echo and choose "Run as administrator", then click Yes.
pause
exit /b 1
