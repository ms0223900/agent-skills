---
name: ui-acceptance
description: 對 live URL 做視覺與規格實機驗收（截圖／Figma 對照、Light+Dark、viewport、DOM 對比），只報告不改產品碼。使用時機：對稿、dark mode 可讀性、RWD overflow、或 /us-acceptance-check 把 UI／樣式 AC 標成 🔍。靜態核對 AC 用 /us-acceptance-check；批判式審查用 /independent-review；寫 Playwright 回歸用 /e2e-test。Reachable by /us-acceptance-check、/next-task（交付／epic／sprint／package 收尾提示）。
---

# UI 視覺與規格實機驗收（UI Acceptance）

## 目標

在**已渲染的前端頁面**上，對照設計稿／規格做實機驗收：截圖與設計比對、主題／viewport／狀態矩陣、以及低成本的 DOM／computed-style 客觀檢查。

**本 skill 只報告、不修改產品程式碼**（與 `/independent-review`、`/us-acceptance-check` 一致）。確認後的修法交給 `/fix` 或 `/adjust`。

---

## 何時使用 / 何時不用

**用**：

- 要對稿、看 dark mode 可讀性、RWD overflow、缺狀態（hover／empty／error）
- `/us-acceptance-check` 已把 UI／樣式相關 AC 標成 🔍，需要實機補證據
- PR 前想把視覺驗收摘要餵進 `/change-report`

**不用（改用其他 skill）**：

| 情境 | 改用 |
|------|------|
| 靜態核對 AC 是否在程式碼中有對應實作 | `/us-acceptance-check` |
| 依 Given/When/Then 走完整使用者流程並驗事件順序 | 專案既有瀏覽器流程驗收；或之後的 `/e2e-test` 回歸 |
| 批判式挑邏輯／架構錯 | `/independent-review` |
| 寫可重複跑的 Playwright 測試 | `/e2e-test` |
| 純問「這個 class 怎麼渲染」 | `/find-component-render-path` |

---

## 輸入

從使用者訊息與對話脈絡收集；缺的用一句話問，不要猜 URL。

| 輸入 | 必填 | 說明 |
|------|------|------|
| **Live URL** | 是 | `localhost` dev server 或 preview URL |
| **設計稿** | 否 | **截圖／匯出圖（PNG／JPG）為一等公民**；Figma 連結為可選加強（見 Step 1） |
| **規格** | 否 | `docs/user-stories/`、`docs/specs/`、貼上的規格文字、Notion 連結 |
| **範圍** | 否 | 頁面／元件／路由；預設＝本次 diff 或對話中的變更面 |

無設計稿時：仍跑規格核對＋通用視覺／版面／主題 guardrail（見 [reference-checklist.md](reference-checklist.md)），不要因為沒稿就整輪跳過；報告標 `design_source: none` 並註明「未對稿」。

---

## 執行流程

### Step 0：收集輸入與範圍

1. 確認 Live URL 可開（必要時請使用者先起 dev server，或沿用對話中已在跑的預覽）。
2. 收集設計稿路徑／連結、規格來源、要驗的狀態（若有）。
3. 用 `git diff --name-only`（相對 base）粗判是否動到 UI／樣式檔（`*.vue`／`*.tsx`／`*.css`／`*.scss`／`pages/`／`app/`／`components/` 等），縮小矩陣，避免全站掃。

**完成條件**：有可開的 URL，且已列出本次要驗的頁面／狀態清單（可為一頁）。

### Step 1：設計稿來源（截圖優先、Figma 可選）

