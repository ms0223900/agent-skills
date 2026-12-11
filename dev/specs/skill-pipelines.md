# Spec：技能串接工作流（`/review-fix`、`/package-loop`）

> 狀態：第二版草稿（已處理第一輪獨立審查）。本檔只描述要做什麼與驗收條件，不是技能本體。
> 範圍：本 repo 的 `.claude/skills/`、`README.md`。不含任何專案程式碼。

---

## 0. 背景

常用的連續工作目前要手動一步一步接：

1. 寫規格（`/ticket-to-ai-spec`）或拆 US（`/user-stories`）→ 獨立審查 → 修 P0/P1。
2. `/next-package` 做完一包 → commit、push → 再叫一次 `/next-package` → 直到全部做完。

repo 內已有兩個串接前例，本 spec 沿用：

| 前例 | 模式 |
|---|---|
| `/next-package` → `/next-task` → `/feature` 等 | 編排層只決定下一跳；責任分工見 `next-package/reference.md`「4.1 誰擁有什麼」 |
| `/ticket-to-ai-spec` Step 10 → `/independent-review` | 產出者存檔後自動呼叫審查；Step 11 依報告分流落地 |

### 0.1 已定案的決策

| # | 決策 |
|---|---|
| D1 | `/package-loop` 的 PR 在**第一包 commit 並 push 之後**才開，不用空 commit |
| D2 | 擋住下層自行交付：`/pr-delivery` 加「受 `/package-loop` 編排 → 不執行」；`/next-task` 分派時把編排註記往下傳（放寬原本「不改 `/next-task`」） |
| D3 | `/review-fix` 獨立成技能，之後其他規劃文件也能用 |
| D4 | 工作區不乾淨 → 一律先詢問，不自動 commit、不自動丟棄 |

### 0.2 Impacted Areas

| 檔案 | 變動 |
|---|---|
| `.claude/skills/review-fix/SKILL.md` | 新增 |
| `.claude/skills/package-loop/SKILL.md`、`reference.md` | 新增 |
| `.claude/skills/ticket-to-ai-spec/SKILL.md` | 總覽、Step 10、Step 11、Output Format、File Output、Checklist |
| `.claude/skills/user-stories/SKILL.md` | 新增選用 Step 5 |
| `.claude/skills/next-package/SKILL.md` | Step 0 一列指標、Step 6 完成條件、「何時改用」表、description |
| `.claude/skills/next-package/reference.md` | 新增「六、受 `/package-loop` 編排」一節（集中所有差異）；1.6 表加註 |
| `.claude/skills/next-task/SKILL.md`、`close-loop.md` | Step 1 用註記中的目錄；Step 3 分派時附註記；C3、C5 受編排分支 |
| `.claude/skills/pr-delivery/SKILL.md` | 觸發表、Step 2 例外、`/package-loop` 呼叫模式、「與其他 skill 的關係」 |
| `.claude/skills/independent-review/SKILL.md` | description 的 Reachable by；「與其他 skill 的關係」提到 `/review-fix` |
| `.claude/skills/new-branch-cloud-agent/SKILL.md`、`resolve-tracking-dir/SKILL.md`、`change-report/SKILL.md` | description 的 Reachable by 加 `/package-loop`；`change-report` 使用時機一句 |
| `README.md` | 安裝群組、技能表（含 user-invoked 標示）、建議鏈結 |

`wrap-up` 不動：兩個新技能是開工與實作流程，不是收尾。
`/feature`、`/fix`、`/adjust`、`/refactor` 不動：它們的交付呼叫會被 `/pr-delivery` 的新規則擋下（D2）。

---

## 1. 目標與非目標

### 目標

- G1：寫完規格或 US 後，一次觸發就能跑完「審查 → 修文件本身的 P0/P1 → 驗證」。
- G2：一次確認後，連續做完一個追蹤目錄內所有可動工的任務，每包一個 commit 並 push。
- G3：`/package-loop` 在對話壓縮或換 session 後，從磁碟與 git 狀態接續。`/review-fix` 是短流程，中斷後從頭重跑；需要保留的結論由呼叫端寫進檔案。

### 非目標

