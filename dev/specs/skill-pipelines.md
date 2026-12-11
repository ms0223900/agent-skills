# Spec：技能串接工作流（`/review-fix`、`/package-loop`）

> 狀態：第四版草稿（已處理第三輪審查）。本檔只描述要做什麼與驗收條件，不是技能本體。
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

### 0.1 名詞

| 名詞 | 意思 |
|---|---|
| 連續包 | `/package-loop` 的一次執行。和 `/next-package` 內部「loop `/next-task`」、內建 `/loop` 無關 |
| 連續包分支 | 連續包 commit 所在的分支 |
| 連續包標記 | 2.1 的 git config 值 |
| 包 commit | 帶 2.3 trailer 的 commit，一包一個 |
| 連續包 PR | body 含「## 連續包計畫」的 draft PR |
| base | 專案主幹（`origin/HEAD` 指向的分支，或 `main`／`master`） |

### 0.2 已定案的決策

| # | 決策 |
|---|---|
| D1 | 連續包 PR 在第一個包 commit push 之後才開，不用空 commit。雲端預設開；本機預設不開；系統提示禁止「未經要求開 PR」時預設不開。都可在確認卡上改 |
| D2 | 擋住下層自行交付與自行詢問：守門放在**被呼叫端**——`/pr-delivery` 與 `/refactor-scan` 看到連續包標記就不照一般規則執行。不改 `/feature`、`/fix`、`/adjust`、`/refactor` |
| D3 | `/review-fix` 獨立成技能 |
| D4 | 工作區不乾淨或有未完成的包 → 一律先詢問，不自動 commit、不自動丟棄 |
| D5 | 所有狀態從 git 推導：標記（2.1）、包 commit 的 trailer（2.3）、`merge-base..HEAD` 的 commit。換 session 也能接續 |
| D6 | 系統提示指定開發分支時沿用該分支；找回的連續包分支在別的分支上時，用 fast-forward 接過來。**不**把 Claude Code 雲端加進 `/pr-delivery` 的「自動交付」判定（會和平台「未要求不開 PR」衝突） |

D2 與 D6 比前一版的決定收窄：守門改放被呼叫端，只需改兩處；D6 只影響分支處理，不改變非連續包情境的交付行為。

### 0.3 Impacted Areas

| 檔案 | 變動 |
|---|---|
| `.claude/skills/review-fix/SKILL.md` | 新增 |
| `.claude/skills/package-loop/SKILL.md`、`reference.md` | 新增 |
| `.claude/skills/ticket-to-ai-spec/SKILL.md` | 總覽、Step 10、Step 11、Step 13、Output Format、File Output、Checklist |
| `.claude/skills/ticket-to-ai-spec/reference-output.md` | 第 7 節新增條件；`-issues.md` 模板說明中的 `/independent-review` 改為 `/review-fix` |
| `.claude/skills/user-stories/SKILL.md` | 新增選用 Step 5 |
| `.claude/skills/next-package/SKILL.md` | Step 0 一列指標；Step 2 一列標記檢查；Step 6 完成條件；「何時改用」表；description |
| `.claude/skills/next-package/reference.md` | 新增「六、受 `/package-loop` 編排」；「二、分支」的分支動作表加「系統指定分支」一列 |
| `.claude/skills/next-task/SKILL.md` | Step 1 用註記中的目錄 |
| `.claude/skills/next-task/close-loop.md` | C5 的「必要時先 `/new-branch-cloud-agent`」加系統指定分支；C5 末句涵蓋 `/package-loop` |
| `.claude/skills/pr-delivery/SKILL.md`、新增 `pr-delivery/package-loop.md` | 觸發表一列指標；Step 0 與「何時不用」的開分支規則加系統指定分支；「何時不用」、Checklist、「與其他 skill 的關係」各一處；description |
| `.claude/skills/refactor-scan/SKILL.md` | 開頭一句標記判定；description |
| `.claude/skills/resolve-tracking-dir/reference.md` | §1.3 前綴清單加 `claude/`，並比照 `cursor/` 去掉尾端隨機後綴 |
| `.claude/skills/independent-review/SKILL.md` | description 的 Reachable by；第 20 行「`/ticket-to-ai-spec` 自動呼叫」改為經 `/review-fix`；「與其他 skill 的關係」 |
| `.claude/skills/new-branch-cloud-agent/SKILL.md`、`resolve-tracking-dir/SKILL.md`、`change-report/SKILL.md` | description 的 Reachable by 加 `/package-loop`；`new-branch-cloud-agent`、`change-report` 使用時機各一句 |
| `README.md` | 安裝群組、技能表（含手動標示）、建議鏈結 |

不動：`wrap-up`、`/feature`、`/fix`、`/adjust`、`/refactor`、`/independent-review` 的流程本體。

---

## 1. 目標與非目標

### 目標

- G1：寫完規格或 US 後，一次觸發就能跑完「審查 → 修文件本身的 P0/P1 → 驗證」。
- G2：一次確認後，連續做完一個追蹤目錄內所有可動工的任務，每包一個包 commit 並 push。
- G3：連續包在對話壓縮、換 session、換容器後，都能從 git 狀態接續。`/review-fix` 是短流程，中斷後從頭重跑。

### 非目標

- N1：不做通用 pipeline 引擎。
- N2：v1 的 `/review-fix` 只修**文件**。
- N3：不做「一包一張 PR」或疊加 PR。
- N4：不支援同一追蹤目錄同時跑兩個連續包。

---

## 2. 連續包狀態（全部在 git）

