# Spec：技能串接工作流（`/review-fix`、`/package-loop`）

> 狀態：第三版草稿（已處理第二輪審查）。本檔只描述要做什麼與驗收條件，不是技能本體。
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
| D1 | `/package-loop` 的 PR 在**第一包 commit 並 push 之後**才開，不用空 commit。雲端一律開；本機預設不開，確認卡上可改 |
| D2 | 擋住下層自行交付：`/feature`、`/fix`、`/adjust`、`/refactor` 的交付段與 `/pr-delivery` 都改，判定依據是 git 可觀察的「loop 標記」（第 2 節），不是對話中的註記 |
| D3 | `/review-fix` 獨立成技能，之後其他規劃文件也能用 |
| D4 | 工作區不乾淨 → 一律先詢問，不自動 commit、不自動丟棄 |
| D5 | 跨 session 續跑：靠包 commit 的 trailer 找回 loop 分支與已完成的包；雲端中止時詢問是否先 push 一個 `wip` commit |
| D6 | 環境判定補上 Claude Code 雲端訊號；系統提示指定了開發分支時沿用該分支 |

### 0.2 Impacted Areas

| 檔案 | 變動 |
|---|---|
| `.claude/skills/review-fix/SKILL.md` | 新增 |
| `.claude/skills/package-loop/SKILL.md`、`reference.md` | 新增 |
| `.claude/skills/ticket-to-ai-spec/SKILL.md` | 總覽、Step 10、Step 11、Output Format、File Output、Checklist |
| `.claude/skills/ticket-to-ai-spec/reference-output.md` | 第 7 節的新增條件 |
| `.claude/skills/user-stories/SKILL.md` | 新增選用 Step 5 |
| `.claude/skills/next-package/SKILL.md` | Step 0 一列指標、Step 6 完成條件、「何時改用」表、description |
| `.claude/skills/next-package/reference.md` | 新增「六、受 `/package-loop` 編排」；「二、分支」的環境判定與分支動作補 D6 |
| `.claude/skills/next-task/SKILL.md`、`close-loop.md` | Step 1 用註記中的目錄；C3、C5 加 loop 標記分支 |
| `.claude/skills/feature/SKILL.md`、`fix/SKILL.md`、`adjust/SKILL.md`、`refactor/SKILL.md` | 交付段與「完成後可呼叫 `/refactor-scan`」各加一句 loop 標記條件 |
| `.claude/skills/pr-delivery/SKILL.md` | 環境判定補 D6；觸發表加一列指標；新增「受 `/package-loop` 編排」一節；「何時不用」、Checklist、「與其他 skill 的關係」各一處 |
| `.claude/skills/independent-review/SKILL.md` | description 的 Reachable by；正文兩處「`/ticket-to-ai-spec` 自動呼叫」改為經 `/review-fix`；「與其他 skill 的關係」 |
| `.claude/skills/new-branch-cloud-agent/SKILL.md`、`resolve-tracking-dir/SKILL.md`、`change-report/SKILL.md` | description 的 Reachable by 加 `/package-loop`；`new-branch-cloud-agent`、`change-report` 的使用時機各一句 |
| `README.md` | 安裝群組、技能表（含 user-invoked 標示）、建議鏈結 |

`wrap-up` 不動：兩個新技能是開工與實作流程，不是收尾。

---

## 1. 目標與非目標

### 目標

- G1：寫完規格或 US 後，一次觸發就能跑完「審查 → 修文件本身的 P0/P1 → 驗證」。
- G2：一次確認後，連續做完一個追蹤目錄內所有可動工的任務，每包一個 commit 並 push。
- G3：`/package-loop` 在對話壓縮或換 session 後，從 git 狀態（loop 標記、包 commit 的 trailer、工作區）接續。`/review-fix` 是短流程，中斷後從頭重跑；需要保留的結論由呼叫端寫進檔案。

### 非目標

- N1：不做通用 pipeline 引擎。出現第三條流程時，再把共通規則抽到 `dev/shared/`。
- N2：v1 的 `/review-fix` 只修**文件**。程式碼的 P0/P1 不自動修。
- N3：不做「一包一張 PR」或疊加 PR。
- N4：不改 `/independent-review` 的流程本體。
- N5：不支援同一追蹤目錄同時跑兩個 `/package-loop`。

---

## 2. 編排狀態

`/package-loop` 用三種 git 可觀察的狀態溝通，不靠對話記憶、不新增 repo 內的檔案。

### 2.1 loop 標記（判定「是否在 loop 中」的唯一依據）

```bash
git config branch.<分支名>.package-loop "<追蹤目錄相對路徑>"   # 設定
git config --get branch.<目前分支>.package-loop                 # 判定：有值＝在 loop 中
git config --unset branch.<分支名>.package-loop                 # 清除
```

