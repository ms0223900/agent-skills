# 規格書：browser-acceptance（AI 瀏覽器驗收）與自動化驗收導入

| 欄位 | 值 |
|---|---|
| 狀態 | 草案（v0.2，已依獨立審查修訂） |
| 分支 | `spec/browser-acceptance`（從 `main` @ `918e9b2` 開出） |
| 範圍 | 只定義規格，**不在本 PR 實作**任何技能、腳本或 workflow |
| 不在本 PR | skills lint、`distill-playbook` 的 `refactor-review` 壞引用（另開 PR 處理） |
| 審查紀錄 | [browser-acceptance-review.md](browser-acceptance-review.md) |

標記說明：**【決定】** 是使用者已拍板的事項；**【推測】** 是還沒有實測或官方文件確認的部分，實作時必須先驗證；**【待補】** 要由使用者提供。

---

## 0. 已定案的決定

| # | 決定 | 本規格的落點 |
|---|---|---|
| D1 | `browser-acceptance` 先**手動觸發** | frontmatter 設 `disable-model-invocation: true`（§2.1） |
| D2 | 能開子代理就開，驗收者與寫碼者分開 | Claude Code 用 `context: fork`；Cursor 用退路（§2.3） |
| D3 | Claude Code 與 Cursor 各占一半 | 硬性守門寫在**技能步驟會呼叫的 scripts** 和 agent-browser 內建旗標裡；hooks 只是 Claude Code 的額外一層（§3、§9） |
| D4 | 不寫具體產品情境 | 只定義情境的格式與介面，情境內容全部標【待補】（§4） |
| D5 | 只用訂閱額度，不另付 API 費 | 不把 `--max-budget-usd` 當花費上限；主要靠手動執行、`--max-turns`、timeout 與停損規則限制（§7） |
| D6 | 版本至少記 commit SHA，tag 可選 | §11 |

---

## 1. 目標與非目標

**目標**

1. 讓驗收 agent **只看情境與畫面**，從真實瀏覽器操作，產出有截圖證據、事件順序、狀態前後對照與 UX 異常的驗收報告。
2. 每次執行留下可彙整的記錄，包括成功與失敗、耗時、token、重試和人工介入，用來評估技能的可靠性與成本。
3. 技能本身也可被驗收：結構檢查（由另一個 lint PR 負責）、觸發 evals、產出 evals。

**非目標**

- 不取代 Playwright 回歸測試。流程穩定且需要每次 CI 重跑的情境，要轉成 `@playwright/test`（由 `e2e-test` 技能負責）。
- 不做探索式「找 bug」。那是 agent-browser 官方 `dogfood` 技能的工作（見審查紀錄 R2），本技能只做**依情境的驗收**。
- 不處理正式金流、正式帳號、CAPTCHA、硬體金鑰或 push／簡訊驗證，這些一律交給人。
- 不抽象化瀏覽器驅動層。預設且唯一的驅動是 agent-browser。Playwright MCP 只在 §2.4 列為人工替代方案，不寫成 adapter。

---

## 2. 技能結構（P0）

### 2.1 目錄

```
.claude/skills/browser-acceptance/
├── SKILL.md                     # 流程與規則（目標 < 200 行）
├── reference-report.md          # 報告格式與指標定義（§5）
├── reference-scenario.md        # 情境格式與介面（§4）
├── reference-auth.md            # 登入與 session（§6）
├── reference-safety.md          # 守門與停損規則（§3）
├── templates/
│   ├── scenario.md              # 空白情境（全部欄位【待補】）
│   └── report.md                # 報告骨架，執行一開始就複製到輸出目錄
├── scripts/
│   ├── preflight.sh             # 執行前檢查（§3.1）
│   ├── guard-command.sh         # 指令守門，可被步驟呼叫，也可被 hook 呼叫（§3.2）
│   ├── scan-secrets.sh          # 掃描輸出目錄有沒有敏感值（§3.3）
│   ├── validate-report.mjs      # 報告結構驗證（§5.3）
│   └── record-run.mjs           # 寫入 runs.jsonl（§7.3）
└── evals/
    ├── evals.json               # 產出 evals（§8.2）
    ├── trigger-queries.json     # 手動觸發技能只放「不應自動觸發」的負例（§8.1）
    └── fixtures/                # 本機靜態 HTML，內含刻意埋入的 bug（§8.2）
```