### 2.1 連續包標記

```bash
git config branch.<分支名>.package-loop "<追蹤目錄>"   # 設定
git config --get branch.<目前分支>.package-loop        # 有值＝本分支在連續包中
git config --unset branch.<分支名>.package-loop        # 清除
```

- 存在本機 `.git/config`，不進版控；分支改名或刪除時 git 會一併處理。detached HEAD 時視為沒有標記。
- `/package-loop` 在 Step 3 分支就緒後設定，只在 Step 8 收尾完成時清除。中止與暫停都保留。
- 唯一的判定寫法就是上面第二行。`/pr-delivery`、`/refactor-scan`、`/next-package` 都用它。

### 2.2 編排註記

`/package-loop` 呼叫 `/next-package` 時附上：

```text
【編排註記】本回合受 /package-loop 編排。
追蹤目錄：<追蹤目錄>
```

- `/next-package` 只有在**呼叫者是 `/package-loop`** 時才算受編排；使用者直接打 `/next-package` 一律不算。
- 受編排的 `/next-package` 呼叫 `/next-task` 時把註記原文往下附，`/next-task` 只用它取追蹤目錄。

### 2.3 包 commit

```text
<type>(<目錄 slug>): <本包目的一句話>

US-001 PASS
US-002 PREPARED

Package-Loop: <追蹤目錄>
Package-IDs: US-001, US-002
```

- `<追蹤目錄>`：repo 根目錄起的相對路徑，不帶結尾 `/`，大小寫照實際目錄。
- 中止時的 `wip` commit 只帶 `Package-Loop-WIP: <追蹤目錄>`（用來找回分支，不算已完成）。其他 commit（文件 commit、平台或 hook 自動做的 commit）不帶 trailer。
- **本包內容**＝從「上一個包 commit」（`merge-base..HEAD` 內沒有就用 merge-base）到暫存區的全部差異：`git diff --cached <起點>`。所以中途被其他 commit 切開的改動，仍會算進同一包；只剩 trailer 要補時用 `git commit --allow-empty`。
- **已完成的 ID**＝`git log <merge-base>..HEAD --grep="^Package-Loop: <追蹤目錄>$"` 找到的 commit 的 `Package-IDs`。限定在 `merge-base..HEAD`，已合併進 base 的舊連續包不算。

---

## 3. `/review-fix`

### 3.1 定位

- **model-invoked**。description 草案：
  `審查並修正文件（spec／US／plan）：獨立審查後自動修文件本身的 P0/P1。使用時機：使用者說「審查並修正」「review 完直接修」，或產出者存檔後呼叫；只要報告、不改檔 → /independent-review。Reachable by /ticket-to-ai-spec、/user-stories。`
- 標的：一個或一組文件檔。標的含程式碼檔 → 停止，建議 `/independent-review`。

### 3.2 輸入

| 項目 | 來源 |
|---|---|
| 標的檔案路徑 | 呼叫端提供；使用者直接觸發時取本回合剛存檔的文件，判斷不出就問一句 |
| 額外素材 | 呼叫端提供，原樣轉給 `/independent-review`（例如原始 Ticket、額外查證項、「無程式碼環境，只做規格自洽」的降級說明） |
| 落地規則 | 呼叫端**有**落地規則（目前只有 `/ticket-to-ai-spec`）→ 本技能把「既有程式碼問題」「需要決策」交回它 |

### 3.3 分流（每一條 finding 都歸類，不分等級）

| 類別 | 判準 | 處理 |
|---|---|---|
| 文件本身錯 | 只改標的文件就能解、不需要選擇產品行為，**且正確寫法有權威出處**：文件中另有一處明確寫法、呼叫端素材、或在 repo 中可唯一查到（例如實際存在的檔案路徑）。例：路徑筆誤且 repo 中只有一個對應檔、步驟編號錯、引用的章節名不存在 | P0/P1：自動修並驗證。P2：只列出 |
| 既有程式碼問題 | 問題在現有 codebase。例：spec 假設的 API 不存在、既有 bug 會擋驗收、盤點時發現的其他程式碼問題 | 不修；有落地規則 → 交回；否則列入回報 |
| 需要決策 | 修法有兩種以上都合理；同一事實兩處寫法衝突且沒有權威出處；會改變範圍、行為、MVP 切分或 AC 期望值；或矛盾源自需求本身（Ticket 自己前後不一） | 不修；有落地規則 → 交回；否則列入回報 |

- **歸類不確定 → 需要決策**。
- 歸類後只有一種移動：「文件本身錯」沒修好或修正被還原 → 改列需要決策（Step 6）。

### 3.4 流程

