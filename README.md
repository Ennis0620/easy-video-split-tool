# 影片分段工具 (Video Splitter)

這是一個本地運行的影片分段工具，讓您可以輕鬆標記並刪除不要的片段。

## 🚀 快速啟動 (推薦)

如果您是在另一台 Windows 電腦上使用，**無需手動安裝 Python 或 FFmpeg**：
1. 下載或 Clone 本專案。
2. 直接雙擊執行專案根目錄底下的 **`啟動工具.bat`**。
3. 程式會自動偵測系統環境：
   - 若系統沒有安裝 **FFmpeg**，會自動下載免安裝版至本地資料夾。
   - 若系統沒有安裝 **Python**，會自動下載免安裝版 Python 並設定好虛擬環境。
   - 自動下載並安裝所需的 Python 依賴套件。
4. 依提示選擇要執行的版本即可開始使用！

---

## 🛠️ 手動安裝與啟動

如果您偏好手動設定，請參考以下步驟：

### 安裝步驟
1. 確保您的系統已安裝 **Python 3.10+**。
2. 確保您的系統已安裝 **FFmpeg** 並已加入系統路徑 (PATH)。
3. 安裝依賴套件：
   ```bash
   pip install -r requirements.txt
   ```

### 使用方法
1. **Streamlit 簡易版**:
   ```bash
   streamlit run app.py
   ```
2. **React + FastAPI 整合版**:
   - 建置前端：
     ```bash
     cd frontend && npm install && npm run build && cd ..
     ```
   - 啟動後端伺服器 (會自動載入前端靜態檔案)：
     ```bash
     python -m uvicorn backend.main:app --host 0.0.0.0 --port 8000
     ```
   - 在瀏覽器中開啟 `http://localhost:8000` 即可使用。

## 注意事項
- 由於採用重新編碼 (Re-encoding) 以保證精確度，處理大檔案或高解析度影片可能需要一些時間。
- 輸出資料夾 `output` 如果已存在同名檔案，將會被覆蓋。