- 存在本機 `.git/config`，不會被 commit。
- `/package-loop` 在 Step 3 分支就緒後設定；只在 Step 8 收尾完成時清除。中止與暫停都**保留**，讓下層在使用者回覆後繼續做時仍被擋住交付。
- 雲端新容器沒有這個標記；續跑時由 `/package-loop` 確認後重新設定。

### 2.2 編排註記（只用來傳遞追蹤目錄）

`/package-loop` 呼叫 `/next-package` 時附上：

```text
【編排註記】本回合受 /package-loop 編排。
追蹤目錄：<相對路徑>
```

- `/next-package` 只有在**呼叫者是 `/package-loop`** 時才算受編排；使用者直接打 `/next-package` 一律不算。
- 受編排的 `/next-package` 呼叫 `/next-task` 時，把註記原文往下附，`/next-task` 只用它取追蹤目錄。

### 2.3 包 commit 的 trailer（跨 session 的已完成紀錄）

每個包 commit 的訊息結尾固定帶：

```text
Package-Loop: <追蹤目錄相對路徑>
Package-IDs: US-001, US-002
```

`wip` commit（D5）另加 `Package-Loop-WIP: true`。用途：找回 loop 分支、列出已完成的包、偵測沒有進展、界定收尾時 `/change-report` 的範圍。

---

## 3. `/review-fix`

### 3.1 定位

- **model-invoked**。description 草案：
  `審查並修正文件（spec／US／plan）：獨立審查後自動修文件本身的 P0/P1。只要報告、不改檔 → /independent-review。Reachable by /ticket-to-ai-spec、/user-stories。`
- 標的：一個或一組**文件檔**。標的含程式碼檔 → 停止，建議 `/independent-review`。

### 3.2 輸入

| 項目 | 來源 |
|---|---|
| 標的檔案路徑 | 呼叫端提供；使用者直接觸發時取本回合剛存檔的文件，判斷不出就問一句 |
| 額外素材 | 呼叫端提供，原樣轉給 `/independent-review`（例如原始 Ticket、額外查證項、「無程式碼環境，只做規格自洽」的降級說明） |
| 落地規則 | 呼叫端有自己的落地規則 → 「既有程式碼問題」與「需要決策」交回呼叫端 |

### 3.3 分流

| 類別 | 判準 | 處理 |
|---|---|---|
| 文件本身錯 | 只改標的文件就能解、不需要選擇產品行為，**且正確寫法能從同一份文件或呼叫端素材確定**。例：同一事實前後寫法不一（路徑、數值、名稱筆誤）、依賴或引用寫錯、步驟編號錯 | 自動修 |
| 既有程式碼問題 | 問題在現有 codebase。例：spec 假設的 API 不存在、既有 bug 會擋驗收、盤點時發現的其他程式碼問題 | 交回呼叫端（**含 P2**）；沒有呼叫端 → 列入回報 |
| 需要決策 | 修法有兩種以上都合理；會改變範圍、行為、MVP 切分或 AC 期望值；或矛盾源自需求本身（Ticket 自己前後不一） | 不修；交回呼叫端或列入回報 |

- **歸類不確定 → 需要決策**。
- 歸類後只有一種移動：「文件本身錯」兩輪都沒修好 → 改列需要決策（Step 6）。
- 「文件本身錯」中的 P2 也可以順手修，但不進驗證，只列在回報。

### 3.4 流程

| Step | 動作 | 完成條件 |
|---|---|---|
| 0 快照 | 每個標的檔複製一份到**專案外**的暫存位置；同時記下 `git status --porcelain` 的輸出 | 每個標的檔都有快照 |
| 1 審查 | 能開 sub-agent → 呼叫 `/independent-review`，標的與額外素材照 3.2；它結尾的「後續建議」由本技能取代。不能開 → 3.6 | 拿到報告，或已走 3.6 |
| 2 分流 | 每條 P0/P1 照 3.3 歸類，附一句理由 | 每條都恰好一類 |
| 3 修正 | 主線修「文件本身錯」，每處修正對應一條 finding；修完存「修後快照」 | 該類每條都已修 |
| 4 驗證 | 開**一個**全新 sub-agent，唯讀。給它：標的路徑、「文件本身錯」清單、`diff -u <快照> <標的>`。要它逐條判「已修／未修」，並找出這份 diff 新引入的 P0/P1 | 每條都有判定；sub-agent 結束後，標的與修後快照一致，`git status --porcelain` 與 Step 0 記錄的差異只來自標的檔 |
| 5 第二輪 | 有「未修」或新引入的 P0/P1 → 新引入的先照 3.3 歸類；「文件本身錯」回 Step 3 修一次，再做一次 Step 4。沒有第三輪 | 最多兩輪修正 |
| 6 收尾 | 第二輪後：① 仍「未修」的 → 改列需要決策，附驗證者說明。② 第二輪驗證又找到「本技能修正引入」的 P0/P1 → 用快照把引入它的那段修改還原，該 finding 改列需要決策，回報標「自動修正已還原」。交出 3.7 回報 | 回報已交出 |