| Step | 動作 | 完成條件 |
|---|---|---|
| 0 快照 | 每個標的檔複製一份「原始快照」到**專案外**的暫存位置；記下 `git status --porcelain -uall` 列出的每個檔案與其雜湊 | 快照與雜湊清單都在 |
| 1 審查 | 能開 sub-agent → 呼叫 `/independent-review`，標的與額外素材照 3.2；它結尾的「後續建議」由本技能取代。不能開 → 3.6 | 拿到報告，或已走 3.6 |
| 2 分流 | 每條 finding 照 3.3 歸類，附一句理由 | 每條都恰好一類 |
| 3 修正 | 存「本輪修前快照」；主線修「文件本身錯」的 P0/P1，記下每條 finding 對應改了哪段；存「本輪修後快照」 | 該類每條 P0/P1 都已修並有對應段落 |
| 4 驗證 | 開**一個**全新 sub-agent，唯讀。給它：標的路徑、本輪修正的 finding 清單、`diff -u <原始快照> <標的>`。要它逐條判「已修／未修」，並列出這份 diff 新引入的問題 | 每條都有判定；sub-agent 結束後，標的與本輪修後快照一致，Step 0 清單外沒有新檔、清單內雜湊沒變（標的除外） |
| 5 處理驗證結果 | ① 新引入的問題：把造成它的那段修改用「本輪修前快照」還原，對應 finding 改列需要決策並標「自動修正已還原」。② 「未修」的：第一輪 → 回 Step 3 再修一次並再驗證；第二輪 → 改列需要決策。③ 新引入問題以外的新發現：照 3.3 歸類，P0/P1 文件本身錯只在第一輪時進第二輪 | 每條都有去處；最多兩輪修正 |
| 6 收尾 | 對 `diff -u <原始快照> <標的>` 自查：每段差異都對應到清單 1 的一條 finding，多出來的段落還原。交出 3.7 回報 | 回報已交出 |

### 3.5 自動權限邊界

- 可自動：建立專案外的快照；呼叫 `/independent-review`；開一個驗證 sub-agent；修改標的中「文件本身錯」的段落；Step 5、6 的還原。
- 其他都停下：改標的以外的檔案、改程式碼、新增或刪除需求、決定 AC 期望值、改 MVP 範圍、commit、push。

### 3.6 不能開 sub-agent 時

判定：本回合沒有可用的 sub-agent 工具，或呼叫失敗。

- 主線做一次自我審查，報告開頭標註「非獨立審查（同脈絡）」。
- 這時所有 P0 一律列入需要決策並標「未經獨立審查，確認後再修」。P1 照 3.3。
- Step 4 改為主線逐條重讀，標註「非獨立驗證」。

### 3.7 回報

固定五個清單，空的寫「無」：

1. 已修（驗證通過）：每條附 finding 與修改位置
2. 交回呼叫端（呼叫端有落地規則時）：既有程式碼問題（含各等級）、需要決策（含「自動修正已還原」「未經獨立審查」的項目）
3. 既有程式碼問題（沒有落地規則時）
4. 需要決策（沒有落地規則時）
5. 文件本身的 P2（只列出）

另附：是否用了 3.6 退路、呼叫端傳入的降級說明、是否用滿兩輪。

### 3.8 狀態

審查報告與快照不寫進專案：寫在追蹤目錄會被 `/next-task` 當任務掃到，寫在 `docs/specs/` 會被 `docs/specs/{KEY}-*.md` 規則抓到。

### 3.9 完成條件

Step 1 與每次 Step 4 產生的每一條 finding，都恰好出現在 3.7 的一個清單；Step 6 自查無多餘差異；回報已交出。

---

## 4. 產出者的改動

### 4.1 `/ticket-to-ai-spec`

- **Step 10**：改為呼叫 `/review-fix`。標的是主 spec；額外素材照現有 Step 10（原始 Ticket、第 0 節 Impacted Areas、技術邊界、三項額外查證）。
  - 「重跑且無實質變更 → 不重跑」照舊，直接略過。
  - 「無程式碼環境」改為降級說明傳入。
- **Step 11**：落地 `/review-fix` 交回的項目，判準維持在本技能（唯一來源）：
  - 既有程式碼問題（任何等級）：強相關 → 第 7 節；弱相關 → `-issues.md`；無法判斷 → 第 7 節（原規則保留）。
  - 需要決策 → 第 7 節，標「待決策」。
- **Step 13**：第 7 節有「待決策」且源自 Ticket 本身矛盾 → 先建議 `/grilling`，再建議 `/user-stories`。
- **行為變更**：`/review-fix` 會自動修改主 spec 的「文件本身錯」段落；完成回報列出被修改的段落。
- 同步更新：總覽、Output Format 對第 7 節的說明、File Output「獨立審查後更新」、Checklist 的 Step 10/11、`reference-output.md` 第 7 節的新增條件（強相關、無法判斷或待決策時新增）與 `-issues.md` 模板說明。

### 4.2 `/user-stories`

- 新增 Step 5（選用）：使用者這次請求有要求審查（例如「拆完順便審查」「審查並修正」）→ 呼叫 `/review-fix`，標的是 Step 4 存好的任務檔。沒要求 → 略過。
- `/user-stories` 沒有落地規則；回報提示「把需要決策的項目確認後寫回對應 US，再開工」。

---

## 5. `/package-loop`

### 5.1 定位

- **user-invoked**（`disable-model-invocation: true`）：會連續 commit 與 push。
- description（給人看）：`連續跑 /next-package 直到追蹤目錄做完，每包一個 commit 並 push。`
- 責任分工：

| 層 | 責任 |
|---|---|
| `/package-loop` | 整理狀態、分支與標記、要不要做下一包、commit 前檢查、包 commit 與 push、PR、中止、收尾 |
| `/next-package` | 一包：切包、loop `/next-task`、包內中止判定（其 4.2） |
| `/next-task` | 一件：選定 → 分派 → close-loop |

- 檔案分工：
  - **SKILL.md**（每次都用到）：5.3 流程、5.4 續跑表、5.5 Step 1 檢查清單與找回指令、5.6 終止與暫停、5.7 commit 前檢查（含指令）、5.12 權限邊界。
  - **reference.md**（部分情況才用到，SKILL.md 以一句指標指過去）：5.8 未完成的包、5.9 既有 PR、5.10 分支接手、5.11 PREPARED 預期紅清單、commit 訊息與 PR 骨架、5.2 選項說明。

