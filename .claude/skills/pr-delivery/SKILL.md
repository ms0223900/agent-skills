---
name: pr-delivery
description: 將已完成的變更交付為 GitHub draft Pull Request，commit、push 並套用 PR 模板，禁止直推 main／master。使用時機：使用者說「幫我開 PR」「交付這次變更」「建立 pull request」，或 Cloud Agent 收尾。Reachable by /feature、/fix、/adjust、/refactor、/next-task（cloud 收尾）、/next-package（scaffold 與包尾）、/package-loop、/test-audit。
---

# PR 交付（PR Delivery）

## 目標

把「已驗證的程式變更」變成**可在手機上審閱與合併的 GitHub PR**：

1. 用 `/change-report` 產出分層變更說明（30 秒摘要 → 導讀 → 指向原始 Diff）
2. 在**非主幹分支**上 commit（若尚有未提交異動）並 push
3. 建立或更新 **draft** PR，body 使用專案 PR 模板＋change-report 內容

**禁止**直接 push 到 `main`／`master`（或專案指定的受保護主幹）。PR 是審閱與部署之間的關卡。

---

## 何時使用 / 何時不用

**使用時機**：

- Background／Cloud Agent 完成實作後的標準收尾。
- 使用者明確要求「開 PR」「交付」「建立 pull request」。
- `/feature`／`/fix`／`/adjust`／`/refactor`「做完後」判定需要交付時（見下方「觸發條件」）。

**何時不用**：

- 本機互動開發、使用者未要求開 PR，且非 Background Agent → **不要**自動 commit／push／開 PR（與 `/next-task`「不自動 commit」一致）；可只跑 `/change-report` 把摘要給使用者自行貼。
- 變更尚未驗證（測試紅燈、驗收 FAIL）→ 先修到可交付，再開 PR。**例外**：呼叫端標 **scaffold**（見 Step 1）。
- 目前已在 `main`／`master` 且有未推送 commit → **先開分支**再交付：Cloud／Background → 呼叫 `/new-branch-cloud-agent`；本機有 JIRA → **暫停並請使用者手動執行** `/new-branch-feature`（該 skill 為 user-invoked，本 skill 無法代為觸發），再開本 skill。不要往主幹推。

---

## 觸發條件（誰該自動跑）

| 情境 | 是否執行本 skill |
|------|------------------|
| 目前分支有連續包標記（`git config --get "branch.$(git branch --show-current).package-loop"` 有值） | 載入 [package-loop.md](package-loop.md)，照該檔，優先於本表其他列 |
| 明確偵測為 Cloud／Background Agent（見下方「環境判定」） | ✅ 自動執行 |
| 使用者說「開 PR／交付／建立 pull request」 | ✅ 執行 |
| 本機互動、僅完成功能、未提交付 | ❌ 不自動執行；可建議「需要的話可呼叫 `/pr-delivery`」 |
| `/next-task` 單任務循環中途 | ❌ 不執行（等 epic／sprint 收尾、使用者明確要求，或 Background Agent 外層收尾） |
| `/next-task` 判定 epic 或 sprint 收尾，且為 Background／Cloud Agent | ✅ 執行 |
| `/next-task` 判定 epic 或 sprint 收尾，且為本機互動 | ❌ 只建議；等使用者確認後再跑 |
| `/next-package` 交付＝scaffold | ✅ 跳過 `/change-report`；更新或建立同一張 draft |
| `/next-package` 迴圈進度或包尾，且交付＝scaffold | ✅ 更新同一張 draft（包尾才跑 `/change-report`） |
| `/next-package` 本機不開 PR | ❌ 不執行；編排層只跑 `/change-report` |
| `/next-task` close-loop 在 `/next-package` 編排中自行觸發 | ❌ 交付由 `/next-package` 呼叫本 skill |

---

## 環境判定

**雲端**（命中任一）：存在 `/exec-daemon/tmux.portal.conf`；系統提示自稱本回合是 Cloud／Background Agent（身分標示，不是「可以開 PR」）；本回合系統提示要求新分支為 `cursor/<name>-<suffix>`；系統提示指定了本回合的開發分支（例如 Claude Code 雲端）。