- N1：不做通用 pipeline 引擎。出現第三條流程時，再把共通規則抽到 `dev/shared/`。
- N2：v1 的 `/review-fix` 只修**文件**。程式碼的 P0/P1 不自動修。
- N3：不做「一包一張 PR」或疊加 PR。
- N4：不改 `/independent-review` 的流程本體；不改 `/feature`、`/fix`、`/adjust`、`/refactor`。
- N5：不支援同一追蹤目錄同時跑兩個 `/package-loop`。

---

## 2. 編排註記（唯一需要跨技能傳遞的約定）

`/package-loop` 每次呼叫 `/next-package` 時附上：

```text
【編排註記】本回合受 /package-loop 編排。
追蹤目錄：<絕對路徑>
交付：由編排層處理
```

規則：

- 只有**本次呼叫附帶**的註記才算數。同一對話中先前出現過的註記不算，避免 loop 停下後使用者手動跑 `/next-package` 時被舊註記影響。
- `/next-package` 呼叫 `/next-task`、`/next-task` 分派下層技能時，把註記原文往下附。
- 各技能依註記走的分支，寫在**該技能自己**的檔案裡（單一來源）。註記本身只陳述事實，不列禁止事項。

其他設計準則（狀態從磁碟推、前置只確認一次、終止條件要列全）寫在本 spec，不抄進技能本體；各技能只寫自己的具體規則。

---

## 3. `/review-fix`

### 3.1 定位

- **model-invoked**。description 草案：
  `審查並修正文件：獨立審查後自動修正文件本身的 P0/P1，再驗證一次。使用時機：寫完 spec／US／plan 後要「審查並修正」；只要報告、不改檔 → /independent-review。Reachable by /ticket-to-ai-spec、/user-stories。`
- 標的：一個或一組**文件檔**（`.md` 等非程式碼）。標的含程式碼檔 → 停止，建議 `/independent-review`。

### 3.2 輸入

| 項目 | 來源 |
|---|---|
| 標的檔案路徑 | 呼叫端提供；使用者直接觸發時取本回合剛存檔的文件，判斷不出就問一句 |
| 額外素材 | 呼叫端提供，原樣轉給 `/independent-review`（例如原始 Ticket、額外查證項、「無程式碼環境，只做規格自洽」的降級說明） |
| 落地規則 | 呼叫端有自己的落地規則 → 「既有程式碼問題」與「需要決策」交回呼叫端落地 |

### 3.3 分流

每條 P0/P1 在 Step 2 歸入一類，**歸類之後不再變動**。只有「文件本身錯」會進入修正與驗證。

| 類別 | 判準 | 處理 |
|---|---|---|
| 文件本身錯 | 只改標的文件就能解，且不需要選擇產品行為。例：自相矛盾、依賴寫錯、引用路徑錯、步驟順序錯 | 自動修 |
| 既有程式碼問題 | 問題在現有 codebase，不在文件。例：spec 假設的 API 不存在、既有 bug 會擋驗收 | 交回呼叫端；沒有呼叫端 → 列入回報 |
| 需要決策 | 修法有兩種以上都合理，或會改變範圍、行為、MVP 切分、AC 的期望值 | 不修；交回呼叫端或列入回報 |

- **歸類不確定 → 需要決策**。
- **AC 的界線**：AC 寫得無法檢查時，只有在「期望值已經明確寫在同一份文件或呼叫端素材裡」時，才算文件本身錯（把它改寫成可檢查）。要自己決定期望值 → 需要決策。

### 3.4 流程

| Step | 動作 | 完成條件 |
|---|---|---|
| 0 快照 | 把每個標的檔複製一份到**專案外**的暫存位置（例如系統暫存目錄），記下路徑 | 每個標的檔都有快照 |
| 1 審查 | 呼叫 `/independent-review`，標的與額外素材照 3.2。不能開 sub-agent → 3.6 | 拿到報告，或已走 3.6 |
| 2 分流 | 每條 P0/P1 照 3.3 歸類，附一句理由 | 每條都恰好一類 |
| 3 修正 | 主線修「文件本身錯」，每處修正對應一條 finding。修完再存一份「修後快照」 | 該類每條都已修 |
| 4 驗證 | 開**一個**全新 sub-agent，唯讀。給它：標的路徑、「文件本身錯」清單、`diff -u <快照> <標的>`。要它逐條判「已修／未修」，並找出這份 diff 新引入的 P0/P1 | 每條都有判定；sub-agent 結束後標的與修後快照一致（沒被改） |
| 5 第二輪 | Step 4 有「未修」或新引入的 P0/P1 → 新問題先照 3.3 歸類，「文件本身錯」回 Step 3 修一次，再做一次 Step 4。第二輪不再有第三輪 | 最多兩輪修正 |
| 6 收尾 | 第二輪後仍未判「已修」的項目，一律改列「需要決策」並附驗證者說明；交出 3.7 回報 | 回報已交出 |

