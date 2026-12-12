# Spec：技能串接工作流（`/review-fix`、`/package-loop`）

> 狀態：已實作（`review-fix`、`package-loop` 與第 0.3 節所列改動皆已落地；審查歷程與未決項見第 9 節）。本檔只描述要做什麼與驗收條件，不是技能本體。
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
| 連續包分支 | 包 commit 所在的分支 |
| 連續包標記 | 2.1 的 git config 值 |
| 包 commit | 帶 `Package-Loop` trailer 的 commit（2.3），一包一個 |
| 連續包 PR | body 含「## 連續包計畫」的 PR（draft 或 ready 都算） |
| base | `origin/HEAD` 指向的分支；沒有就依序取存在的 `origin/main`、`origin/master`、`origin/develop`；沒有 remote 就用本機同名分支 |
| 主幹 | base 分支，以及名為 `main`、`master`、`develop` 的分支（本機或 remote） |
| 起點 | `git log --first-parent <base>..HEAD` 中最新的包 commit；沒有就是 `git merge-base <base> HEAD` |
| 本包內容 | `git diff --cached <起點>`：起點之後的所有 commit（含 `wip`、合併）加上暫存區 |
| 確認卡 | 開跑前的 gate，同 `/next-package` Step 3 的作用 |

### 0.2 已定案的決策

| # | 決策 |
|---|---|
| D1 | 連續包 PR 在第一個包 commit push 之後才開，不用空 commit。可能被回收的環境（5.5 第 5 項）預設開；本機預設不開；系統提示禁止「未經要求開 PR」時預設不開。都可在確認卡上改 |
| D2 | 擋住下層自行交付與自行詢問：守門放在**被呼叫端**——`/pr-delivery` 與 `/refactor-scan` 看到連續包標記，且呼叫者是其他技能時不執行。不改 `/feature`、`/fix`、`/adjust`、`/refactor` |
| D3 | `/review-fix` 獨立成技能 |
| D4 | 工作區不乾淨或有未收進包 commit 的內容 → 確認卡上列出，使用者選繼續（併進下一包）或停止；不自動丟棄 |
| D5 | 所有狀態從 git 推導（標記、trailer、本包內容），不存對話以外的狀態檔；換 session 也能接續 |
| D6 | 分支處理由 `/package-loop` 自己負責；不改 `/next-package`、`/pr-delivery` 的環境判定與分支規則 |

### 0.3 Impacted Areas

| 檔案 | 變動 |
|---|---|
| `.claude/skills/review-fix/SKILL.md` | 新增 |
| `.claude/skills/package-loop/SKILL.md`、`reference.md` | 新增 |
| `.claude/skills/ticket-to-ai-spec/SKILL.md` | 總覽、Step 10、Step 11、Step 13、Output Format、File Output、Checklist |
| `.claude/skills/ticket-to-ai-spec/reference-output.md` | 第 7 節新增條件；`-issues.md` 模板說明中的 `/independent-review` 改為 `/review-fix` |
| `.claude/skills/user-stories/SKILL.md` | 新增選用 Step 5 |
| `.claude/skills/next-package/SKILL.md` | description 加一句 `Reachable by /package-loop.`；Step 0 兩列；Step 1 第 1 點與 Step 6 開頭的受編排條件；「何時改用」表 |
| `.claude/skills/next-package/reference.md` | 新增「六、受 `/package-loop` 編排」 |
| `.claude/skills/next-task/SKILL.md` | Step 1 用註記中的目錄 |
| 下列技能的 description「Reachable by」 | 加 `/package-loop`（`next-package` 沒有 Reachable by 子句，新增一句）：`next-package`、`pr-delivery`、`change-report`、`us-acceptance-check`、`resolve-tracking-dir`、`new-branch-cloud-agent`、`independent-review` |
| `.claude/skills/pr-delivery/SKILL.md`、新增 `pr-delivery/package-loop.md` | 觸發表最上方一列指標；「與其他 skill 的關係」一列 |
| `.claude/skills/refactor-scan/SKILL.md` | 開頭一句標記判定 |
| `.claude/skills/independent-review/SKILL.md` | description 的 Reachable by 把 `/ticket-to-ai-spec` 換成 `/review-fix`；正文「`/ticket-to-ai-spec` 產出 spec 後會自動呼叫本 skill」改為經 `/review-fix`；「與其他 skill 的關係」 |
| `README.md` | 安裝群組（含 `ticket-to-ai-spec` 群組加 `review-fix`）、技能表（含手動標示）、建議鏈結 |

不動：`wrap-up`、`/feature`、`/fix`、`/adjust`、`/refactor`、`/independent-review` 流程本體；`resolve-tracking-dir`、`new-branch-cloud-agent`、`change-report`、`us-acceptance-check` 只改 description 的 Reachable by；`close-loop.md` 的 C1 已在 0.4 前置修正完成，不再改。

### 0.4 前置修正（既有技能，已隨本 PR 完成）

審查中發現、且會影響連續包正確性的既有技能缺陷，已先修正；新技能的實作以修正後的行為為前提：

| # | 修正 | 檔案 |
|---|---|---|
| 1 | 「完成」的定義統一（只剩已驗收未通過任務時，Step 2 回報卡住清單與已驗收未通過清單並停止）：已有驗收說明且整體結論為 PASS／PREPARED（舊檔沒有結論行也算）才算完成；PARTIAL／FAIL 不算完成、不重做，列為「已驗收未通過」 | `next-task/SKILL.md`、`resolve-tracking-dir/reference.md` |
| 2 | close-loop C1 排除預期紅燈檔（PREPARED 且依賴它的任務都還沒驗收者；但當前任務本身依賴它時不排除，必須轉綠），不對刻意紅的測試呼叫 `/fix`；Jest 加 `--ci`、Vitest 加 `CI=true` | `next-task/close-loop.md` |
| 3 | 認得 Claude Code 雲端：「系統提示指定開發分支」算雲端訊號、使用指定分支；`claude/` 分支可比對 token；`new-branch-cloud-agent` 遵從指定名稱；stash 後立即 pop | `next-package/reference.md`、`pr-delivery/SKILL.md`、`new-branch-cloud-agent/SKILL.md`、`resolve-tracking-dir/reference.md` |
| 4 | 切包規則一致：移除「走訪順序上相鄰」訊號與「無訊號 → 建議 /next-task」列；種子沒有夥伴就單件成包 | `next-package/reference.md` |
| 5 | `/user-stories` 存檔路徑與檔名符合合法目錄規則（已由 main 上的 #12 先行修正，本 PR 沿用） | `user-stories/SKILL.md` |

---

## 1. 目標與非目標

### 目標