| 來源 | 做法 |
|------|------|
| 使用者提供的 PNG／JPG／匯出圖 | **第一優先**：直接當對照基準；`design_source: screenshot` |
| 只有 Figma 連結 | 先 **best-effort** 用 Figma MCP（若有）。若 MCP 失敗、限流、或缺可用預覽／Dev Mode 資料，且手上**沒有**匯出圖 → **先請使用者提供一張匯出 PNG／JPG**。使用者提供後改走截圖對照；若拒絕或不提供 → 才退到「規格＋通用 guardrail」，並在報告標頭寫 `design_source: none`、明確註明**「未對稿」** |
| Figma MCP 成功取得可對照預覽 | `design_source: figma`（仍建議有匯出圖作證據備份） |
| 皆無 | 規格核對＋ [reference-checklist.md](reference-checklist.md) 通用項；`design_source: none`＋「未對稿」 |

不要假設專案有付費 Figma Dev Mode；MCP 失敗時**先問截圖**，不要默默跳過對稿。

### Step 2：瀏覽器工具自動偵測

**不要硬編碼單一工具。** 依目前環境偵測，選第一個可用者：

1. **`agent-browser` CLI**（`command -v agent-browser` 或 `--version` 成功）
2. **Playwright**（`package.json` 有 `@playwright/test`，或 `npx playwright --version`／專案既有 e2e helper）
3. **其他已可用的瀏覽器工具**（例如 Cursor 的 computer-use／瀏覽器 subagent、Playwright MCP）——僅在前兩者皆無、且本環境確實能開頁時使用

記錄到報告：`browser_tool: <name> | none`。

若 **none**：停止實機步驟，回報需安裝／啟動的選項（`agent-browser` 或專案 Playwright），**不要**假裝已驗過畫面；規格文字核對仍可做靜態部分並標「未實機」。

### Step 3：建立驗收矩陣

讀 [reference-checklist.md](reference-checklist.md) 的矩陣預設，再依變更縮小：

| 維度 | 預設 | 可縮減條件 |
|------|------|------------|
| Viewport | Desktop（≥1280）＋ Mobile（≈375） | 變更聲明只影響其一 |
| Theme | Light ＋ Dark | 專案無 dark → Dark 標 `skipped` |
| 狀態 | 與變更相關的 default／empty／error／disabled／hover | 無關則略 |

**Dark 切換（通用、不寫死專案）**：

1. 頁內主題切換（button／switch，文案或 `aria-label` 含 theme／dark／夜間等）→ 優先點它
2. 否則嘗試常見機制：`document.documentElement.classList` 含 `dark`、`data-theme="dark"`／`data-mode="dark"`、或 emulation `prefers-color-scheme: dark`
3. **驗證切換真的生效**：比對切換前後 `document.documentElement`／`body` 的 `background-color` 或 `color`（或 `class`／`data-theme`）是否有可見差異。無差異 → 視為切換失敗，該格 `skipped(dark-toggle-no-effect)`，**不要**當成已驗過 Dark
4. 都無效 → 該格 `skipped`，註明原因；**不要**為單一 repo 硬寫特例 hack

**完成條件**：矩陣每一格有 `done`／`skipped`＋原因；標為 Dark `done` 的格子已通過「樣式有變」檢查。

### Step 4：第一層 — 客觀 DOM／computed-style

在每個「Theme × Viewport」組合載入目標頁後，注入並執行本 skill 的 [scripts/dom-audit.js](scripts/dom-audit.js)。

**注入方式（務必用可跑的寫法）**：

```js
// Playwright
await page.addScriptTag({ path: '<skill>/ui-acceptance/scripts/dom-audit.js' });
const result = await page.evaluate(() => window.__uiAcceptanceAudit());
```

```bash
# agent-browser：先載入腳本，再呼叫
agent-browser eval "$(cat <skill>/ui-acceptance/scripts/dom-audit.js)"
agent-browser eval "window.__uiAcceptanceAudit()"
```

檢查內容：

