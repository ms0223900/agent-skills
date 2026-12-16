#!/usr/bin/env bash
# 更新全域 skills，並同步到 Claude Code 讀取的目錄。
#
# `npx skills update -g -y` 只會更新 ~/.agents/skills；
# Claude Code 讀的是 ~/.claude/skills，所以更新後要再同步一次。
#
# 用法：
#   ./scripts/update-global-skills.sh            # 更新 + 同步 + 比對
#   ./scripts/update-global-skills.sh --sync-only # 只同步，不跑 npx skills update
#
# 可用環境變數覆寫來源／目的：
#   AGENTS_SKILLS_DIR（預設 ~/.agents/skills）
#   CLAUDE_SKILLS_DIR（預設 ~/.claude/skills）
set -euo pipefail

SRC="${AGENTS_SKILLS_DIR:-$HOME/.agents/skills}"
DST="${CLAUDE_SKILLS_DIR:-$HOME/.claude/skills}"

if [[ "${1:-}" != "--sync-only" ]]; then
  npx skills update -g -y
fi

[[ -d "$SRC" ]] || { echo "找不到來源目錄：$SRC" >&2; exit 1; }
mkdir -p "$DST"

synced=()
for dir in "$SRC"/*/; do
  name="$(basename "$dir")"
  target="$DST/$name"
  # 目的端是 symlink（例如已指向 ~/.agents/skills）就不動，避免覆寫來源
  if [[ -L "$target" ]]; then
    continue
  fi
  if [[ -d "$target" ]] && diff -rq "$dir" "$target" >/dev/null 2>&1; then
    continue
  fi
  # 整個目錄換成來源版本，連同來源已刪除的檔案一起清掉
  rm -rf "$target"
  cp -R "$dir" "$target"
  synced+=("$name")
done

if ((${#synced[@]} == 0)); then
  echo "已是最新，無需同步。"
else
  echo "已同步 ${#synced[@]} 個 skill 到 $DST："
  printf '  - %s\n' "${synced[@]}"
fi

# 驗證：來源每個 skill 在目的端內容一致（只比對來源有的，不管目的端其他 skill）
mismatch=0
for dir in "$SRC"/*/; do
  name="$(basename "$dir")"
  if ! diff -rq "$dir" "$DST/$name" >/dev/null 2>&1; then
    echo "不一致：$name" >&2
    mismatch=1
  fi
done
((mismatch == 0)) && echo "比對完成：內容一致。"
echo "注意：執行中的 Claude Code session 仍用啟動時載入的舊清單，請新開 session 才會讀到新版。"
exit "$mismatch"