- 所有 reference 都放在本資料夾內。因為 skills CLI 只複製被選中的資料夾，不能引用 `../其他技能/`。
- 「之後要補的付款等模組」以 `reference-module-<name>.md` 的命名加入，SKILL.md 只寫「情境宣告的模組才讀」。本規格不定義任何具體模組（D4）。

### 2.2 frontmatter

```yaml
---
name: browser-acceptance
description: 依情境檔（Given/When/Then）用 agent-browser 從畫面操作驗收網頁流程，產出含截圖證據、事件順序、狀態對照、UX 異常與執行指標的驗收報告。手動呼叫 /browser-acceptance <情境檔>。探索式找 bug 用 dogfood；寫 Playwright 回歸測試用 /e2e-test；靜態比對程式碼是否實作 AC 用 /us-acceptance-check。
disable-model-invocation: true
context: fork
background: false
allowed-tools: Bash(agent-browser:*), Bash(bash .claude/skills/browser-acceptance/scripts/*), Bash(node .claude/skills/browser-acceptance/scripts/*), Read, Write
compatibility: Requires agent-browser CLI (pinned version, see §11). Claude Code uses context fork; Cursor falls back per §2.3.
---
```

- `context`、`background`、`allowed-tools`、`hooks` 是 Claude Code 的延伸欄位。Cursor 文件列出的 frontmatter 只有 `name`、`description`、`paths`、`disable-model-invocation`、`icon`、`color`、`metadata`。所以 **Cursor 上不能依賴這些欄位**。Cursor 是否會靜默忽略未知欄位屬於【推測】，實作時要先在 Cursor 載入一次確認。
- `background: false`：官方說明背景 fork 會用較窄的工具集，而本技能需要 Bash。
- `allowed-tools` 只是**預先核准**，不是限制。「驗收者不讀實作程式碼」仍要靠 SKILL.md 的規則，加上 §2.3 的隔離來達成。

### 2.3 驗收者與寫碼者分離【決定 D2】

| 環境 | 做法 |
|---|---|
| Claude Code | `context: fork`：子代理看不到原本的對話歷史，只拿到技能內容和參數（情境檔路徑）。SKILL.md 必須自足。 |
| Cursor（退路 1） | SKILL.md 第 0 步：若平台提供自訂子代理或 Task 工具，就派一個只拿「情境檔路徑、起始網址、本技能路徑」的子代理執行。Cursor 自訂子代理的確切設定方式是【推測】，需實測。 |
| Cursor（退路 2） | 不能開子代理時，請使用者**開新對話**並只貼入 `/browser-acceptance <情境檔>`。 |
| 退路都不可用 | 在同一對話執行，但報告標頭的 `isolation` 欄位填 `none`，結論只能是「有條件通過」或「不通過」。 |

報告標頭必填 `isolation: fork | subagent | new-chat | none`，讓彙整時能分開看。

### 2.4 驅動工具

- 預設且唯一：**agent-browser**。版本要在報告裡記錄（§11）。
- 指令細節不在本技能裡重寫。SKILL.md 只寫本技能特有的規則：條件等待、換頁後重新 snapshot、卡號類欄位逐鍵輸入這類「已知坑」放到模組裡。指令用法以 `agent-browser --help` 與 agent-browser 官方技能（`npx skills add vercel-labs/agent-browser`）為準，避免和上游版本漂移。
- Playwright MCP（`--isolated --storage-state --secrets`）只列為「agent-browser 不可用時的人工替代」，不寫進流程。

### 2.5 SKILL.md 流程（摘要）

0. **隔離確認**（§2.3）。
1. **讀情境檔**，用 `validate-report.mjs --scenario` 檢查必填欄位（§4）。缺欄位就停止並列出缺什麼，不自行補值。
2. **執行前檢查** `scripts/preflight.sh <情境檔>`（§3.1）。沒通過就停止。
3. **建立輸出目錄**，複製 `templates/report.md`，先填標頭（版本、isolation、開始時間）。
4. **登入**（依 `account_strategy`，§6）。
5. **逐步執行** Given/When/Then：
   - 每步開始時記時間戳（Asia/Taipei）。
   - 執行每個 agent-browser 指令前，先經過 `guard-command.sh` 檢查。
   - 在情境指定的截圖點截圖。
   - **發現 UX 異常立即寫進報告**（不要累積到最後）。參考 dogfood 的 repro-first 做法：互動型問題用 `record start/stop` 錄影，靜態問題一張截圖即可。
