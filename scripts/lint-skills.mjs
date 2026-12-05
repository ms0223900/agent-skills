#!/usr/bin/env node
/**
 * Lint .claude/skills/<skill>/SKILL.md and related markdown.
 * No npm dependencies: frontmatter is parsed as simple YAML key/value scalars.
 *
 * Usage: node scripts/lint-skills.mjs
 */
import { readdirSync, readFileSync, existsSync, realpathSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SKILLS_DIR = path.join(ROOT, ".claude", "skills");
const README_PATH = path.join(ROOT, "README.md");
const MAX_DESCRIPTION_CHARS = 1024;
const MAX_SKILL_MD_LINES = 500;

/**
 * `/name` in backticks that are not this repo's skills.
 * Keep this list short and commented; add a name only when a real
 * non-skill command or URL path would otherwise fail the lint.
 */
const SLASH_ALLOWLIST = new Set([
  "memory", // Claude Code /memory
  "security-review", // Claude Code 內建（security-audit 會導向它）
  "admin",
  "config",
  "dashboard",
  "debug",
  "env",
  "health",
  "metrics",
  "status",
  "test",
]);

/** 動詞 + `name`：用來抓「用 `refactor-review`」這類沒有斜線的技能引用。 */
const INVOKE_VERBS =
  /(?:建議使用|請呼叫|請用|改走|改用|呼叫|轉入|(?<![\u4e00-\u9fffA-Za-z0-9])用)\s+`(\/?[a-z][a-z0-9-]*)`/g;
const BACKTICK_SLASH = /`\/([a-z][a-z0-9-]*)`/g;
const MD_LINK = /!?\[[^\]]*]\(\s*<?([^)\s>]+)[^)]*>?\s*\)/g;
const MANUAL_MARK = /`([a-z][a-z0-9-]*)`\s*\*\*（手動）\*\*/g;
const errors = [];

function error(file, line, message) {
  const rel = path.relative(ROOT, file) || file;
  const loc = line ? `${rel}:${line}` : rel;
  errors.push(`${loc}: ${message}`);
}