**本機**：以上皆非。不確定 → 本機。

單獨不算雲端：有 `gh`、目前分支名是 `cursor/…`、本 skill 或 `/next-package` 提到 draft、一般「可以 commit／push」。

---

## 執行流程

### Step 0：前置檢查

1. `git status -sb`、`git branch --show-current`、`git rev-parse --abbrev-ref HEAD`。
2. **目前分支不得是** `main`／`master`（若專案主幹是 `develop` 且政策禁止直推，亦同）。若在主幹：
   - Cloud／Background 且系統提示指定了開發分支 → 切到該指定分支（不存在就從目前 HEAD 建立），再繼續。
   - Cloud／Background 且有未提交／未推送變更 → 先呼叫 `/new-branch-cloud-agent`，再繼續。
   - 本機互動且有 JIRA → **停止**，請使用者手動執行 `/new-branch-feature`（user-invoked，本 skill 不可代呼），完成後再重跑本 skill。
   - 無法安全開分支 → 停止並說明，不要 push 主幹。
3. 確認遠端與權限大致可用（`git remote -v`）；push／開 PR 失敗時依錯誤重試或回報，不要假裝已交付。
4. 若專案有 `.github/PULL_REQUEST_TEMPLATE.md`，讀取作為 body 骨架；若無，使用本 skill「預設 PR body 骨架」。

### Step 1：產出變更報告

**scaffold**（呼叫端標明）：跳過 `/change-report`。標題與 body 用呼叫端提供的整包計畫（權威：`/next-package` reference「三、scaffold」）。相對 base 無 commit 時，接受呼叫端已做的空 commit。

其餘情況：

- 若對話中**剛跑過** `/change-report` 且 diff 範圍未再變更 → 重用該輸出。
- 否則**先完整執行** `/change-report`，取得固定格式 Markdown。
- 報告中的「30 秒摘要／目的」將同時用於推導 PR 標題。

### Step 2：Commit（僅在有需要時）

1. 若工作區乾淨且已有 commit → 跳過本步。
2. 若有未提交異動：
   - `git add` 只加入本次相關檔案（勿把無關的 local 雜訊加進去）。
   - Commit message：簡潔、說明意圖；有 ticket 時帶上（例如 `feat(SPRD-1234): 購物車優惠券折抵`）。
   - **不要**把 secrets、`.env`、大型產物加進 commit。
3. 本機互動且使用者未要求 commit → 停止在 Step 1，只交報告，詢問是否繼續 commit／開 PR。**例外**：`/next-package` 交付＝scaffold（雲端，或本機且使用者要同一 PR／開 PR／交付）視為已要求開 draft。只確認「整包」不夠。

### Step 3：Push

```bash
git push -u origin HEAD
```

- 網路失敗可重試數次（指數退避）；仍失敗則回報，不要改推其他分支。
- 確認 push 的是目前 feature／cursor 分支，不是主幹。

### Step 4：建立或更新 PR

**標題**：從 change-report「目的」濃縮成一行（約 72 字元內）；有 ticket 則前綴 `SPRD-1234: …`。

**Body**：依下列順序組合：

1. 專案 `.github/PULL_REQUEST_TEMPLATE.md` 的結構（勾選項先保持未勾或依已知事實勾選）
2. 填入 `/change-report` 全文（或對應區塊）
3. 不要包一層會與平台 metadata 衝突的特殊 HTML 註解（若環境有自動注入規則，遵循該環境指示）

**工具優先順序**：

1. 環境若提供 `ManagePullRequest`（或同等 PR 工具）→ 用它 `create_pr`／`update_pr`；預設 `draft: true`，除非使用者要求 ready for review。
2. 否則若有 `gh` CLI → `gh pr create --draft`／`gh pr edit`。
3. 都不可用 → 輸出完整 title + body + 建議的 compare URL，請使用者手動開 PR；**仍算完成「準備交付」**，但回報中標明「未實際建立 PR」。

**Base 分支**：預設專案主幹（`main`／`master`／`develop`，依 remote 預設與慣例）；使用者或環境有指定則從其指定。