### 3.5 自動權限邊界

- 可自動：建立專案外的快照；呼叫 `/independent-review`；開一個驗證 sub-agent；修改標的文件中「文件本身錯」的段落。
- 其他都停下：改標的以外的檔案、改程式碼、新增或刪除需求、決定 AC 期望值、改 MVP 範圍、commit、push。

### 3.6 不能開 sub-agent 時

判定方式與 `/independent-review` Step 2 相同：無法照它的方式開 sub-agent，就是不能開。

- 主線做一次自我審查，報告開頭標註「非獨立審查（同脈絡）」。
- 這時 P0 不自動修，一律列入「需要決策」並標「未經獨立審查，確認後再修」。P1 照 3.3 處理。
- Step 4 改為主線逐條重讀，標註「非獨立驗證」。

### 3.7 回報

固定五個清單，空的寫「無」：

1. 已修（驗證通過）：每條附 finding 與修改位置
2. 交回呼叫端：既有程式碼問題、需要決策（有呼叫端時）
3. 既有程式碼問題（沒有呼叫端時）
4. 需要決策（沒有呼叫端時）
5. P2（只列不修）

另附：是否用了 3.6 退路、呼叫端傳入的降級說明、是否用滿兩輪。

### 3.8 狀態

審查報告與快照**不寫進專案**：寫在追蹤目錄會被 `/next-task` 當任務掃到，寫在 `docs/specs/` 會被 `docs/specs/{KEY}-*.md` 規則抓到。

### 3.9 完成條件

Step 2 的每條 P0/P1 都出現在 3.7 的清單 1～4 其中一個，且回報已交出。

---

## 4. 產出者的改動

### 4.1 `/ticket-to-ai-spec`

- **Step 10**：改為呼叫 `/review-fix`。標的是主 spec；額外素材照現有 Step 10（原始 Ticket、第 0 節 Impacted Areas、技術邊界、三項額外查證）。
  - 「重跑且無實質變更 → 不重跑」照舊，直接略過 `/review-fix`。
  - 「無程式碼環境」改成作為降級說明傳給 `/review-fix`。
- **Step 11**：只負責落地 `/review-fix` 交回的項目：
  - 既有程式碼問題：強相關 → 第 7 節；弱相關 → `-issues.md`（判準維持在本技能，唯一來源）。
  - 需要決策 → 第 7 節，標「待決策」（取代原本的「無法判斷 → 第 7 節」）。
- **行為變更要明寫**：`/ticket-to-ai-spec` 現在會讓 `/review-fix` 自動修改主 spec 的「文件本身錯」段落，完成回報要列出改了哪些。
- 同步更新：總覽一行、Output Format、File Output「獨立審查後更新」、Checklist 的 Step 10/11 兩項。

### 4.2 `/user-stories`

- 新增 Step 5（選用）：使用者這次請求有要求審查（例如「拆完順便審查」「審查並修正」）→ 呼叫 `/review-fix`，標的是 Step 4 存好的任務檔。沒要求 → 略過。
- `/user-stories` 沒有落地規則，「需要決策」只出現在回報；回報提示可把它們改寫進對應 US 再開工。

---

## 5. `/package-loop`

### 5.1 定位

- **user-invoked**（`disable-model-invocation: true`）：會連續 commit 與 push，只能由使用者明確觸發。
- description（給人看）：`連續跑 /next-package 直到追蹤目錄做完，每包一個 commit 並 push。`
- 責任分工：

| 層 | 責任 |
|---|---|
| `/package-loop` | 前置檢查、分支、要不要做下一包、commit 前檢查、commit 與 push、開與更新 PR、整體中止、最終交付 |
| `/next-package` | 一包：切包、loop `/next-task`、包內中止判定（其 4.2） |
| `/next-task` | 一件：選定 → 分派 → close-loop |

- 檔案分工：SKILL.md 放流程與終止條件；reference.md 放續跑表、commit 前檢查細節、commit 訊息規則、PR body 骨架。

