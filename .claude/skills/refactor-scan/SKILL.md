---
name: refactor-scan
description: 判斷「這次改動＋前幾次相關改動」是否已到重構時機，若判定需要則先徵求使用者確認才呼叫 /refactor，只負責判斷不執行。使用時機：使用者問「這次改動要不要重構」「最近這幾次改動是不是該整理一下」。Reachable by /next-task、/feature、/fix、/adjust（任務完成後）。
---

# 重構時機掃描（Refactor Scan）

目前分支有連續包標記（`git config --get "branch.$(git branch --show-current).package-loop"` 有值），且呼叫者是其他技能 → 不執行，回報一句「連續包進行中，已略過；收尾回報會建議重跑」；使用者本人要求時照常執行。

**安裝依賴**：本 skill 透過相對路徑讀取 `resolve-tracking-dir`／`next-task`／`refactor`／`distill-playbook` 的參考檔；單裝時請一併帶上（見 repo README「安裝群組」），否則 Step 1／3 會找不到參考檔。

## 目標

在一個 US/任務**實作完成之後**，判斷「這次改動＋前幾次相關改動」是否已經累積到該重構的程度，而不是等到程式碼已經很難維護才處理。本 skill 只負責**判斷與建議**，不負責執行——判定需要重構時，先徵求使用者確認，再交給 `/refactor` 實際動手。

---

## 何時使用 / 何時不用

**使用時機**：

- `next-task` 在完成一個「功能任務」或「修錯任務」（見該 skill Step 3 分類）後自動呼叫。
- 使用者手動呼叫 `/feature`／`/fix`／`/adjust` 完成後，想確認要不要順便重構。
- 使用者直接詢問「這次改動要不要重構」、「最近這幾次改動是不是該整理一下」。

**何時不用**：

- 任務本身就是重構任務（已經在執行 `/refactor`，不需要再判斷一次）。
- 純測試任務、未觸及產品邏輯的改動。
- 追蹤目錄裡還沒有任何「前幾次改動」可比對（例如 epic 的第一個任務）——直接回報「素材不足，暫不判斷」，不要憑單一任務勉強評分。

---

## 技術棧偵測（Step 0）

沿用 `feature`/`refactor` 既有偵測方式：讀 `package.json`、`AGENTS.md`/`CLAUDE.md`、框架設定檔，決定套用 `refactor/reference.md` 反模式表的哪一欄（Vue 2 / Nuxt 3 / Next.js）。

---

## 執行流程

### Step 1：解析追蹤目錄與掃描範圍

1. 呼叫 `/resolve-tracking-dir`（或依 [resolve-tracking-dir/reference.md](../resolve-tracking-dir/reference.md) §一）找出目前分支/任務對應的追蹤目錄。**找不到追蹤目錄**（例如非 US 驅動的臨時任務）→ 改用純 git 模式：以「目前未提交的異動」（`git status`/`git diff`）加上使用者訊息中提到的相關檔案作為掃描範圍，跳過本步驟剩餘的水位線邏輯，直接進 Step 2。
2. 判斷該目錄是 **README 驅動型**（有「全域驗收 Checklist」＋「依賴鏈摘要」）還是**無 Checklist 型**（見 resolve-tracking-dir/reference.md §二）。
3. **讀取水位線**（格式見 [reference.md](reference.md) §二）：
   - README 驅動型：找 README 內「## 重構掃描記錄」章節。不存在 → 視為首次掃描，範圍＝目前剛完成的任務＋目錄內順序上更早的所有已完成任務。存在 → 範圍＝水位線記錄的「已掃描至」任務之後、到目前剛完成任務為止的所有已完成任務（若中間沒有新完成任務，範圍只有目前這一個）。
   - 無 Checklist 型：不維護水位線，固定回看「目前任務＋前 N 個已完成任務」（N 預設 3，見 reference.md §二.二 可調整原則）。
4. 若掃描範圍內只有目前這一個任務、且找不到任何「前幾次改動」可比對 → 回報「素材不足（僅有本次改動，無可比對的歷史任務），暫不判斷」，直接結束，不要憑單一任務勉強評分。

### Step 2：收集素材

對範圍內每個任務：

- 讀取其「驗收說明」區塊（`/us-acceptance-check` 產出的既有內容）：每條 AC 引用的檔案/函式、「後續建議」中已提及的品質疑慮。**不要重新分析程式碼語意**，直接沿用既有驗收說明的結論作為素材。
- 嘗試找出對應的 commit（`git log --grep` 任務編號，或依任務完成時間對照 `git log`），跑 `git log --stat` / `git diff --stat` 取得實際異動檔案清單與行數。
- 若任務與 commit 無法一一對應（本 repo 慣例是不自動 commit，很多異動可能還在工作區）→ 改用 `git status` / `git diff` 取得「目前為止未提交的異動」，加上驗收說明裡引用的檔案清單，取聯集近似範圍。

