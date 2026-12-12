---
name: package-loop
description: 連續跑 /next-package 直到追蹤目錄做完，每包一個 commit 並 push。
disable-model-invocation: true
---

# Package Loop

**對話被壓縮後**：先讀本檔與 [reference.md](reference.md) 全文再繼續；讀不到就請使用者重打 `/package-loop`。

**安裝依賴**：會相對路徑讀 `next-package`、`pr-delivery`；單裝時請一併帶上（見 README「安裝群組」）。

## 名詞

| 名詞 | 意思 |
|---|---|
| 連續包／連續包分支 | 本技能的一次執行／包 commit 所在的分支 |
| 連續包標記 | 下方「標記」的 git config 值 |
| 包 commit | 帶 `Package-Loop` trailer 的 commit，一包一個 |
| 連續包 PR | body 含「## 連續包計畫」的 PR（draft 或 ready 都算） |
| base | `origin/HEAD` 指向的分支；沒有就依序取存在的 `origin/main`、`origin/master`、`origin/develop`；沒有 remote 就用本機同名分支 |
| 主幹 | base 分支，以及名為 `main`、`master`、`develop` 的分支（本機或 remote） |
| 起點 | `git log --first-parent <base>..HEAD` 中最新的包 commit；沒有就是 `git merge-base <base> HEAD` |
| 本包內容 | `git diff --cached <起點>`：起點之後的所有 commit（含 `wip`、合併）加上暫存區 |
| 確認卡 | 開跑前的 gate，作用同 `/next-package` Step 3 |

## 狀態（全在 git，換 session 也能接續）

**標記**（存本機 `.git/config`，不進版控；detached HEAD 視為沒有標記）。Step 3 設定，只在 Step 8 清除：

```bash
git config branch.<分支名>.package-loop "<追蹤目錄>"           # 設定
git config --get "branch.$(git branch --show-current).package-loop"   # 有值＝本分支在連續包中
git config --unset branch.<分支名>.package-loop                # 清除
```

**編排註記**：呼叫 `/next-package` 時附上。`/next-package` 只有呼叫者是本技能時才算受編排。

```text
【編排註記】本回合受 /package-loop 編排。
追蹤目錄：<追蹤目錄>
```

**包 commit**：

```text
<type>(<目錄 slug>): <本包目的一句話>

US-001 PASS
US-002 PREPARED
US-004 PARTIAL（待人工確認：AC-3）

Package-Loop: <追蹤目錄>
Package-IDs: US-001, US-002, US-004
```

- trailer 放訊息最後一段。讀取用 `git log --format='%H%x09%(trailers:key=Package-Loop,valueonly,separator=)'`，再做**字串完全相等**比對，不用 regex。`<追蹤目錄>` 是 repo 根起的相對路徑，不帶結尾 `/`。
- **本包 ID**＝本包內容中，**追蹤目錄底下**任務檔「驗收說明」有新增或修改的任務；結論取 `**整體結論**` 行，沒有該行但有 `PREPARED：` 行 → PREPARED。本包 ID 為空的包 commit 寫 `Package-IDs: -`。
- type 依 `/next-package` 回傳的分派技能，由上而下：`/feature`→`feat`；`/fix`→`fix`；`/refactor`→`refactor`；測試技能→`test`；其餘（含重新驗收、只有文件）→`docs`。
- `wip` commit 只帶 `Package-Loop-WIP: <追蹤目錄>`，用來找回分支，不算包 commit。

**預期紅清單**沿用 `next-task` 的 [close-loop.md](../next-task/close-loop.md) C1 的定義。

## 選項

| 選項 | 預設 | 說明 |
|---|---|---|
| 追蹤目錄 | 5.5 第 1 項 | 使用者給路徑就直接用 |
| 最多 N 包 | 不限 | 本次執行做滿 N 個包 commit 就收尾 |
| 開 PR | 可能被回收的環境（見 Step 1 第 5 項）預設開；本機預設不開；系統提示禁止「未經要求開 PR」時預設不開 | 確認卡上可改 |
| 每包審查 | 關 | 開啟時 commit 前對本包內容跑 `/independent-review`（commit 前檢查第 6 條） |

## 流程