### 3.5 自動權限邊界

- 可自動：建立專案外的快照；呼叫 `/independent-review`；開一個驗證 sub-agent；修改標的中「文件本身錯」的段落；Step 6 的還原。
- 其他都停下：改標的以外的檔案、改程式碼、新增或刪除需求、決定 AC 期望值、改 MVP 範圍、commit、push。

### 3.6 不能開 sub-agent 時

判定：本回合沒有可用的 sub-agent 工具，或呼叫失敗。

- 主線做一次自我審查，報告開頭標註「非獨立審查（同脈絡）」。
- 這時 P0 不自動修，一律列入需要決策並標「未經獨立審查，確認後再修」。P1 照 3.3 處理。
- Step 4 改為主線逐條重讀，標註「非獨立驗證」。

### 3.7 回報

固定五個清單，空的寫「無」：

1. 已修（驗證通過）：每條附 finding 與修改位置
2. 交回呼叫端：既有程式碼問題（含 P2）、需要決策（有呼叫端時）
3. 既有程式碼問題（沒有呼叫端時）
4. 需要決策（沒有呼叫端時）
5. 文件本身的 P2：已順手修的、未修的

另附：是否用了 3.6 退路、呼叫端傳入的降級說明、是否用滿兩輪、有沒有還原。

### 3.8 狀態

審查報告與快照**不寫進專案**：寫在追蹤目錄會被 `/next-task` 當任務掃到，寫在 `docs/specs/` 會被 `docs/specs/{KEY}-*.md` 規則抓到。

### 3.9 完成條件

Step 2 與每次 Step 4 找到的每條 P0/P1，都出現在 3.7 的清單 1～4 其中一個；回報已交出。

---

## 4. 產出者的改動

### 4.1 `/ticket-to-ai-spec`

- **Step 10**：改為呼叫 `/review-fix`。標的是主 spec；額外素材照現有 Step 10（原始 Ticket、第 0 節 Impacted Areas、技術邊界、三項額外查證）。
  - 「重跑且無實質變更 → 不重跑」照舊，直接略過 `/review-fix`。
  - 「無程式碼環境」改為降級說明傳給 `/review-fix`。
- **Step 11**：落地 `/review-fix` 交回的項目，判準維持在本技能（唯一來源）：
  - 既有程式碼問題（任何等級）：強相關 → 第 7 節；弱相關 → `-issues.md`；無法判斷 → 第 7 節（原規則保留）。
  - 需要決策 → 第 7 節，標「待決策」。
  - 文件本身的 P2 → 只列在完成回報。
- **行為變更**：`/review-fix` 會自動修改主 spec 的「文件本身錯」段落。完成回報列出被修改的段落。
- 同步更新：總覽、Output Format 對第 7 節的說明、File Output「獨立審查後更新」、Checklist 的 Step 10/11 兩項、`reference-output.md` 第 7 節的新增條件（強相關、無法判斷或待決策時才新增）。

### 4.2 `/user-stories`

- 新增 Step 5（選用）：使用者這次請求有要求審查（例如「拆完順便審查」「審查並修正」）→ 呼叫 `/review-fix`，標的是 Step 4 存好的任務檔。沒要求 → 略過。
- `/user-stories` 沒有落地規則，需要決策與既有程式碼問題只出現在回報；回報提示「把需要決策的項目確認後寫回對應 US，再開工」。

---

## 5. `/package-loop`

### 5.1 定位

- **user-invoked**（`disable-model-invocation: true`）：會連續 commit 與 push，只能由使用者明確觸發。
- description（給人看）：`連續跑 /next-package 直到追蹤目錄做完，每包一個 commit 並 push。`
- 責任分工：

| 層 | 責任 |
|---|---|
| `/package-loop` | 前置檢查、分支與 loop 標記、要不要做下一包、commit 前檢查、commit 與 push、開與更新 PR、整體中止、收尾 |
| `/next-package` | 一包：切包、loop `/next-task`、包內中止判定（其 4.2） |
| `/next-task` | 一件：選定 → 分派 → close-loop |

- 檔案分工：SKILL.md 放每次都會用到的內容（流程、續跑表、終止條件、工作區詢問、commit 前檢查、權限邊界）；reference.md 只放 commit 訊息與 trailer 格式、PR 標題與 body 骨架、找回 loop 分支的指令。

