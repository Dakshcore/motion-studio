@echo off
rem Starts the stress-test site on http://localhost:3405 and opens it.
cd /d "%~dp0"
start "" http://localhost:3405
npm run dev -w sites/stress-test
pause
