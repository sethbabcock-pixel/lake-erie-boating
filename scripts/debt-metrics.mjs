// Weekly tech-debt burn-down numbers, printed next to the Dec 27 2026 baseline.
// What each one means and the work behind it: docs/engineering/tech-debt-register.md.
//
//   node scripts/debt-metrics.mjs      (after npm ci, on Node 22+)
import { execFile } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const run = (cmd, args) => new Promise((res) => execFile(cmd, args, { maxBuffer: 64e6 }, (err, out) => res({ err, out: String(out) })));
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
const read = (f) => readFileSync(f, "utf8");
const source = ["worker.js", ...walk("functions"), ...walk("src")].filter((f) => /\.(js|jsx|css)$/.test(f));

function bigFiles() {
  const over = source.map((f) => [f, read(f).split("\n").length - 1]).filter(([, n]) => n > 800);
  return [over.length, over.reduce((s, [, n]) => s + n - 800, 0)];
}
const thresholdCopies = () => walk("src").reduce((n, f) => n + read(f).split("\n").filter((l) => /(kt|ft) >= (15|22|4|2\.5)\b|windKt >= (15|22)/.test(l)).length, 0);

// Heuristic: classes in styles.css that no code or page mentions.
function unusedCss() {
  const code = [...source, ...walk("public"), "index.html", "account.html", "admin.html"].filter((f) => /\.(js|jsx|html)$/.test(f)).map(read).join("\n");
  const css = read("src/styles.css").replace(/\/\*[\s\S]*?\*\/|url\([^)]*\)/g, "");
  const classes = [...new Set([...css.matchAll(/\.([a-zA-Z_][\w-]*)/g)].map((m) => m[1]))];
  return classes.filter((c) => !new RegExp(`(?<![\\w-])${c}(?![\\w-])`).test(code) && !(c.includes("-") && code.includes(`${c.replace(/[^-]*$/, "")}\${`))).length;
}
async function advisories() {
  try { return JSON.parse((await run("npm", ["audit", "--json"])).out).metadata.vulnerabilities.total; } catch { return null; }
}
async function jsBytes() {
  if ((await run("npm", ["run", "build"])).err) return null;
  return gzipSync(Buffer.concat(walk("dist/assets").filter((f) => f.endsWith(".js")).sort().map((f) => readFileSync(f))), { level: 9 }).length;
}
async function branches() {
  const { err, out } = await run("git", ["ls-remote", "--heads", "origin"]);
  return err ? null : out.trim().split("\n").length;
}
async function coverage() {
  const tests = readdirSync("scripts").filter((f) => /^test-(?!nws).*\.mjs$/.test(f)).map((f) => join("scripts", f)); // test-nws needs the network
  const { out } = await run(process.execPath, ["--experimental-test-coverage", "--test-coverage-exclude=scripts/**", "--test-reporter=spec", "--test", ...tests]);
  const m = /all files\s*\|\s*([\d.]+)/.exec(out);
  return m ? Number(m[1]) : null;
}

const [audit, js, heads, cov] = await Promise.all([advisories(), jsBytes(), branches(), coverage()]);
const [files, lines] = bigFiles();
const rows = [
  ["M1a Files over 800 lines", 4, files],
  ["M1b Lines above that limit", 4249, lines],
  ["M2  npm advisories", 8, audit],
  ["M3  Verdict thresholds copied into UI", 3, thresholdCopies()],
  ["M4  Unused CSS classes (heuristic)", 36, unusedCss()],
  ["M5  All built JS, gzip bytes", 145229, js],
  ["M6  Remote branches", 58, heads],
  ["M7  Line coverage % (higher is better)", 89.13, cov],
];
console.log("| Metric | Baseline 2026-12-27 | Now | |\n|---|---|---|---|");
for (const [name, base, now] of rows) {
  const better = name.startsWith("M7") ? now > base : now < base;
  console.log(`| ${name} | ${base} | ${now ?? "not measured"} | ${now == null || now === base ? "" : better ? "better" : "WORSE"} |`);
}