| Step | 動作 | 完成條件 |
|---|---|---|
| 0 續跑 | ① 本對話中連續包正暫停等使用者回覆、且這則是回覆 → 回到暫停處。② 本對話（含壓縮摘要）顯示本連續包已確認、正在進行，且目前分支的標記等於該目錄 → 照 Step 1 重新整理，但**第 3 項略過**（起點之後的 commit 與工作區改動是已確認後由 `/next-package` 產生的）；確認卡只在出現其他新的待選項目時才出示，否則直接 Step 4。③ 其他 → Step 1 | 已決定 |
| 1 整理狀態 | 照下方「Step 1 檢查清單」逐項 | 每項都有結果 |
| 2 確認卡 | 出示：追蹤目錄、base、找回的連續包與已做的分支動作、已處理與未完成的任務、未收進包的內容、PARTIAL／FAIL 任務、選項值、終止條件摘要、「每包內容由 `/next-package` 依序切出，執行前不再個別確認」 | 等候確認時：無 commit、無 push、無 PR、未呼叫 `/next-package`、未設標記。確認用語同 `/next-package` Step 3；啟動那則已含 `/next-package` Step 0 的略過用語且卡上沒有待選項目 → 卡片照樣出示，直接 Step 3 |
| 3 開工 | ① 需要時開分支或切換 ② 設標記 ③ 使用者選了「重新驗收」→ 對那些任務跑 `/us-acceptance-check` 並照 close-loop C4 回填；結果仍為 FAIL → 中止 ④ 有未 push 的 commit → push（照 push 規則）⑤ 同步 PR | 在非主幹分支、已設標記；或已暫停／中止 |
| 4 一包 | 呼叫 `/next-package`，附編排註記 | 回傳 [next-package reference 六](../next-package/reference.md) 的四種結果之一，或下層暫停 |
| 5 commit 前檢查 | 進入本步前，脈絡若沒有本檔「每包之後」「commit 前檢查」全文 → 先讀本檔與 reference。**分支守衛**：目前分支不是主幹、且標記等於追蹤目錄，否則停止（先於任何 `git add`）。照「每包之後」決定要不要 commit；要 commit → `git add -A` 後照「commit 前檢查」 | 已決定 commit 或不 commit；要 commit 時全過或命中中止 |
| 6 commit、push、PR | 包 commit → push → 同步 PR | push 成功或已照「push 被拒」處理；PR 已同步或已記錄無法建立的原因 |
| 7 下一包 | 照「每包之後」的「之後」欄 | 已決定下一步 |
| 8 收尾 | 分支守衛同 Step 5。有未 push 的 commit → push；同步 PR；`/change-report`（預設範圍）；有連續包 PR → `/pr-delivery`「連續包收尾」；清除標記；回報（含建議跑 `/refactor-scan` 評估整體重構時機） | `git config --get "branch.$(git branch --show-current).package-loop"` 無值；回報列出每個包 commit 的 hash 與 ID 結論、終止類別、剩餘任務與原因、待人工確認項、無法建立 PR 時的完整標題與 body |

**push 規則**：沒有 remote → 不 push，回報「本機 repo 無 remote」，照常繼續。一般 push 用 `git push -u origin HEAD`。

**下層暫停**：下層提問等使用者（`/feature` 判定 Large 進 Plan、grilling、`resolve-tracking-dir` 多候選）、本機在主幹等使用者開分支、commit 前檢查需要使用者判斷 → 本回合結束，保留標記。可能被回收的環境 → 結束前先照 reference 的 `wip` 做法 commit 並 push。使用者在本對話回覆 → 從暫停處接著做（暫停發生在 Step 3 ② 設標記**之後**才先跑分支守衛；之前的暫停直接接著做）；改成重打 `/package-loop` → Step 1。`/fix` 暫停轉達被視為中止，不是可續跑的暫停：使用者回答後重打 `/package-loop`。

## Step 1 檢查清單

依序執行。第 2 項的分支切換在工作區乾淨時直接做（只限本機可逆動作）；第 3～6 項都在切換**之後**的狀態上判讀。開頭先處理淺層 clone：`git rev-parse --is-shallow-repository` 為 true → `git fetch --unshallow`。

1. **追蹤目錄**：依序取第一個有結果的：使用者給的路徑 → 目前分支的標記值 → 目前分支 `<base>..HEAD` 上兩種 trailer 的值 → `<base>` 之外所有分支上這兩個 trailer 的值（先套用第 2 項的「排除主幹」「排除已結案」；一個 → 用它；多個 → 列入確認卡）→ `/resolve-tracking-dir`。都沒有 → 照 `/resolve-tracking-dir` 回報並停止。（trailer 在前：新分支上沒有痕跡，先問 resolve 可能選錯而丟下前一個 session 的 `wip`。）
2. **找回連續包**（候選判定與結果表見 [reference.md](reference.md)「一」）。
3. **未收進包的內容**：工作區不乾淨，或起點之後有 commit → 確認卡列出，選項：繼續（全部併進下一包）／停止。只有本機設定檔（`.claude/settings.local.json`）時，不算，改加進 `.git/info/exclude`；它已被追蹤時改為提示使用者。
4. **PARTIAL／FAIL**：追蹤目錄中整體結論為 PARTIAL 或 FAIL 的任務 → 確認卡列出。驗收說明的改動已在包 commit 或 base 上：繼續（依賴它們的任務會卡住）／已手動修好，重新驗收／停止。驗收說明的改動**還在本包內容中**的 FAIL（上次中止留下的）：只有「已手動修好，重新驗收／停止」（若繼續，這個 FAIL 會被算進下一包而永遠無法 commit）。
5. **環境與分支**（細節見 reference「二」）。
6. **既有 PR**：開 PR 選項為開時，查目前分支的開啟中 PR（工具優先順序同 `/pr-delivery` Step 4）。有 PR 但不是連續包 PR → 確認卡選項：本次不開 PR／停止。