### 5.2 選項

| 選項 | 預設 | 說明 |
|---|---|---|
| 追蹤目錄 | 由 `/resolve-tracking-dir` 決定 | 使用者給路徑就直接用 |
| 最多 N 包 | 不限 | 本次執行 commit 滿 N 包就收尾 |
| 開 PR | 雲端：開（不可改）；本機：不開 | 本機可在確認卡上改成開 |
| 每包審查 | 關 | 開啟時 commit 前對本包改動跑 `/independent-review`（5.6 第 5 條） |

### 5.3 流程

| Step | 動作 | 完成條件 |
|---|---|---|
| 0 續跑 | 照 5.7 | 恰好命中一列 |
| 1 前置檢查 | ① 決定追蹤目錄（使用者給的，或 `/resolve-tracking-dir`）。② 找回既有 loop（5.9）。③ 工作區不乾淨 → 照 5.8 問，記下使用者的選擇（在 Step 3 之後執行）。④ 追蹤目錄已有 PARTIAL／FAIL 的任務（README `[⚠️]`／`[❌]`，或任務檔驗收說明的整體結論）→ 列出並詢問是否繼續：loop 不會重做它們，依賴它們的任務會卡住。⑤ 判定環境與分支計畫（`next-package/reference.md`「二、分支」） | 五項都有結果；或已停下詢問 |
| 2 確認卡 | 出示：追蹤目錄、未完成任務清單、找回的既有 loop（分支、PR、已完成的包）、環境、分支計畫、5.2 選項值、終止條件摘要、「每包內容由 `/next-package` 依序切出，執行前不再個別確認」 | 等候確認時無 commit、無 PR、未呼叫 `/next-package`、未設 loop 標記。確認用語同 `/next-package` Step 3；啟動那則已含 `/next-package` Step 0 的略過用語 → 卡片照樣出示，直接進 Step 3 |
| 3 分支 | 依 Step 1 ⑤ 的計畫：系統提示指定開發分支 → 用它；雲端在主幹 → `/new-branch-cloud-agent`；本機在主幹 → 暫停，請使用者自行開分支（有 JIRA 用 `/new-branch-feature`），使用者回覆後重新檢查；找回的 loop 分支 → checkout。分支就緒後：設定 loop 標記，執行 Step 1 ③ 記下的工作區選擇 | 在非主幹分支、已設標記、工作區乾淨；或已暫停 |
| 4 一包 | 先記錄 lint、typecheck 基準（5.6 第 2 條），再呼叫 `/next-package`，附編排註記 | `/next-package` 回傳 6.2 的四種結果之一，或下層暫停等待使用者 |
| 5 commit 前檢查 | `git add -A`，依 5.6 對暫存區檢查 | 全過，或命中中止 |
| 6 commit、push、PR | commit（格式見 reference）→ `git push -u origin HEAD`；開 PR 選項為「開」→ 本分支沒有 loop PR 時呼叫 `/pr-delivery`「loop 開 PR」，有則「loop 進度」 | push 成功；開 PR 時有 URL |
| 7 下一包 | 本次執行已 commit 滿 N 包 → Step 8；否則回 Step 4 | 已決定下一步 |
| 8 收尾 | `/change-report`（範圍：本分支第一個帶本目錄 trailer 的 commit 的 parent 到 HEAD）；有 PR → `/pr-delivery`「loop 收尾」；清除 loop 標記；回報 | 回報列出每包的 commit hash 與每個 ID 的結論、終止類別、剩餘任務與原因；建議需要時再跑 `/refactor-scan` |

### 5.4 終止與暫停

| 類別 | 條件 | 動作 |
|---|---|---|
| 正常完成 | `/next-package` 回「全部完成」 | Step 8 |
| 達到上限 | 本次執行已 commit 滿 N 包 | Step 8 |
| 有剩餘 | `/next-package` 回「無可動工」（依賴卡住、需簽核等） | Step 8，回報列出剩餘任務與原因 |
| 中止 | `/next-package` 回「包內中止」；本包任一 ID 結論為 PARTIAL 或 FAIL；5.6 任一檢查失敗；push 被拒或與遠端衝突 | 不 commit 本包（push 失敗時 commit 已存在本機，不撤銷）；保留 loop 標記；有 loop PR 時用「loop 進度」寫入中止紀錄；雲端時詢問是否 push `wip` commit（5.10）；回報 |
| 沒有進展 | 本包的 ID 與本分支 trailer 中已完成的 ID 重疊 | 同中止 |
| 暫停 | 下層停下來問使用者（例如 `/feature` 判定 Large 進 Plan、`resolve-tracking-dir` 多候選）；本機在主幹等使用者開分支；開 PR 時本分支已有不是 loop PR 的 PR（包已 commit 並 push，PR 未開） | 本回合結束、保留標記。使用者在同一對話回覆 → 從暫停處接著做；改成重跑 `/package-loop` → 走 5.7 |