### 5.2 選項

| 選項 | 預設 | 說明 |
|---|---|---|
| 追蹤目錄 | 由 `/resolve-tracking-dir` 決定 | 使用者給路徑就直接用 |
| 最多 N 包 | 不限 | 本次執行做滿 N 個包 commit 就收尾 |
| 開 PR | 見 D1 | 確認卡上可改 |
| 每包審查 | 關 | 開啟時 commit 前對本包內容跑 `/independent-review`（5.7 第 6 條） |

### 5.3 流程

| Step | 動作 | 完成條件 |
|---|---|---|
| 0 續跑 | 照 5.4 | 恰好命中一列 |
| 1 整理狀態 | 照 5.5 逐項檢查，需要使用者決定的項目一併放進確認卡 | 5.5 每項都有結果 |
| 2 確認卡 | 出示：追蹤目錄、已完成與未完成任務、找回的連續包（分支、PR、已完成的包）、環境與分支計畫、5.2 選項值、5.5 中待決定的項目與選項、終止條件摘要、「每包內容由 `/next-package` 依序切出，執行前不再個別確認」 | 等候確認時：無 commit、無 push、無 PR、未呼叫 `/next-package`、未設標記。確認用語同 `/next-package` Step 3；啟動那則已含 `/next-package` Step 0 的略過用語且沒有待決定項目 → 卡片照樣出示，直接進 Step 3 |
| 3 執行計畫 | 依確認結果依序：① 分支（5.10）② 設標記 ③ 執行使用者對未完成的包、文件改動、PARTIAL 任務的選擇 ④ 本機有未 push 的 commit → push ⑤ 開 PR 選項為開、本分支有包 commit、沒有連續包 PR → 開 PR（5.9）⑥ 目錄已沒有可動工任務 → Step 8 | 在非主幹分支、已設標記、工作區乾淨；或已暫停 |
| 4 一包 | 取 lint、typecheck 基準（5.7 第 3 條）→ 呼叫 `/next-package`，附編排註記 | `/next-package` 回傳 6.2 的四種結果之一，或下層暫停 |
| 5 commit 前檢查 | `git add -A`，照 5.7 | 全過，或命中中止 |
| 6 commit、push、PR | 包 commit（2.3）→ `git push -u origin HEAD` → 開 PR 選項為開：沒有連續包 PR → 開（5.9）；有 → `/pr-delivery`「連續包進度」 | push 成功；PR 有 URL 或已記錄無法建立的原因 |
| 7 下一包 | 本次執行已做滿 N 包 → Step 8；否則回 Step 4 | 已決定下一步 |
| 8 收尾 | 有未 push 的 commit → push；開 PR 選項為開、有包 commit、沒有連續包 PR → 開 PR（5.9）；`/change-report`（預設範圍 merge-base..HEAD）；有 PR → `/pr-delivery`「連續包收尾」；清除標記；回報 | 回報列出：每個包 commit 的 hash 與 ID 結論、終止類別、剩餘任務與原因、無法建立 PR 時的完整標題與 body；建議需要時跑 `/refactor-scan` |

### 5.4 續跑表

| 狀態（從上往下，命中即停） | 從哪一步 |
|---|---|
| 本對話中連續包正暫停等使用者回覆，使用者這則是回覆 | 回到暫停處 |
| 本對話中有本次連續包的確認紀錄、目前分支有標記、工作區乾淨 | Step 4 |
| 其他（新 session、壓縮後找不到確認紀錄、工作區不乾淨、不在連續包分支） | Step 1 |

### 5.5 Step 1 檢查清單

1. **追蹤目錄**：使用者給的，或 `/resolve-tracking-dir`。後者回報「全部收尾」時，仍繼續第 2 項（可能有未 push 的包或未開的 PR）。
2. **找回連續包**：

   ```bash
   git fetch origin --prune   # 沒有 remote → 跳過並在卡片註明
   git log --branches --remotes --not origin/<base> \
     -E --grep="^Package-Loop(-WIP)?: <追蹤目錄>$" --format=%H
   git branch -a --contains <每個 commit>   # remotes/origin/X 與 X 視為同一個；排除 base
   ```

   - 淺層 clone 找不到 merge-base → `git fetch --deepen=200` 後重試。
   - 結果：沒有 → 新的連續包；一個分支 → 依 5.10 決定如何接手；兩個以上 → 列入確認卡請使用者指定。
3. **未完成的包**：工作區不乾淨，或 `merge-base..HEAD` 中最後一個包 commit 之後還有其他 commit → 列入確認卡，選項見 5.8。
4. **PARTIAL／FAIL**：追蹤目錄中結論為 PARTIAL 或 FAIL 的任務（README `[⚠️]`／`[❌]`，或任務檔驗收說明的整體結論）→ 列入確認卡：繼續（依賴它們的任務會卡住）／已手動修好，重新驗收（對它們跑 `/us-acceptance-check` 並照 close-loop C4 回填）／停止。
5. **環境與分支**：環境判定照 `next-package/reference.md`「二、分支」的「是否為雲端開發環境」；分支計畫照 5.10。只取這兩部分，不套用該節的「交付」表與「工作區髒且會擋切換」列。
6. **既有 PR**：開 PR 選項為開時，查目前分支（與找回的分支）的開啟中 PR（工具優先順序同 `/pr-delivery` Step 4）。有不是連續包 PR 的 PR → 列入確認卡，選項見 5.9。
7. **本機設定檔**：`.claude/settings.local.json` 等本機設定檔未被忽略 → 加進 `.git/info/exclude`（本機、不進版控），在卡片註明。

