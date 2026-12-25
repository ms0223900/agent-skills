# UI 實機驗收檢查清單（reference）

供 `/ui-acceptance` Step 3～5 查閱。不是要機械全勾；依本次變更與有無設計稿裁剪。

## 1. 矩陣預設

| 維度 | 建議值 | 備註 |
|------|--------|------|
| Desktop | width ≥ 1280（或專案常用 breakpoint） | |
| Mobile | width ≈ 375 | 必要時再加 tablet |
| Light | 預設主題 | |
| Dark | 見 SKILL「Dark 切換」；切換後須驗證背景／字色或 theme 屬性有變 | 無差異 → `skipped(dark-toggle-no-effect)` |
| 狀態 | default；另加 empty／error／disabled／hover（與 diff 相關者） | 無關略過 |

記錄格式建議：`{theme}:{viewport}:{state}` → `done`｜`skipped(reason)`。

## 2. 客觀層（DOM audit）

對應 [scripts/dom-audit.js](scripts/dom-audit.js)：

| 檢查 | 失敗門檻 | 建議嚴重度 |
|------|----------|------------|
| 文字對比 | < 3:1（一般或大字） | P0 |
| 文字對比 | ≥3:1 且 <4.5:1（一般文字） | P1 |
| 文字對比無法客觀算（祖先有 `background-image`／gradient） | — | `uncertain`（交截圖審，不報假 P0） |
| 橫向 overflow（`html`／文件層，且非 `overflow-x: auto\|scroll`） | `scrollWidth > clientWidth` | P0 |
| 橫向 overflow（主內容 root，且非刻意橫向捲動） | 同上 | P1 |
| 破圖 | `img` 載入失敗或 `naturalWidth === 0` | P1（主視覺／logo 可升 P0） |
| Console error | 頁面載入或切主題後新出現的 error | P1（明顯壞功能可升 P0） |
| 未解析色（`meta.unparsedColors`） | 有列到 | 報告標註；`ok` 不得為 true |

抽樣策略：優先 `main`／`[role=main]`／變更相關容器；上限見腳本 `MAX_TEXT_SAMPLES`（截斷時 `meta.truncated: true`）。略過：`display:none`、`visibility:hidden`、累積 opacity 極低、`.sr-only`／`clip-path: inset(50%)`、offscreen、`aria-hidden`、disabled 表單控制。

## 3. 視覺與規格層

### 3.1 有設計稿（截圖或 Figma 匯出）

| 項 | 看什麼 |
|----|--------|
| 層級 | 主標／次標／CTA／輔助資訊的視覺權重是否與稿一致 |
| 對齊與間距 | 區塊間距、欄對齊；明顯「塌／擠／飛」 |
| 色彩 | 背景、字色、邊框、強調色；Dark 是否另有稿，無則至少可讀 |
| 字型 | 字級／字重／行高是否明顯偏離 |
| 文案 | 標題、按鈕、空態、錯誤訊息是否與稿／規格相同 |
| 狀態 | 稿有畫出的 hover／disabled／empty／error 是否存在 |

差異判級：擋讀或擋點 → P0；一眼看得出與稿不符 → P1；需對像素才發現 → P2。

### 3.2 無設計稿／未對稿（通用 guardrail）

`design_source: none` 時報告必須寫「未對稿」。

| 項 | 看什麼 |
|----|--------|
| 可讀性 | Light／Dark 文字是否清楚；勿靠「感覺還行」略過 audit 數值 |
| 版面 | 無非預期橫向捲動、主 CTA 可見且可點、重要資訊未被裁切 |
| 回應式 | Mobile 不出現桌面才合理的橫向擠壓或重疊 |
| 狀態 | 規格有寫的 empty／error／loading 是否看得到 |
| 主題 | 若宣稱支援 Dark：切換後非「反白失敗」或大片不可讀 |

### 3.3 規格來源

依序對照（有哪個用哪個）：

1. 指定的 US AC（尤其 UI／文案／狀態）
2. `docs/specs/` 或貼上的規格段落
3. Notion／票上的 UI 註記

規格有寫、畫面上沒有 → 至少 P1；核心功能／錯誤文案 → P0。

## 4. 精簡摘要欄位

餵給 `/change-report` 時至少包含：

- 跑過的 theme × viewport（與 skipped，含 dark-toggle-no-effect）
- `browser_tool`、`design_source`（`none` 時加「未對稿」）
- P0／P1 數量（P2／uncertain 可一句帶過）
- 1～3 張關鍵截圖路徑
- 「確認後 `/fix` 或 `/adjust`」一句