### 5.5 交付

- 使用者觸發並確認 `/package-loop`，即授權在 loop 分支上 commit 與 push（Step 6 由本技能自己執行）。
- 全程同一分支、最多一張 draft PR，第一包 push 之後才開（D1）。
- 下層技能不會自行交付：它們看到 loop 標記就不呼叫 `/pr-delivery`；`/pr-delivery` 看到標記也只接受 `/package-loop` 的呼叫（6.3）。

### 5.6 commit 前檢查

前提：Step 4 開始時工作區乾淨（5.7 保證），所以 `git add -A` 收進的都是本包的改動。任一失敗 → 中止。

0. **回填完整**：本包每個鎖定 ID 的任務檔都有「驗收說明」；有 Checklist 的目錄，每個 ID 那一行已照 close-loop C4 回填。
1. **測試**：對暫存區中改動的原始碼與測試檔跑相關測試：Jest `npx jest --ci --passWithNoTests --findRelatedTests <檔案>`；Vitest `CI=true npx vitest related --run --passWithNoTests <檔案>`；其他 runner 用專案的測試指令；沒有測試 runner → 略過並在回報寫「無」。
   - 一律要綠，只有一種例外：結論為 PREPARED、且本包內沒有「依賴它並 PASS」的實作任務 → 它驗收說明記錄的測試檔要**仍然失敗**，失敗原因與記錄一致（功能未實作）。
   - PREPARED 而對應實作已在本包 PASS → 它的測試照一般規則要綠。
2. **lint、typecheck**：指令取 `package.json` 的 `lint` 與 `typecheck`／`type-check` script，沒有就略過並寫「無」。Step 4 開始時（工作區乾淨）先跑一次記為基準；檢查時只要出現基準沒有的錯誤就失敗。基準因對話壓縮找不到 → 列出目前錯誤，暫停詢問。
3. `git diff --cached --check` 無錯誤。
4. 暫存區沒有：`.env*`、私鑰（`*.pem`、`id_rsa*` 等）、建置產物目錄（`dist/`、`build/`、`.next/`、`.nuxt/`、`coverage/`）、大於 1 MB 的檔案。
5. **每包審查**開啟時：`/independent-review` 標的為暫存區改動；有任何 P0/P1 → 中止（v1 不自動修程式碼）。

### 5.7 續跑表

| 狀態（從上往下，命中即停） | 從哪一步 |
|---|---|
| 對話中沒有本次 loop 的確認紀錄（新 session，或壓縮後找不到） | Step 1 |
| 已確認，工作區不乾淨，且不是正在等待使用者回覆 | Step 1 ③（照 5.8 問），之後直接 Step 3 |
| 已確認，不在 loop 分支，或沒有 loop 標記 | Step 3 |
| 已確認，開 PR 選項為「開」，本分支有本目錄的包 commit 但沒有 loop PR | Step 6 只執行開 PR，之後 Step 7 |
| 已確認，在 loop 分支，工作區乾淨 | Step 4 |

### 5.8 工作區不乾淨時（D4）

出示改動清單，讓使用者選。選擇在 Step 3 分支就緒後才執行，所以不會 commit 到主幹。

| 改動內容 | 選項 |
|---|---|
| 只有追蹤目錄或 spec 文件（例如剛拆完 US 還沒 commit） | 在 loop 分支上先 commit 成一個 `docs` commit（不帶 trailer）／停止 |
| 含其他改動（例如上次中止或中斷的包） | **補成一個包 commit**：本包 ID＝工作區中新增或修改了「驗收說明」的任務；跑 5.6（第 0 條改為只檢查這些 ID；PARTIAL／FAIL 不擋，commit body 照實寫結論）／停止 |

使用者明確說要丟棄時才丟棄。HEAD 是 `wip` commit 時，選項見 5.10。

### 5.9 找回既有 loop（寫在 reference）

```bash
git fetch origin --prune
git log --branches --remotes --grep="^Package-Loop: <目錄>$" --format=%H -n 1
git branch -a --contains <該 commit>
```

| 結果 | 動作 |
|---|---|
| 找不到 | 新的 loop |
| 一個分支，就是目前分支 | 沿用 |
| 一個分支，不是目前分支，環境允許切換 | 確認卡上列出，Step 3 checkout |
| 一個分支，但系統提示要求必須用另一個分支 | 暫停：列出兩個分支，請使用者決定（在那個分支開新 session，或在目前分支重新開始） |
| 兩個以上分支 | 暫停：列出，請使用者指定 |

