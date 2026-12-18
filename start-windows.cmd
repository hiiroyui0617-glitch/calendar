@echo off
setlocal
cd /d "%~dp0"
chcp 65001 >nul
if not exist "server_private\requirements.txt" (
  echo Extract the private server ZIP here first. See README.md.
  goto fail
)
if not exist ".venv\Scripts\python.exe" (
  where py >nul 2>&1
  if errorlevel 1 (
    python -m venv .venv
  ) else (
    py -3 -m venv .venv
  )
)
if not exist ".venv\Scripts\python.exe" (
  echo Python 3.12 or higher is required.
  goto fail
)
".venv\Scripts\python.exe" -c "import sys; sys.exit(sys.version_info < (3,12))"
if errorlevel 1 (
  echo Please install Python 3.12 or higher and recreate the virtual environment.
  goto fail
)
fc /b "server_private\requirements.txt" ".venv\yoteliq-deps.txt" >nul 2>&1
if errorlevel 1 (
  ".venv\Scripts\python.exe" -m pip install --disable-pip-version-check -r "server_private\requirements.txt"
  if errorlevel 1 goto fail
  copy /y "server_private\requirements.txt" ".venv\yoteliq-deps.txt" >nul
)
".venv\Scripts\python.exe" start.py
if errorlevel 1 goto fail
exit /b 0
:fail
pause
exit /b 1