- G1：寫完規格或 US 後，一次觸發就能跑完「審查 → 修文件本身的 P0/P1 → 驗證」。
- G2：一次確認後，連續做完一個追蹤目錄內所有可動工的任務，每包一個包 commit 並 push。
- G3：連續包在對話壓縮、換 session、換容器後，都能從 git 狀態接續。`/review-fix` 中斷後從頭重跑。

### 非目標

- N1：不做通用 pipeline 引擎。
- N2：v1 的 `/review-fix` 只修文件。
- N3：不做「一包一張 PR」或疊加 PR。
- N4：不支援同一追蹤目錄同時跑兩個連續包。
- N5：v1 不自動修程式碼層級的審查發現（每包審查只能中止）。

---

## 2. 連續包狀態（定義寫在 `package-loop/SKILL.md`）

### 2.1 連續包標記

```bash
git config branch.<分支名>.package-loop "<追蹤目錄>"   # 設定
git config --get "branch.$(git branch --show-current).package-loop"   # 有值＝本分支在連續包中
git config --unset branch.<分支名>.package-loop        # 清除
```

- 存在本機 `.git/config`，不進版控。detached HEAD 視為沒有標記。
- Step 3 設定；只在 Step 8 清除，且 Step 8 的完成條件要驗證已清除。
- `/pr-delivery`、`/refactor-scan`、`/next-package` 可以單獨安裝，所以各自寫上第二行這同一個指令（AC-N7 驗證字面相同）。

### 2.2 編排註記

`/package-loop` 呼叫 `/next-package` 時附上：

```text
【編排註記】本回合受 /package-loop 編排。
追蹤目錄：<追蹤目錄>
```

- `/next-package` 只有在**呼叫者是 `/package-loop`** 時才算受編排；使用者直接打 `/next-package` 一律不算。
- 受編排的 `/next-package` 呼叫 `/next-task` 時把註記原文往下附。`/next-task` 只用它取追蹤目錄。
- **預期紅清單**沿用 `next-task/close-loop.md` C1 的定義（單一來源；本技能於 5.7 第 2 條 commit 前套用）。

### 2.3 包 commit

```text
<type>(<目錄 slug>): <本包目的一句話>

US-001 PASS
US-002 PREPARED
US-004 PARTIAL（待人工確認：AC-3）

Package-Loop: <追蹤目錄>
Package-IDs: US-001, US-002, US-004
```

- trailer 放在訊息最後一段（與平台要求的其他 trailer 同段）。讀取一律用 `git log --format='%H%x09%(trailers:key=Package-Loop,valueonly,separator=)'` 後做**字串完全相等**比對，不用 regex。
- `<追蹤目錄>`：repo 根目錄起的相對路徑，不帶結尾 `/`。
- **本包 ID**＝本包內容中，**追蹤目錄底下**任務檔「驗收說明」區塊有新增或修改的任務。結論取自驗收說明的 `**整體結論**` 行；沒有該行但有 `PREPARED：` 行（close-loop C2 的格式）→ PREPARED。
- 本包 ID 為空的包 commit（5.7 第 0 條）寫 `Package-IDs: -`。
- type 依 `/next-package` 回傳的分派技能（6.2），由上而下命中即用：`/feature` → `feat`；`/fix` → `fix`；`/refactor` → `refactor`；測試技能 → `test`；其餘（含 Step 3 重新驗收、只有文件）→ `docs`。
- `wip` commit（5.6）只帶 `Package-Loop-WIP: <追蹤目錄>`，用來找回分支，不算包 commit。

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

### 3.3 分流（triage：每一條 finding 都歸類，不分等級）

等級對照：`/independent-review` 對規格另用 CRITICAL／IMPORTANT／SUGGESTION／NIT；本技能視 CRITICAL＝P0、IMPORTANT＝P1、SUGGESTION＝P2，NIT 併入 3.7 清單 5。

| 類別 | 判準 | 處理 |
|---|---|---|
| 文件本身錯 | 只改標的文件就能解、不需要選擇產品行為，且正確寫法有**外部權威出處**：呼叫端素材（例如 Ticket 原文），或文件明說是「既有」、在 repo 中只有一個對應的事實。例：與 Ticket 原文抄寫不一致；文件說「沿用既有的 `src/api/coupon.ts`」但寫成 `src/api/cupon.ts` | P0/P1：自動修並驗證。P2：只列出 |
| 既有程式碼問題 | 問題在現有 codebase。例：spec 假設既有的 API 不存在、既有 bug 會擋驗收、盤點時發現的其他程式碼問題 | 不修 |
| 需要決策 | 其他一切：修法有兩種以上都合理；文件內兩處寫法衝突；會改變範圍、行為、MVP、AC 期望值；矛盾源自需求本身；文件寫的是本次新建的東西 | 不修；源自需求本身的標「需求矛盾」 |

**歸類不確定 → 需要決策。**

### 3.4 流程

| Step | 動作 | 完成條件 |
|---|---|---|
| 0 快照 | `mktemp -d` 建專案外暫存目錄，複製每個標的檔為「原始快照」。在 git repo 內時，另記下 `git status --porcelain -uall` 中**標的以外**每個條目與其檔案雜湊（不在 git repo 內 → 不記，Step 5 只比對標的） | 快照（與雜湊清單）都在 |
| 1 審查 | 能開 sub-agent → 呼叫 `/independent-review`，標的與額外素材照 3.2；它結尾的「後續建議」由本技能取代。不能開 → 3.6 | 拿到報告，或已走 3.6 |
| 2 分流 | 每條 finding 照 3.3 歸類，附一句理由 | 每條都恰好一類 |
| 3 修正 | 只修「文件本身錯」的 P0/P1。每條 finding 的修改記為一組段落（對照原始快照）。改完記下每個標的的雜湊 | 每條都已修並記下段落；標的雜湊已記 |
| 4 驗證 | 開**一個**全新 sub-agent，唯讀。給它：標的路徑、修正的 finding 清單、`diff -u <原始快照> <標的>`。要它逐條判「已修／未修」，並列出 diff 新引入的問題各由哪條 finding 的修改造成。呼叫失敗 → 把所有標的還原為原始快照，已修的 finding 改列需要決策並標「未經驗證，已還原」，跳到 Step 6 | 每條都有判定；或已全部還原 |
| 5 收斂 | 先檢查驗證者沒動檔：標的雜湊與 Step 3 記下的一致、Step 0 清單的雜湊不變、沒有新條目；有異常 → 停止並回報使用者（不自行復原）。再處理：判「未修」或造成新問題的 finding → 把它那組段落還原為原始快照的內容，改列需要決策並標「自動修正未通過驗證，已還原」；還原的段落若也含其他 finding 的修改，那些 finding 一併改列並標同一句。驗證時的其他新發現 → 照 3.3 歸類，不再修（文件本身錯的 P0/P1 改列需要決策並標「驗證時新發現」） | 每條都有去處 |
| 6 收尾 | `diff -u <原始快照> <標的>` 自查：每段差異都對應到清單 1 的一條 finding，多出來的還原。刪除暫存目錄。交出 3.7 回報 | 回報已交出；暫存目錄已刪 |