## 每包之後

`/next-package` 回傳後，**由上而下取第一個命中的列**。「可 commit」＝本包內容非空，且通過 commit 前檢查。

| 情況 | commit？ | 之後 |
|---|---|---|
| 本包 ID 有 FAIL（含 4.2「驗收 FAIL」中止） | 否 | 中止 |
| 包內中止，原因是 `/fix` 暫停轉達或使用者叫停（任務做到一半） | 否 | 中止 |
| commit 前檢查任一失敗 | 否 | 中止，回報失敗的檢查與命中的檔案（第 5 條命中 → 建議加進 `.gitignore`） |
| commit 被 hook 擋下 | 否 | 中止，回報 hook 輸出 |
| 包內中止，其他原因（任務都在交界：需簽核、PARTIAL 且下一件依賴它） | 是 | 停止 → Step 8 |
| 本包完成，有 PARTIAL | 是 | 停止，類別「待人工確認」，回報待確認項 → Step 8 |
| 本包完成，本包 ID 都是 PASS 或 PREPARED | 是 | 達到 N 包 → Step 8；否則 Step 4 |
| 全部完成／無可動工 | 本包內容非空才 commit | Step 8，回報剩餘任務與原因 |

**push 被拒**（commit 已在本機，不撤銷）與**中止時**的處理見 reference「三」。

## commit 前檢查

`<檔案>`＝`git diff --cached --name-only --diff-filter=ACMR <起點>` 中副檔名為 `.js .jsx .ts .tsx .mjs .cjs .vue` 的檔案。任一失敗 → 不 commit。

0. **有進展**：本包 ID 非空。本包 ID 為空、但本包內容只有追蹤目錄或 spec 文件 → 照常做包 commit，type `docs`、`Package-IDs: -`；有其他改動 → 失敗（沒有進展）。
1. **結論**：本包 ID 沒有 FAIL；有 Checklist 的目錄，每個本包 ID 那一行已照 close-loop C4 回填。
2. **測試**：先單獨跑預期紅清單中的檔，每支都要失敗，且失敗原因與驗收說明記錄的一致；再跑相關測試並排除預期紅清單，全部要綠（指令見 reference「四」）。沒有 runner、`<檔案>` 為空或清單為空 → 略過並在回報寫「無」。
3. **lint、typecheck**（不改檔的方式執行；跑完 `git diff --name-only` 必須為空，否則失敗）：有 ESLint 設定時對 `<檔案>` 跑 `npx eslint <檔案>`；typecheck 用 `package.json` 的 `typecheck`／`type-check` script，沒有則有 `tsconfig.json` 時跑 `npx tsc --noEmit --incremental false`。有錯誤時才和起點比對（做法見 reference「四」），起點沒有的錯誤 → 失敗。
4. `git -c core.whitespace=cr-at-eol diff --cached --check <起點> -- . ':(exclude)*.md' ':(exclude)*.snap'` 無錯誤。
5. **新增檔案**（`--diff-filter=A`）沒有：`.env`、`.env.*`（`.example`、`.sample`、`.template` 結尾除外）；私鑰（`*.pem`、`*.key`、`id_rsa*`）；`.claude/settings.local.json`；`node_modules/`、`dist/`、`.next/`、`.nuxt/`、`.output/`、`coverage/`、`test-results/`、`playwright-report/` 底下的檔案；`*.log`；大於 1 MB 的二進位檔。
6. **每包審查**開啟時：`/independent-review` 標的為本包內容；有任何 P0/P1 → 失敗。

## 自動權限邊界

- 可自動：Step 1 的檢查、`git fetch`（含 `--unshallow`）、本機可逆的分支切換與接手（`checkout`、reference「一」條件下的 `checkout -B`、`merge --ff-only`）；寫 `.git/info/exclude`；設定與清除標記；跑測試、lint、typecheck 與暫時 worktree；`/resolve-tracking-dir`、`/new-branch-cloud-agent`、`/next-package` 及其下層技能、`/us-acceptance-check`（使用者選重新驗收時）、`/independent-review`、`/change-report`；在通過分支守衛的連續包分支上 `git add`、commit（含 `wip`）、push；push 被拒時條件內的 `git merge --no-edit origin/<分支>` 與 `git merge --abort`；`/pr-delivery` 的兩種連續包模式。
- 其他都停下，包括替使用者選確認卡上的選項、任何 reset 或 force push。

## 終止類別與已知不處理

回報要寫明終止類別：正常完成、達到上限、有剩餘、待人工確認、中止、已 commit 未 push、暫停。

不處理：同一目錄同時跑兩個連續包（確認卡寫明）；平台或 hook 在等候確認時自動 commit 到主幹（確認卡出示時若發現主幹上有未 push 的新 commit，提示使用者）。
