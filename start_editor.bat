@echo off
chcp 65001 >nul
setlocal

cd /d "%~dp0"
set "ROOT=%~dp0"

echo Starting Video Split Editor...

if not exist "backend\.venv\Scripts\python.exe" (
  echo Missing backend\.venv\Scripts\python.exe
  echo Please create the backend Python venv and install requirements.txt first.
  pause
  exit /b 1
)

if not exist "frontend\node_modules" (
  echo Missing frontend\node_modules
  echo Please run npm install inside the frontend folder first.
  pause
  exit /b 1
)

set "BACKEND_PORT=8000"
:find_backend_port
netstat -ano | findstr /R /C:":%BACKEND_PORT% .*LISTENING" >nul
if %errorlevel%==0 (
  set /a BACKEND_PORT+=1
  goto find_backend_port
)

set "FRONTEND_PORT=3000"
:find_frontend_port
netstat -ano | findstr /R /C:":%FRONTEND_PORT% .*LISTENING" >nul
if %errorlevel%==0 (
  set /a FRONTEND_PORT+=1
  goto find_frontend_port
)

set "BACKEND_URL=http://localhost:%BACKEND_PORT%"
set "FRONTEND_URL=http://localhost:%FRONTEND_PORT%"

echo Starting backend FastAPI: %BACKEND_URL%
start "Video Split Backend" cmd /k "cd /d ""%ROOT%backend"" && set PORT=%BACKEND_PORT%&& .venv\Scripts\python.exe main.py"

echo Starting frontend React: %FRONTEND_URL%
start "Video Split Frontend" cmd /k "cd /d ""%ROOT%frontend"" && set BROWSER=none&& set PORT=%FRONTEND_PORT%&& set REACT_APP_API_BASE_URL=%BACKEND_URL%&& npm start"

echo.
echo Open these URLs after startup:
echo   Frontend: %FRONTEND_URL%
echo   Backend docs: %BACKEND_URL%/docs
echo.
pause
