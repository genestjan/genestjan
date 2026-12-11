@echo off
title Ultron server - keep this window open
cd /d "%~dp0server"
where py >nul 2>nul && (py -3 ultron_server.py & goto end)
where python >nul 2>nul && (python ultron_server.py & goto end)
echo Python is not installed. See START-HERE.txt, Part 2.
:end
pause