### 5.2 選項

| 選項 | 預設 | 說明 |
|---|---|---|
| 追蹤目錄 | 由 `/resolve-tracking-dir` 決定 | 使用者給路徑就直接用 |
| 最多 N 包 | 不限 | 做完 N 包就停 |
| 開 PR | 雲端：開；本機：不開 | 本機在確認卡上可改成開 |
| 每包審查 | 關 | 開啟時 commit 前對本包改動跑 `/independent-review`（5.6 第 5 條） |

### 5.3 流程

| Step | 動作 | 完成條件 |
|---|---|---|
| 0 續跑 | 依 reference 的續跑表（5.7）決定從哪一步開始 | 恰好命中一列 |
| 1 前置檢查 | ① `/resolve-tracking-dir`，記下絕對路徑。② 工作區不乾淨 → 5.8 詢問。③ 追蹤目錄已有 PARTIAL／FAIL 結論的任務（README `[⚠️]`，或任務檔「驗收說明」寫 PARTIAL／FAIL）→ 列出並詢問是否繼續（因為依賴它的任務會被當成可動工）。④ 判定環境與分支計畫（沿用 `next-package/reference.md`「二、分支」的環境判定與分支動作表）。⑤ 跑一次 lint、typecheck，把既有錯誤記為基準 | 五項都有結果，或已停下詢問 |
| 2 確認卡 | 出示：追蹤目錄、未完成任務清單、環境、分支計畫、5.2 選項值、終止條件摘要、「每包的內容由 `/next-package` 依序切出，執行前不再個別確認」 | 等候確認時：無 commit、無 PR、未呼叫 `/next-package`。確認用語同 `/next-package` Step 3；略過用語同 `/next-package` Step 0 |
| 3 分支 | 雲端在主幹 → `/new-branch-cloud-agent`。本機在主幹 → 停下，請使用者手動 `/new-branch-feature` 後再跑 `/package-loop`（終止類別：等待使用者）。已在對應分支 → 沿用 | 在非主幹工作分支，或已停下 |
| 4 一包 | 呼叫 `/next-package`，附第 2 節的編排註記 | `/next-package` 回傳 6.2 定義的一種結果 |
| 5 commit 前檢查 | 依 5.6 | 全過，或命中中止 |
| 6 commit、push、PR | commit（訊息照 5.6 末段）→ `git push -u origin HEAD` → 開 PR 選項為「開」時：本分支沒有 PR → 呼叫 `/pr-delivery`「loop 開 PR」模式；已有 → 「loop 進度」模式更新 body | push 成功；開 PR 時有 URL |
| 7 下一包 | 回 Step 4。達 N 包 → Step 8 | — |
| 8 收尾 | `/change-report`（範圍：本次 loop 的所有 commit）；有 PR → `/pr-delivery`「loop 收尾」模式；回報每包的 commit 與每個 ID 的結論、終止類別；建議需要時再跑 `/refactor-scan` | 回報已交出 |

### 5.4 終止條件

| 類別 | 條件 | 動作 |
|---|---|---|
| 正常完成 | `/next-package` 回「目錄已收尾」 | Step 8 |
| 達到上限 | 已做滿 N 包 | Step 8 |
| 中止 | `/next-package` 回「包內中止」（其 4.2 任一列）、「無可動工但有卡住項」或「需簽核」 | 不 commit 本包；回報；有 PR 時用「loop 進度」寫入中止紀錄 |
| 中止 | 本包有任一 ID 結論為 PARTIAL 或 FAIL | 同上。理由：下一包可能依賴它，loop 無法判斷 |
| 中止 | 5.6 任一檢查失敗；push 被拒；與遠端衝突 | 同上；不 force push |
| 等待使用者 | 下層技能停下來問使用者（例如 `/feature` 進 Plan 或 grilling、`resolve-tracking-dir` 多候選）；本機在主幹 | 回報在等什麼；使用者處理後重跑 `/package-loop` |
| 沒有進展 | `/next-package` 本包鎖定的 ID 和已 commit 的包有重疊 | 回報；不 commit |

中止與等待使用者時，本包改動**留在工作區**，下一次執行由 5.8 詢問處理。

### 5.5 交付