`/independent-review` 中途停下來問使用者 → 本技能也暫停，轉達問題。

### 3.5 自動權限邊界

- 可自動：暫存目錄與快照；呼叫 `/independent-review`；開一個驗證 sub-agent；修改標的中「文件本身錯」P0/P1 的段落；Step 5、6 的還原。
- 其他都停下。

### 3.6 不能開 sub-agent 時

判定：本回合沒有可用的 sub-agent 工具，或呼叫失敗。主線做一次自我審查，報告開頭標註「非獨立審查（同脈絡）」，**不自動修任何東西**：「文件本身錯」的 P0/P1 改列需要決策並標「未經獨立審查」。

### 3.7 回報

固定五個清單，空的寫「無」：

1. 已修（驗證通過）：每條附 finding 與修改位置
2. 交回呼叫端（呼叫端有落地規則時）：既有程式碼問題（各等級）、需要決策（含標籤）
3. 既有程式碼問題（沒有落地規則時）
4. 需要決策（沒有落地規則時，含標籤）
5. 文件本身的 P2（只列出）

清單 2～5 的每一條保留審查報告中的證據（檔案路徑與行號、引用），呼叫端落地時要用。另附：是否走 3.6、呼叫端傳入的降級說明。

### 3.8 狀態

報告與快照不寫進專案：寫在追蹤目錄會被 `/next-task` 當任務掃到，寫在 `docs/specs/` 會被 `docs/specs/{KEY}-*.md` 規則抓到。

### 3.9 完成條件

Step 1 與 Step 4 產生的每一條 finding 都恰好在 3.7 的一個清單；Step 6 自查無多餘差異；回報已交出。

---

## 4. 產出者的改動

### 4.1 `/ticket-to-ai-spec`

- **Step 10**：改為呼叫 `/review-fix`。標的是主 spec；額外素材照現有 Step 10（原始 Ticket、第 0 節 Impacted Areas、技術邊界、三項額外查證）。「重跑且無實質變更 → 不重跑」照舊；「無程式碼環境」改為降級說明傳入。`/review-fix` 未安裝 → 照舊呼叫 `/independent-review`（只審不修）。
- **Step 11**：落地 `/review-fix` 交回的項目，判準維持在本技能：
  - 既有程式碼問題（任何等級）：強相關 → 第 7 節；弱相關 → `-issues.md`；無法判斷 → 第 7 節（原規則保留）。
  - 需要決策：原標籤 CRITICAL → 第 7 節，標「待決策」與其標籤；IMPORTANT → 第 6 節「規格與需求灰區」（維持原規則，不擋）；SUGGESTION／NIT → 只留在完成回報。
  - Step 10 原句「不把替換句寫回第 1～5 節」改為「除 `/review-fix` 自動修的『文件本身錯』段落外，不寫回第 1～5 節」；Step 13「接受後才寫回」只適用於需要決策的項目。
- **Step 13**：第 7 節有「待決策」（即 CRITICAL 的需要決策）→ 先建議 `/grilling` 定案、再重跑本技能，之後才 `/user-stories`。
- **行為變更**：`/review-fix` 會自動修改主 spec 的「文件本身錯」段落；完成回報列出被修改的段落。
- 同步更新：總覽、Output Format 對第 7 節的說明、File Output「獨立審查後更新」、Checklist 的 Step 10/11、`reference-output.md` 第 7 節的新增條件與 `-issues.md` 模板說明。

### 4.2 `/user-stories`

- 新增 Step 5（選用）：使用者這次請求有要求審查（例如「拆完順便審查」「審查並修正」）→ 呼叫 `/review-fix`，標的是 Step 4 存好的任務檔，額外素材是 Step 1 的輸入需求文件（作為「文件本身錯」的權威出處）。沒要求 → 略過。
- 沒有落地規則；回報提示「把需要決策的項目確認後寫回對應 US，再開工」。

---

## 5. `/package-loop`

### 5.1 定位

- **user-invoked**（`disable-model-invocation: true`）。description（給人看）：`連續跑 /next-package 直到追蹤目錄做完，每包一個 commit 並 push。`
- 責任分工：

| 層 | 責任 |
|---|---|
| `/package-loop` | 整理狀態、分支與標記、commit 前檢查、包 commit 與 push、同步 PR、中止、收尾 |
| `/next-package` | 一包：切包、loop `/next-task`、包內中止判定（其 4.2） |
| `/next-task` | 一件：選定 → 分派 → close-loop |

- 檔案分工：
  - **SKILL.md**：0.1 名詞中連續包、連續包標記、包 commit、連續包 PR、base、主幹、起點、本包內容、確認卡；第 2 節三項定義；5.2～5.4、5.5 的六項規則摘要、5.6～5.8、5.10、5.11。
  - **reference.md**（SKILL.md 以一句指標指過去）：5.5 第 2 項的找回結果表、5.5 第 5 項的環境與分支細節、5.6 中止時的 `wip` 做法、5.7 第 3 條的起點比對指令、5.9 PR 骨架與同步細節。
- 壓縮後續跑：user-invoked 技能在壓縮後不會重新載入，所以「先讀本檔」的指標放在會重新載入的地方——`/next-package` Step 0 第 1 列（6.2）：受編排但本回合脈絡沒有 `package-loop/SKILL.md` 全文 → 先讀它，讀不到就停止。`/package-loop` SKILL.md 開頭也寫同一句，供未壓縮時參照。

### 5.2 選項

| 選項 | 預設 | 說明 |
|---|---|---|
| 追蹤目錄 | 5.5 第 1 項 | 使用者給路徑就直接用 |
| 最多 N 包 | 不限 | 本次執行做滿 N 個包 commit 就收尾 |
| 開 PR | 見 D1 | 確認卡上可改 |
| 每包審查 | 關 | 開啟時 commit 前對本包內容跑 `/independent-review`（5.7 第 6 條） |

### 5.3 流程