### Step 3：三維度評分

依 [reference.md](reference.md) §一的完整規則評分，摘要如下：

1. **範圍／churn**：統計同一檔案在掃描窗口內被幾個不同任務觸及；≥2 個任務觸及同一檔案 → 該檔案標記為 **churn hotspot**。
2. **依賴鏈**：依 [resolve-tracking-dir/reference.md](../resolve-tracking-dir/reference.md) §四的依賴圖判讀規則，檢查 churn hotspot 是否位於「多對一匯聚點」（多個下游任務依賴的節點）；命中則風險升級。
3. **反模式**：對 churn hotspot／本次改動觸及的檔案，比對 `refactor/reference.md` 反模式表（依 Step 0 判定的技術棧欄位）；並檢查 Step 2 收集到的「後續建議」是否已提及相同疑慮（交叉佐證用，不是唯一依據）。

### Step 4：門檻判斷

| 風險等級 | 條件 | 處理方式 |
|---|---|---|
| 高風險 | churn hotspot 命中，且（依賴鏈匯聚點命中 或 反模式命中 ≥1） | 進入 Step 5，建議重構 |
| 中風險 | 只命中 churn hotspot 或只命中反模式，尚未同時成立 | 記錄觀察，不主動建議（見 Step 6） |
| 低風險 | 以上皆未命中 | 回報未達門檻（見 Step 6） |

高風險時，套用 `refactor` Step 1 既有的 Type（Feature/Style/Architecture）× Size（Small/Medium/Large）判斷邏輯，產出「建議重構範圍」——詞彙與 `refactor` 完全一致，讓 Step 5 交接無縫，不要自創新詞彙。

### Step 5：徵求確認並分派（僅高風險）

用簡短摘要向使用者說明：

- 觸發訊號的具體證據（churn hotspot 檔案路徑、觸及的任務、依賴鏈匯聚說明或反模式命中項目）
- 建議的重構範圍（Type × Size）
- 預估影響範圍

詢問使用者是否現在執行 `/refactor`。

- **同意** → 呼叫 `/refactor`，附上本次判斷產出的範圍與理由作為 context（比照 `next-task` 呼叫 `/refactor` 時「附上任務全文作為 context」的既有模式）。
- **不同意/暫緩** → 不強制，進入 Step 6 把這個熱點記錄到水位線的「已知待觀察熱點」，避免下次立即重複同一則建議（除非該熱點又新增了異動）。若同一個熱點已經連續被記錄、暫緩超過一次，在這次摘要中明確提醒使用者「已經是第 N 次判定需要重構但被暫緩」，不要靜默無限重複同一句建議。

### Step 6：更新水位線（僅 README 驅動型）

依 [reference.md](reference.md) §二的格式，在追蹤目錄 README 更新「## 重構掃描記錄」：

- 「已掃描至」更新為本次掃描範圍內最新完成的任務編號與日期。
- 若 Step 5 使用者選擇暫緩，把該 churn hotspot 記錄進「已知待觀察熱點」；若使用者同意執行 `/refactor` 且已完成，移除對應的已知待觀察熱點記錄。

無 Checklist 型追蹤目錄或純 git 模式：略過本步驟（Step 1 已說明其為 stateless）。

### Step 7：回報

簡短總結：掃描範圍（哪些任務）、三維度評分結果、風險等級、是否分派 `/refactor`（及使用者的決定）、水位線是否更新。

---

## Checklist

- [ ] 已確認掃描範圍（追蹤目錄水位線 或 git diff 近似範圍），素材不足時已誠實回報而非勉強評分
- [ ] 已完成三維度評分（churn／依賴鏈／反模式），並列出具體證據（檔案路徑）
- [ ] 高風險時，已套用 `refactor` 既有的 Type×Size 詞彙產出建議範圍
- [ ] 高風險時，已徵求使用者確認才呼叫 `/refactor`，不擅自執行
- [ ] README 驅動型追蹤目錄的水位線已更新（若適用）

---

## Examples

**「churn hotspot ＋ 依賴鏈匯聚 → 建議 Medium Architecture 重構」**

三個已完成任務都修改了 `src/store/bet.js`，且該檔案是依賴鏈摘要圖上的多對一匯聚點（多個下游 US 都依賴它）→ 判定高風險，建議 Architecture、Medium 範圍重構（狀態模組拆分），徵求確認後呼叫 `/refactor`。

**「只命中一項、未達門檻 → 不建議」**

本次改動的檔案只被這次任務觸及過一次，也沒有反模式命中 → 判定低風險，回報「本次掃描未達重構門檻」，不主動建議。

---

## Additional Resources

- 三維度評分完整規則、門檻表、水位線格式範本、與 `refactor`/`next-task` 既有規則的重用對照表：見 [reference.md](reference.md)