### 5.6 終止與暫停

| 類別 | 條件 | 動作 |
|---|---|---|
| 正常完成 | `/next-package` 回「全部完成」 | Step 8 |
| 達到上限 | 本次執行已做滿 N 包 | Step 8 |
| 有剩餘 | `/next-package` 回「無可動工」 | Step 8，回報剩餘任務與原因 |
| 中止 | `/next-package` 回「包內中止」（含 `/fix` 暫停轉達）；本包任一 ID 結論為 FAIL，或為 PARTIAL 且不只是 🔍 造成；5.7 任一檢查失敗；push 被拒或與遠端衝突 | 不做包 commit；保留標記；有連續包 PR → 「連續包進度」寫中止紀錄；雲端 → 詢問是否 push `wip` commit（容器回收後未 commit 的改動會遺失）；回報下次怎麼接 |
| 暫停 | 下層提問等使用者（例如 `/feature` 判定 Large 進 Plan、grilling、`resolve-tracking-dir` 多候選）；本機在主幹等使用者開分支；5.7 第 3 條缺基準 | 本回合結束、保留標記。使用者在本對話回覆 → 從暫停處接著做；改成重跑 → 走 5.4 |

PARTIAL 只因 🔍（需人工確認）造成 → 不中止：照常 commit，commit body、PR 進度與回報列出待人工確認的 AC。

### 5.7 commit 前檢查

本包內容的定義見 2.3。`<檔案>`＝`git diff --cached --name-only --diff-filter=ACMR <起點>` 中副檔名為 `.js .jsx .ts .tsx .mjs .cjs .vue` 的檔案。任一失敗 → 中止。

0. **沒有進展**：本包的 ID 與「已完成的 ID」（2.3）沒有重疊。
1. **回填完整**：本包每個 ID 的任務檔都有「驗收說明」；有 Checklist 的目錄，每個 ID 那一行已照 close-loop C4 回填。
2. **測試**：
   - 先單獨跑「預期紅清單」（5.11）中的測試檔，每支都要失敗，且失敗原因與其驗收說明記錄的一致。
   - 再對 `<檔案>` 跑相關測試並排除預期紅清單，全部要綠：Jest `npx jest --ci --passWithNoTests --findRelatedTests <檔案> --testPathIgnorePatterns <預期紅檔案>`；Vitest `CI=true npx vitest related --run --passWithNoTests <檔案> --exclude <預期紅檔案>`；其他 runner 用專案的測試指令；沒有測試 runner 或 `<檔案>` 為空 → 略過並在回報寫「無」。
3. **lint、typecheck**：
   - lint：對 `<檔案>` 用不改檔的方式執行（ESLint 直接 `npx eslint <檔案>`；`vue-cli-service lint` 加 `--no-fix`）。typecheck：`package.json` 的 `typecheck`／`type-check` script，沒有則有 `tsconfig.json` 時跑 `npx tsc --noEmit`；都沒有 → 略過並寫「無」。
   - 跑完 `git status --porcelain` 與跑之前不同 → 中止（工具改了檔）。
   - 基準：Step 4 開始時（工作區乾淨）對全專案 typecheck 與 `<檔案>` 的 lint 各跑一次，結果存到 `$(git rev-parse --git-path package-loop)/<分支名>-baseline.txt`。比對鍵是「檔案＋規則或錯誤碼＋訊息」，不含行號。出現基準沒有的錯誤 → 失敗。
   - 沒有基準（5.8 的接續或補包、基準檔遺失）→ 暫停：列出 `<檔案>` 上的 lint 錯誤與全部 typecheck 錯誤，請使用者確認是否可以 commit。
4. `git diff --cached --check <起點> -- . ':(exclude)*.md'` 無錯誤。
5. **新增檔案**（`--diff-filter=A`）沒有：`.env`、`.env.*`（`.example`、`.sample`、`.template` 結尾除外）；私鑰（`*.pem`、`*.key`、`id_rsa*`）；`node_modules/`、`dist/`、`.next/`、`.nuxt/`、`.output/`、`coverage/` 底下的檔案；大於 1 MB 的非文字檔（lockfile 除外）。
6. **每包審查**開啟時：`/independent-review` 標的為本包內容；有任何 P0/P1 → 中止（v1 不自動修程式碼）。

### 5.8 未完成的包（reference）

觸發：5.5 第 3 項。出示改動清單與起點之後的 commit 清單，讓使用者選，在 Step 3 分支就緒後執行：

| 情況 | 選項 |
|---|---|
| 只改了追蹤目錄或 spec 文件，且沒有任何任務檔新增或修改「驗收說明」 | 先 commit 成文件 commit（不帶 trailer）／停止 |
| 其他 | **接著做**：保留改動直接進 Step 4，`/next-package` 會把還沒有驗收說明的任務接著做完；**補成包 commit**（起點之後至少有一個任務新增或修改了驗收說明才提供）：本包 ID＝這些任務，跑 5.7（第 3 條走「沒有基準」）後 commit；**停止** |

使用者明確說要丟棄時才丟棄。

### 5.9 PR（reference）

- 標題：`<目錄 slug>：連續包`；有 ticket 時前綴 ticket。body 骨架：

```markdown
## 連續包計畫

- **目錄**：
- **選項**：最多 N 包／每包審查
- **狀態**：進行中（已完成 k 包）

## 已完成的包

- [x] US-001 PASS、US-002 PREPARED（commit abc1234）

## 待人工確認

- 無

## 中止紀錄

- 無
```