| Step | 動作 | 完成條件 |
|---|---|---|
| 0 續跑 | 三種情況：① 本對話中連續包正暫停等使用者回覆、且使用者這則是回覆 → 回到暫停處。② 本對話（含壓縮摘要）顯示本連續包已確認、正在進行，且目前分支的標記等於該目錄 → 照 5.5 重新整理狀態，但**第 3 項略過**（起點之後的 commit 與工作區改動是本連續包已確認後由 `/next-package` 產生的，不算新的待選項目）；確認卡只在出現其他新的待選項目時才出示，否則直接 Step 4。③ 其他 → Step 1 | 已決定 |
| 1 整理狀態 | 照 5.5 逐項 | 5.5 每項都有結果 |
| 2 確認卡 | 出示：追蹤目錄、base、找回的連續包與已做的分支動作、已處理與未完成的任務、未收進包的內容、PARTIAL／FAIL 任務、5.2 選項值、終止條件摘要、「每包內容由 `/next-package` 依序切出，執行前不再個別確認」 | 等候確認時：無 commit、無 push、無 PR、未呼叫 `/next-package`、未設標記。確認用語同 `/next-package` Step 3；啟動那則已含 `/next-package` Step 0 的略過用語且卡上沒有待選項目 → 卡片照樣出示，直接 Step 3 |
| 3 開工 | ① 需要時開分支或切換（5.5 第 2、5 項）② 設標記 ③ 使用者選了「重新驗收」→ 對那些任務跑 `/us-acceptance-check` 並照 close-loop C4 回填；結果仍為 FAIL → 中止 ④ 有未 push 的 commit → push（照 5.6 push 規則）⑤ 同步 PR（5.9） | 在非主幹分支、已設標記；或已暫停／中止 |
| 4 一包 | 呼叫 `/next-package`，附編排註記 | 回傳 6.2 的四種結果之一，或下層暫停 |
| 5 commit 前檢查 | 進入本步前，脈絡若沒有本檔 5.6／5.7 全文 → 先讀 SKILL.md 與 reference.md。**分支守衛**：目前分支不是主幹、且標記等於追蹤目錄，否則停止（先於任何 `git add`）。照 5.6 決定要不要 commit；要 commit → `git add -A` 後照 5.7 | 已決定 commit 或不 commit；要 commit 時全過或命中中止 |
| 6 commit、push、PR | 包 commit（2.3）→ push（5.6 push 規則）→ 同步 PR（5.9） | push 成功或已照 5.6 處理；PR 已同步或已記錄無法建立的原因 |
| 7 下一包 | 照 5.6 的「之後」欄 | 已決定下一步 |
| 8 收尾 | 分支守衛同 Step 6。有未 push 的 commit → push；同步 PR；`/change-report`（預設範圍）；有連續包 PR → `/pr-delivery`「連續包收尾」；清除標記；回報（含建議跑 `/refactor-scan` 評估整體重構時機） | `git config --get "branch.$(git branch --show-current).package-loop"` 無值；回報列出每個包 commit 的 hash 與 ID 結論、終止類別、剩餘任務與原因、待人工確認項、無法建立 PR 時的完整標題與 body |

**push 規則**：沒有 remote → 不 push，回報「本機 repo 無 remote」，照常繼續。一般 push 用 `git push -u origin HEAD`。

### 5.4 下層暫停

下層提問等使用者（例如 `/feature` 判定 Large 進 Plan、grilling、`resolve-tracking-dir` 多候選）、本機在主幹等使用者開分支、5.7 遇到需要使用者判斷的情況 → 本回合結束，保留標記。可能被回收的環境（5.5 第 5 項）→ 結束前先照 5.6 的 `wip` 做法 commit 並 push。使用者在本對話回覆 → 從暫停處接著做（暫停發生在 Step 3 ② 設標記**之後**才先跑 Step 5 的分支守衛；Step 1～Step 3 ② 之間的暫停，例如請使用者開分支、等候確認卡，回覆後直接接著做，不跑守衛）；改成重打 `/package-loop` → Step 1。

`/fix` 暫停轉達被 `/next-package` 4.2 視為中止（5.6），不是可續跑的暫停：使用者回答後重打 `/package-loop`。

### 5.5 Step 1 檢查清單

依序執行。第 2 項的分支切換在工作區乾淨時於 Step 1 直接做（只限本機可逆動作，不動遠端），第 3～6 項都在切換**之後**的狀態上判讀。開頭先處理淺層 clone：`git rev-parse --is-shallow-repository` 為 true → `git fetch --unshallow`。

1. **追蹤目錄**：依序取第一個有結果的：使用者給的路徑 → 目前分支的標記值 → 目前分支 `<base>..HEAD` 上 `Package-Loop`／`Package-Loop-WIP` 的值 → `<base>` 之外所有分支上這兩個 trailer 的值（先套用第 2 項的「排除主幹」「排除已結案」；一個 → 用它；多個 → 列入確認卡請使用者選）→ `/resolve-tracking-dir`。都沒有 → 照 `/resolve-tracking-dir` 回報並停止。（trailer 在前：新 session 的新分支上沒有痕跡，若先問 resolve，多目錄時可能選錯而丟下前一個 session 的 `wip`。）
2. **找回連續包**（結果表在 reference）：
   - `git fetch origin --prune`（沒有 remote 就略過）。
   - 列出 `git log --branches --remotes --not <base>` 中兩種 trailer 值等於本目錄的 commit，取包含它們的分支。`remotes/origin/X` 與 `X` 合併為同一個候選 X。排除主幹。兩候選指向同一個 commit → 留一個（目前分支優先，其次指定開發分支）；某候選是另一候選的祖先 → 捨棄它。
   - **排除已結案的**：候選分支上有包 commit，且最後一個 `Package-IDs` 非 `-` 的包 commit，其 ID 在 `<base>` 版本的任務檔都已有驗收說明 → 視為已合併（含 squash），不算。**沒有包 commit 的候選（只有 `wip`）一律不算已結案。**
   - 結果與動作：

   | 結果 | 動作 |
   |---|---|
   | 沒有 | 新的連續包 |
   | 一個，就是目前分支 | 沿用。本機只落後 `origin/X` → `git merge --ff-only origin/X`；本機與 `origin/X` 分歧 → 不動，留給 Step 3 ④ 的 push 規則處理。**任何情況都不 reset 本機 commit** |
   | 一個，不是目前分支，系統提示沒有指定開發分支 | 工作區乾淨 → checkout（本機沒有就從 `origin/X` 建立）；不乾淨 → 不切換，確認卡選項：忽略，在目前分支開新連續包／停止（請先自行處理改動） |
   | 一個，系統提示指定了另一個開發分支 | 工作區乾淨、指定分支相對 base 沒有自己的 commit、且 `origin/<指定分支>` 不存在或是 `X` 的祖先 → `git checkout -B <指定分支> X`（接手；X 取本機與 `origin/X` 中較新的那個，兩者分歧時列入確認卡），確認卡註明「新 PR 取代舊 PR，請關閉舊 PR」；否則不切換，確認卡選項：忽略，開新連續包／停止 |
   | 兩個以上 | 不切換；列入確認卡請使用者指定，選定後在 Step 3 ① 照上列對應那列切換 |

   - 每種找回結果的確認卡都附「忽略，開新連續包」選項；已在 Step 1 切換過分支而使用者選它 → Step 3 ① 先切回原分支。