已完成的包：該分支上帶本目錄 trailer 的 commit 及其 `Package-IDs`。

### 5.10 雲端中止時的 `wip` commit（D5）

- 雲端容器回收後，未 commit 的改動會遺失。中止時（雲端）詢問：push 一個 `wip(<slug>): 中止的包 <IDs>` commit（帶 trailer 與 `Package-Loop-WIP: true`），或保留在工作區並承擔遺失風險。
- 續跑時 HEAD 是本目錄的 `wip` commit → 詢問：對 `HEAD~1..HEAD` 跑 5.6（PARTIAL／FAIL 不擋），通過就當作一個完成的包、PR 中止紀錄寫明；或停止自行處理。`wip` commit 留在歷史中，不 rebase、不 force push。

### 5.11 自動權限邊界

- 可自動：`/resolve-tracking-dir`；找回 loop 的 git 指令；`/new-branch-cloud-agent`；checkout 找回的或系統指定的分支；設定與清除 loop 標記；跑測試、lint、typecheck；`/next-package` 及其下層技能；`/independent-review`（每包審查）；在 loop 分支上 `git add`、commit、push；`/pr-delivery` 的三個 loop 模式；`/change-report`。
- 其他都停下：push 到主幹、force push、rebase、丟棄改動、改 base branch、跳過或停用測試、把中止的包當成完成、替使用者選 5.8／5.10 的選項、改寫不是 loop PR 的 PR。

---

## 6. 被呼叫端的改動

### 6.1 `/next-task`

| 位置 | 改動 |
|---|---|
| Step 1 | 呼叫端附了編排註記 → 直接用註記中的追蹤目錄 |
| close-loop C3 | 目前分支有 loop 標記 → 略過 `/refactor-scan` |
| close-loop C5 | 交付交給編排層的那句，涵蓋 `/next-package` 與 `/package-loop` |

### 6.2 `/next-package`

所有差異集中在 reference 新增的「六、受 `/package-loop` 編排」。SKILL.md 只改：

- Step 0 續跑表最上方加一列：「呼叫者是 `/package-loop`（附編排註記）→ 載入 reference『六』，照該節走」。
- Step 6 完成條件加：「受編排時見 reference『六』」。
- 「何時改用」表加：「要連續做完整個目錄 → `/package-loop`（手動）」。
- description 加 `Reachable by /package-loop`。

reference「六」：

| 項目 | 受編排時 |
|---|---|
| 追蹤目錄 | 用註記中的路徑，不呼叫 `/resolve-tracking-dir` |
| Step 2、3、4 | 略過：不判定環境與分支、不出示卡片、不 scaffold、不開分支 |
| 1.6「種子後沒有同包訊號」 | 種子單獨成包，照常執行 |
| Step 5 | 照常 loop，呼叫 `/next-task` 時附上註記；不 push、不更新 PR |
| 4.2 中止 | 照常判定；不更新 PR |
| Step 6 | 只回傳結果，不呼叫 `/change-report`、`/pr-delivery` |

回傳結果（恰好一種）：

1. **本包完成**：鎖定 ID 清單，每個 ID 的結論
2. **包內中止**：命中 4.2 哪一列，每個已處理 ID 的結論
3. **全部完成**：照 `resolve-tracking-dir/reference.md`「二、文件形態判讀」走訪，目錄內沒有未完成的任務（含註明可後補的 P1／P2）
4. **無可動工**：有未完成任務，但都被依賴卡住或需簽核；逐項列出原因

### 6.3 `/pr-delivery`

- **觸發表**最上方加一列：「目前分支有 loop 標記 → 見『受 `/package-loop` 編排』，優先於本表其他列」。
- 新增一節「受 `/package-loop` 編排」：
  - 判定：`git config --get branch.<目前分支>.package-loop` 有值。
  - 有值時只在兩種情況執行：① 呼叫者是 `/package-loop`（下列三種模式）；② 使用者最新一則訊息直接打 `/pr-delivery`。其他情況（雲端自動、實作技能收尾、對話中的「開 PR」）一律不執行，回報「本分支由 `/package-loop` 編排」。
  - 三種模式（標題與 body 由 `/package-loop` 提供）：

| 模式 | 動作 |
|---|---|
| loop 開 PR | 跳過 `/change-report` 與 Step 2；用提供的標題與 body 建 draft PR。本分支已有 PR：body 含「## 連續包計畫」且目錄相同 → 改走 loop 進度；否則停下回報，不改寫 |
| loop 進度 | 只更新 body 的「狀態」「已完成的包」「中止紀錄」三段 |
| loop 收尾 | 跑 `/change-report`，照一般流程更新 body，但保留「連續包計畫」「已完成的包」「中止紀錄」三段 |

  - loop 模式不受「測試紅燈不交付」限制：`/package-loop` 已做 commit 前檢查，PREPARED 的預期紅燈是合法狀態。
