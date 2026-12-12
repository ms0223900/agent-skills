# 獨立審查紀錄：browser-acceptance 規格

- 審查對象：[browser-acceptance.md](browser-acceptance.md)。v0.1 是先前評估報告裡的規劃；v0.2 是本次修訂版。
- 審查日期：2026-12-05（Asia/Taipei）
- 方法：上網找現成技能、工具與做法，從審查者角度挑出「遺漏」、「過度設計」、「和現成工具重複」三類問題。所有連結都在 2026-12-05 用 curl 確認可開啟（HTTP 200）。

## 1. 參考清單

| # | 參考 | 類型 | 和本規格的關係 |
|---|---|---|---|
| R1 | [vercel-labs/agent-browser](https://github.com/vercel-labs/agent-browser)，以及 [Security 文件](https://agent-browser.dev/security) | 工具 | 內建 `--allowed-domains`、`--content-boundaries`、`--max-output`、`--action-policy`、auth vault（密碼不進 LLM context），還有 `state save/load` |
| R2 | [agent-browser dogfood 技能](https://github.com/vercel-labs/agent-browser/blob/main/skill-data/dogfood/SKILL.md) | 現成技能 | 探索式 QA：報告模板、repro-first、`record start/stop` 錄影、發現問題就立即寫進報告 |
| R3 | [agent-browser PR #538：加入 dogfood 技能](https://github.com/vercel-labs/agent-browser/pull/538) | 做法 | 結構測試（CI、不需要 API key）加上「本機 HTML fixture 埋 bug」的 E2E eval |
| R4 | [agent-browser 官方技能安裝說明](https://agent-browser.dev/skills) | 現成技能 | `npx skills add vercel-labs/agent-browser` 提供隨版本更新的指令說明 |
| R5 | [anthropics/skills：webapp-testing](https://github.com/anthropics/skills/blob/main/skills/webapp-testing/SKILL.md) | 現成技能 | Playwright 腳本式測試，`scripts/with_server.py` 管理本機伺服器生命週期 |
| R6 | [microsoft/playwright-mcp](https://github.com/microsoft/playwright-mcp)，以及 [設定選項](https://playwright.dev/mcp/configuration/options) | 工具 | `--isolated`、`--storage-state`、`--secrets`（官方自稱是便利功能、不是安全邊界） |
| R7 | [neonwatty/qa-skills](https://github.com/neonwatty/qa-skills) | 現成技能包 | `/setup-profiles` 人工登入一次並保存 state；workflow markdown 轉 Playwright spec 再接 CI |
| R8 | [lackeyjb/playwright-skill](https://github.com/lackeyjb/playwright-skill) | 現成技能 | 通用 Playwright 自動化技能，可用 `npx skills` 安裝 |
| R9 | [agentskills.io：Evaluating skills](https://agentskills.io/skill-creation/evaluating-skills)、[Optimizing descriptions](https://agentskills.io/skill-creation/optimizing-descriptions) | 官方規範 | `evals/evals.json`、with_skill 對 without_skill、觸發 eval 20 則 × 3 次、train/validation 切分 |
| R10 | [Claude Code：skills](https://code.claude.com/docs/en/skills)、[hooks](https://code.claude.com/docs/en/hooks)、[headless](https://code.claude.com/docs/en/headless) | 官方文件 | `context: fork`、`background`、skill `hooks`、Stop 事件 exit 2、`--bare` 會跳過 skills |
| R11 | [Cursor：Agent skills](https://cursor.com/docs/context/skills) | 官方文件 | Cursor 支援的 frontmatter 只有 `name`、`description`、`paths`、`disable-model-invocation`、`icon`、`color`、`metadata`；也會讀 `.claude/skills/` |
| R12 | [Claude Code：Manage costs](https://code.claude.com/docs/en/costs)、[Agent SDK cost tracking](https://code.claude.com/docs/en/agent-sdk/cost-tracking) | 官方文件 | `total_cost_usd` 是本機牌價估算；估算值計入 `--max-budget-usd` |
| R13 | [claude-code#85400](https://github.com/anthropics/claude-code/issues/85400)、[claude-agent-sdk-python#579](https://github.com/anthropics/claude-agent-sdk-python/issues/579) | issue | Max 方案實付 0 仍被 `--max-budget-usd` 中止；維護者確認 `total_cost_usd` 是估算 |
| R14 | [Stagehand Observability](https://docs.stagehand.dev/v4/configuration/observability)、[browser-use PR #2171：在 agent history 與 evals 加入用量資料](https://github.com/browser-use/browser-use/pull/2171) | 工具做法 | 其他瀏覽器 agent 框架也把每次執行的 token 與成本記進歷史和 eval 結果，佐證 §7.2「每次執行都要記錄」 |
| R15 | [Playwright：Authentication](https://playwright.dev/docs/auth) | 官方文件 | storageState setup project；`playwright/.auth` 加入 gitignore |
| R16 | [VoltAgent/awesome-agent-skills](https://github.com/VoltAgent/awesome-claude-skills)、[ComposioHQ/awesome-claude-skills](https://github.com/ComposioHQ/awesome-claude-skills) | 清單 | 用來找技能；沒有找到「依情境做驗收、附成本記錄」的現成技能 |
| R17 | [mattpocock/skills](https://github.com/mattpocock/skills) | 現成技能包 | 只有 tdd、diagnosing-bugs、code-review 這類工程技能，**沒有**瀏覽器驗收技能；可借鏡的是「先建立回饋迴圈」的思路 |

## 2. 發現與處理

| # | 類型 | 發現 | 處理 |
|---|---|---|---|
| F1 | 重複 | v0.1 打算自己寫 `check-host.sh` 擋正式付款主機，但 agent-browser 內建 `--allowed-domains`，能在瀏覽器層擋掉導航與子資源 | **採納**：§3.2 改成 session 一律帶內建旗標；script 只補內建沒涵蓋的部分 |
| F2 | 遺漏 | 官方文件寫明 `--allowed-domains` 不能和 `--state`、`state load`、`--profile` 並用；v0.1 沒考慮「沿用帳號」時白名單會失效 | **採納**：§3.2、§6 寫明 `reuse-state` 時改由 `guard-command.sh` 檢查 `get url` |
| F3 | 重複 | v0.1 讓密碼走環境變數再靠掃描補救；agent-browser auth vault 的密碼本來就不進 LLM context，且會比對 origin | **採納**：§6 新增 `vault-login` 策略；`scan-secrets.sh` 保留為安全網 |
| F4 | 遺漏 | v0.1 沒處理 prompt injection 和 context 灌爆 | **採納**：§3.2 加入 `--content-boundaries`、`--max-output`、`--action-policy` 拒絕 eval |
| F5 | 重複 | 探索式找 bug 已有 dogfood 技能（R2），v0.1 的定位和它部分重疊 | **採納**：§1 非目標明列，`description` 和 `e2e-test` 的「不用」表都導向 dogfood；本技能限定「依情境的驗收」 |
| F6 | 借鏡 | dogfood 的「發現問題立即寫進報告」與 repro-first 錄影，能避免中斷時遺失證據 | **採納**：§2.5 第 5 步 |
| F7 | 過度設計 | v0.1 的彙整有 HTML 報表的想像；單人使用時用 Markdown 表就夠 | **採納**：§7.3 只輸出 Markdown 表 |
| F8 | 過度設計 | 曾考慮做驅動層抽象，同時支援 agent-browser 和 Playwright MCP | **採納**：§1、§2.4 只支援 agent-browser；Playwright MCP 只列為人工替代 |
| F9 | 遺漏 | v0.1 的 evals 需要真實站台，可重複性差，還可能碰到金流 | **採納**：§8.2 改用本機 fixture 埋 bug（R3 做法） |
| F10 | 遺漏 | 手動觸發技能的「觸發 eval」意義不同：該驗的是「不會被自動觸發」 | **採納**：§8.1 只放負例，正負例 eval 改做在鄰近技能上 |
| F11 | 遺漏 | 情境缺少「重置到起始狀態」、步驟上限、追溯到 US 的欄位 | **採納**：§4.1 新增 `reset`、`max_steps`、`source` |
| F12 | 遺漏 | 先前以為 `--max-budget-usd` 是花費上限；在訂閱下它其實比較的是估算值（R12、R13） | **採納**：§7.1 改寫結論與限制手段，並加上 `ANTHROPIC_API_KEY` 未設定的 preflight 檢查 |
| F13 | 遺漏 | Cursor 不支援 `context` 和 `allowed-tools`（R11），v0.1 的隔離只寫了 Claude Code | **採納**：§2.3 三層退路，報告加 `isolation` 欄位，`none` 時不得判通過 |
| F14 | 遺漏 | `--bare` 會跳過 skills 而且不用訂閱登入（R10），若在 runner 裡加上會讓技能載不到 | **採納**：§7.3 註明不加 `--bare` |
| F15 | 借鏡 | qa-skills 的 workflow 轉 Playwright spec 管線（R7）可以當 P2「穩定情境轉回歸」的參考 | **部分採納**：§10 `e2e-test` 調整引用這個方向，但不引入 qa-skills 依賴 |
| F16 | 不採納 | 直接安裝 anthropics webapp-testing（R5）取代本技能 | 它是「寫 Playwright 腳本」，沒有驗收報告、證據規則和成本記錄，定位不同。`with_server.py` 管理伺服器生命週期的做法可在 P1 runner 參考 |
| F17 | 不採納 | 直接用 dogfood 取代本技能 | dogfood 是無情境的探索，沒有 Given/When/Then 核對、事件順序和狀態對照，也沒有執行指標。兩者並存 |
| F18 | 已知限制 | `guard-command.sh` 由 SKILL.md 步驟呼叫，在 Cursor 上屬於「agent 自律」，無法強制 | **標示**：真正的硬限制是 agent-browser 內建旗標（瀏覽器層）；Claude Code 再加 PreToolUse hook。規格不宣稱 Cursor 上有強制力 |

## 3. 仍待實測的【推測】項目

1. Cursor 遇到 `context`、`allowed-tools`、`hooks` 這些未知 frontmatter 欄位時的行為。
2. Cursor 自訂子代理的設定方式，以及能否只傳情境檔路徑。
3. skill 層級 hooks 在 `context: fork` 子代理內是否生效。
4. `claude -p --output-format json` 中 turns 與 usage 的確切欄位名稱。
5. `npx skills` 在使用端寫入的 lock 檔，是否記錄可追溯的 source commit 或 hash。
6. agent-browser `skills get` 子指令的技能名稱，以及要釘哪個 agent-browser 版本。
