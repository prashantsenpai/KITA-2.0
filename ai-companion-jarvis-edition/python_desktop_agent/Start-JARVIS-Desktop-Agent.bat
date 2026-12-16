@echo off
setlocal
cd /d "%~dp0"
echo Starting AI Companion - JARVIS Desktop Agent & Corner Window...
python launch_corner_companion.py http://localhost:3000
pause
