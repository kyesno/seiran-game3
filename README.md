# ✨ 魔導學園育成錄 v5.3（GitHub Pages 分開版）

## v5.3 更新重點
- **全外掛分開架構**：`index.html` 瘦身至 ~11 KB，改為非同步載入 `data/*.json`、`js/*.js` 與 `assets/*`（已移除未使用的 `master_templates/`，方便直接上傳 GitHub Pages）。
- **場景 BGM 音樂系統（`js/bgm_manager.js`）**：內建 8 組場景自動切換與淡入淡出、手機瀏覽器首次點擊自動解鎖音訊、分頁切到背景自動暫停、頂欄一鍵開關與設定頁音量滑桿。把 `.mp3` 放入 `assets/bgm/` 即可生效（詳見 `assets/bgm/README.md`）。
- **手機直螢幕適配**：新增 `<= 640px` 手機排版（修復浮動 HUD 擠壓重疊、抽屜與彈窗全寬化、戰鬥畫布黏滯置頂）與按鈕防雙擊放大／長按選字鎖定。
- **存檔 100% 沿用**：保留既有 `localStorage` 存檔鍵與存檔碼格式，v5.2 存檔可直接繼承。

## 如何上架 GitHub Pages
1. 將本資料夾內的所有檔案推上你的 GitHub Repository（確認 `index.html` 位於根目錄）。
2. 到 Repo 的 **Settings → Pages → Source** 選擇 `Deploy from a branch`（`main` / `/(root)`）並儲存。
3. 等待約 1～2 分鐘，直接用手機或電腦開啟 GitHub Pages 網址即可遊玩。

## 本機測試方式
因為瀏覽器禁止在 `file://` 下直接 `fetch` JSON，本機測試請在專案資料夾開啟終端機執行：
```bash
python3 -m http.server 8000
```
接著用瀏覽器開啟 `http://localhost:8000` 即可。