3. **未收進包的內容**：工作區不乾淨，或起點之後有 commit → 確認卡列出改動與 commit，選項：繼續（全部併進下一包）／停止。只有本機設定檔（`.claude/settings.local.json`）時，不算未收進包的內容，改為加進 `.git/info/exclude`；它已被追蹤時改為提示使用者。
4. **PARTIAL／FAIL**：追蹤目錄中整體結論為 PARTIAL 或 FAIL 的任務 → 確認卡列出。
   - 驗收說明的改動**已在包 commit 或 base 上**的：選項：繼續（依賴它們的任務會卡住）／已手動修好，重新驗收／停止。
   - 驗收說明的改動**還在本包內容中**的 FAIL（上次中止留下的）：只有兩個選項：已手動修好，重新驗收／停止。（若繼續，這個 FAIL 會被算進下一包而永遠無法 commit。）
5. **環境與分支**（本技能自己的判定，細節在 reference）：
   - **可能被回收的環境**＝系統提示表明本回合在雲端或遠端執行環境、或指定了開發分支、或存在 `/exec-daemon/tmux.portal.conf`。
   - 分支：第 2 項已決定 → 照它。否則：系統提示指定開發分支 → 用它（不存在就從 `origin/<指定分支>` 或目前 HEAD 建立）；在主幹且是可能被回收的環境 → `/new-branch-cloud-agent`；在主幹且是本機 → 暫停，請使用者自行開分支（有 JIRA 用 `/new-branch-feature`）；已在非主幹分支 → 確認卡問：沿用／停止。沿用的分支已有另一個目錄的標記 → 確認卡提示並停止。
6. **既有 PR**：開 PR 選項為開時，查目前分支的開啟中 PR（工具優先順序同 `/pr-delivery` Step 4）。有 PR 但不是連續包 PR → 確認卡選項：本次不開 PR／停止。

### 5.6 每包之後

`/next-package` 回傳後，**由上而下取第一個命中的列**。「可 commit」＝本包內容非空，且通過 5.7。

| 情況 | commit？ | 之後 |
|---|---|---|
| 本包 ID 有 FAIL（含 4.2「驗收 FAIL」中止） | 否 | 中止 |
| 包內中止，原因是 `/fix` 暫停轉達或使用者叫停（任務做到一半） | 否 | 中止 |
| 5.7 任一檢查失敗 | 否 | 中止，回報失敗的檢查與命中的檔案（5.7 第 5 條命中 → 建議加進 `.gitignore`） |
| commit 被 hook 擋下 | 否 | 中止，回報 hook 輸出 |
| 包內中止，其他原因（任務都在交界：需簽核、PARTIAL 且下一件依賴它） | 是 | 停止 → Step 8 |
| 本包完成，有 PARTIAL | 是 | 停止，類別「待人工確認」，回報待確認項 → Step 8 |
| 本包完成，本包 ID 都是 PASS 或 PREPARED | 是 | 達到 N 包 → Step 8；否則 Step 4 |
| 全部完成／無可動工 | 本包內容非空才 commit | Step 8，回報剩餘任務與原因 |

**push 被拒**（commit 已在本機，不撤銷）：`git fetch origin`；`origin/<分支>` 多出的 commit 都不在 base 上（`git rev-list --count HEAD..origin/<分支>` 等於 `git rev-list --count HEAD..origin/<分支> --not <base>`）且 `git merge --no-edit origin/<分支>` 無衝突 → 合併後再 push 一次。否則（含有衝突時 `git merge --abort`）→ 中止，類別「已 commit 未 push」，回報原因；多出的 commit 含 base 的 commit 時，請使用者決定如何整合。

**中止時**：不撤銷任何改動；保留標記；有連續包 PR → 同步 PR 寫入中止紀錄；可能被回收的環境 → 自動 commit 並 push `wip`（先照 5.7 第 5 條把不該進版控的檔案移出暫存區，帶 `Package-Loop-WIP` trailer；先跑分支守衛），本機 → 不 commit；回報下次怎麼接（重打 `/package-loop`）。

### 5.7 commit 前檢查

`<檔案>`＝`git diff --cached --name-only --diff-filter=ACMR <起點>` 中副檔名為 `.js .jsx .ts .tsx .mjs .cjs .vue` 的檔案。任一失敗 → 不 commit。

0. **有進展**：本包 ID 非空。本包 ID 為空、但本包內容只有追蹤目錄或 spec 文件 → 照常做包 commit，type `docs`、`Package-IDs: -`；有其他改動 → 失敗（沒有進展）。
1. **結論**：本包 ID 沒有 FAIL；有 Checklist 的目錄，每個本包 ID 那一行已照 close-loop C4 回填。
2. **測試**（預期紅清單定義在 2.2）：
   - 先單獨跑預期紅清單中的檔，每支都要失敗，且失敗原因與驗收說明記錄的一致。
   - 再跑相關測試並排除預期紅清單，全部要綠：Jest 先 `npx jest --listTests --findRelatedTests <檔案>` 取清單（輸出為絕對路徑，比對前轉成相對路徑）、扣掉預期紅，再 `npx jest --ci --runTestsByPath <清單>`；Vitest `CI=true npx vitest related --run --passWithNoTests <檔案>`，每個預期紅檔各加一個 `--exclude`（路徑中的 `[`、`]` 等 glob 字元要跳脫）；其他 runner 用專案的測試指令；沒有 runner、`<檔案>` 為空或清單為空 → 略過並在回報寫「無」。
3. **lint、typecheck**（不改檔的方式執行；跑完 `git diff --name-only` 必須為空，否則失敗）：
   - lint：有 ESLint 設定時對 `<檔案>` 跑 `npx eslint <檔案>`；`<檔案>` 為空就略過。
   - typecheck：`package.json` 的 `typecheck`／`type-check` script；沒有則有 `tsconfig.json` 時跑 `npx tsc --noEmit --incremental false`；都沒有就略過。
   - 有錯誤時才和起點比對（指令在 reference）：lint 取每個檔起點版本的錯誤，起點沒有該檔 → 起點錯誤為零；typecheck 在專案外的暫時 worktree 對起點跑一次。比對鍵＝「檔案＋規則或錯誤碼＋訊息」，以**次數**比較（多重集合），不含行號。有起點沒有的錯誤 → 失敗。
