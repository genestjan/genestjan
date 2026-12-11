@echo off
rem Run this ONCE: right-click it, then "Run as administrator".
netsh advfirewall firewall add rule name="Ultron 8765" dir=in action=allow protocol=TCP localport=8765 profile=private
echo Done. Your phone can now reach Ultron on your home Wi-Fi.
pause
