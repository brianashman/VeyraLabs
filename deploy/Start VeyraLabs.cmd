@echo off
rem Keeps this window open while VeyraLabs runs; close it to stop.
cd /d "%~dp0"
VeyraLabs.Api.exe --OpenBrowser=true
pause
