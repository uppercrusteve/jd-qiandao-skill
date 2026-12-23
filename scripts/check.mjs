#!/usr/bin/env node
/**
 * jd-qiandao · 仓库自检（零依赖，不访问京东）
 *
 * 用途：CI 与本地提交前检查，防止文档/版本漂移、失效相对链接、语法错误或
 * 常见凭据形态被带进仓库。它不是京东页面可用性的测试，也不验证登录态。
 *
 * 用法：node scripts/check.mjs     （退出码 0 通过，1 有失败项）
 */

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const failures = [];
let passed = 0;
let linkCount = 0;

function ok(name, cond, detail = "") {
  if (cond) passed++;
  else failures.push(`${name}${detail ? ` — ${detail}` : ""}`);
}
function read(rel) {
  return fs.readFileSync(path.join(root, rel), "utf8").replace(/^\uFEFF/, "");
}
function exists(rel) {
  return fs.existsSync(path.join(root, rel));
}

// 1. skill 元数据：name / version / license / description
const skill = read("SKILL.md");
const fm = skill.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
ok("SKILL.md has YAML frontmatter", !!fm);
const fields = {};
if (fm) {
  for (const line of fm[1].split(/\r?\n/)) {
    const m = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (m) fields[m[1]] = m[2].trim();
  }
}
ok("SKILL.md name is jd-qiandao", fields.name === "jd-qiandao");
ok(
  "SKILL.md version is semver",
  /^\d+\.\d+\.\d+$/.test(fields.version || ""),
  `got ${fields.version || "(missing)"}`,
);
ok("SKILL.md license is MIT", fields.license === "MIT");
ok(
  "SKILL.md description is non-empty",
  (fields.description || "").length >= 40,
);

// 2. CHANGELOG 首条版本与 SKILL.md 一致
const changelog = read("CHANGELOG.md");
const firstVersion = changelog.match(/^##\s+(\d+\.\d+\.\d+)/m)?.[1];
ok(
  "CHANGELOG top version matches SKILL.md",
  !!firstVersion && firstVersion === fields.version,
  `skill=${fields.version} changelog=${firstVersion}`,
);

// 3. 必填文件存在
for (const rel of [
  "README.md",
  "SKILL.md",
  "CHANGELOG.md",
  "CONTRIBUTING.md",
  "SECURITY.md",
  "LICENSE",
]) {
  ok(`required file: ${rel}`, exists(rel));
}

// 4. Markdown 相对链接可达
const docs = [
  "README.md",
  "SKILL.md",
  "CONTRIBUTING.md",
  "SECURITY.md",
  "CHANGELOG.md",
  "examples/cron-prompt.md",
  ...fs
    .readdirSync(path.join(root, "references"))
    .filter((f) => f.endsWith(".md"))
    .map((f) => `references/${f}`),
];
const linkRe = /\[[^\]]*\]\(([^)}\s]+)(?:\s+"[^"]*")?\)/g;
for (const doc of docs) {
  if (!exists(doc)) continue;
  const text = read(doc).replace(/```[\s\S]*?```/g, "");
  for (const m of text.matchAll(linkRe)) {
    const href = m[1].trim();
    if (!href || href.startsWith("#") || /^[a-z][a-z0-9+.-]*:/i.test(href))
      continue;
    const target = decodeURIComponent(href.split("#")[0]);
    if (!target) continue;
    linkCount++;
    const resolved = path.resolve(path.dirname(path.join(root, doc)), target);
    ok(`link ${doc} -> ${href}`, fs.existsSync(resolved), "target missing");
  }
}
ok("relative markdown links found", linkCount >= 10, `found ${linkCount}`);

// 5. Node 脚本语法（不执行脚本主体）
for (const rel of [
  "scripts/sign.mjs",
  "scripts/open-browser.mjs",
  "scripts/check.mjs",
]) {
  const r = spawnSync(process.execPath, ["--check", path.join(root, rel)], {
    encoding: "utf8",
  });
  ok(
    `node --check ${rel}`,
    r.status === 0,
    (r.stderr || "").trim().split(/\r?\n/)[0] || "",
  );
}

// 6. .gitignore 必须挡住本地运行产物
const ignore = read(".gitignore");
for (const pat of ["profile*/", "runs/", "node_modules/", "*.log", "*.png"]) {
  ok(
    `.gitignore covers ${pat}`,
    ignore.split(/\r?\n/).some((l) => l.trim() === pat),
  );
}

// 7. 常见凭据形态扫描（只扫文本源码/文档；命中只报文件与规则名，不回显内容）
const secretRules = [
  ["private key block", /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
  ["GitHub classic token", /\bgh[pousr]_[A-Za-z0-9]{30,}\b/],
  ["GitHub fine-grained token", /\bgithub_pat_[A-Za-z0-9_]{20,}\b/],
  ["AWS access key id", /\bAKIA[0-9A-Z]{16}\b/],
  ["OpenAI-style secret key", /\bsk-[A-Za-z0-9_-]{20,}\b/],
  ["bare mainland China mobile number", /(?<!\d)1[3-9]\d{9}(?!\d)/],
];
const textExt = new Set([
  ".md",
  ".mjs",
  ".js",
  ".json",
  ".txt",
  ".yml",
  ".yaml",
  ".sh",
]);
const walk = (dir) => {
  const out = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if ([".git", "node_modules", "runs"].includes(ent.name)) continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      if (/^profile/.test(ent.name)) continue;
      out.push(...walk(full));
    } else if (textExt.has(path.extname(ent.name))) {
      out.push(full);
    }
  }
  return out;
};
let scanned = 0;
for (const file of walk(root)) {
  scanned++;
  const text = fs.readFileSync(file, "utf8");
  for (const [name, re] of secretRules) {
    ok(`no ${name} in ${path.relative(root, file)}`, !re.test(text));
  }
}
ok("text files scanned", scanned > 10, `scanned ${scanned}`);

// 8. git 已跟踪文件中不能有 profile / runs / 日志 / 截图
const ls = spawnSync("git", ["ls-files"], { cwd: root, encoding: "utf8" });
if (ls.status === 0) {
  const tracked = ls.stdout.split(/\r?\n/).filter(Boolean);
  const bad = tracked.filter(
    (f) =>
      /(^|\/)(profile[^/]*|runs)\//.test(f) ||
      /\.(log|png)$/i.test(f) ||
      /(^|\/)(Cookies|Local State|Login Data)$/.test(f),
  );
  ok(
    "no tracked profile/runs/log/png/cookie files",
    bad.length === 0,
    bad.join(", "),
  );
} else {
  console.log("note: git not available, skipped tracked-file check");
}

if (failures.length) {
  console.error(
    `check failed: ${failures.length} failure(s), ${passed} passed`,
  );
  for (const f of failures) console.error(`  ✗ ${f}`);
  process.exit(1);
}
console.log(
  `check ok: ${passed} checks passed (${linkCount} relative links, ${scanned} text files scanned)`,
);