function parseYamlScalar(raw) {
  const value = raw.trim();
  if (value === "") return "";
  if (value === "true") return true;
  if (value === "false") return false;
  if (value === "null" || value === "~") return null;
  if (
    (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
    (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
  ) {
    const quote = value[0];
    const inner = value.slice(1, -1);
    if (quote === "'") return inner.replace(/''/g, "'");
    return inner.replace(/\\(["\\n])/g, (_, ch) => {
      if (ch === "n") return "\n";
      return ch;
    });
  }
  return value.replace(/\s+#.*$/, "");
}

function parseFrontmatter(text, file) {
  const lines = text.split(/\r?\n/);
  if (lines[0] !== "---") {
    error(file, 1, "缺少 YAML frontmatter（檔案應以 --- 開頭）");
    return null;
  }
  let end = -1;
  for (let i = 1; i < lines.length; i++) {
    if (lines[i].trim() === "---") {
      end = i;
      break;
    }
  }
  if (end === -1) {
    error(file, 1, "YAML frontmatter 未結束（缺少結尾的 ---）");
    return null;
  }

  const data = {};
  const keyLines = {};
  for (let i = 1; i < end; i++) {
    const line = lines[i];
    if (line.trim() === "" || line.trim().startsWith("#")) continue;
    const match = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!match) {
      error(file, i + 1, `無法解析 frontmatter：${line.trim()}`);
      return null;
    }
    const raw = match[2].trim();
    if (raw === "|" || raw === ">" || raw === "|-" || raw === ">-" || raw === "|+" || raw === ">+") {
      error(
        file,
        i + 1,
        "此 lint 不解析多行 YAML（| 或 >）。請改成單行，或為腳本加入 yaml 依賴後再支援",
      );
      return null;
    }
    data[match[1]] = parseYamlScalar(raw);
    keyLines[match[1]] = i + 1;
  }
  return { data, keyLines, lineCount: lines[lines.length - 1] === "" ? lines.length - 1 : lines.length, lines };
}

function listSkills() {
  const skills = [];
  const seenReal = new Set();
  if (!existsSync(SKILLS_DIR)) {
    error(SKILLS_DIR, 0, "找不到 .claude/skills 目錄");
    return skills;
  }
  for (const entry of readdirSync(SKILLS_DIR, { withFileTypes: true })) {
    const dir = path.join(SKILLS_DIR, entry.name);
    let isDir = entry.isDirectory();
    if (entry.isSymbolicLink()) {
      try {
        isDir = statSync(dir).isDirectory();
      } catch {
        error(dir, 0, "符號連結失效");
        continue;
      }
    }
    if (!isDir) continue;
    const skillMd = path.join(dir, "SKILL.md");
    if (!existsSync(skillMd)) {
      error(dir, 0, "資料夾內沒有 SKILL.md");
      continue;
    }
    const real = realpathSync(skillMd);
    if (seenReal.has(real)) continue;
    seenReal.add(real);
    skills.push({ name: entry.name, dir, skillMd });
  }
  skills.sort((a, b) => a.name.localeCompare(b.name));
  return skills;
}

function collectMarkdownFiles(dir) {
  const out = [];
  const stack = [dir];
  while (stack.length) {
    const current = stack.pop();
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isSymbolicLink()) continue; // 由真實路徑那一側檢查，避免重複
      if (entry.isDirectory()) {
        if (entry.name === "node_modules" || entry.name === ".git") continue;
        stack.push(full);
      } else if (entry.isFile() && entry.name.endsWith(".md")) {
        out.push(full);
      }
    }
  }
  return out;
}

function isExternalLink(href) {
  return /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(href);
}

function checkRelativeLinks(file, text) {
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    MD_LINK.lastIndex = 0;
    let match;
    while ((match = MD_LINK.exec(line))) {
      let href = match[1].trim();
      href = href.split("#")[0];
      if (!href || isExternalLink(href) || href.includes("<") || href.includes(">")) continue;
      try {
        href = decodeURIComponent(href);
      } catch {
        // keep raw
      }
      const target = path.resolve(path.dirname(file), href);
      if (!existsSync(target)) {
        error(file, i + 1, `相對連結指向不存在的檔案 \`${match[1].trim()}\``);
      }
    }
  }
}

function looksLikeSkillName(name, skillNames) {
  if (skillNames.has(name)) return true;
  const parts = name.split("-");
  for (const skill of skillNames) {
    if (name.startsWith(`${skill}-`) || name.endsWith(`-${skill}`) || parts.includes(skill)) {
      return true;
    }
  }
  // 常見技能後綴：即使前綴不是既有技能，也應抓到像 `foo-review` 的筆誤
  const vocab = new Set([
    "review",
    "checklist",
    "playbook",
    "acceptance",
    "stories",
    "audit",
    "scan",
    "delivery",
  ]);
  return vocab.has(parts[0]) || vocab.has(parts[parts.length - 1]);
}

function checkSkillReferences(file, text, skillNames) {
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const seen = new Set();

    BACKTICK_SLASH.lastIndex = 0;
    let match;
    while ((match = BACKTICK_SLASH.exec(line))) {
      const name = match[1];
      const key = `/${name}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (skillNames.has(name) || SLASH_ALLOWLIST.has(name)) continue;
      error(file, i + 1, `引用了不存在的技能 \`/${name}\``);
    }

    INVOKE_VERBS.lastIndex = 0;
    while ((match = INVOKE_VERBS.exec(line))) {
      const raw = match[1];
      const name = raw.startsWith("/") ? raw.slice(1) : raw;
      const key = raw.startsWith("/") ? `/${name}` : name;
      if (seen.has(key) || seen.has(`/${name}`)) continue;
      seen.add(key);
      if (skillNames.has(name) || SLASH_ALLOWLIST.has(name)) continue;
      // 斜線指令一律檢查；無斜線時只抓「看起來像技能」的 kebab-case
      // （例如「用 `refactor-review`」），避免誤報「用 `eslint-disable-next-line`」
      if (!raw.startsWith("/") && !looksLikeSkillName(name, skillNames)) continue;
      error(file, i + 1, `引用了不存在的技能 \`${raw}\``);
    }
  }
}

