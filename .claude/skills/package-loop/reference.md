# Package Loop reference

只在 `/package-loop` 的對應步驟需要時才讀。

## 一、找回連續包（Step 1 第 2 項）

- `git fetch origin --prune`（沒有 remote 就略過）。
- 列出 `git log --branches --remotes --not <base>` 中兩種 trailer 值等於本目錄的 commit，取包含它們的分支。`remotes/origin/X` 與 `X` 合併為同一個候選 X。排除主幹。兩候選指向同一個 commit → 留一個（目前分支優先，其次指定開發分支）；某候選是另一候選的祖先 → 捨棄它。
- **排除已結案的**：候選分支上有包 commit，且最後一個 `Package-IDs` 非 `-` 的包 commit，其 ID 在 `<base>` 版本的任務檔都已有驗收說明 → 視為已合併（含 squash），不算。**沒有包 commit 的候選（只有 `wip`）一律不算已結案。**

| 結果 | 動作 |
|---|---|
| 沒有 | 新的連續包 |
| 一個，就是目前分支 | 沿用。本機只落後 `origin/X` → `git merge --ff-only origin/X`；本機與 `origin/X` 分歧 → 不動，留給 Step 3 ④ 的 push 規則處理。**任何情況都不 reset 本機 commit** |
| 一個，不是目前分支，系統提示沒有指定開發分支 | 工作區乾淨 → checkout（本機沒有就從 `origin/X` 建立）；不乾淨 → 不切換，確認卡選項：忽略，在目前分支開新連續包／停止（請先自行處理改動） |
| 一個，系統提示指定了另一個開發分支 | 工作區乾淨、指定分支相對 base 沒有自己的 commit、且 `origin/<指定分支>` 不存在或是 `X` 的祖先 → `git checkout -B <指定分支> X`（接手；X 取本機與 `origin/X` 中較新的那個，兩者分歧時列入確認卡），確認卡註明「新 PR 取代舊 PR，請關閉舊 PR」；否則不切換，確認卡選項：忽略，開新連續包／停止 |
| 兩個以上 | 不切換；列入確認卡請使用者指定，選定後在 Step 3 ① 照上列對應那列切換 |

每種找回結果的確認卡都附「忽略，開新連續包」選項；已在 Step 1 切換過分支而使用者選它 → Step 3 ① 先切回原分支。

## 二、環境與分支（Step 1 第 5 項）

- **可能被回收的環境**＝系統提示表明本回合在雲端或遠端執行環境、或指定了開發分支、或存在 `/exec-daemon/tmux.portal.conf`。
- 分支：第 2 項已決定 → 照它。否則：系統提示指定開發分支 → 用它（不存在就從 `origin/<指定分支>` 或目前 HEAD 建立）；在主幹且是可能被回收的環境 → `/new-branch-cloud-agent`；在主幹且是本機 → 暫停，請使用者自行開分支（有 JIRA 用 `/new-branch-feature`）；已在非主幹分支 → 確認卡問：沿用／停止。沿用的分支已有另一個目錄的標記 → 確認卡提示並停止。

## 三、push 被拒與中止

**push 被拒**（commit 已在本機，不撤銷）：`git fetch origin`；`origin/<分支>` 多出的 commit 都不在 base 上（`git rev-list --count HEAD..origin/<分支>` 等於 `git rev-list --count HEAD..origin/<分支> --not <base>`）且 `git merge --no-edit origin/<分支>` 無衝突 → 合併後再 push 一次。否則（含有衝突時 `git merge --abort`）→ 中止，類別「已 commit 未 push」，回報原因；多出的 commit 含 base 的 commit 時，請使用者決定如何整合。

**中止時**：不撤銷任何改動；保留標記；有連續包 PR → 同步 PR 寫入中止紀錄；可能被回收的環境 → 自動 commit 並 push `wip`（先照 commit 前檢查第 5 條把不該進版控的檔案移出暫存區，commit 帶 `Package-Loop-WIP: <追蹤目錄>` trailer；先跑分支守衛），本機 → 不 commit；回報下次怎麼接（重打 `/package-loop`）。

## 四、commit 前檢查的指令

**測試**（`<檔案>` 與預期紅清單見 SKILL.md）：
- Jest：先 `npx jest --listTests --findRelatedTests <檔案>` 取清單（輸出為絕對路徑，比對前轉成相對路徑）、扣掉預期紅，再 `npx jest --ci --runTestsByPath <清單>`。
- Vitest：`CI=true npx vitest related --run --passWithNoTests <檔案>`，每個預期紅檔各加一個 `--exclude`（路徑中的 `[`、`]` 等 glob 字元要跳脫）。
- 其他 runner 用專案的測試指令。

**起點比對**（lint／typecheck 有錯誤時才做）：
- lint：對每個有錯的檔，`git show <起點>:<檔> | npx eslint --stdin --stdin-filename <檔>` 取起點版本的錯誤；起點沒有該檔 → 起點錯誤為零。
- typecheck：在專案外的暫時 worktree 對起點跑一次：`git worktree add --detach <暫存> <起點>`，連結 `node_modules`，跑完 `git worktree remove --force <暫存>`。
- 比對鍵＝「檔案＋規則或錯誤碼＋訊息」，以**次數**比較（多重集合），不含行號。有起點沒有的錯誤 → 失敗。

## 五、同步 PR（Step 3 ⑤、Step 6、Step 8）

只在開 PR 選項為開時執行。找目前分支的開啟中 PR：

- 沒有，且分支上有包 commit → `/pr-delivery`「連續包同步」建立 draft PR。
- 是連續包 PR → 「連續包同步」更新 body 的「狀態」「已完成的包」「待人工確認」「中止紀錄」四段。
- 不是連續包 PR → 不動（Step 1 第 6 項已讓使用者選過）。
- 沒有 PR 工具（`/pr-delivery` 只能輸出 body）→ 記錄原因，本次執行把開 PR 選項改為關，Step 8 回報完整標題與 body。

標題 `<目錄 slug>：連續包`（有 ticket 時前綴 ticket）。body 骨架：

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