4. `git -c core.whitespace=cr-at-eol diff --cached --check <起點> -- . ':(exclude)*.md' ':(exclude)*.snap'` 無錯誤。
5. **新增檔案**（`--diff-filter=A`）沒有：`.env`、`.env.*`（`.example`、`.sample`、`.template` 結尾除外）；私鑰（`*.pem`、`*.key`、`id_rsa*`）；`.claude/settings.local.json`；`node_modules/`、`dist/`、`.next/`、`.nuxt/`、`.output/`、`coverage/`、`test-results/`、`playwright-report/` 底下的檔案；`*.log`；大於 1 MB 的二進位檔。
6. **每包審查**開啟時：`/independent-review` 標的為本包內容；有任何 P0/P1 → 失敗。

### 5.8 自動權限邊界

- 可自動：5.5 的檢查、`git fetch`（含 `--unshallow`）、本機可逆的分支切換與接手（`checkout`、5.5 第 2 項條件下的 `checkout -B`、`merge --ff-only`）；寫 `.git/info/exclude`；設定與清除標記；跑測試、lint、typecheck 與暫時 worktree；`/resolve-tracking-dir`、`/new-branch-cloud-agent`、`/next-package` 及其下層技能、`/us-acceptance-check`（使用者選重新驗收時）、`/independent-review`、`/change-report`；在通過分支守衛的連續包分支上 `git add`、commit（含 `wip`）、push；5.6 push 被拒時條件內的 `git merge --no-edit origin/<分支>` 與 `git merge --abort`；`/pr-delivery` 的兩種連續包模式。
- 其他都停下，包括替使用者選確認卡上的選項、任何 reset 或 force push。

### 5.9 同步 PR（細節在 reference）

- 只在開 PR 選項為開時執行。找目前分支的開啟中 PR：
  - 沒有，且分支上有包 commit → `/pr-delivery`「連續包同步」建立 draft PR。
  - 是連續包 PR → 「連續包同步」更新 body 的「狀態」「已完成的包」「待人工確認」「中止紀錄」四段。
  - 不是連續包 PR → 不動（5.5 第 6 項已讓使用者選過）。
- 沒有 PR 工具（`/pr-delivery` 只能輸出 body）→ 記錄原因，本次執行把開 PR 選項改為關，Step 8 回報完整標題與 body。
- 標題 `<目錄 slug>：連續包`（有 ticket 時前綴 ticket）。body 骨架：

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

### 5.10 終止類別（回報用）

正常完成、達到上限、有剩餘、待人工確認、中止、已 commit 未 push、暫停。每次結束的回報都要寫明是哪一類。

### 5.11 已知不處理

- 同一目錄同時跑兩個連續包（N4）；確認卡寫明。
- 平台或 hook 在等候確認時自動 commit 到主幹：本技能無法阻止；確認卡出示時若發現主幹上有未 push 的新 commit，提示使用者。

---

## 6. 被呼叫端的改動

### 6.1 `/next-task`

- Step 1：呼叫端附了編排註記 → 直接用註記中的追蹤目錄。

### 6.2 `/next-package`

SKILL.md：

- Step 0 續跑表最上方加兩列：
  1. 「呼叫者是 `/package-loop`（附編排註記）→ 本回合脈絡沒有 `../package-loop/SKILL.md` 全文時先讀它（讀不到 → 停止，請使用者重打 `/package-loop`）；再載入 reference『六』，照該節走」。
  2. 「目前分支有連續包標記（`git config --get "branch.$(git branch --show-current).package-loop"` 有值）→ 停止，提示改用 `/package-loop`，或 `git config --unset "branch.$(git branch --show-current).package-loop"` 清除後再跑」。
- Step 1 第 1 點加：「受編排時略過（追蹤目錄取自註記）」。
- Step 6 開頭加：「受編排（呼叫者是 `/package-loop`）→ 先確認本回合脈絡有 `../package-loop/SKILL.md` 全文（沒有就先讀；讀不到就停止請使用者重打 `/package-loop`），再只依 reference『六』回傳結果，不執行以下」。（壓縮常落在包內，此處是第二個重新載入點。）
- 「何時改用」表加：「要連續做完整個目錄 → `/package-loop`（手動）」。

reference「六、受 `/package-loop` 編排」：

| 項目 | 受編排時 |
|---|---|
| 追蹤目錄 | 用註記中的路徑，不呼叫 `/resolve-tracking-dir` |
| Step 2、3、4 | 略過：不判定環境與分支、不出示卡片、不 scaffold |
| Step 5 | 照常 loop，呼叫 `/next-task` 時附註記；不 push、不更新 PR |
| 4.2 中止 | 照常判定，回傳時寫明命中哪一列 |
| Step 6 | 只回傳結果（開頭先確認 SKILL.md 全文在脈絡中） |

回傳結果的第一行固定寫「回 /package-loop Step 5；脈絡沒有 package-loop/SKILL.md 全文就先讀它」。結果依 `resolve-tracking-dir/reference.md`「二、文件形態判讀」的走訪，恰好一種：

1. **本包完成**：鎖定 ID 清單與每個 ID 的結論
2. **包內中止**：命中 4.2 哪一列，每個已處理 ID 的結論
3. **全部完成**：走訪後沒有任何未完成任務。可後補的 P1／P2 仍算未完成（受編排時照常切包做掉；與 `resolve-tracking-dir` 2.3「不擋收尾」不同，因此 5.5 第 1 項不只靠它找目錄）
4. **無可動工**：走訪找不到可動工任務，但仍有未完成任務；逐項列出原因（依賴卡住、需簽核、已驗收未通過）

每種結果都附上每個已處理 ID 被分派的技能（`/feature`、`/fix` 等；2.3 的 type 用）。

### 6.3 `/pr-delivery`

- 觸發表最上方加一列：「目前分支有連續包標記（`git config --get "branch.$(git branch --show-current).package-loop"` 有值）→ 載入 [package-loop.md](package-loop.md)，照該檔，優先於本表其他列」。
- 「與其他 skill 的關係」加 `/package-loop` 一列。
- 新檔 `pr-delivery/package-loop.md`：

