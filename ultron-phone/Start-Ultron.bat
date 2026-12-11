@echo off
title Ultron server - keep this window open
cd /d "%~dp0server"
if exist ".venv\Scripts\python.exe" (
  ".venv\Scripts\python.exe" ultron_server.py
  goto end
)
where py >nul 2>nul && (py -3 ultron_server.py & goto end)
where python >nul 2>nul && (python ultron_server.py & goto end)
echo Python is not installed. Run the setup again: see START-HERE.txt, Part 1.
:end
pause
