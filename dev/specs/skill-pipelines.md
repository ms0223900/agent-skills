# Spec：技能串接工作流（`/review-fix`、`/package-loop`）

> 狀態：草稿，待審查。本檔只描述要做什麼與驗收條件，不是技能本體。
> 範圍：本 repo 的 `.claude/skills/`。不含任何專案程式碼。

---

## 0. 背景

常用的連續工作目前要手動一步一步接：

1. 寫規格（`/ticket-to-ai-spec`）或拆 US（`/user-stories`）→ 獨立審查 → 修 P0/P1。
2. `/next-package` 做完一包 → commit、push → 再叫一次 `/next-package` → 直到全部做完。

repo 內已有兩個串接前例，本 spec 沿用它們的模式：

| 前例 | 模式 |
|---|---|
| `/next-package` → `/next-task` → `/feature` 等 | 編排層只決定下一跳；責任分工見 `next-package/reference.md`「4.1 誰擁有什麼」 |
| `/ticket-to-ai-spec` Step 10 → `/independent-review` | 產出者存檔後自動呼叫審查；Step 11 依報告分流落地 |

### 0.1 Impacted Areas

| 檔案 | 變動 |
|---|---|
| `.claude/skills/review-fix/SKILL.md` | 新增 |
| `.claude/skills/package-loop/SKILL.md` | 新增 |
| `.claude/skills/ticket-to-ai-spec/SKILL.md` | Step 10 改呼叫 `/review-fix`；Step 11 改為只負責落地 |
| `.claude/skills/user-stories/SKILL.md` | 新增選用收尾步驟 |
| `.claude/skills/next-package/SKILL.md`、`reference.md` | 新增「由 `/package-loop` 編排」的分支 |
| `.claude/skills/independent-review/SKILL.md` | description 的 Reachable by 加 `/review-fix`、`/package-loop` |
| `.claude/skills/pr-delivery/SKILL.md`、`change-report/SKILL.md` | description 的 Reachable by 加 `/package-loop` |
| `README.md` | 安裝群組、技能表、建議鏈結 |

`wrap-up` 不動：兩個新技能都是開工或實作流程，不是收尾。

---

## 1. 目標與非目標

### 目標

- G1：寫完規格或 US 後，一次觸發就能跑完「審查 → 修文件本身的 P0/P1 → 驗證」。
- G2：一次確認後，連續做完追蹤目錄內所有可動工的包，每包一個 commit 並 push。
- G3：兩條流程都能在對話壓縮或換 session 後，從磁碟狀態接續。

### 非目標

- N1：不做通用 pipeline 引擎（YAML／宣告式流程）。只有兩條流程，抽象太早。出現第三條時，再把第 2 節的約定抽到 `dev/shared/pipeline-conventions.source.md` 同步。
- N2：v1 的 `/review-fix` 只修**文件**（spec、US、plan、skill 文件）。程式碼的 P0/P1 不自動修。
- N3：不做「一包一張 PR」或疊加 PR。
- N4：不改 `/next-task`、`/independent-review` 的流程本體。

---

## 2. 編排約定（兩個新技能共用）

v1 由兩個技能各自寫進本體，不另建共用檔。

| 約定 | 規則 |
|---|---|
| 編排註記 | 呼叫下層技能時附一句：「本回合由 `/<編排技能>` 編排；<下層要略過或改由編排層處理的步驟>」。下層技能依註記改走對應分支，不需要知道整條流程 |
| 狀態來源 | 只從磁碟與 git 推：追蹤目錄 checklist、任務檔「驗收說明」、`git log`、`git status`。不新增狀態檔 |
| 前置確認 | 開跑前只確認一次，卡片列出授權範圍。之後只有命中終止條件才停 |
| 自動權限邊界 | 技能本體逐條列出「可自動做」與「一律停下」，沒列到的視為一律停下 |
| 終止條件 | 正常完成、命中中止、達到上限、沒有進展；四類都要寫明，且回報要說明命中哪一類 |
| 回報 | 結束時一律回報：做了什麼、停在哪、為什麼停、下一步建議 |

---

## 3. `/review-fix`

### 3.1 定位

