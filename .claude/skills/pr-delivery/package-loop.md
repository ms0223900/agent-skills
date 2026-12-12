# pr-delivery：連續包模式

目前分支有連續包標記（`git config --get "branch.$(git branch --show-current).package-loop"` 有值）時，本檔優先於 SKILL.md 的觸發表。

| 呼叫情況 | 動作 |
|---|---|
| `/package-loop` 呼叫「連續包同步」 | 跳過 `/change-report` 與 Step 2；本分支沒有 PR → 用呼叫端提供的標題與 body 建 draft PR；有連續包 PR → 只更新 body 的四段（狀態、已完成的包、待人工確認、中止紀錄）；不受「測試紅燈不交付」限制（預期紅清單是合法狀態） |
| `/package-loop` 呼叫「連續包收尾」 | 跑 `/change-report`，照 Step 4 更新 PR 的規則改寫 body，保留四段；不 commit、不 push、不切分支、不因「本機未要求」停止（這些已由 `/package-loop` 處理） |
| 使用者本人要求（打 `/pr-delivery` 或說「開 PR」「交付」） | 照一般流程；PR body 已有四段時保留 |
| 其他技能呼叫（實作技能收尾、close-loop、`/next-package`、`/test-audit` 等）或雲端自動交付 | 不執行，回報一句「本分支由 `/package-loop` 處理交付」 |