- **環境判定**補 D6（與 `next-package/reference.md` 同一段文字，見 6.5）。
- 「何時不用」的紅燈例外、Checklist 的 change-report 例外、「與其他 skill 的關係」表，各加 `/package-loop` loop 模式。

### 6.4 `/feature`、`/fix`、`/adjust`、`/refactor`

各加一句，放在「完成後可呼叫 `/refactor-scan`」與交付段：

> 目前分支有 loop 標記（`git config --get branch.<目前分支>.package-loop` 有值）→ 不呼叫 `/refactor-scan`、`/pr-delivery`，交付由 `/package-loop` 處理。

### 6.5 環境判定（D6）

`next-package/reference.md`「二、分支」與 `pr-delivery`「環境判定」使用**同一段文字**：

- 雲端訊號新增：系統提示表明本回合在雲端或遠端執行環境（例如 Claude Code 雲端 session）；系統提示指定本回合必須使用的開發分支。
- 分支動作新增一列（最優先）：系統提示指定了開發分支 → 使用該分支（不存在就從目前 HEAD 建立），不呼叫 `/new-branch-cloud-agent`。

### 6.6 其他

- `/independent-review`：description 的 Reachable by 改為 `/review-fix`、`/test-audit`、`/package-loop`；正文兩處「`/ticket-to-ai-spec` 自動呼叫本 skill」改為「`/ticket-to-ai-spec` 經 `/review-fix` 呼叫」；「與其他 skill 的關係」加「標的是文件且想自動修 → `/review-fix`」。
- `/new-branch-cloud-agent`、`/resolve-tracking-dir`、`/change-report`：description 的 Reachable by 加 `/package-loop`；`new-branch-cloud-agent`、`change-report` 的使用時機各加一句。

---

## 7. 驗收條件

### `/review-fix`

- [ ] AC-R1：沒有 `disable-model-invocation`；description 以「審查並修正文件」開頭，含「只要報告 → /independent-review」與 Reachable by。
- [ ] AC-R2：分流三類有判準與例子；「文件本身錯」要求正確寫法可從文件或素材確定；需求本身的矛盾歸需要決策；寫明「歸類不確定 → 需要決策」與唯一的移動規則。
- [ ] AC-R3：既有程式碼問題交回呼叫端時含 P2。
- [ ] AC-R4：只有「文件本身錯」進入修正與驗證；最多兩輪；第二輪後未修的改列需要決策，自己引入的問題用快照還原。
- [ ] AC-R5：快照放在專案外；驗證 sub-agent 拿快照 diff；驗證後檢查標的與其他檔案都沒被改。
- [ ] AC-R6：不能開 sub-agent 時退路下 P0 一律列入需要決策。
- [ ] AC-R7：回報有五個固定清單；完成條件涵蓋 Step 2 與每次 Step 4 找到的 P0/P1。
- [ ] AC-R8：權限邊界列出可自動與停下兩邊；寫明報告與快照不寫進專案及原因；標的含程式碼檔時停止。

### 產出者

- [ ] AC-P1：`/ticket-to-ai-spec` Step 10 呼叫 `/review-fix`，保留「無實質變更不重跑」，「無程式碼環境」作為降級說明傳入。
- [ ] AC-P2：強相關／弱相關判準只在 `/ticket-to-ai-spec`；`/review-fix` 不含這兩個詞。
- [ ] AC-P3：Step 11 保留「無法判斷 → 第 7 節」；需要決策寫進第 7 節標「待決策」；完成回報列出被自動修改的段落。
- [ ] AC-P4：總覽、Output Format、File Output、Checklist、`reference-output.md` 與新 Step 10/11 一致。
- [ ] AC-P5：`/user-stories` 只在使用者要求時呼叫 `/review-fix`。

### `/package-loop`