- 文字對比（抽樣可見文字；WCAG 一般 ≥4.5:1、大字 ≥3:1；**<3:1 → P0**）。背景為 gradient／`background-image` 時勿瞎算 P0，改標 `uncertain` 交截圖審。
- 橫向 overflow：文件層非預期 `scrollWidth > clientWidth` → P0；主內容容器非預期 → P1。略過 `overflow-x: auto|scroll` 的刻意橫向捲動區。
- 破圖：`img` 的 `naturalWidth === 0` 且已 decode／error
- 盡量附帶 **console error**（不能收集就標 `console: unavailable`）
- 讀 `result.meta.unparsedColors`／`truncated`／`uncertain`：有未解析色或截斷抽樣時，在報告標註，**不可**當成 `ok: true` 蒙混

**完成條件**：每個 done 的 Theme×Viewport 格都有一份 audit JSON（或明確寫出注入失敗原因）；P0／unparsed／uncertain 已寫進 finding。

### Step 5：第二層 — 視覺與規格對照

對矩陣中適用的格子截圖，對照設計稿與規格：

- 層級／對齊、色／間距／字級字重、文案、缺漏狀態
- 有稿：標出與稿不符處；`design_source: none`（未對稿）：只報通用 guardrail 與規格違反

詳細檢查項見 [reference-checklist.md](reference-checklist.md)。截圖存到約定目錄（優先專案／agent 既有 artifacts 路徑，否則 `/tmp/ui-acceptance/<timestamp>/`），路徑寫進 finding。

**完成條件**：每個 done 格至少一張截圖路徑入冊；有稿則每條視覺 finding 能指到稿的差異，無稿則標「未對稿」。

### Step 6：產出報告（唯讀）

**嚴重度**（對齊 `/independent-review`）：

| 級 | 典型 |
|----|------|
| **P0** | Dark 文字對比 <3:1；版面破裂阻擋操作；規格功能缺失／文案錯誤 |
| **P1** | 明顯與稿不符；對比 <4.5:1（但 ≥3:1）；缺 hover／disabled／empty 等應有狀態 |
| **P2** | 小幅視覺拋光（1–2px、次要色差） |

每條 finding 必含：證據（截圖路徑）、theme／viewport、測量值或 selector、違反的設計／規格項。

輸出兩塊：

1. **完整報告**（給本次對話）
2. **精簡摘要**（可貼進 `/change-report` 或 PR「驗證結果」）：

```markdown
### UI 實機驗收摘要
- 矩陣：{themes} × {viewports}；browser_tool={…}；design_source={…}（若 none：未對稿）
- 結論：P0={n}／P1={n}／P2={n}；uncertain={n}；skipped={…}
- 關鍵截圖：{path1}；{path2}
- 下一步：確認後用 /fix 或 /adjust
```

**禁止**：默默改產品碼、為了「變綠」放寬 P0、在無瀏覽器時偽稱已截圖。

**完成條件**：完整報告＋精簡摘要都已輸出；`design_source`／矩陣 skipped 原因齊全；未改產品碼。

---

## Checklist

- [ ] Live URL 已開；設計來源與 fallback（含「先問截圖」）已標在報告
- [ ] 已自動偵測瀏覽器工具（或明確 none＋安裝指引）
- [ ] 矩陣每格 done／skipped；Dark `done` 已驗證樣式有變
- [ ] DOM audit 已用可跑的注入方式執行；`unparsedColors`／uncertain 已處理
- [ ] Finding 含證據與嚴重度；有精簡摘要可餵 `/change-report`
- [ ] 未修改產品程式碼

---

## 與其他 skill 的關係

| Skill | 關係 |
|-------|------|
| `/us-acceptance-check` | 靜態 AC；UI 🔍 時建議接本 skill |
| `/change-report` | 可把本 skill 精簡摘要併入「驗證結果」（本 skill 不由它觸發） |
| `/pr-acceptance-checklist` | 靜態 PR 清單；實機視覺仍靠本 skill |
| `/independent-review` | 批判式 code／規格審查；本 skill 是實機畫面 |
| `/fix`／`/adjust` | 確認 finding 後的修正入口 |
| `/e2e-test` | 穩定流程改寫成 Playwright；本 skill 不做回歸腳本 |