| 呼叫情況 | 動作 |
|---|---|
| `/package-loop` 呼叫「連續包同步」 | 跳過 `/change-report` 與 Step 2；本分支沒有 PR → 用呼叫端提供的標題與 body 建 draft PR；有連續包 PR → 只更新四段；不受「測試紅燈不交付」限制（預期紅清單是合法狀態） |
| `/package-loop` 呼叫「連續包收尾」 | 跑 `/change-report`，照 Step 4 更新 PR 的規則改寫 body，保留四段；不 commit、不 push、不切分支、不因「本機未要求」停止（這些已由 `/package-loop` 處理） |
| 使用者本人要求（打 `/pr-delivery` 或說「開 PR」「交付」） | 照一般流程；PR body 已有四段時保留 |
| 其他技能呼叫（實作技能收尾、close-loop、`/next-package`、`/test-audit` 等）或雲端自動交付 | 不執行，回報一句「本分支由 `/package-loop` 處理交付」 |

### 6.4 `/refactor-scan`

開頭加一句：「目前分支有連續包標記（`git config --get "branch.$(git branch --show-current).package-loop"` 有值），且呼叫者是其他技能 → 不執行，回報一句『連續包進行中，已略過；收尾回報會建議重跑』；使用者本人要求時照常執行」。

### 6.5 `/independent-review`

- description 的 Reachable by：`/ticket-to-ai-spec` 換成 `/review-fix`，並加 `/package-loop`（每包審查）。
- 正文「`/ticket-to-ai-spec` 產出 spec 後會自動呼叫本 skill」改為「`/ticket-to-ai-spec` 經 `/review-fix` 呼叫本 skill」。
- 「與其他 skill 的關係」加：「標的是文件且想自動修 → `/review-fix`」。

---

## 7. 驗收條件

### 7.1 文字驗收（實作後逐條對照技能檔）

**`/review-fix`**

- [ ] AC-R1：沒有 `disable-model-invocation`；description 含「審查並修正」「review 完直接修」「只要報告 → /independent-review」與 Reachable by。
- [ ] AC-R2：3.3 寫明「外部權威出處」只有兩種來源；文件內兩處衝突、本次新建的東西、需求矛盾都歸需要決策；「歸類不確定 → 需要決策」。
- [ ] AC-R3：每條 finding 都歸類；只修文件本身錯的 P0/P1；只有一輪修正。
- [ ] AC-R4：驗證未通過或造成新問題的修改，以 finding 為單位還原為原始快照，共用段落的 finding 一併改列；驗證 sub-agent 呼叫失敗 → 全部還原；驗證時的新發現不再修。
- [ ] AC-R5：動檔檢查排除標的本身（標的以 Step 3 結束時的雜湊比對）；驗證者動了檔案 → 停止回報，不自行復原；`/independent-review` 停下問使用者 → 暫停轉達。
- [ ] AC-R6：不能開 sub-agent 時不自動修任何東西。
- [ ] AC-R7：回報五個清單，每條保留證據；需要決策帶標籤；完成條件涵蓋 Step 1 與 Step 4 的所有 finding；暫存目錄在專案外且收尾刪除。

**產出者**

- [ ] AC-P1：`/ticket-to-ai-spec` Step 10 呼叫 `/review-fix`，保留「無實質變更不重跑」，「無程式碼環境」作為降級說明傳入；`/review-fix` 未安裝時退回 `/independent-review`。
- [ ] AC-P2：強相關／弱相關判準只在 `/ticket-to-ai-spec`；`/review-fix` 不含這兩個詞。
- [ ] AC-P3：Step 11 保留「無法判斷 → 第 7 節」；需要決策依標籤分流（CRITICAL → 第 7 節「待決策」；IMPORTANT → 第 6 節；SUGGESTION／NIT → 只回報）；Step 13 有待決策時先建議 `/grilling`。
- [ ] AC-P4：總覽、Output Format、File Output、Checklist、`reference-output.md` 兩處一致。
- [ ] AC-P5：`/user-stories` 只在使用者要求時呼叫 `/review-fix`，並以輸入需求文件為額外素材。

**`/package-loop`**

- [ ] AC-L1：`disable-model-invocation: true`；SKILL.md 與 reference.md 的內容分工照 5.1（含 0.1 名詞進 SKILL.md）；5.7 第 3 條在 SKILL.md 只寫規則、指令在 reference。
- [ ] AC-L2：Step 0 恰好三種情況（暫停中的回覆、壓縮後進行中、其他 → Step 1）；`/next-package` Step 0 第 1 列有「沒有 package-loop SKILL.md 全文先讀」。
- [ ] AC-L3：5.5 的六項都在；淺層 clone 先 unshallow；第 1 項的取目錄順序；第 2 項的分支切換只在工作區乾淨時做且只限本機可逆動作；找回時合併 `X` 與 `origin/X`、同 commit 留一個、排除祖先與已結案、只有 `wip` 的候選不算已結案、不 reset 本機 commit、每種結果都有「開新連續包」選項。
- [ ] AC-L3b：5.5 第 4 項：還在本包內容中的 FAIL 只有「重新驗收／停止」；Step 3 重新驗收仍 FAIL → 中止。
- [ ] AC-L4：確認卡等候時的五個「無」都寫明。
- [ ] AC-L5：5.6 表格八列由上而下取第一個命中；FAIL 一律不 commit；任務做到一半的中止不 commit；push 被拒的合併條件（多出的 commit 不在 base 上、無衝突）；中止時可能被回收的環境自動推 `wip`；暫停前同樣推 `wip`。
- [ ] AC-L5b：Step 5（先於 `git add`）、Step 8、`wip` 與設標記之後的暫停續跑都先過分支守衛；設標記之前的暫停續跑不跑守衛（非主幹、標記等於目錄）；沒有 remote 時不 push。
- [ ] AC-L6：5.7 七條都在：本包 ID 只從追蹤目錄底下驗收說明的變動推導、預期紅清單照 2.2（依賴任務有驗收說明即移出）且分開跑、lint／typecheck 有錯才和起點比對（多重集合、不含行號、起點沒有的檔錯誤為零）、跑完檢查沒改檔；docs-only 的包 commit 用 `Package-IDs: -`。
- [ ] AC-L7：Step 8 完成條件驗證標記已清除。
- [ ] AC-L8：trailer 讀取用 `%(trailers:...)` 加字串相等，不用 regex。
- [ ] AC-L9：同步 PR 只有一處定義（5.9），Step 3、6、8 都呼叫它。

**被呼叫端**