- 使用者觸發 `/package-loop` 並確認，即授權在 loop 分支上 commit 與 push。這條例外寫在 `/pr-delivery` 本體（6.3），不靠本技能宣稱。
- 全程同一分支、最多一張 draft PR。PR 在第一包 push 之後才開（D1）。
- PR body 骨架（唯一來源：`package-loop/reference.md`）：

```markdown
## 連續包計畫

- **目錄**：
- **選項**：最多 N 包／每包審查
- **狀態**：進行中（已完成 k 包）

## 已完成的包

- [x] 包 1：US-001、US-002（commit abc1234）

## 中止紀錄

- 無
```

### 5.6 commit 前檢查（寫在 reference）

先 `git add -A -- <本包改動與追蹤目錄回填>`，以下都對暫存區檢查。任一失敗 → 中止。

0. **回填完整**：本包每個鎖定 ID 的任務檔都有「驗收說明」；有 Checklist 的目錄已回填。
1. **測試**：本包新增或修改的測試檔，加上各任務 close-loop C1 跑過的測試檔，全部重跑；指令照 close-loop C1（單一來源）。
   - 結論為 PREPARED 的任務，它的測試檔要**仍然是紅的**，且失敗原因和「驗收說明」記錄的一致（功能未實作）。這些檔不計入「全綠」。
2. **lint、typecheck**：和 Step 1 的基準比，沒有新增錯誤。
3. `git diff --cached --check` 無錯誤。
4. 暫存區沒有 `.env*`、金鑰檔、建置產物、大於 1 MB 的檔案。
5. 每包審查開啟時：`/independent-review` 標的為暫存區改動；有任何 P0/P1 → 中止（v1 不自動修程式碼）。

commit 訊息：`<type>(<目錄 slug>): <本包目的一句話>`，body 逐行列出 ID 與結論。type 依本包分派過的技能決定，由上而下命中即用：`/feature` 或 `/adjust` → `feat`；`/fix` → `fix`；`/refactor` → `refactor`；只有測試技能 → `test`；只有文件型任務 → `docs`。

### 5.7 續跑表（寫在 reference）

| 狀態（從上往下，命中即停） | 從哪一步 |
|---|---|
| 工作區不乾淨 | Step 1（會走 5.8 詢問） |
| 對話中沒有本次 loop 的確認紀錄（新 session，或壓縮後找不到） | Step 1，重新出示確認卡。已完成的包從 checklist 與 `git log` 看得出來 |
| 已確認，仍在主幹 | Step 3 |
| 已確認，在 loop 分支，開 PR 選項為「開」，`git log` 有本次 loop 的 commit 但本分支沒有 PR | Step 6 只執行「開 PR」 |
| 已確認，在 loop 分支，工作區乾淨 | Step 4 |

### 5.8 工作區不乾淨時（D4）

出示改動清單，讓使用者選，不自行決定：

| 改動內容 | 選項 |
|---|---|
| 只有追蹤目錄或 spec 文件（例如剛拆完 US 還沒 commit） | 先把這些文件 commit 成一個 `docs` commit 再開始／停止 |
| 含其他改動（例如上次中止的包） | 繼續完成這一包（呼叫 `/next-package` 接續）／把現狀 commit 掉再開始／停止 |

使用者明確說要丟棄時才丟棄。

### 5.9 自動權限邊界

- 可自動：`/resolve-tracking-dir`；`/new-branch-cloud-agent`；跑測試、lint、typecheck；`/next-package` 及其下層技能；`/independent-review`（每包審查）；在 loop 分支上 `git add`、commit、push；`/pr-delivery` 的三個 loop 模式；`/change-report`。
- 其他都停下：push 到主幹、force push、rebase、丟棄改動、改 base branch、跳過或停用測試、把中止的包當成完成、在 5.8 自行選選項。

---

## 6. 被呼叫端的改動

### 6.1 `/next-task`

| 位置 | 改動 |
|---|---|
| Step 1 | 本次呼叫附帶編排註記 → 直接用註記中的追蹤目錄 |
| Step 3 | 本次呼叫附帶編排註記 → 分派時把註記原文一起附上 |
| close-loop C3 | 受 `/package-loop` 編排 → 略過 `/refactor-scan`（由 `/package-loop` 收尾時建議） |
| close-loop C5 | 交付交給編排層的那句，涵蓋 `/next-package` 與 `/package-loop` |