- 開 PR 由 `/package-loop` 呼叫 `/pr-delivery`「連續包開 PR」，標題與 body 由本技能提供。
- 目前分支已有不是連續包 PR 的 PR → 確認卡選項：**收編**（把它的 body 改成上面骨架，原 body 移到最後「原 PR 說明」段）／**本次不開 PR**／**停止**。
- 沒有 PR 工具（`/pr-delivery` 只能輸出 body）→ 記錄原因，本次執行把開 PR 選項改為不開，Step 8 回報完整標題與 body。

### 5.10 分支接手（reference）

| 狀況 | 動作 |
|---|---|
| 系統提示指定開發分支，且就是找回的連續包分支，或沒有找回 | 用指定分支（不存在就從目前 HEAD 建立） |
| 系統提示指定開發分支，但找回的連續包分支是另一個 | 確認卡選項：**接手**——在指定分支上 `git merge --ff-only origin/<找回的分支>`（指定分支相對 base 不能有自己的 commit，否則不可接手），之後在指定分支上繼續，新 PR body 註明取代舊 PR，回報請使用者關閉舊 PR／**停止** |
| 沒有指定分支、找回一個連續包分支 | checkout 它（本機沒有就從 `origin/<分支>` 建立） |
| 沒有指定分支、沒有找回、雲端在主幹 | `/new-branch-cloud-agent` |
| 沒有指定分支、沒有找回、本機在主幹 | 暫停：請使用者自行開分支（有 JIRA 用 `/new-branch-feature`），回覆後重新檢查 |
| 沒有指定分支、沒有找回、已在非主幹分支 | 確認卡上問：沿用目前分支／停止 |

### 5.11 預期紅清單（reference）

追蹤目錄中結論為 PREPARED 的任務，若「依賴它的實作任務」尚未 PASS（不論是不是本包），它驗收說明記錄的測試檔就在預期紅清單中。實作任務 PASS 之後，那些測試檔自動移出清單、照一般規則要綠。

### 5.12 自動權限邊界

- 可自動：5.5 的唯讀檢查與 `git fetch`；寫 `.git/info/exclude`；5.10 中確認過的分支動作（含 `--ff-only` merge）；設定與清除標記；寫基準檔；跑測試、lint、typecheck；`/resolve-tracking-dir`、`/new-branch-cloud-agent`、`/next-package` 及其下層技能、`/us-acceptance-check`（使用者選了重新驗收時）、`/independent-review`、`/change-report`；在連續包分支上 `git add`、commit（含 `--allow-empty` 的包 commit）、push；`/pr-delivery` 的三種連續包模式。
- 其他都停下：push 到主幹、force push、rebase、非 fast-forward 的 merge、丟棄改動、改 base、跳過或停用測試、把中止的包當成完成、替使用者選確認卡上的選項、未經確認改寫不是連續包 PR 的 PR。

---

## 6. 被呼叫端的改動

### 6.1 `/next-task`

- Step 1：呼叫端附了編排註記 → 直接用註記中的追蹤目錄。
- close-loop C5：「必要時先 `/new-branch-cloud-agent`」改為「必要時開分支（系統指定分支優先）」；末句「交付交給編排層」涵蓋 `/next-package` 與 `/package-loop`。
- C3 不改：`/refactor-scan` 自己會看標記（6.4）。

### 6.2 `/next-package`

SKILL.md 只改：

- Step 0 續跑表最上方加一列：「呼叫者是 `/package-loop`（附編排註記）→ 載入 reference『六』，照該節走」。
- Step 2 加一列：「不受編排，但目前分支有連續包標記 → 停止，提示改用 `/package-loop`，或 `git config --unset branch.<分支>.package-loop` 清除後再跑」。
- Step 6 完成條件加：「受編排時見 reference『六』」。
- 「何時改用」表加：「要連續做完整個目錄 → `/package-loop`（手動）」。
- description 加 `Reachable by /package-loop`。

reference「六、受 `/package-loop` 編排」：

| 項目 | 受編排時 |
|---|---|
| 追蹤目錄 | 用註記中的路徑，不呼叫 `/resolve-tracking-dir` |
| Step 2、3、4 | 略過：不判定環境與分支、不出示卡片、不 scaffold |
| 1.6「種子後沒有同包訊號」 | 種子單獨成包，照常執行 |
| Step 5 | 照常 loop，呼叫 `/next-task` 時附註記；不 push、不更新 PR |
| 4.2 中止 | 照常判定；不更新 PR |
| Step 6 | 只回傳結果 |

回傳結果，依 `resolve-tracking-dir/reference.md`「二、文件形態判讀」的走訪，恰好一種：

1. **本包完成**：鎖定 ID 清單與每個 ID 的結論
2. **包內中止**：命中 4.2 哪一列，每個已處理 ID 的結論
3. **全部完成**：走訪後沒有任何未完成任務（含註明可後補的 P1／P2）
4. **無可動工**：走訪找不到可動工任務，但仍有未完成任務；逐項列出原因（依賴卡住、需簽核、已驗收未通過）

reference「二、分支」的分支動作表最上方加一列：「系統提示指定開發分支 → 使用該分支（不存在就從目前 HEAD 建立），不呼叫 `/new-branch-cloud-agent`」。

### 6.3 `/pr-delivery`