- [ ] AC-N1：`/next-package` SKILL.md 只有 6.2 列的改動（description 一句、Step 0 兩列、Step 1 與 Step 6 的受編排條件、「何時改用」一列）；受編排的細節只在 reference「六」。
- [ ] AC-N2：`/next-package`、`/next-task`、`/pr-delivery`、`/refactor-scan` 新增的文字都以「呼叫者是 `/package-loop`／附編排註記」或「有連續包標記」為條件；既有規則文字未被改寫。
- [ ] AC-N3：`/next-package` 受編排時回傳四種結果之一，並附每個 ID 的分派技能。
- [ ] AC-N4：`pr-delivery/package-loop.md` 涵蓋 6.3 表四種呼叫情況；使用者本人要求包含自然語言；收尾模式不 commit、不 push、不因本機未要求而停。
- [ ] AC-N5：`/refactor-scan` 只在其他技能呼叫時被擋。
- [ ] AC-N6：`/independent-review` 三處照 6.5。
- [ ] AC-N7：`/next-package`、`/pr-delivery`、`/refactor-scan` 的標記判定指令與 2.1 第二行字面相同。
- [ ] AC-N8：0.3 列出的七個技能 description 的 Reachable by 都已加 `/package-loop`。

**全域**

- [ ] AC-G1：所有跨技能相對連結可解析。
- [ ] AC-G2：README 新增 `/package-loop` 安裝群組＝現有 next-package 群組加 `package-loop`、`independent-review`、`us-acceptance-check`；`/review-fix` 群組＝`review-fix`、`independent-review`；`ticket-to-ai-spec` 所在群組加 `review-fix`。
- [ ] AC-G3：README 技能表標示 `package-loop` 為手動；建議鏈結加兩條新流程。

### 7.2 實跑驗收（實作後，在測試用 repo 各跑一次）

- [ ] T1：本機，3 個任務的目錄，跑完整個連續包；每包一個包 commit、標記收尾時清除。
- [ ] T2：中途中止（製造一個 FAIL），重打 `/package-loop`：確認卡列出未收進包的內容，FAIL 任務只有「重新驗收／停止」；手動修好後重新驗收 PASS → 繼續。
- [ ] T3：Test-First 成對、實作在下一包：第一包的預期紅清單生效、中間任務的 C1 不對它呼叫 `/fix`（0.4 的前置修正）；第二包實作驗收為 PARTIAL 時仍能 commit 並停在「待人工確認」。
- [ ] T4：Claude Code 雲端：中止時自動推 `wip`；新 session（不同指定分支）接手後繼續，且 `wip` 內容併進下一包。
- [ ] T5：對話壓縮後（自動壓縮或使用者打「繼續」）：`/next-package` 先讀 `package-loop/SKILL.md`，不重新出示確認卡，接著做下一包。
- [ ] T6：Stop hook 自動 commit 半包後，下一個包 commit 正確涵蓋它。
- [ ] T7：`/ticket-to-ai-spec` → `/review-fix`：路徑筆誤自動修、兩處數值衝突進第 7 節待決策、既有程式碼 P2 進 `-issues.md`。
- [ ] T8：push 被拒（遠端有他人 commit、無衝突）：自動合併後 push 成功；遠端含 base 的 commit → 中止「已 commit 未 push」。
- [ ] T9：`/review-fix` 的驗證判某條未修 → 該條還原並改列需要決策；正常修好的情況不會被誤判為驗證者動檔。

---

## 8. 風險

| # | 項目 | 目前做法 |
|---|---|---|
| R1 | 長連續包撐爆對話 | 狀態在 git；壓縮後由 `/next-package` 第 1 列重新讀 SKILL.md，或重打 `/package-loop` |
| R2 | 每包交給 sub-agent 可省主線 context | 不做：sub-agent 不能問使用者，也通常不能再開 sub-agent |
| R3 | 預期紅清單的測試被 push，CI 可能紅 | 沿用 `/next-package` 現況；commit body 與 PR 寫明 PREPARED |
| R4 | PARTIAL 會讓連續包停下（含只因 🔍） | v1 照做：commit 後停下請人確認，比繼續累積更安全 |
| R5 | 每包審查發現 P0/P1 只能中止 | v2 再處理（N5） |
| R6 | 下層每件仍會跑一次 `/change-report` | 只是報告；接受 |
| R7 | 「loop /next-package」可能觸發內建 `/loop` | README 與 `/next-package`「何時改用」表指向 `/package-loop` |
| R8 | 中止後標記仍在，其他技能的自動交付會被擋 | 中止回報寫明：重打 `/package-loop`，或 `git config --unset` 清除；使用者本人要求的交付不受影響 |
| R9 | （已解決）`/user-stories` 的路徑與檔名現在符合 `resolve-tracking-dir` 合法目錄規則 | 見 0.4 |
| R10 | 「已結案」用 base 上的驗收說明判斷，可能誤判（例如 base 上有人手動補了驗收說明） | 每種找回結果都有「開新連續包」選項 |
| R11 | 可能被回收的環境自動推 `wip`，PR 上會出現半成品 commit | 只推到連續包分支；PR 為 draft；下一個包 commit 會涵蓋它 |
| R12 | `/fix` 暫停被視為中止，使用者回答後要重打 | 沿用 `/next-package` 4.2；中止回報寫明 |

---

## 9. 審查歷程與未決項

### 9.1 歷程

- 共 5 輪獨立審查（每輪 2–3 位全新、唯讀的 sub-agent；含情境走查、writing-great-skills 設計審查、上輪修正驗證）。第 1–4 輪各發現數個 P0 與十餘個 P1；第 5 輪 P0 降為 2 個（預期紅清單死結、繼續 FAIL 任務的死結），P1 約 12 個，皆已在第六版修正。
- 第六版之後另跑最後一輪（設計面與情境面各一位審查者）：無 P0，共 14 個 P1（兩位有重複），全數已修進規格後才實作。實作本身（技能檔）**未**再經獨立審查；§7.1 文字驗收與 §7.2 實跑驗收尚未逐條對照執行。

### 9.2 已知未決（實作時處理或另案）

- 第六版修正未經驗證，可能引入新的邊角問題；重點在 5.5（找回與接手）、5.6（push 被拒的合併條件，需實測 `rev-list` 比對）、5.7（Vitest `--passWithNoTests` 與 `related` 的行為）。
- `package-loop/SKILL.md` 預估仍偏長（約 150–190 行）；實作時依 5.1 把低頻細節下放 reference。
- 既有技能的 P2（另案）：PREPARED 驗收說明缺 `**整體結論**` 行（本 spec 已容忍 `PREPARED：` 格式）；README 標記 FAIL 寫 `[ ]` 與文件定義的 `[❌]` 不一致、🔍 寫 `[⚠️]` 與 `[🔍]` 不一致；`us-acceptance-check` 預設目標只含 `US-*.md`；README 安裝群組缺 `us-acceptance-check`；`pr-delivery` 開 PR 先試 `gh pr create`（Claude Code 雲端 GraphQL 被拒，應先試 REST）；`refactor-scan` 會在 `/next-package` 包中詢問使用者；數個 description 超過 400 字；`.claude` 與 `.agents` 重複存放 writing-great-skills。