- [ ] AC-L1：`disable-model-invocation: true`；SKILL.md 與 reference.md 照 5.1 分工。
- [ ] AC-L2：等候確認時無 commit、無 PR、未呼叫 `/next-package`、未設 loop 標記。
- [ ] AC-L3：每包恰好一個帶 trailer 的 commit；commit 前跑完 5.6 第 0～4 條（每包審查開啟時含第 5 條）；任一失敗不 commit。
- [ ] AC-L4：終止與暫停表有正常完成、達到上限、有剩餘、中止、沒有進展、暫停六類，每類有動作。
- [ ] AC-L5：PR 第一包 push 後才開；雲端一律開；全程一個分支、最多一張 PR；不改寫不是 loop PR 的 PR。
- [ ] AC-L6：續跑表涵蓋 5.7 五種狀態，從上往下命中。
- [ ] AC-L7：工作區不乾淨一律詢問，選項照 5.8，且在分支就緒後才執行；追蹤目錄有 PARTIAL／FAIL 時先詢問。
- [ ] AC-L8：PREPARED 的例外只適用於本包沒有對應實作 PASS 的情況。
- [ ] AC-L9：lint、typecheck 基準在每包開始、工作區乾淨時取；找不到基準時暫停詢問。
- [ ] AC-L10：找回既有 loop 的五種結果都有動作；系統指定分支與找回分支不同時暫停詢問。
- [ ] AC-L11：雲端中止時詢問 `wip` commit；續跑遇到 `wip` 的處理照 5.10。
- [ ] AC-L12：loop 標記在 Step 3 設定、只在 Step 8 清除。
- [ ] AC-L13：權限邊界照 5.11，列出可自動與停下兩邊。

### 被呼叫端

- [ ] AC-N1：`/next-package` 的受編排差異只在 reference「六」，SKILL.md 只有 6.2 列的四處改動；受編排的判定是「呼叫者是 `/package-loop`」。
- [ ] AC-N2：`/next-package`、`/next-task`、`/pr-delivery`、四個實作技能新增的每段文字，都以「呼叫者是 `/package-loop`／附編排註記」或「有 loop 標記」為條件；沒有這些條件時的規則文字未被改寫（環境判定 D6 除外）。
- [ ] AC-N3：`/next-package` 受編排時，1.6 無同包訊號 → 單件成包；回傳 6.2 的四種結果之一。
- [ ] AC-N4：`/pr-delivery` 的 loop 標記列在觸發表最上方並寫明優先；三種 loop 模式照 6.3。
- [ ] AC-N5：四個實作技能看到 loop 標記時不呼叫 `/refactor-scan` 與 `/pr-delivery`。
- [ ] AC-N6：`/next-task` Step 1 用註記中的目錄；C3 看到標記時略過 `/refactor-scan`。
- [ ] AC-N7：`next-package/reference.md` 與 `pr-delivery` 的環境判定新增文字完全相同。

### 全域

- [ ] AC-G1：所有跨技能相對連結可解析。
- [ ] AC-G2：README 新增 `/package-loop` 安裝群組＝現有 next-package 群組加 `package-loop`、`independent-review`；`/review-fix` 群組＝`review-fix`、`independent-review`、`ticket-to-ai-spec`、`user-stories`。
- [ ] AC-G3：README 技能表標示 `package-loop` 為手動；建議鏈結加兩條新流程。
- [ ] AC-G4：完成後跑獨立審查（含 `writing-great-skills` 觀點），沒有未處理的 P0/P1。

---

## 8. 風險與待決

| # | 項目 | 目前做法 |
|---|---|---|
| R1 | 長 loop 撐爆對話 | 狀態在 git（標記、trailer、工作區）；壓縮或換 session 後走續跑表 |
| R2 | 每包交給 sub-agent 可省主線 context | 不做：sub-agent 不能問使用者，也通常不能再開 sub-agent，包內審查會失效 |
| R3 | PREPARED 的預期紅燈會被 push，CI 可能紅 | 沿用 `/next-package` 現況；commit body 與 PR 進度寫明 PREPARED |
| R4 | PARTIAL 一律中止可能太保守 | v1 一律中止；v2 再看能否判斷包間依賴 |
| R5 | 每包審查發現 P0/P1 只能中止 | v2：交給 `/fix` 修，再驗證 |
| R6 | `/review-fix` 可能把錯誤改得更隱晦 | 只修正確寫法可確定的；驗證者看 diff；限兩輪；自己引入的問題還原 |
| R7 | 同一目錄同時跑兩個 loop | 不支援（N5）；確認卡寫明 |
| R8 | 「loop /next-package」這類說法可能觸發內建 `/loop` 而繞過保護 | README 與 `/next-package`「何時改用」表指向 `/package-loop` |
| R9 | 中止後標記仍在，使用者手動用實作技能時不會自動交付 | 中止回報寫明：重跑 `/package-loop`，或直接打 `/pr-delivery`，或 `git config --unset` 清除 |
| R10 | 既有缺口（非本 spec 造成）：`/user-stories` 的檔名不一定符合 `resolve-tracking-dir` 的合法目錄規則（`US-*`、`P0-*`、`TASK-*`） | 另案處理；`/package-loop` Step 1 找不到目錄時照 `resolve-tracking-dir` 回報 |