- 觸發表最上方加一列：「目前分支有連續包標記 → 載入 [package-loop.md](package-loop.md)，照該檔，優先於本表其他列」。
- Step 0 第 2 點與「何時不用」的開分支規則：雲端在主幹時，系統提示指定開發分支 → 用它；否則 `/new-branch-cloud-agent`。
- 「何時不用」的紅燈例外、Checklist 的 change-report 例外、「與其他 skill 的關係」各加連續包模式；description 加 `Reachable by /package-loop`。
- 新檔 `pr-delivery/package-loop.md`：

| 呼叫情況 | 動作 |
|---|---|
| 呼叫者是 `/package-loop`，模式「連續包開 PR」 | 跳過 `/change-report` 與 Step 2；用呼叫端提供的標題與 body 建 draft PR；本分支已有連續包 PR → 改走「連續包進度」 |
| 呼叫者是 `/package-loop`，模式「連續包進度」 | 只更新 body 的「狀態」「已完成的包」「待人工確認」「中止紀錄」四段 |
| 呼叫者是 `/package-loop`，模式「連續包收尾」 | 跑 `/change-report`，照一般流程更新 body，保留「連續包計畫」「已完成的包」「待人工確認」「中止紀錄」四段 |
| 使用者最新一則訊息直接打 `/pr-delivery` | 照一般流程執行；PR body 已有上述四段時保留 |
| 其他（雲端自動交付、實作技能收尾、`/next-task` 收尾、`/next-package` scaffold） | 不執行，回報一句「本分支由 `/package-loop` 處理交付」 |

  連續包模式不受「測試紅燈不交付」限制：`/package-loop` 已做 commit 前檢查，預期紅清單是合法狀態。

### 6.4 `/refactor-scan`

開頭加一句：「目前分支有連續包標記，且使用者最新一則訊息不是直接打 `/refactor-scan` → 不執行，回報一句『連續包進行中，收尾時再評估』」。description 的 Reachable by 不變。

### 6.5 `resolve-tracking-dir/reference.md` §1.3

前綴清單加 `claude/`；`claude/` 開頭的分支比照 `cursor/` 去掉尾端隨機後綴（`-` + 4～6 位英數）。

### 6.6 其他

- `/independent-review`：description 的 Reachable by 改為 `/review-fix`、`/test-audit`、`/package-loop`；第 20 行「`/ticket-to-ai-spec` 產出 spec 後會自動呼叫本 skill」改為「經 `/review-fix` 呼叫」；「與其他 skill 的關係」加「標的是文件且想自動修 → `/review-fix`」。
- `/new-branch-cloud-agent`、`/resolve-tracking-dir`、`/change-report`：description 的 Reachable by 加 `/package-loop`。`new-branch-cloud-agent` 使用時機加「`/package-loop` 在雲端主幹、沒有系統指定分支時」；`change-report` 使用時機加「`/package-loop` 收尾」。

---

## 7. 驗收條件

### `/review-fix`

- [ ] AC-R1：沒有 `disable-model-invocation`；description 含「審查並修正」「review 完直接修」、「只要報告 → /independent-review」與 Reachable by。
- [ ] AC-R2：3.3 表格逐字包含：「正確寫法有權威出處」的三種來源、「同一事實兩處寫法衝突且沒有權威出處 → 需要決策」、「矛盾源自需求本身 → 需要決策」、「歸類不確定 → 需要決策」。
- [ ] AC-R3：Step 2 歸類每一條 finding（不分等級）；既有程式碼問題交回時含所有等級。
- [ ] AC-R4：只有「文件本身錯」的 P0/P1 進入修正與驗證；最多兩輪；新引入的問題不分輪次一律還原並改列需要決策。
- [ ] AC-R5：每輪有修前、修後快照；Step 6 對原始快照自查，多餘差異還原。
- [ ] AC-R6：驗證後檢查標的、Step 0 清單內檔案的雜湊、清單外沒有新檔。
- [ ] AC-R7：不能開 sub-agent 時所有 P0 列入需要決策。
- [ ] AC-R8：回報有五個固定清單，清單 2 與 3、4 以「呼叫端有沒有落地規則」區分；完成條件涵蓋 Step 1 與每次 Step 4 的所有 finding。
- [ ] AC-R9：權限邊界兩邊都有；寫明報告與快照不寫進專案及原因；標的含程式碼檔時停止。

### 產出者

- [ ] AC-P1：`/ticket-to-ai-spec` Step 10 呼叫 `/review-fix`，保留「無實質變更不重跑」，「無程式碼環境」作為降級說明傳入。
- [ ] AC-P2：強相關／弱相關判準只在 `/ticket-to-ai-spec`；`/review-fix` 不含這兩個詞。
- [ ] AC-P3：Step 11 保留「無法判斷 → 第 7 節」；需要決策寫進第 7 節標「待決策」；Step 13 在 Ticket 矛盾時先建議 `/grilling`。
- [ ] AC-P4：總覽、Output Format、File Output、Checklist、`reference-output.md` 兩處與新 Step 10/11 一致。
- [ ] AC-P5：`/user-stories` 只在使用者要求時呼叫 `/review-fix`。

### `/package-loop`

