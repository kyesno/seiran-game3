# BGM 音樂放置區（`assets/bgm/`）

只要把對應檔名的 `.mp3` 放入此資料夾，遊戲就會依照當前場景自動淡入淡出播放（若想改用 `.ogg` 或自訂檔名，可直接修改 `data/bgm_manifest.json`）。

| 場景鍵值 | 預設檔名 | 播放時機 | 缺少時自動回落 |
| :--- | :--- | :--- | :--- |
| `title` | `bgm_title.mp3` | 標題畫面 | `dorm` |
| `dorm` | `bgm_dorm.mp3` | 日常宿舍、招募、待機 | 靜音 |
| `training` | `bgm_training.mp3` | 訓練設施頁面 | `dorm` |
| `shop` | `bgm_shop.mp3` | 道具店與造型店 | `dorm` |
| `expedition` | `bgm_expedition.mp3` | 海外交流修行 | `training` |
| `battle` | `bgm_battle.mp3` | E～B 級聯賽、盃賽與友誼切磋 | 靜音 |
| `boss` | `bgm_boss.mp3` | 王牌宿敵戰、A／S 級聯賽 | `battle` |
| `ceremony` | `bgm_ceremony.mp3` | 畢業典禮與 S 級稱霸殿堂 | `title` |

> **小提示**：即使目前只放 2 首（例如 `bgm_dorm.mp3` 與 `bgm_battle.mp3`），其他場景也會自動無縫回落使用這兩首，不會產生任何錯誤。
