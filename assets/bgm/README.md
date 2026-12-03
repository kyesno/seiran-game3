# BGM 音樂放置區（`assets/bgm/`）

本作目前採用 **2 首曲目精簡配置**，並預設將背景音樂設為**關閉**（玩家可隨時點擊頂欄 `🔕 / 🎵` 按鈕或在「設定」中開啟）：

| 檔案 | 覆蓋場景 | 說明 |
| :--- | :--- | :--- |
| `bgm_dorm.mp3` | `title`、`dorm`、`training`、`shop`、`expedition`、`ceremony` | 標題畫面、學園日常、訓練、商店街、海外修行與畢業典禮 |
| `bgm_battle.mp3` | `battle`、`boss` | 一般對戰、盃賽、王牌宿敵與 A／S 級聯賽 |

- `js/bgm_manager.js` 會依實際音檔路徑去重：同為 `bgm_dorm.mp3` 的非戰鬥場景切換時會**連續不中斷播放**，不會重新開頭。
- 若日後想為特定場景拆分獨立 BGM（例如 `boss` 或 `ceremony`），只要把新 `.mp3` 放入此資料夾並更新 `data/bgm_manifest.json` 對應場景的 `file` 即可。