6. **核對**：輸入對輸出、事件順序、狀態前後對照、最終狀態。
7. **停損**：同一步重試超過 3 次、遇到 CAPTCHA 或 2FA、守門腳本拒絕，就停止並回報卡在哪一步，不自行改寫流程。
8. **收尾**：執行 `scan-secrets.sh`、`validate-report.mjs`、`record-run.mjs`，三者都通過才算完成，然後關閉 session。

---

## 3. 守門 scripts（P0）【決定 D3】

原則：**能用 agent-browser 內建旗標的就用內建**；scripts 只補內建沒涵蓋的部分。hooks（§9）只是把同一支 script 在 Claude Code 上再掛一次。

### 3.1 `preflight.sh <scenario>`

| 檢查 | 失敗行為 |
|---|---|
| `agent-browser --version` 等於情境或 `reference-safety.md` 釘的版本範圍 | 停止 |
| 起始網址主機在情境的 `allowed_domains` 內 | 停止 |
| 情境宣告 `environment: test`，且起始網址不屬於情境的 `forbidden_domains` | 停止 |
| `ANTHROPIC_API_KEY` **未設定**（D5：避免從訂閱改成按量計費） | 停止並提示 |
| 輸出目錄已列在 `.gitignore` 裡 | 警告 |
| 需要的 auth profile 或 state 檔存在（§6） | 停止 |

### 3.2 session 啟動參數與 `guard-command.sh`

**session 啟動時一律帶上**（官方 Security 文件列出的旗標）：

- `--allowed-domains <情境 allowed_domains>`：封鎖非白名單網域的導航與子資源，正式付款主機只要不在白名單就無法到達。
- `--content-boundaries`：讓 agent 能分辨頁面內容和工具輸出，防 prompt injection。
- `--max-output <N>`：防止頁面內容灌爆 context。
- `--action-policy`：拒絕 `eval`，下載和上傳也預設拒絕。

**限制（官方文件明列）**：`--allowed-domains` 不能和 `--state`、`state load`、`--profile` 一起用。所以 `account_strategy: reuse-state`（§6）的情境**無法使用網域白名單**，這時改由 `guard-command.sh` 在送出任何輸入前檢查 `agent-browser get url` 的主機。

**`guard-command.sh "<command>"`**（exit 0 放行，exit 2 拒絕並在 stderr 寫原因）：

1. 拒絕 `open <url>`，除非 url 等於情境的 `start_url`。對應「只點畫面、不手打網址」原則。
2. 若情境宣告了敏感欄位（模組定義），在 `fill`、`type`、`press` 這類欄位前，先確認 `get url` 主機在模組允許清單內。
3. 拒絕會印出秘密的指令，例如 `echo $…PASSWORD`、`cat .env`、`printenv`。
4. 拒絕 `eval`（第二層，第一層是 `--action-policy`）。

### 3.3 `scan-secrets.sh <output-dir>`

- 掃描報告、snapshot、log 是否含有情境宣告的秘密值。值從環境變數讀取，只比對、不輸出。
- 命中時 exit 2，並列出檔名與行號（不印出值）。
- 存在原因：已知有工具曾在 snapshot 裡留下密碼明文，詳見研究筆記。內建的 auth vault 能避免密碼進入 LLM，但不保證每一種輸出都乾淨。

---

## 4. 情境格式與介面（P0）【決定 D4：只定義格式，內容待補】

情境檔是 Markdown 加 YAML front matter。**本 repo 不放任何具體產品情境**；情境放在使用端 repo，建議路徑 `docs/acceptance/scenarios/<slug>.md`。

### 4.1 front matter 欄位

