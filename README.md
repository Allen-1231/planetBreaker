# 星球粉碎者（Planet Breaker）

第一人稱太空射擊遊戲。擊碎太陽系九顆會反擊的行星，再擊倒太陽。使用 three.js 與 Vite，沒有其他執行期相依套件。

## 執行與部署

```bash
npm install
npm run dev      # 開發伺服器
npm run build    # 輸出到 dist/
npm run preview  # 預覽正式版
```

Vercel 匯入此儲存庫後會自動辨識 Vite：建置指令 `npm run build`，輸出目錄 `dist`，不需額外設定。

## 玩法

- **通關**：擊碎九顆行星 → 擊敗四位太陽守衛 → 擊倒太陽。船體歸零或墜入太陽即失敗。
- **行星攻擊**：行星發光蓄力約 2 秒後出招，每顆有兩招輪流使用。整招都沒被打中可修復 8% 船體；出招後有 3 秒破綻，受到的傷害加倍。血量低於一半會狂暴，出招更快。
- **機炮熱度**：停火才會散熱。超過 60% 傷害 ×1.6，升到 100% 會鎖住，降到 15% 才能再開火。
- **強化**：每擊碎一顆行星三選一。
- **太陽戰**：四位守衛同時只有兩位出手，倒下一位才由下一位補上。守衛全滅時船體全滿，太陽每進入下一階段修復 25%。

| 操作 | 按鍵 |
| --- | --- |
| 瞄準／射擊 | 滑鼠／左鍵 |
| 狙擊鏡（改射磁軌砲）／炸彈 | 右鍵／E |
| 推進／煞車 | W／S |
| 左右平移 | A／D |
| 上升／下降 | 空白鍵／C |
| 加速 | Shift |
| 側閃（短暫無敵，可穿過衝擊波） | 按住 A／D／空白鍵／C 再按 Shift |
| 全螢幕／暫停 | F／Esc 或 P |

## 程式架構

每一幀的資料流（`src/main.js`）：

```
輸入 gatherInput() → 模擬 step() → 事件 handleEvents() → 鏡頭與場景同步 → 後製繪製 → HUD
```

`step()` 只改遊戲狀態，不播音效也不碰介面。需要通知外界時，把事件推進 `state.events`，由 `handleEvents()` 轉成音效與訊息。

| 資料夾 | 內容 |
| --- | --- |
| `data/` | 可調整的數值：行星資料、血量倍率（`balance.js`）、行星招式表（`planetAttacks.js`）、強化清單（`upgrades.js`） |
| `core/` | three.js 場景、貼圖、共用狀態、玩家設定 |
| `world/` | 行星、太陽、小行星帶、軌道、星雲背景、船艦模型載入（`shipModels.js`） |
| `player/` | 戰機飛行：慣性輔助、加速、側閃 |
| `combat/` | 武器、子彈、敵艦（`shipBody.js` 是朝向、命中範圍與砲口）、行星攻擊（見下方）、主動強化（`powers.js`）、太陽 Boss |
| `game/` | 流程（選單 → 簡報 → 倒數 → 遊玩）、模擬步驟、計分、強化 |
| `fx/` | 子彈曳光（`tracers.js`）、閃光與爆炸（`flares.js`）、行星炸裂（`planetBreak.js`）、速度線 |
| `render/` | 鏡頭、泛光後製、畫質分級、預先編譯 shader、敵艦動態外觀（`shipVisuals.js`）、座艙機炮與浮游砲（`cockpit.js`）、招式外觀（`attackVisuals.js`） |
| `audio/` | `engine.js` 混音與發聲、`sfx.js` 音效、`music.js` 生成式配樂 |
| `ui/` | HUD、準星（`crosshair.js`）、傷害數字、小地圖、設定面板、選單 |
| `dev/` | 測試掛鉤與自動駕駛，只在開發模式載入 |

### 行星攻擊

| 檔案 | 負責 |
| --- | --- |
| `data/planetAttacks.js` | 每顆行星的兩種招式與終極技，只有數值和文字 |
| `combat/planetAttacks.js` | 流程：冷卻 → 蓄力 → 攻擊 → 破綻；血量低於一半時開始輪流使出終極技 |
| `combat/attackKinds.js` | 13 種招式類型的移動與命中判定 |
| `combat/attackField.js` | 目前場上的光束、環刃、衝擊波、落點清單 |
| `render/attackVisuals.js` | 每幀讀取上面的清單並畫出來，不影響判定 |

新增招式時，能用現有類型的話只要改 `data/planetAttacks.js`。

### 常見調整

- 全體血量：`data/balance.js` 的 `HP_SCALE`（目前 0.9）。
- 行星招式的傷害、數量、節奏：`data/planetAttacks.js`。
- 機炮與磁軌砲的傷害、射速、升溫：`combat/weapons.js` 開頭的 `GUN`、`RAIL`。
- 強化的效果數值：`data/upgrades.js` 的 `POWER`。
- 飛行手感（加速度、側閃距離與冷卻）：`game/session.js` 的 `FLIGHT`。
- 炸彈對行星的傷害上限：`combat/damage.js` 的 `BOMB_PLANET_LIMIT`。
- 各音效的音量與音色：`audio/sfx.js`。

### 船艦模型

`public/models/*.glb` 由 `tools/blender/` 的腳本產生，一艘船一個檔案（`ships/fighter.py` 等）。只有修改造型時才需要 Blender 4.5 以上：

```bash
npm run models              # 全部重建
npm run models -- fighter   # 只重建戰鬥機
```

Blender 不在預設位置時，用環境變數 `BLENDER` 指定執行檔。每個檔案包含近距離版（烘焙貼圖）、遠距離簡化版、可轉動的砲塔，以及引擎、燈號、主砲的位置標記。`public/draco/` 是模型解壓縮程式，複製自 three.js；升級 three.js 時要一併更新。

開發模式可在主控台使用 `window.__game`，例如 `__game.place('saturn', 600)` 直接前往土星，`__game.run(60, __game.autopilot)` 快轉 60 秒。

## 素材

行星貼圖來自 NASA、Solar System Scope、Planet Pixel Emporium。船艦模型為本專案自製。音效與配樂由程式即時合成。