- **model-invoked**：產出者（`/ticket-to-ai-spec`、`/user-stories`）存檔後要能呼叫它。
- description 草案：`審查剛產出的文件，自動修正文件本身的 P0/P1，再驗證一次。使用時機：寫完 spec／US／plan 後要「審查並修正」。Reachable by /ticket-to-ai-spec、/user-stories。`
- 標的：一個或一組**文件檔**。標的含程式碼檔 → 停止，改建議 `/independent-review`。

### 3.2 輸入

| 項目 | 來源 |
|---|---|
| 標的檔案路徑 | 呼叫端提供；使用者直接觸發時取本回合剛存檔的文件，判斷不出就問一句 |
| 額外素材 | 呼叫端提供（例如 `/ticket-to-ai-spec` 給原始 Ticket 與「審查 spec 時的額外查證項」） |
| 落地規則 | 呼叫端有自己的落地規則（例如第 7 節、`-issues.md`）→ 非文件類問題交回呼叫端，本技能不落地 |

### 3.3 流程

| Step | 動作 | 完成條件 |
|---|---|---|
| 0 審查 | 呼叫 `/independent-review`，標的與額外素材照 3.2 | 拿到報告，或已走 3.5 退路 |
| 1 分流 | 每條 P0/P1 歸入 3.4 的一類，每條附一句歸類理由 | 每條 P0/P1 都恰好歸入一類 |
| 2 修正 | 主線修「文件本身錯」類。每處修正對應到一條 finding | 該類每條都已修，或已註明為何改歸「需要決策」 |
| 3 驗證 | 開**一個**全新 sub-agent，給它：標的檔案路徑、Step 1 的 P0/P1 清單、Step 2 的 diff。要求逐條判定「已修／未修／修出新問題」，唯讀 | 每條 finding 都有判定；確認 sub-agent 沒有改檔（`git status` 或檔案比對） |
| 4 第二輪 | Step 3 仍有未修或新的 P0/P1 → 回 Step 2 修一次，再做一次 Step 3。之後不論結果都進 Step 5 | 最多兩輪修正 |
| 5 回報 | 交出：已修（每條附 finding 與改了哪裡）、交回呼叫端的、需要決策的、P2 清單（只列不修）、退路標註（若有） | 四個清單都出現，空的寫「無」 |

**沒有進展**：同一條 finding 在兩輪驗證都判「未修」→ 不再嘗試，改列入「需要決策」。

### 3.4 分流

| 類別 | 判準 | 處理 |
|---|---|---|
| 文件本身錯 | 只改這份文件就能解，且改法不需要選擇產品行為。例：自相矛盾、AC 無法檢查、依賴寫錯、引用路徑錯、漏列 Impacted Areas 裡已知的檔案 | 自動修 |
| 既有程式碼問題 | 問題在現有 codebase，不在文件。例：spec 假設的 API 不存在、既有 bug 會擋驗收 | 有呼叫端落地規則 → 交回呼叫端；沒有 → 列入回報，不改文件內容 |
| 需要決策 | 修法有兩種以上都合理，或會改變範圍、行為、MVP 切分 | 不修，列給使用者 |

**歸類不確定 → 「需要決策」**。

### 3.5 沒有 sub-agent 時的退路

判定方式：本回合工具清單沒有可開 sub-agent 的工具（例如 Agent 工具）。

- 在主線做一次自我審查，報告開頭標註「非獨立審查（同脈絡）：涵蓋率打折」。
- 這種情況下**不自動修 P0**：P0 列給使用者確認後才修；P1 照 3.4 處理。
- Step 3 驗證改為主線逐條重讀，同樣標註「非獨立驗證」。

### 3.6 自動權限邊界

- 可自動：修改標的文件中被歸為「文件本身錯」的段落。
- 一律停下或只列出：改標的以外的檔案、改程式碼、新增或刪除需求、改 AC 的期望值、改 MVP 範圍、commit、push。

### 3.7 狀態與續跑

審查報告**不寫進專案**：寫在追蹤目錄會被 `/next-task` 當任務掃到，寫在 `docs/specs/` 會被 `docs/specs/{KEY}-*.md` 規則抓到。中斷後重跑就從 Step 0 開始。需要保留的結論已由呼叫端落地（第 7 節、`-issues.md`），或在回報裡。