### 6.2 `/next-package`

所有差異集中在 reference 新增的「六、受 `/package-loop` 編排」。SKILL.md 只改：

- Step 0 續跑表最上方加一列：「本次呼叫附帶 `/package-loop` 編排註記 → 載入 reference『六』，照該節走」。
- Step 6 完成條件加：「受編排時見 reference『六』」。
- 「何時改用」表加：「要連續做完整個目錄 → `/package-loop`（手動）」。
- description 加 `Reachable by /package-loop`。

reference「六」的內容：

| 項目 | 受編排時 |
|---|---|
| 追蹤目錄 | 用註記中的路徑，不重新解析 |
| Step 2、3、4 | 交付＝「由編排層處理」；不判定環境與分支、不出示卡片、不 scaffold、不開分支 |
| 1.6「種子後沒有同包訊號」 | 種子單獨成包，照常執行（不建議 `/next-task` 並停止） |
| Step 5 | 照常 loop；不 push、不更新 PR |
| 4.2 中止 | 照常判定；不更新 PR |
| Step 6 | 只回傳結果，不呼叫 `/change-report`、`/pr-delivery` |

回傳結果（恰好一種）：

1. 本包完成：鎖定 ID 清單，每個 ID 的結論
2. 包內中止：命中 4.2 哪一列，每個已處理 ID 的結論
3. 目錄已收尾：`resolve-tracking-dir` 判定全部完成
4. 無可動工但有卡住項：卡住清單
5. 需簽核：待確認項

### 6.3 `/pr-delivery`

- 觸發表加兩列：
  - 「受 `/package-loop` 編排，呼叫者不是 `/package-loop` 本身（例如 `/feature` 收尾）→ ❌ 不執行」
  - 「`/package-loop` 呼叫 → ✅ 依其指定模式」
- 這兩列放在雲端「✅ 自動執行」之前，並寫明**優先於**雲端與「使用者要求交付」兩列。
- Step 2 例外加：`/package-loop` 呼叫時視為已要求 commit 與 push。
- 新增 `/package-loop` 呼叫的三種模式，body 骨架以 `package-loop/reference.md` 為準：

| 模式 | 動作 |
|---|---|
| loop 開 PR | 跳過 `/change-report`；用骨架建 draft PR |
| loop 進度 | 只更新 body 的「狀態」「已完成的包」「中止紀錄」 |
| loop 收尾 | 一般模式，但保留「已完成的包」「中止紀錄」兩段 |

### 6.4 其他

- `/independent-review`：description 的 Reachable by 加 `/review-fix`、`/package-loop`；「與其他 skill 的關係」加一句「標的是文件且想自動修 → `/review-fix`」。
- `/new-branch-cloud-agent`、`/resolve-tracking-dir`、`/change-report`：description 的 Reachable by 加 `/package-loop`；`change-report` 使用時機加 `/package-loop` 收尾。

---

## 7. 驗收條件

### `/review-fix`

- [ ] AC-R1：沒有 `disable-model-invocation`；description 以「審查並修正」開頭，含「只要報告 → /independent-review」與 Reachable by。
- [ ] AC-R2：分流三類各有判準與例子；寫明「歸類不確定 → 需要決策」「歸類後不再變動」與 AC 期望值的界線。
- [ ] AC-R3：只有「文件本身錯」進入修正與驗證；最多兩輪；第二輪後未修好的一律改列需要決策。
- [ ] AC-R4：快照放在專案外；驗證 sub-agent 拿的是快照 diff；驗證後比對修後快照確認沒被改。
- [ ] AC-R5：不能開 sub-agent 的判定與 `/independent-review` 一致，且退路下 P0 一律列入需要決策。
- [ ] AC-R6：回報有五個固定清單；完成條件要求每條 P0/P1 都在清單 1～4 之一。
- [ ] AC-R7：權限邊界列出可自動與停下兩邊；標的含程式碼檔時停止。

### 產出者

- [ ] AC-P1：`/ticket-to-ai-spec` Step 10 呼叫 `/review-fix`，保留「無實質變更不重跑」，「無程式碼環境」作為降級說明傳入。
- [ ] AC-P2：強相關／弱相關判準只出現在 `/ticket-to-ai-spec`，`/review-fix` 不含這兩個詞。
- [ ] AC-P3：「需要決策」寫進第 7 節並標「待決策」；完成回報列出被自動修改的段落。
- [ ] AC-P4：總覽、Output Format、File Output、Checklist 與新 Step 10/11 一致。
- [ ] AC-P5：`/user-stories` 只在使用者要求時呼叫 `/review-fix`。