**已有 PR**：同一分支已存在 PR → `update_pr` 更新 body／title（若使用者或環境已改過 title／body，非過時錯誤則不要隨意覆蓋；至少確保 change-report 區塊是新的）。

### Step 5：回報

簡短回報：

- PR URL（或「已準備 body、待手動建立」）
- 分支名、base、draft 與否
- 是否有新 commit／push
- 30 秒摘要原文（方便貼 Slack／通知；**不要**貼大段 raw diff）

可選：提醒審閱者用 GitHub Mobile 看 Unified Diff；平板可用 `github.dev`。

---

## 預設 PR body 骨架

（專案無 `.github/PULL_REQUEST_TEMPLATE.md` 時使用；有模板則以模板為準，把 change-report 填進對應節。）

```markdown
## 30 秒摘要

- **目的**：
- **影響範圍**：
- **驗證**：

## 檔案異動清單

（由 /change-report 填入）

## 架構／資料流導讀

（由 /change-report 填入）

## 驗證結果

- [ ] lint
- [ ] 單元／整合測試
- [ ] E2E（若適用）
- [ ] 其他：

## 風險與待確認

-

## 審閱指引（行動端）

1. 先讀本 PR 的 30 秒摘要與檔案清單。
2. 再對重要檔案查看 GitHub Mobile Unified Diff。
3. 需要語法高亮時，平板可將 github.com 改為 github.dev。
```

---

## Checklist

- [ ] 確認不在主幹分支上 push；必要時已另開 feature／cursor 分支
- [ ] 已有最新 `/change-report`（或本回合已執行；`/next-package` scaffold 除外）
- [ ] commit 僅含相關檔案；message 清楚
- [ ] 已 push 到正確遠端分支
- [ ] 已建立或更新 draft PR（或誠實回報僅準備了 body）
- [ ] PR body 含分層摘要，未貼大段 raw diff
- [ ] 回報含 PR URL 或明確的手動下一步

---

## 與其他 skill 的關係

| Skill | 關係 |
|-------|------|
| `/change-report` | **必要前置**（scaffold 除外）：本 skill 消費其輸出當 PR body |
| `/feature`／`/fix`／`/adjust`／`/refactor` | 實作收尾後，在觸發條件符合時呼叫本 skill |
| `/pr-acceptance-checklist` | 開 PR 後可選 `for-review` 貼 comment；`for-pr-body` 由 `/change-report` 消費 |
| `/new-branch-feature` | 本機開 `feature/{TICKET}`（**user-invoked**：本 skill 只能請使用者手動執行，不可代呼） |
| `/new-branch-cloud-agent` | Cloud／Background 開 `cursor/<name>-<suffix>`；在主幹上被攔截時優先用 |
| `/next-task` | Epic 或 sprint 收尾時建議（或於 Cloud 執行）本 skill；中途單任務循環不自動開 PR |
| `/next-package` | 僅交付＝scaffold 時，確認後迴圈前開同一張 draft；迴圈中／包尾只更新那張。本機不開 PR 不呼叫本 skill |
| `/package-loop` | 連續包分支上由它呼叫「連續包同步」「連續包收尾」；細節見 [package-loop.md](package-loop.md) |

---

## Examples

**Background Agent 做完功能**

→ Step 0：在 `cursor/…` 分支。Step 1：跑 `/change-report`。Step 2–3：commit + push。Step 4：`ManagePullRequest` 建 draft PR，body 含三層摘要。Step 5：回報 PR URL。

**本機使用者：「幫我開 PR」**

→ 即使先前 `/next-task` 沒 commit，經使用者明確要求後執行 Step 2–4；若仍在 `main` 有髒工作區，先開 `feature/…` 再推。

**本機使用者只說「功能好了」**

→ 不呼叫本 skill；跑完實作 skill 後建議「若要交付可呼叫 `/pr-delivery`」，並可先給 `/change-report` 預覽。

**`/next-package` scaffold**

→ 僅交付＝scaffold（雲端，或本機且使用者要同一 PR）。跳過 change-report → push → 建或更新同一張 draft。包尾再跑 change-report 更新那張。

**`/next-package` 本機整包、未要求開 PR**

→ 不呼叫本 skill。
