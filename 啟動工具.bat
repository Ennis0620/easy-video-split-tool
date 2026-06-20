@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion

cd /d "%~dp0"
set "ROOT=%~dp0"

echo ==================================================
echo         影片分段工具 (Video Splitter) 啟動器
echo ==================================================
echo.

:: 1. 檢查 FFmpeg
echo [1/3] 檢查 FFmpeg 環境...
where ffmpeg >nul 2>nul
if %errorlevel%==0 (
    echo   - 系統已安裝 FFmpeg。
) else (
    if exist "ffmpeg\bin\ffmpeg.exe" (
        echo   - 已偵測到本地可攜式 FFmpeg。
        set "PATH=%ROOT%ffmpeg\bin;%PATH%"
    ) else (
        echo   - 系統未安裝 FFmpeg，正在為您下載免安裝版 FFmpeg (約 100MB)...
        powershell -Command "[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; Invoke-WebRequest -Uri 'https://www.gyan.dev/ffmpeg/builds/packages/ffmpeg-6.0-essentials_build.zip' -OutFile 'ffmpeg.zip'"
        if not exist "ffmpeg.zip" (
            echo.
            echo [錯誤] 下載 FFmpeg 失敗！請檢查您的網路連線。
            pause
            exit /b 1
        )
        echo   - 正在解壓縮 FFmpeg...
        if exist "ffmpeg_temp" rmdir /S /Q ffmpeg_temp
        powershell -Command "Expand-Archive -Path 'ffmpeg.zip' -DestinationPath 'ffmpeg_temp' -Force"
        
        :: 尋找解壓後的 bin 資料夾並移出
        for /d %%d in (ffmpeg_temp\*) do (
            xcopy /E /I "%%d\bin" "ffmpeg\bin" >nul
        )
        
        :: 清理暫存檔
        rmdir /S /Q ffmpeg_temp
        del ffmpeg.zip
        echo   - 本地 FFmpeg 下載並安裝完成！
        set "PATH=%ROOT%ffmpeg\bin;%PATH%"
    )
)
echo.

:: 2. 檢查 Python
echo [2/3] 檢查 Python 環境...
set "PYTHON_EXE=python"
set "USING_EMBED=0"

:: 測試系統 Python
python --version >nul 2>nul
if %errorlevel%==0 (
    echo   - 系統已安裝 Python。
    
    :: 建立虛擬環境避免污染系統
    if not exist ".venv" (
        echo   - 正在建立虛擬環境 (.venv)...
        python -m venv .venv
    )
    set "PYTHON_EXE=%ROOT%.venv\Scripts\python.exe"
    set "PIP_EXE=%ROOT%.venv\Scripts\pip.exe"
) else (
    if exist "python_embed\python.exe" (
        echo   - 已偵測到本地可攜式 Python 3.10。
        set "PYTHON_EXE=%ROOT%python_embed\python.exe"
        set "PIP_EXE=%ROOT%python_embed\Scripts\pip.exe"
        set "USING_EMBED=1"
    ) else (
        echo   - 系統未安裝 Python，正在下載免安裝版 Python 3.10...
        powershell -Command "[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; Invoke-WebRequest -Uri 'https://www.python.org/ftp/python/3.10.11/python-3.10.11-embed-amd64.zip' -OutFile 'python_embed.zip'"
        if not exist "python_embed.zip" (
            echo [錯誤] 下載 Python 失敗！
            pause
            exit /b 1
        )
        echo   - 正在解壓縮 Python...
        powershell -Command "Expand-Archive -Path 'python_embed.zip' -DestinationPath 'python_embed' -Force"
        del python_embed.zip
        
        :: 修改 ._pth 檔案以啟用 site-packages
        powershell -Command "(Get-Content python_embed/python310._pth) -replace '#import site', 'import site' | Set-Content python_embed/python310._pth"
        
        :: 下載並安裝 pip
        echo   - 正在安裝 Python 套件管理工具 (pip)...
        powershell -Command "[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; Invoke-WebRequest -Uri 'https://bootstrap.pypa.io/get-pip.py' -OutFile 'get-pip.py'"
        python_embed\python.exe get-pip.py --no-warn-script-location >nul
        del get-pip.py
        
        set "PYTHON_EXE=%ROOT%python_embed\python.exe"
        set "PIP_EXE=%ROOT%python_embed\Scripts\pip.exe"
        set "USING_EMBED=1"
        echo   - 本地 Python 環境設定完成！
    )
)
echo.

:: 3. 安裝 Python 套件依賴
echo [3/3] 安裝 dependencies / 套件依賴...
if "%USING_EMBED%"=="1" (
    "%PYTHON_EXE%" -m pip install --upgrade pip --no-warn-script-location >nul 2>nul
    "%PYTHON_EXE%" -m pip install -r requirements.txt --no-warn-script-location
) else (
    "%PYTHON_EXE%" -m pip install --upgrade pip >nul 2>nul
    "%PYTHON_EXE%" -m pip install -r requirements.txt
)
echo.
echo ==================================================
echo         環境檢查完成，準備啟動程式
echo ==================================================
echo.

:menu
echo 請選擇啟動模式：
echo   [1] 啟動 Streamlit 簡易版 (推薦：單一網頁，最輕量)
echo   [2] 啟動 React + FastAPI 網頁編輯器版 (推薦：體驗極佳，免 Node.js)
echo   [3] 啟動 React + FastAPI 開發人員版 (需要本地安裝 Node.js/npm)
echo   [4] 結束並退出
echo.
set /p choice="請輸入選項 [1-4]: "

if "%choice%"=="1" goto run_streamlit
if "%choice%"=="2" goto run_fastapi_prod
if "%choice%"=="3" goto run_dev
if "%choice%"=="4" goto end
echo 無效的輸入，請重新選擇。
echo.
goto menu

:run_streamlit
echo.
echo 正在啟動 Streamlit 影片分段工具...
echo 請在網頁瀏覽器中開啟對應的網址 (預設為 http://localhost:8501)
echo.
"%PYTHON_EXE%" -m streamlit run app.py
goto end

:run_fastapi_prod
echo.
echo 正在啟動 React + FastAPI 整合版...
if not exist "frontend\build" (
    echo [警告] 找不到前端 build 資料夾，正在嘗試自動建置前端...
    where npm >nul 2>nul
    if %errorlevel%==0 (
        cd frontend && npm install && npm run build && cd ..
    ) else (
        echo [錯誤] 找不到 npm 且無前端編譯檔，無法啟動 React 版本。請先使用選項 1。
        echo.
        goto menu
    )
)
echo 伺服器啟動中，請在瀏覽器中開啟：http://localhost:8000
echo.
"%PYTHON_EXE%" -m uvicorn backend.main:app --host 0.0.0.0 --port 8000
goto end

:run_dev
echo.
echo 正在啟動 React + FastAPI 開發人員版 (雙進程)...
where npm >nul 2>nul
if not %errorlevel%==0 (
    echo [錯誤] 本地電腦未安裝 Node.js (npm)，無法啟動開發人員版。
    echo.
    goto menu
)
start "啟動工具-後端" cmd /k "cd backend && ..\.venv\Scripts\python.exe main.py"
start "啟動工具-前端" cmd /k "cd frontend && set REACT_APP_API_BASE_URL=http://localhost:8000&& npm start"
echo.
echo 開發人員版已在背景啟動：
echo   前端：http://localhost:3000
echo   後端：http://localhost:8000
echo.
pause
goto end

:end
echo.
echo 感謝使用！程式已結束。
pause
exit /b 0