### `/package-loop`

- [ ] AC-L1：`disable-model-invocation: true`；有 SKILL.md 與 reference.md。
- [ ] AC-L2：等候確認時無 commit、無 PR、未呼叫 `/next-package`。
- [ ] AC-L3：每包恰好一個 commit；commit 前跑完 5.6 第 0～4 條（每包審查開啟時含第 5 條）；任一失敗不 commit。
- [ ] AC-L4：終止表有正常完成、達到上限、中止、等待使用者、沒有進展五類；中止與等待時改動留在工作區。
- [ ] AC-L5：PR 在第一包 push 之後才開；全程一個分支、最多一張 PR；開 PR 前先查本分支有沒有 PR。
- [ ] AC-L6：續跑表涵蓋 5.7 五種狀態，從上往下命中。
- [ ] AC-L7：工作區不乾淨一律詢問，選項照 5.8；追蹤目錄有 PARTIAL／FAIL 時先詢問。
- [ ] AC-L8：PREPARED 的測試檔不計入全綠，但要確認仍因功能未實作而紅。
- [ ] AC-L9：lint、typecheck 與開跑時的基準比較。
- [ ] AC-L10：權限邊界照 5.9，列出可自動與停下兩邊。

### 被呼叫端

- [ ] AC-N1：`/next-package` 的受編排差異只在 reference「六」，SKILL.md 只有 6.2 列的四處改動。
- [ ] AC-N2：`/next-package`、`/next-task`、`/pr-delivery` 新增的每段文字都以「本次呼叫附帶編排註記」或「受 `/package-loop` 編排」為條件；沒有註記時的規則文字未被改寫。
- [ ] AC-N3：`/next-package` 受編排時，1.6 無同包訊號 → 單件成包；回傳 6.2 的五種結果之一。
- [ ] AC-N4：`/pr-delivery` 的「受編排 → 不執行」列寫明優先於雲端自動執行與使用者要求交付。
- [ ] AC-N5：`/next-task` 分派時附上註記；受 `/package-loop` 編排時略過 `/refactor-scan`。

### 全域

- [ ] AC-G1：所有跨技能相對連結可解析。
- [ ] AC-G2：README 新增 `/package-loop` 安裝群組＝現有 next-package 群組加 `package-loop`、`independent-review`；`/review-fix` 群組＝`review-fix`、`independent-review`、`ticket-to-ai-spec`、`user-stories`。
- [ ] AC-G3：README 技能表標示 `package-loop` 為手動；建議鏈結加兩條新流程。
- [ ] AC-G4：完成後跑一次獨立審查（含 `writing-great-skills` 觀點），沒有未處理的 P0/P1。

---

## 8. 風險與待決

| # | 項目 | 目前做法 |
|---|---|---|
| R1 | 長 loop 撐爆對話 | 狀態從磁碟與 git 推；壓縮或換 session 後走續跑表 |
| R2 | 每包交給 sub-agent 可省主線 context | 不做：sub-agent 不能問使用者，也通常不能再開 sub-agent，包內審查會失效 |
| R3 | PREPARED 的預期紅燈會被 push，CI 可能紅 | 沿用 `/next-package` 現況；PR 進度寫明「預期紅燈」 |
| R4 | PARTIAL 一律中止可能太保守 | v1 一律中止；v2 再看能否判斷包間依賴 |
| R5 | 每包審查發現 P0/P1 只能中止 | v2：交給 `/fix` 或 `/adjust` 修，再驗證 |
| R6 | `/review-fix` 可能把錯誤改得更隱晦 | 驗證者看 diff 找新引入問題；限兩輪；未修好改列需要決策 |
| R7 | 同一目錄同時跑兩個 loop | 不支援（N5），確認卡上寫明 |
| R8 | 「loop /next-package」這類說法可能觸發內建的 `/loop` 而繞過本技能的保護 | README 與 `/next-package`「何時改用」表指向 `/package-loop` |
| R9 | 下層 `/feature` 每件仍會跑一次 `/change-report` | 只是報告，不影響正確性；接受 |
