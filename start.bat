@echo off
cd /d "%~dp0"

py -3.11 --version >nul 2>&1 || (echo Python 3.11 belum terpasang: https://www.python.org/downloads/release/python-3119/ & pause & exit /b 1)
where npm >nul 2>&1 || (echo Node.js belum terpasang: https://nodejs.org & pause & exit /b 1)

if not exist backend\.venv\Scripts\python.exe py -3.11 -m venv backend\.venv
backend\.venv\Scripts\python -m pip install -r backend\requirements.txt || (echo Instalasi backend gagal. & pause & exit /b 1)

cd frontend
call npm install || (echo Instalasi frontend gagal. & pause & exit /b 1)

start "NeuroLens Backend" /d "%~dp0backend" cmd /k .venv\Scripts\python -m uvicorn app.main:app --port 8000
echo Buka http://localhost:3000
call npm run dev
pause