function checkReadmeManualList(skillFlagLines) {
  const text = readFileSync(README_PATH, "utf8");
  const marked = new Map(); // name -> first line
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    MANUAL_MARK.lastIndex = 0;
    let match;
    while ((match = MANUAL_MARK.exec(lines[i]))) {
      if (!marked.has(match[1])) marked.set(match[1], i + 1);
    }
  }

  for (const [name, line] of marked) {
    if (!skillFlagLines.has(name)) {
      error(
        README_PATH,
        line,
        `標為「手動」的技能 \`${name}\` 未設定 disable-model-invocation: true`,
      );
    }
  }

  for (const [name, meta] of skillFlagLines) {
    if (meta.enabled) continue;
    if (!marked.has(name)) {
      error(
        meta.file,
        meta.line,
        `已設定 disable-model-invocation: true，但 README 未將 \`${name}\` 標為「（手動）」`,
      );
    }
  }
}

function lintSkill(skill, skillNames, skillFlagLines) {
  const text = readFileSync(skill.skillMd, "utf8");
  const parsed = parseFrontmatter(text, skill.skillMd);
  if (!parsed) return;

  const { data, keyLines, lineCount } = parsed;
  if (typeof data.name !== "string" || data.name === "") {
    error(skill.skillMd, keyLines.name ?? 1, "frontmatter 缺少 name");
  } else if (data.name !== skill.name) {
    error(
      skill.skillMd,
      keyLines.name,
      `frontmatter 的 name 為 \`${data.name}\`，應等於資料夾名 \`${skill.name}\``,
    );
  }

  if (typeof data.description !== "string") {
    error(skill.skillMd, keyLines.description ?? 1, "frontmatter 缺少 description");
  } else if (data.description.length > MAX_DESCRIPTION_CHARS) {
    error(
      skill.skillMd,
      keyLines.description,
      `description 長度 ${data.description.length} 字元，上限 ${MAX_DESCRIPTION_CHARS}`,
    );
  }

  if (lineCount > MAX_SKILL_MD_LINES) {
    error(
      skill.skillMd,
      lineCount,
      `SKILL.md 共 ${lineCount} 行，上限 ${MAX_SKILL_MD_LINES}`,
    );
  }

  const disabled = data["disable-model-invocation"] === true;
  skillFlagLines.set(skill.name, {
    enabled: !disabled,
    file: skill.skillMd,
    line: keyLines["disable-model-invocation"] ?? keyLines.name ?? 1,
  });

  const markdownFiles = collectMarkdownFiles(skill.dir);
  // SKILL.md 一定包含在內；寫作技能若經 symlink 掛進來，dir 已是真實目錄
  for (const file of markdownFiles) {
    const body = file === skill.skillMd ? text : readFileSync(file, "utf8");
    checkRelativeLinks(file, body);
    checkSkillReferences(file, body, skillNames);
  }
}

function main() {
  const skills = listSkills();
  const skillNames = new Set(skills.map((s) => s.name));
  const skillFlagLines = new Map();

  for (const skill of skills) {
    lintSkill(skill, skillNames, skillFlagLines);
  }

  if (existsSync(README_PATH)) {
    const readme = readFileSync(README_PATH, "utf8");
    checkRelativeLinks(README_PATH, readme);
    checkSkillReferences(README_PATH, readme, skillNames);
    checkReadmeManualList(skillFlagLines);
  } else {
    error(README_PATH, 0, "找不到 README.md");
  }

  if (errors.length) {
    for (const item of errors) console.error(item);
    console.error(`\nlint-skills: ${errors.length} error(s), ${skills.length} skills scanned`);
    process.exit(1);
  }

  console.log(`lint-skills: ${skills.length} skills OK`);
}

main();