- [ ] AC-L1：`disable-model-invocation: true`；SKILL.md 含 5.1 列的六項，reference.md 含另外六項，SKILL.md 對每個 reference 項目有一句指標。
- [ ] AC-L2：等候確認時無 commit、無 push、無 PR、未呼叫 `/next-package`、未設標記。
- [ ] AC-L3：每包恰好一個帶 2.3 trailer 的包 commit；本包內容以「上一個包 commit 或 merge-base」為起點；commit 前跑完 5.7 第 0～5 條（每包審查開啟時含第 6 條）；任一失敗不做包 commit。
- [ ] AC-L4：已完成的 ID 與找回連續包都限定在 `merge-base..HEAD`／`--not origin/<base>`；本機與遠端同名分支視為一個。
- [ ] AC-L5：終止與暫停表有正常完成、達到上限、有剩餘、中止、暫停五類，每類有動作；只因 🔍 的 PARTIAL 不中止。
- [ ] AC-L6：續跑表三列；其他情況一律回 Step 1。
- [ ] AC-L7：Step 1 檢查清單七項都有；需要使用者決定的項目都在確認卡上有選項，且在 Step 3 分支就緒後才執行。
- [ ] AC-L8：預期紅清單跨包定義（5.11）；測試先單獨確認預期紅，再排除它們跑相關測試。
- [ ] AC-L9：lint 不改檔、跑完檢查 `git status`；基準存在 `git rev-parse --git-path` 下，比對鍵不含行號；沒有基準時暫停詢問。
- [ ] AC-L10：新增檔案檢查照 5.7 第 5 條，含 `.example` 與 lockfile 例外。
- [ ] AC-L11：5.9 的三種既有 PR 情況、5.10 的六種分支情況都有動作；接手只用 `--ff-only`。
- [ ] AC-L12：雲端中止時詢問 `wip` commit；`wip` 只帶 `Package-Loop-WIP`，找回時算進、已完成的 ID 不算；續跑時由 5.5 第 3 項處理。
- [ ] AC-L13：標記在 Step 3 設定、只在 Step 8 清除。
- [ ] AC-L14：權限邊界照 5.12。

### 被呼叫端

- [ ] AC-N1：`/next-package` 的受編排差異只在 reference「六」；SKILL.md 只有 6.2 列的五處改動；受編排判定是「呼叫者是 `/package-loop`」。
- [ ] AC-N2：`/next-package`、`/next-task`、`/pr-delivery`、`/refactor-scan` 新增的文字都以「呼叫者是 `/package-loop`／附編排註記」或「有連續包標記」為條件；「系統指定分支」一列除外。沒有這些條件時，既有規則文字未被改寫。
- [ ] AC-N3：`/next-package` 受編排時，1.6 無同包訊號 → 單件成包；回傳 6.2 四種結果之一。
- [ ] AC-N4：`/pr-delivery` 觸發表最上方是連續包標記列；`package-loop.md` 涵蓋 6.3 表中五種呼叫情況。
- [ ] AC-N5：`/refactor-scan` 有標記時除非使用者直接打它，否則不執行。
- [ ] AC-N6：`/next-package` 不受編排但有標記時停止並提示。
- [ ] AC-N7：`next-package/reference.md`、`pr-delivery`、close-loop C5 的「系統指定分支優先」文字一致；`resolve-tracking-dir` §1.3 支援 `claude/` 前綴與後綴。

### 全域

- [ ] AC-G1：所有跨技能相對連結可解析。
- [ ] AC-G2：README 新增 `/package-loop` 安裝群組＝現有 next-package 群組加 `package-loop`、`independent-review`、`refactor-scan`、`us-acceptance-check`；`/review-fix` 群組＝`review-fix`、`independent-review`、`ticket-to-ai-spec`、`user-stories`。
- [ ] AC-G3：README 技能表標示 `package-loop` 為手動；建議鏈結加兩條新流程。
- [ ] AC-G4：完成後跑獨立審查（含 `writing-great-skills` 觀點），沒有未處理的 P0/P1。

---

## 8. 風險與待實測

| # | 項目 | 目前做法 |
|---|---|---|
| R1 | 長連續包撐爆對話 | 狀態全在 git；壓縮或換 session 後回 Step 1 |
| R2 | 每包交給 sub-agent 可省主線 context | 不做：sub-agent 不能問使用者，也通常不能再開 sub-agent |
| R3 | 預期紅清單的測試會被 push，CI 可能紅 | 沿用 `/next-package` 現況；PR 寫明 PREPARED |
| R4 | PARTIAL（非 🔍）一律中止可能太保守 | v1 中止；v2 再看能否判斷包間依賴 |
| R5 | 每包審查發現 P0/P1 只能中止 | v2：交給 `/fix` 修，再驗證 |
| R6 | 下層技能每件仍會跑一次 `/change-report` | 只是報告，不影響正確性；接受 |
| R7 | 同一目錄同時跑兩個連續包 | 不支援（N4）；確認卡寫明 |
| R8 | 「loop /next-package」這類說法可能觸發內建 `/loop` | README 與 `/next-package`「何時改用」表指向 `/package-loop` |
| R9 | 中止後標記仍在 | 中止回報寫明：重跑 `/package-loop`，或 `git config --unset` 清除 |
| R10 | 既有缺口：`/user-stories` 檔名不一定符合 `resolve-tracking-dir` 的合法目錄規則 | 另案；找不到目錄時照 `resolve-tracking-dir` 回報 |
| R11 | **待實測**：user-invoked 技能在對話壓縮後，本體是否仍在 context | 實作後先在 Claude Code 與 Cursor 各測一次；若不保留，5.4 第 1、2 列改為「一律請使用者重打 `/package-loop`」 |
| R12 | **待實測**：平台或 hook 在回合結束時自動 commit／push | 2.3 的本包內容以起點計算，這類 commit 會被收進同一包；實作後實測一次 |
| R13 | **待實測**：Claude Code 雲端能否 push 到非指定分支 | 5.10 一律在指定分支上 fast-forward 接手，不 push 別的分支 |
