# agent-skills

個人／團隊用的 Agent Skills 庫，涵蓋需求拆解、實作、測試、重構、驗收與收尾整理。  
相容 [Skills CLI](https://github.com/vercel-labs/skills)（`npx skills`），可一鍵安裝到 Cursor、Claude Code 等 agent。

## 安裝 Install

在目標 repo 根目錄執行：

```bash
# 安裝全部 skills（專案級，可 commit 給團隊）
npx skills add ms0223900/agent-skills --skill '*' -y

# 只裝指定 skills
npx skills add ms0223900/agent-skills --skill feature --skill next-task --skill unit-test -y

# 全域安裝（本機所有專案都能用）
npx skills add ms0223900/agent-skills --skill '*' -g -y

# 指定 agent（例如同時給 Cursor 與 Claude Code）
npx skills add ms0223900/agent-skills --skill '*' -a cursor -a claude-code -y
```

其他來源寫法：

```bash
npx skills add https://github.com/ms0223900/agent-skills
npx skills add git@github.com:ms0223900/agent-skills.git
```

### 預覽 / 更新

```bash
# 列出此庫有哪些 skills
npx skills add ms0223900/agent-skills --list

# 更新已安裝的 skills（專案級，在該專案根目錄執行）
npx skills update

# 更新全域 skills（用 -g 安裝的）
npx skills update -g -y
```

#### 全域更新後要同步到 `~/.claude/skills`

`npx skills update -g -y` **只會更新 `~/.agents/skills`**；Claude Code 讀的是 `~/.claude/skills`，兩邊會不同步。更新後需再同步一次，可直接用腳本（更新 → 同步有差異的 skill → `diff -rq` 比對）：

```bash
# 更新 + 同步 + 比對
./scripts/update-global-skills.sh

# 已經更新過，只想同步
./scripts/update-global-skills.sh --sync-only
```

不想 clone 此 repo 時，等價的手動指令：

```bash
npx skills update -g -y

# 把 ~/.agents/skills 的每個 skill 目錄整個換進 ~/.claude/skills（含新增檔案，如 pr-delivery/package-loop.md）
for d in ~/.agents/skills/*/; do
  n=$(basename "$d")
  [ -L ~/.claude/skills/"$n" ] && continue   # 若已是 symlink 就不動
  rm -rf ~/.claude/skills/"$n" && cp -R "$d" ~/.claude/skills/"$n"
done

# 驗證：無輸出代表一致（~/.claude/skills 若有 vendored 或自建的 skill，會被列成 Only in，屬正常）
diff -rq ~/.agents/skills ~/.claude/skills
```

> 執行中的 Claude Code session 仍使用啟動時載入的舊 skill 清單，**新開 session** 才會讀到新版。

### Project vs Global

| 範圍 | 旗標 | 用途 |
|------|------|------|
| **Project**（預設） | 不加 `-g` | 寫入專案目錄，可 commit，團隊共享 |
| **Global** | `-g` | 裝到本機 user directory，跨所有專案 |

Private repo 需本機已具備 GitHub 權限（SSH key 或 HTTPS token）。

### 安裝群組（跨 skill 相對路徑）

Skills CLI（目前 `skills@1.5.21`）**只複製被選中的 skill 資料夾**，不會自動帶上 `../其他 skill/`。下列家族若單裝會斷掉相對路徑引用，請一次裝齊：

```bash
# resolve / next-task 家族（追蹤目錄選定 + 下一任務）
npx skills add ms0223900/agent-skills \
  --skill resolve-tracking-dir --skill next-task -y

# next-package 家族（整包；雲端或同一 PR 才先開 draft；會相對路徑讀上述 skill）
npx skills add ms0223900/agent-skills \
  --skill next-package --skill next-task --skill resolve-tracking-dir \
  --skill new-branch-cloud-agent --skill pr-delivery --skill change-report -y

# package-loop 家族（連續跑 next-package，每包 commit／push；手動觸發）
npx skills add ms0223900/agent-skills \
  --skill package-loop --skill next-package --skill next-task --skill resolve-tracking-dir \
  --skill new-branch-cloud-agent --skill pr-delivery --skill change-report \
  --skill independent-review --skill us-acceptance-check -y

# review-fix（審查並自動修文件本身的 P0/P1）；ticket-to-ai-spec／user-stories 要自動審查修正時一起裝
npx skills add ms0223900/agent-skills \
  --skill review-fix --skill independent-review -y

# refactor-scan 家族
npx skills add ms0223900/agent-skills \
  --skill refactor-scan --skill resolve-tracking-dir --skill next-task --skill refactor --skill distill-playbook -y

# test-audit（沒有跨 skill 相對路徑，但 Step 5 以 slash 呼叫 independent-review、Step 6 交付走 change-report，建議一起裝）
npx skills add ms0223900/agent-skills \
  --skill test-audit --skill independent-review --skill change-report -y

# doc-trim / adjust 家族（選定追蹤目錄）
npx skills add ms0223900/agent-skills \
  --skill doc-trim --skill adjust --skill resolve-tracking-dir -y
```

技術棧偵測（`reference.md` / `reference-stack.md`）與測試把關（`reference-test-gate.md`、`reference-test-red.md`）已內嵌在各自 skill 資料夾內，單裝 `feature`／`fix`／`adjust`／`unit-test` 等**不需要**額外指令。維護端來源在 `dev/shared/*.source.md`，改完後執行 `./scripts/sync-shared-refs.sh`。

### User-invoked vs model-invoked

標了 **（手動）** 的 skill 設了 `disable-model-invocation: true`：不會自動觸發，需你手動叫名（例如 `/wrap-up`、`/comment-trim`）。其餘可由 agent 依 description 自動觸發，或被其他 skill 呼叫。

## Skills 清單

### 流程編排

| Skill | 說明 |
|-------|------|
| `resolve-tracking-dir` | Resolve 恰好一個 `*/user-stories/<slug>/` 追蹤目錄（path → token → legacy → scan） |
| `next-task` | 選出下一個未完成任務並分派（一次一個）；閉環見其 `close-loop.md`；收尾時建議交付與 `/wrap-up` |
| `next-package` | 切相關未完成 US 為一包並 loop `/next-task`；雲端或使用者要同一 PR 時先開同一張 draft |
| `ticket-to-ai-spec` | 把原始 ticket 轉成 AI 可執行的開發規格（存檔後自動 `/review-fix`） |
| `user-stories` | 將需求拆成含 AC、測試策略、依賴關係的 User Stories |
| `review-fix` | 獨立審查文件（spec／US／plan）後，自動修文件本身的 P0/P1 並驗證；其餘交回呼叫端或列出 |
| `package-loop` **（手動）** | 連續跑 `/next-package` 直到追蹤目錄做完；每包一個 commit 並 push，進度寫進同一張 draft PR |
| `new-branch-feature` **（手動）** | 本機依 JIRA 從 master 開 `feature/{TICKET}` 分支 |
| `new-branch-cloud-agent` | Cloud／Background Agent 開 `cursor/<name>-<suffix>` 分支 |

### 決策釐清

| Skill | 說明 |
|-------|------|
| `grill-me` **（手動）** | 手動入口；呼叫後轉入 `grilling`（內容源自 [mattpocock/skills](https://github.com/mattpocock/skills)，已 vendored 進本 repo） |
| `grilling` | 對方案、決策或想法逐題壓力測試，達成共識前不執行（同上） |

`ticket-to-ai-spec`、`feature`、`refactor` 會在規格或架構仍有多個關鍵決策時暫停並建議使用 `/grilling`；不會在執行中偷偷自動完成訪談。執行 `npx skills add ms0223900/agent-skills --skill '*'` 時會一併安裝這兩支，無需另外裝 `mattpocock/skills`。

### 實作

| Skill | 說明 |
|-------|------|
| `feature` | 功能實作（評估複雜度、依測試策略、跨 Vue/Nuxt/Next） |
| `adjust` | 補充調整既有功能（更新 US → 測試策略 → 實作 → 驗收） |
| `fix` | 修正 ESLint / TypeScript / test / build 等有明確輸出的錯誤 |
| `refactor` | 重構（SOLID / Clean Code，可依任務測試策略） |
| `refactor-scan` | 判斷是否到重構時機；確認後才呼叫 `refactor` |

### 測試

| Skill | 說明 |
|-------|------|
| `unit-test` | 框架無關單元測試（Jest / Vitest） |
| `vue-integration-test` | Vue 2 元件整合測試（VTU + Jest + Vuex） |
| `react-integration-test` | React / Next 元件測試（RTL + user-event） |
| `e2e-test` | E2E（Playwright，BDD / AC 驅動） |

上述測試 skill、`feature`／`fix`／`adjust`／`refactor` 與 `test-audit` 共用 `reference-test-gate.md`（把關四題、垃圾測試清單、保留標準）；`feature`／`fix`／`adjust`／`refactor` 另有 `reference-test-red.md`（既有測試變紅的分辨、回歸測試須先紅）。稽核既有測試用 `/test-audit`（手動）。

### 環境／預覽

| Skill | 說明 |
|-------|------|
| `static-html-host` **（手動）** | 臨時用 `http.server`＋（可選）localtunnel 預覽靜態 HTML（tmux 常駐；用完須關掉） |

### 除錯與審查

| Skill | 說明 |
|-------|------|
| `quick-debug` | 快速定位 bug / 異常行為 |
| `find-component-render-path` | 分析 UI 元素如何被渲染、如何觸發 |
| `independent-review` | 獨立 sub-agent 批判式審查（只報告、不改碼） |
| `ui-acceptance` | 對 live URL 做視覺與規格實機驗收（截圖／Figma 對照、Light+Dark、DOM 對比；只報告、不改碼） |
| `security-audit` **（手動）** | 公開上線／公開宣傳前的全庫漏洞盤點（只報告、不改碼；源自 [cloudflare/security-audit-skill](https://github.com/cloudflare/security-audit-skill)，已 vendored） |
| `pr-acceptance-checklist` | PR／MR 驗收清單（`for-review` 完整／`for-pr-body` 精簡） |
| `us-acceptance-check` | 檢查 US 驗收條件是否已在程式碼中實現（靜態；UI 🔍 可接 `ui-acceptance`） |
| `merge-conflict-check` **（手動）** | dry-run 評估目前分支合進主幹會不會衝突 |

### 交付與審閱

| Skill | 說明 |
|-------|------|
| `change-report` | 以 git diff 產出分層變更報告（可選嵌入 `pr-acceptance-checklist` 的 `for-pr-body`） |
| `pr-delivery` | commit／push／建立 draft PR（消費 change-report；禁止直推 main） |

搭配 `.github/PULL_REQUEST_TEMPLATE.md`：PR 描述預設含行動端審閱指引。

**建議鏈結**：

1. 實作收尾（`feature`／`fix`／`adjust`／`refactor`）或 `/test-audit` 清完一批 → `/change-report`
2. Background Agent、或使用者要求交付、或 **epic／sprint 收尾**（見 `next-task` `close-loop.md`）→ `/pr-delivery`
3. 整包／同一 PR → `/next-package`（本機只說整包：不自動開 PR；雲端或使用者要同一 PR：確認後先 scaffold draft，再 loop `/next-task`；包尾再更新同一張 PR）
4. 開 PR 後可選 → `pr-acceptance-checklist`（`for-review`）貼成 comment
5. 分支：本機 JIRA → `new-branch-feature`；Cloud Agent → `new-branch-cloud-agent`
6. 寫完規格或拆完 US 要審查並修正 → `/review-fix`（`/ticket-to-ai-spec` 存檔後自動呼叫；只要報告 → `/independent-review`）
7. 連續做完整個追蹤目錄（每包 commit、push）→ `/package-loop`（手動；中途停下後重打即可接續）
8. 含 UI／樣式變更、要對稿或驗 dark mode／RWD → `/ui-acceptance`（需 live URL；摘要可併入 `/change-report`）；不要每個任務強制跑
9. **公開上線／對外宣傳前**（手動，偶爾）→ `/security-audit`；不要每個 PR 或 epic 自動跑

### 收尾與知識沉澱

| Skill | 說明 |
|-------|------|
| `wrap-up` **（手動）** | Router：列出下方收尾類 skill 與何時用（含上線前 `/security-audit`），本身不執行 |
| `comment-trim` **（手動）** | 精簡功能開發期間累積的贅述註解 |
| `doc-trim` **（手動）** | 精簡 US / spec / playbook 敘述文字（保留結構） |
| `test-audit` **（手動）** | 稽核既有測試（路徑／diff／整個專案），附證據找出低價值、綁實作、重複的測試，確認後分批清理 |
| `distill-playbook` **（手動）** | 把 epic/feature 驗收經驗蒸餾進 Playbook / Skill |
| `weekly-branch-report` **（手動）** | 依作者與日期整理「已合併 uat / 進行中」分支週報 |

撰寫／編輯 skill、`AGENTS.md` 或 `CLAUDE.md` 時可用 `writing-for-agents`（可由 agent 觸發；前身為 `writing-great-skills`）。來源：[mattpocock/skills](https://github.com/mattpocock/skills/tree/main/skills/productivity/writing-for-agents)，版本見 `skills-lock.json`，授權見 [MIT](dev/licenses/mattpocock-skills.LICENSE)。

## Repo 結構

```
.claude/skills/
├── feature/
│   ├── SKILL.md
│   └── reference*.md         # synced from dev/shared
├── wrap-up/SKILL.md
├── grill-me/SKILL.md
├── grilling/SKILL.md
├── resolve-tracking-dir/
│   ├── SKILL.md
│   └── reference.md
├── next-task/
│   ├── SKILL.md
│   ├── close-loop.md
│   └── reference.md
├── next-package/
│   ├── SKILL.md
│   └── reference.md
├── unit-test/
│   ├── SKILL.md
│   └── reference-*.md
└── ...
dev/shared/
├── stack-detect.source.md    # 維護端單一真相來源（非 skill）
├── test-value-gate.source.md # 測試把關：四題、垃圾清單、保留標準
└── test-red-handling.source.md # 既有測試變紅、回歸測試、取得改動前的結果
scripts/
├── sync-shared-refs.sh       # 把來源鋪進各 skill 的 reference*.md
├── update-global-skills.sh   # 更新全域 skills 並同步 ~/.agents/skills → ~/.claude/skills
└── lint-skills.mjs           # 檢查 skill frontmatter、連結與技能引用
```

每個 skill 是一個目錄，至少包含 `SKILL.md`（YAML frontmatter + 指示）。Skills CLI 會自動發現 `.claude/skills/`。`grill-me`／`grilling`／`security-audit` 以 vendored copy 形式放在 `.claude/skills/`，勿在 repo 根目錄為它們建立 `skills-lock.json` 條目，否則 Skills CLI 會把它們從可安裝清單排除。`writing-for-agents` 是本 repo 維護用的上游依賴，版本由 `skills-lock.json` 鎖定。

## 建議用法

1. 在目標專案安裝需要的 skills（或全部；跨 skill 家族見上方「安裝群組」）。
2. 用自然語言觸發 model-invoked skills，例如「下一個任務」「整包同一 PR」「幫我寫這個 util 的單元測試」「驗收 US-XXX」。
3. 收尾類請手動呼叫 `/wrap-up` 再選子 skill。公開上線或對外宣傳前的漏洞盤點請手動呼叫 `/security-audit`（不要每個 PR／epic 自動跑）。
4. 需要最新版時在該專案執行 `npx skills update`；全域安裝的用 `./scripts/update-global-skills.sh`（見「預覽 / 更新」）。

## 開發

```bash
node scripts/lint-skills.mjs
./scripts/sync-shared-refs.sh && git diff --exit-code
```