| 欄位 | 必填 | 說明 |
|---|---|---|
| `id` | ✓ | 穩定 slug，用來彙整 runs |
| `title` | ✓ | 【待補】 |
| `start_url` | ✓ | 唯一允許手打的網址 |
| `environment` | ✓ | `local` / `preview` / `test`；不得為 `production` |
| `allowed_domains` | ✓ | 傳給 `--allowed-domains` 的清單 |
| `forbidden_domains` | | 明確禁止的主機（例如正式金流主機）【待補】 |
| `account_strategy` | ✓ | `fresh` / `vault-login` / `reuse-state`（§6） |
| `auth_profile` | 條件 | `vault-login` 時必填：agent-browser auth profile 名稱 |
| `state_file` | 條件 | `reuse-state` 時必填：路徑必須在 gitignore 內 |
| `initial_state` | | 起始狀態描述（例如餘額）【待補】 |
| `reset` | | 如何回到起始狀態：指令或「人工」【待補】 |
| `modules` | | 要載入的 `reference-module-*.md` 名稱清單 |
| `secrets_env` | | 要給 `scan-secrets.sh` 比對的環境變數名稱清單 |
| `max_steps` | | 步驟上限，超過就停損（預設 40） |
| `source` | | 對應的 US 或 AC 路徑，用來追溯 |

### 4.2 內文區塊（固定標題）

```markdown
## 步驟
- Given 【待補】
- When 【待補】
- Then 【待補】

## 核對
- 輸入 → 輸出：【待補】
- 事件順序：【待補】
- 狀態前後對照：【待補】
- 最終狀態：【待補】

## 截圖點
- NN-<名稱>.png：【待補】
```

### 4.3 介面約定

- 技能的唯一參數是情境檔路徑：`/browser-acceptance docs/acceptance/scenarios/<slug>.md`。
- Given/When/Then 文字應從 US 的 AC 複製或引用（`source`），不另外編一套，和 `e2e-test` 共用同一個來源。
- 情境穩定後可轉成 Playwright 回歸測試，交給 `/e2e-test`（§10）。

---

## 5. 報告格式（P0）

### 5.1 輸出目錄

`acceptance-runs/<scenario-id>/<YYYYMMDD-HHMMSS>/`，內容為 `report.md`、`screenshots/`、`videos/`、`run.json`。`acceptance-runs/` 必須加入使用端 repo 的 `.gitignore`。

### 5.2 `report.md` 必要區塊

1. **標頭**：scenario id、開始與結束時間（Asia/Taipei）、`isolation`、版本欄位（§11）、模型、平台（`claude-code` / `cursor`）。
2. **結論**：通過 / 不通過 / 有條件通過，加一句理由。
3. **逐步紀錄**：# / 時間戳 / 步驟 / 指令摘要 / 結果 / 截圖。
4. **輸入／輸出一致性**。
5. **事件順序**。
6. **狀態前後對照**（有計數或餘額時）。
7. **UX 異常**：嚴重度（高、中、低）/ 現象 / 重現步驟 / 證據（截圖或影片）。
8. **指標**（§7.2，每欄都要標「實測」、「估計」或「無法取得」）。
9. **限制**：沒驗證到的項目、偏離情境之處、`isolation` 不是 fork 時的說明。

密碼與 token 一律不出現；測試信箱和訂單編號可以列。

### 5.3 `validate-report.mjs`

- `--scenario <file>`：檢查 §4.1 必填欄位與條件必填欄位。
- `--report <dir>`：檢查 §5.2 九個區塊都在；截圖路徑都存在；指標欄都有標註；結論只能是三種值之一；`isolation: none` 時結論不得為「通過」。
- 零外部相依（Node 標準庫），exit 0 或 1。由 SKILL.md 收尾步驟呼叫，也可被 Claude Code Stop hook 呼叫（§9）。

---

## 6. 登入與 session（`reference-auth.md`，P1）

優先順序沿用「AI 代理登入帳密做法」研究筆記：能用 API 就不用網頁登入；需要網頁登入時，密碼不進 LLM context。

| `account_strategy` | 做法 | 備註 |
|---|---|---|
| `fresh`（預設） | 每次用一次性信箱註冊新帳號，開新 session | 密碼由 `preflight.sh` 產生並放進環境變數，只透過 auth vault 或 stdin 傳給 agent-browser |
| `vault-login` | `agent-browser auth login <profile>`；profile 由人事先用 `auth save … --password-stdin` 建好 | 官方說明 vault 的密碼不會進入 LLM context，且登入前會比對 origin |
| `reuse-state` | `state load <state_file>` | **不能和 `--allowed-domains` 並用**，改由 `guard-command.sh` 檢查主機；state 檔要在 gitignore 內並定期重建 |