### 3.8 完成條件

標的中每條 P0/P1 都落在「已修且驗證通過」「交回呼叫端」「需要決策」其中一個清單，且回報已交出。

---

## 4. 既有產出者的改動

### 4.1 `/ticket-to-ai-spec`

- Step 10：改為呼叫 `/review-fix`。標的是主 spec，額外素材照現有 Step 10（原始 Ticket、第 0 節 Impacted Areas、技術邊界、三項額外查證）。**略過與降級的窄條件不變**。
- Step 11：只負責落地 `/review-fix` 交回的「既有程式碼問題」（強相關 → 第 7 節；弱相關 → `-issues.md`；無法判斷 → 第 7 節），以及把「需要決策」列進完成回報。「文件本身錯」已由 `/review-fix` 修好，Step 11 不再處理。
- 強相關／弱相關的判準仍寫在 `/ticket-to-ai-spec`（唯一來源）。`/review-fix` 不複述。

### 4.2 `/user-stories`

- 新增 Step 5（選用）：使用者在這次請求中要求審查（例如「拆完順便審查」「審查並修正」）→ 呼叫 `/review-fix`，標的是 Step 4 存好的所有任務檔。沒要求 → 不跑，回報最後提示可以用 `/review-fix`。
- 完成條件：沒要求審查時寫明「未要求審查」；有要求時 `/review-fix` 已交出回報。

---

## 5. `/package-loop`

### 5.1 定位

- **user-invoked**（`disable-model-invocation: true`）：會連續 commit 與 push，只能由使用者明確觸發。
- description 草案（給人看）：`連續跑 /next-package 直到追蹤目錄做完，每包一個 commit 並 push。`
- 責任分工（延伸 `next-package/reference.md` 4.1）：

| 層 | 責任 |
|---|---|
| `/package-loop` | 分支與 PR、要不要做下一包、每包 commit 前檢查、commit 與 push、整體中止、最終交付 |
| `/next-package` | 一包：切包、loop `/next-task`、包內中止判定（4.2） |
| `/next-task` | 一件：選定 → 分派 → close-loop |

### 5.2 輸入與選項

| 選項 | 預設 | 說明 |
|---|---|---|
| 追蹤目錄 | 由 `/resolve-tracking-dir` 決定 | |
| 最多 N 包 | 不限 | 做完 N 包就正常結束 |
| 每包審查 | 關 | 開啟時 commit 前對本包 diff 跑 `/independent-review`（見 5.6） |

### 5.3 流程

| Step | 動作 | 完成條件 |
|---|---|---|
| 0 續跑 | 依 5.7 判斷從哪一步開始 | 恰好命中一列 |
| 1 前置檢查 | `/resolve-tracking-dir`；工作區必須乾淨（`git status --porcelain` 為空）；判定環境、分支、交付（沿用 `next-package/reference.md`「二、分支」） | 三項都有判定；工作區不乾淨 → 停止並回報 |
| 2 確認卡 | 出示：追蹤目錄、環境、分支計畫、交付（見 5.4）、選項值、第一包內容（照 `/next-package` Step 1 切出）、「後續的包要等前一包做完才切得出來」、5.5 的中止條件摘要 | 等候確認時本回合無 commit、無 PR、未呼叫 `/next-task`；確認用語與略過用語同 `/next-package` Step 3 |
| 3 分支與 PR | 執行 Step 1 的分支計畫；交付＝PR 時開**一張** draft PR（body 用 5.4 的骨架） | 在非主幹工作分支；交付＝PR 時有 URL |
| 4 一包 | 呼叫 `/next-package`，附編排註記（見 6.1） | `/next-package` 回報本包每個 ID 的結論，或命中包內中止 |
| 5 commit 前檢查 | 見 5.6 | 全過，或命中 5.5 |
| 6 commit 與 push | `git add` 本包改動（含追蹤目錄回填）；commit 訊息 `<type>(<目錄 slug>): <ID 清單>`；`git push`；交付＝PR 時更新 PR body 的包清單 | push 成功；失敗 → 5.5 |
| 7 下一包 | 回 Step 4。`/next-package` 回報「沒有可動工任務」或達 N 包 → Step 8 | — |
| 8 收尾 | 呼叫 `/change-report`（範圍：本次 loop 的所有 commit）；交付＝PR → 一般模式 `/pr-delivery` 更新同一張；回報每包的 commit、每個 ID 的結論、終止類別 | 回報已交出 |

