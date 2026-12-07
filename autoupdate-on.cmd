@echo off
rem Every hour, download fresh extension files from GitHub (Windows Task Scheduler, current user only).
schtasks /Create /F /SC HOURLY /TN "Plevantis extensions update" /TR "powershell -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File \"%~dp0update.ps1\""
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0update.ps1"
pause