- 遇到 CAPTCHA、2FA、OAuth 同意畫面就停下，交給人處理。可參考 qa-skills 的 `/setup-profiles`：人工在有畫面的瀏覽器登入一次，再保存 state。
- 使用端設定（skills CLI 不會複製這些，所以寫在 README 的「使用端設定」）：
  - `.gitignore`：`acceptance-runs/`、所有 state 檔路徑。
  - `.claude/settings.json` deny：`Read(./.env)`、`Read(./.env.*)`、`Read(./secrets/**)`。

---

## 7. 成本、額度與執行限制（P1）【決定 D5】

### 7.1 結論：`--max-budget-usd` 與 `total_cost_usd` 在訂閱登入下的意義

| 項目 | 訂閱登入下的行為 | 依據 |
|---|---|---|
| `total_cost_usd` | **用牌價在本機估算的 API 等值金額，不是實際帳單**；訂閱用量內實付為 0 | 官方 [Manage costs](https://code.claude.com/docs/en/costs)、[Agent SDK cost tracking](https://code.claude.com/docs/en/agent-sdk/cost-tracking)；SDK 維護者在 [claude-agent-sdk-python#579](https://github.com/anthropics/claude-agent-sdk-python/issues/579) 的回覆 |
| `--max-budget-usd` | **還是會生效**，但比較的是同一個「估算金額」：估算值達到上限就中止，即使實付為 0、額度還有剩 | 官方 costs 文件說明估算值「counts toward `--max-budget-usd`」；[claude-code#85400](https://github.com/anthropics/claude-code/issues/85400) 在 Max 方案重現 `Error: Exceeded USD budget (1)`（該 issue 因無人回應被標為 stale 而關閉，Anthropic 沒有正式回應） |
| 實際額度 | 看 `/usage`、`/status` 的方案用量條，或 claude.ai 的 Settings → Usage | 官方 [Pro/Max 使用說明](https://support.claude.com/en/articles/11145838-use-claude-code-with-your-pro-max-or-ultra-plan) |
| 計費陷阱 | 若環境中設了 `ANTHROPIC_API_KEY`，Claude Code 會改用 API key 並按量計費 | 同上 |

**規格採用**：

- `--max-budget-usd` **不當花費上限**。可選擇性當「單次工作量保險絲」，值寫在 runner 設定裡，並在報告註明「估算值觸發，非實付」。
- 主要限制手段：
  1. **只手動執行**（D1），CI 不自動跑 AI 驗收（§10.3）。
  2. `--max-turns <N>`（預設 40）。
  3. 外層 `timeout <秒>`（預設 900）。
  4. SKILL.md 停損：同一步超過 3 次重試、`max_steps` 上限、守門拒絕就停。
  5. `preflight.sh` 確認 `ANTHROPIC_API_KEY` 未設定。
- `total_cost_usd` 記錄在報告，欄位名寫成 `api_equivalent_usd_estimate`，不能當成本結論。

### 7.2 指標欄位

| 欄位 | 來源 | 標註 |
|---|---|---|
| `duration_wall_ms` | runner 自己計時（開始到報告驗證通過） | 實測 |
| `tool_time_ms` | 報告逐步時間戳加總 | 實測（有重疊時註明） |
| `ai_think_ms` | 通常無法精確拆出 | 無法取得時標示，不能用總耗時減工具時間 |
| `input/output/cache tokens` | `claude -p --output-format json` 的 `usage` | 實測（平台回報） |
| `api_equivalent_usd_estimate` | `total_cost_usd` | 估計 |
| `num_turns`、`retries`、`human_interventions`、`tool_deviation` | JSON 結果加報告 | 實測或人工填寫；JSON 欄位名稱是【推測】，需實測 |
| `quota_note` | 執行前後人工看 `/usage` 記下 | 人工 |

Cursor 上拿不到上述 JSON。只記錄耗時、重試、人工介入，token 欄位標「無法取得」。

### 7.3 runner 與彙整（P1，Claude Code 限定）

- `scripts/acceptance-run.sh <scenario>`（放在 repo 根目錄 `scripts/`，屬於開發工具，不放進技能資料夾）：
  ```bash
  timeout 900 claude -p "/browser-acceptance $SCENARIO" \
    --output-format json --max-turns 40 > "$OUT/claude.json"
  node .claude/skills/browser-acceptance/scripts/record-run.mjs "$OUT"
  ```
  不加 `--bare`：官方說明 bare 模式會跳過 skills 自動探索，而且不使用訂閱登入。
- `record-run.mjs` 把 §7.2 欄位與 §11 版本欄位寫進 `acceptance-runs/runs.jsonl`，每次執行一行。
- `scripts/summarize-runs.mjs` 依 scenario 彙整成功率、平均與標準差耗時、平均 token、`isolation` 分布，輸出 Markdown 表。**不做 HTML 儀表板**（見審查紀錄 F7）。

---

## 8. Evals（P1）

### 8.1 觸發 evals

- 本技能是手動觸發（D1），所以觸發 eval 只驗證**不會被自動觸發**：放 8–10 則近似題負例，例如「幫我寫 Playwright 測試」、「驗收 US-12 的 AC」、「QA 一下這個網站」。期望觸發率是 0。
- 同時為鄰近技能補觸發 evals，確認邊界清楚：`e2e-test`、`us-acceptance-check`、`pr-acceptance-checklist`。各約 20 則，正負例各半，每則跑 3 次，閾值 0.5，切 60/40 的 train/validation。依據 [agentskills.io：Optimizing descriptions](https://agentskills.io/skill-creation/optimizing-descriptions)。
- 腳本 `scripts/run-trigger-evals.sh` 採用官方範例：用 `claude -p --output-format json` 檢查有沒有 `Skill` tool_use。只在本機手動跑（D5）。

### 8.2 產出 evals

- 依 [agentskills.io：Evaluating skills](https://agentskills.io/skill-creation/evaluating-skills) 的 `evals/evals.json` 格式，起步 3 則。
- **目標站台用本機 fixture**：`evals/fixtures/` 放靜態 HTML，刻意埋入已知問題，例如導向空白頁、輸入值沒反映在輸出、通知時間早於事件。用 `python3 -m http.server` 起服務。做法參考 agent-browser 的 dogfood eval（審查紀錄 R3）：不用真實站台與金流，可重複。
- 評分：assertions 對照報告。例如「UX 異常區塊包含埋入問題 X」、「結論為不通過」、「`validate-report` 通過」、「`scan-secrets` 無命中」。
- 比較 with_skill 與 without_skill（只給 agent-browser、不給本技能），工作區放 `browser-acceptance-workspace/iteration-N/`，加入 gitignore。

---

## 9. Claude Code hooks（P2，額外一層）【決定 D3】

在 SKILL.md frontmatter 宣告（Claude Code 支援 skill 層級的 `hooks`）：

```yaml
hooks:
  PreToolUse:
    - matcher: Bash
      hooks:
        - type: command
          command: bash .claude/skills/browser-acceptance/scripts/guard-command.sh --from-hook
  Stop:
    - hooks:
        - type: command
          command: node .claude/skills/browser-acceptance/scripts/validate-report.mjs --from-hook
```

- `guard-command.sh --from-hook` 從 stdin 讀 hook JSON 取出指令，拒絕時 exit 2。
- Stop hook 在報告驗證失敗時 exit 2，讓 Claude 回去補完（官方 hooks 文件說明 Stop 事件 exit 2 會讓 Claude 繼續工作）。
- 【推測】需實測：skill 層級 hooks 在 `context: fork` 的子代理裡是否生效、生效範圍、官方文件提到的「limits on skill hooks」。
- Cursor 有自己的 hooks 機制（`hooks.json`），本規格**不**定義 Cursor hooks。Cursor 上只靠 §3 的步驟內 scripts。

---

## 10. 對既有技能的調整（P1–P2）

| 檔案 | 調整 | 優先 |
|---|---|---|
| `e2e-test/SKILL.md` | 「不用」表加兩列：依情境做 AI 驗收 → `/browser-acceptance`；探索式找 bug → agent-browser `dogfood`。加一段：情境穩定後依情境檔的 Given/When/Then 轉成 Playwright 測試，並沿用 storageState setup project。 | P1 |
| `us-acceptance-check/SKILL.md` | 🔍 需人工確認時，建議 `/browser-acceptance`。若 US 目錄已有對應報告（以 `source` 欄位反查），把報告路徑列為證據。**沒有報告時不得標記執行期通過**。保留「只改 US 文件」原則。 | P1 |
| `pr-acceptance-checklist/SKILL.md` | `for-review` 的「建議測試」可輸出一份符合 §4 格式的情境骨架（內容標【待補】）；`for-pr-body` 多一行「AI 驗收：報告路徑或未跑原因」。 | P1 |
| `next-task/close-loop.md` | C2 加一列：任務標「驗收方式：browser」且環境就緒 → 提示使用者手動 `/browser-acceptance`（D1：不自動代跑）；環境未就緒則回報未跑原因。 | P1 |
| `.github/PULL_REQUEST_TEMPLATE.md` | 「驗證結果」加 `- [ ] AI 驗收報告（路徑或 N/A）`。 | P2 |
| `user-stories/SKILL.md` | US 範本加選填欄位「驗收情境」，指向情境檔。這個範本被很多技能讀，所以放 P2，改前先跑 `/independent-review`。 | P2 |
| `README.md` | 新增：技能清單列、安裝方式（單一資料夾，無跨技能相對路徑）、使用端設定（§6）、agent-browser 安裝與版本、開發段落（evals、runner）。 | P1 |

---

## 11. 版本追蹤【決定 D6】

每份報告標頭與每行 `runs.jsonl` 都必須記錄：

| 欄位 | 取得方式 |
|---|---|
| `skill_sha` | **必填**。若技能目錄位於 agent-skills 的 git clone，用 `git -C <skill-dir> rev-parse HEAD`；若是 `npx skills` 安裝的副本，讀使用端的 skills lock 檔記錄的 source 與 hash（lock 檔欄位名稱是【推測】，需實測），並在 `skill_sha_source` 註明來源 |
| `skill_tag` | 可選。agent-skills 打 `browser-acceptance-vX.Y.Z` tag 時記錄 |
| `agent_browser_version` | `agent-browser --version` |
| `claude_code_version` | `claude --version`（Cursor 填 `n/a`） |
| `model` | 由 runner 或報告填入 |
| `scenario_id` + `scenario_sha` | 情境檔的 git blob hash（`git hash-object`） |
| `target_ref` | 被測站台的 commit SHA 或部署網址【待補：使用端提供方式】 |

Tag 策略（可選）：技能行為有變更時打 `browser-acceptance-vX.Y.Z`，並在 README 變更紀錄寫一行。目前 repo 沒有任何 tag，不強制。

---

## 12. 使用端 CI（P2，放在使用端 repo，不在 agent-skills）

| 車道 | 觸發 | 內容 |
|---|---|---|
| 穩定回歸 | 每個 PR | `@playwright/test`（可加 playwright-bdd）、storageState setup project、`trace: 'retain-on-failure'`，上傳 artifact |
| AI 驗收 | **只用 `workflow_dispatch`** | 手動按鈕觸發。用 [`anthropics/claude-code-action@v1`](https://code.claude.com/docs/en/github-actions) 搭配 `CLAUDE_CODE_OAUTH_TOKEN`（訂閱 token，會消耗訂閱額度），`claude_args: "--max-turns 40"`，job 設 `timeout-minutes: 20`。上傳 `acceptance-runs/` 為 artifact；`ANTHROPIC_API_KEY` **不得**設為 secret |

- AI 車道不放進每個 PR：結果非決定性、會消耗額度，單次通過也不代表可靠（D5）。
- agent-skills 自己的 CI（skills lint）由另一個 PR 負責，本規格不重複定義。

---

## 13. 分階段與工作量（估計）

| 階段 | 內容 | 估計 |
|---|---|---|
| P0 | §2 技能骨架、§3 守門 scripts、§4 情境格式、§5 報告與 `validate-report`；用一份【待補】情境在本機 fixture 試跑 1 次 | 1–1.5 天 |
| P1 | §6 auth、§7 runner 與彙整、§8 evals、§10 的 P1 調整、README | 2 天 |
| P2 | §9 hooks 實測、§12 使用端 CI、§10 的 P2 調整、可選 tag | 1.5 天 |

## 14. 驗收本規格的條件

- [ ] 使用者確認 §0 決定的落點正確。
- [ ] 【推測】項目在 P0 實作前逐一實測，結果回填本文件：Cursor 未知欄位、Cursor 子代理、fork 內的 skill hooks、`claude -p` JSON 欄位名稱、skills lock 欄位。
- [ ] 【待補】項目由使用者提供：情境內容、模組、`target_ref` 提供方式。