### 5.4 交付

- 使用者觸發 `/package-loop` 即視為已要求 commit 與 push（覆蓋 `/pr-delivery`「本機互動且使用者未要求 commit → 停止」那條）。
- 開不開 PR：雲端 → 開；本機 → 確認卡上問，預設開。
- 全程**同一分支、同一張 draft PR**。PR body 骨架：

```markdown
## 連續包計畫

- **目錄**：
- **選項**：最多 N 包／每包審查
- **狀態**：進行中（第 k 包）

## 已完成的包

- [x] 包 1：US-001、US-002（commit abc1234）

## 中止紀錄

- （無）
```

### 5.5 終止條件

| 類別 | 條件 | 動作 |
|---|---|---|
| 正常完成 | 沒有可動工任務；或已做滿 N 包 | Step 8 |
| 中止 | `/next-package` 命中其 4.2 任一列（驗收 FAIL、需 PO／PM 簽核、`/fix` 暫停、依賴全卡住、PARTIAL 且包內後續依賴它、使用者叫停） | 不 commit 本包；回報 |
| 中止 | 本包有任一 ID 結論為 PARTIAL（即使包內沒有後續依賴） | 不 commit；回報。理由：下一包可能依賴它，loop 無法判斷 |
| 中止 | 5.6 任一檢查失敗 | 不 commit；回報失敗輸出 |
| 中止 | push 被拒、與遠端分支衝突 | 不 force push；回報 |
| 沒有進展 | `/next-package` 切出的包與上一包的 ID 完全相同 | 回報並停止 |

中止時：本包改動**留在工作區，不 commit、不丟棄**，交由使用者決定。交付＝PR 時在 PR body「中止紀錄」寫一行。

### 5.6 commit 前檢查

依序，任一失敗即中止：

1. 本包涉及的測試檔全綠（指令照專案；Jest `npx jest --ci <檔案>`、Vitest `CI=true npx vitest run <檔案>`）。
2. 專案有 lint、typecheck 指令就跑。
3. `git diff HEAD --check` 沒有空白錯誤。
4. 改動檔案中沒有 `.env*`、金鑰檔、大型產物。
5. 每包審查開啟時：`/independent-review` 標的為本包未 commit 的改動；有任何 P0/P1 → 中止（v1 不自動修程式碼）。

### 5.7 續跑

| 狀態 | 從哪一步 |
|---|---|
| 對話中已確認、工作區乾淨、在 loop 分支上 | Step 4 |
| 對話中已確認、工作區有本包改動 | 先問使用者：繼續本包、commit 現狀、或丟棄；不自行決定 |
| 對話中沒有確認紀錄（新 session 或壓縮後找不到） | Step 1（會重新出示確認卡；已完成的包從 checklist 與 `git log` 看得出來，不會重做） |

### 5.8 自動權限邊界

- 可自動：在 loop 分支上 commit、push；建立與更新本次 loop 的 draft PR；呼叫 `/next-package` 及其下層技能。
- 一律停下：push 到主幹、force push、rebase、丟棄改動、改 base branch、跳過任何測試、把中止的包當成完成。

---

## 6. `/next-package` 的改動

### 6.1 編排註記

`/package-loop` 呼叫時附：

> 本回合由 `/package-loop` 編排：已確認，直接做；分支與 PR 由編排層處理；包尾不呼叫 `/change-report`、`/pr-delivery`，也不 commit、push。

### 6.2 對應分支

| 位置 | 改動 |
|---|---|
| Step 0 續跑表 | 新增一列（最優先）：「收到 `/package-loop` 編排註記 → Step 1；Step 2 只記錄沿用目前分支；Step 3 視為已確認；Step 4 略過」 |
| Step 6 包尾 | 新增：「由 `/package-loop` 編排 → 只回報每個 ID 的結論與是否中止」 |
| reference「二、分支」 | 註記：由 `/package-loop` 編排時，「同分支已有 PR 但主題對不上 → 另開」不適用；PR 歸編排層 |
| reference「三、scaffold」 | 註記：由 `/package-loop` 編排時不 scaffold；3.4 的逐圈 push 不適用 |
| description | 加 `Reachable by /package-loop` |

---

## 7. 驗收條件

### `/review-fix`

- [ ] AC-R1：新技能存在，沒有 `disable-model-invocation`，description 含觸發語與 Reachable by。
- [ ] AC-R2：3.4 三類分流各有判準與例子，且寫明「歸類不確定 → 需要決策」。
- [ ] AC-R3：流程最多兩輪修正；寫明「沒有進展」的判定與處理。
- [ ] AC-R4：Step 3 驗證者是全新 sub-agent，只拿 finding 清單與 diff；寫明驗證後檢查有沒有改檔。
- [ ] AC-R5：寫明沒有 sub-agent 的退路，且退路下 P0 不自動修。
- [ ] AC-R6：寫明審查報告不寫進專案，以及原因。
- [ ] AC-R7：標的含程式碼檔時停止並改建議 `/independent-review`。

### 產出者

- [ ] AC-P1：`/ticket-to-ai-spec` Step 10 呼叫 `/review-fix`，原有略過與降級條件、三項額外查證都保留。
- [ ] AC-P2：強相關／弱相關判準只在 `/ticket-to-ai-spec` 出現一次。
- [ ] AC-P3：`/user-stories` 只在使用者要求時呼叫 `/review-fix`；沒要求時回報寫明。

### `/package-loop`

- [ ] AC-L1：新技能存在，`disable-model-invocation: true`。
- [ ] AC-L2：等候確認時無 commit、無 PR、未呼叫 `/next-task`。
- [ ] AC-L3：每包一個 commit，commit 前跑完 5.6；任一失敗不 commit。
- [ ] AC-L4：5.5 四類終止條件都在，中止時改動留在工作區。
- [ ] AC-L5：全程一個分支、最多一張 PR；不 force push、不 rebase。
- [ ] AC-L6：續跑表涵蓋 5.7 三種狀態。

### `/next-package`

- [ ] AC-N1：收到編排註記時不出示確認卡、不 scaffold、包尾不呼叫 `/change-report`／`/pr-delivery`、不 commit、不 push。
- [ ] AC-N2：沒有編排註記時，行為與改動前完全相同。

### 全域

- [ ] AC-G1：所有跨技能相對連結可解析。
- [ ] AC-G2：README 的安裝指令能單獨裝起 `/package-loop` 所需的技能（`package-loop`、`next-package`、`next-task`、`resolve-tracking-dir`、`change-report`、`pr-delivery`、`independent-review` 與分派目標）；`/review-fix` 與 `independent-review` 同組。
- [ ] AC-G3：完成後跑一次獨立審查（含 `writing-great-skills` 觀點），沒有未處理的 P0/P1。

---

## 8. 風險與待決

| # | 項目 | 目前做法 | 待決 |
|---|---|---|---|
| R1 | 長 loop 撐爆對話 | 狀態從磁碟推；壓縮後由 5.7 接續 | 是否需要「每 N 包強制停下，請使用者開新 session」 |
| R2 | 每包 sub-agent 化可以省主線 context | 不做：sub-agent 不能問使用者，通常也不能再開 sub-agent，包內 `/independent-review` 會失效 | — |
| R3 | 本機預設開 PR 是否太積極 | 確認卡上問，預設開 | 預設改成「只 push 不開 PR」？ |
| R4 | PARTIAL 一律中止是否太保守 | 一律中止 | 能否在包間依賴可判定時放行 |
| R5 | 每包審查發現 P0/P1 只能中止 | v1 不自動修程式碼 | v2：交給 `/fix` 或 `/adjust` 修，再驗證 |
| R6 | `/review-fix` 自動修文件，可能把錯誤改得更隱晦 | 驗證者逐條判定，且限兩輪 | — |
| R7 | `/user-stories` 是否應預設審查 | 預設不跑 | 依實際使用頻率再決定 |
