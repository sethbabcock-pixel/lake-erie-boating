// Keeps the ontology honest: every file, API route, stored record, ticket and
// feed is mapped; every relationship follows the grammar and points at something
// real; the roadmap and its docs agree. Also unit-tests the feed-health
// classifiers. Offline.
//
//   node scripts/test-ontology.mjs
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import {
  FEEDS, AREAS, SOURCES, AGENTS, LOOPS, relations, GRAMMAR, TYPES, TRACKS, OUTCOMES, METRICS, SURFACES, CAPABILITIES, STAGES, MILESTONES, FEATURES,
  FILES, ROUTES, STORES, fileEntry, featureOf, impactOf,
} from "../src/ontology.js";
import { ontologyCatalog } from "../functions/tickets.js";
import { PROBES, CANARIES, classifyAge, parseBuoyFresh, classifyBuoys, classifyApi, classifyAlertsOk, classifySummary, falseGo } from "./check-feeds.mjs";
import { renderDoc, DOC, withLanes, mergeImpact, ontologyAt } from "./ontology.mjs";
import SEED from "../docs/product/backlog-seed.json" with { type: "json" };

let passed = 0, failed = 0;
const check = (name, cond, detail = "") => {
  if (cond) { passed++; console.log(`  ✓ ${name}`); } else { failed++; console.log(`  ✗ ${name}${detail ? `: ${detail}` : ""}`); }
};
const none = (name, bad) => check(name, bad.length === 0, bad.join(", "));
const root = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");
const ids = (l) => new Set(l.map((e) => e.id));

// ── coverage: nothing the Worker calls is undocumented ──
{
  const known = new Set(FEEDS.flatMap((f) => f.hosts));
  // Not feeds: our own site, cache keys, XML namespaces.
  const ignore = (h) => h.endsWith(".local") || h.endsWith("shouldiboat.com") || h === "www.sitemaps.org" || h === "schema.org";
  const files = readdirSync(new URL("functions/", root), { recursive: true }).map(String).filter((f) => f.endsWith(".js"));
  const missing = new Set();
  for (const f of files) for (const [, h] of read(`functions/${f}`).matchAll(/https?:\/\/([a-z0-9-]+(?:\.[a-z0-9-]+)+)/gi)) if (!known.has(h) && !ignore(h)) missing.add(`${h} (${f})`);
  none("every host called from functions/ belongs to a feed", [...missing]);
  none("every feed's code file exists", FEEDS.filter((f) => !existsSync(new URL(f.code.split(":")[0], root))).map((f) => f.id));
  none("every named function still exists", FEEDS.flatMap((f) => {
    const [file, names = ""] = f.code.split(":");
    const src = read(file);
    return names.replace(/\(.*?\)/g, "").split(",").map((n) => n.trim()).filter((n) => n && !new RegExp(`(function|const)\\s+${n}\\b`).test(src)).map((n) => `${f.id}:${n}`);
  }));
}

// ── the code is mapped: every file, route and stored record has a home ──
{
  const isCode = (p) => /^(src|functions|scripts)\//.test(p);
  const walk = (d) => readdirSync(new URL(d, root), { withFileTypes: true }).flatMap((e) => (e.name.startsWith(".") ? [] : e.isDirectory() ? walk(`${d}${e.name}/`) : [`${d}${e.name}`]));
  none("every code file is listed in src/code-map.js", ["src/", "functions/", "scripts/"].flatMap(walk).filter((p) => !FILES.some((f) => f.id === p)));
  // Everything git tracks, plus new files. Outside a git checkout only the code folders are checked.
  let tracked = [];
  try { tracked = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], { cwd: root, encoding: "utf8" }).split("\n").filter(Boolean); } catch { console.log("  - no git here: only code folders checked"); }
  none("every other file in the repo is covered", tracked.filter((p) => !isCode(p) && !fileEntry(p)));
  none("mapped files exist", FILES.filter((f) => !existsSync(new URL(f.id, root))).map((f) => f.id));
  none("code is mapped file by file, not by folder", FILES.filter((f) => f.id.endsWith("/") && isCode(f.id)).map((f) => f.id));
  check("no path is mapped twice", ids(FILES).size === FILES.length);

  const server = ["worker.js", ...walk("functions/")].map((p) => [p, read(p)]);
  const text = Object.fromEntries(server);
  const routed = (path) => ROUTES.some((r) => (r.id.endsWith("*") ? path.startsWith(r.id.slice(0, -1)) : r.id === path));
  const paths = server.flatMap(([f, src]) => [...src.matchAll(/\b(?:path|p)\s*===\s*"(\/[^"]*)"/g)].map((m) => [m[1], f]));
  check("found the Worker's routes", paths.length > 40, String(paths.length));
  none("every API route is listed", [...new Set(paths.filter(([p]) => !routed(p)).map(([p, f]) => `${p} (${f})`))]);
  none("every listed route is still in its file", ROUTES.filter((r) => !text[r.file]?.includes(r.id.replace(/\*$/, ""))).map((r) => r.id));
  none("/api/admin/ routes are admin only", ROUTES.filter((r) => r.id.startsWith("/api/admin/") && r.access !== "admin").map((r) => r.id));

  // Key prefixes: direct KV calls, list({ prefix }), and the constants and helpers that build keys.
  const kv = [
    /USERS\.(?:get|put|delete)\(\s*["`]([a-z0-9-]+):/g,
    /prefix:\s*["`]([a-z0-9-]+):/g,
    /const \w*(?:key|mark|fk)\w*\s*=[^;\n]*?["`]([a-z0-9-]+):(?!\/\/)/gi,
  ];
  const used = new Map();
  for (const [f, src] of server) for (const re of kv) for (const m of src.matchAll(re)) used.set(m[1], f);
  check("found the KV prefixes", used.size >= 20, [...used.keys()].join(" "));
  none("every stored record is listed", [...used].filter(([k]) => !STORES.some((s) => s.id === k)).map(([k, f]) => `${k}: (${f})`));
  const all = server.map(([, s]) => s).join("\n");
  none("every listed record is still used", STORES.filter((s) => !new RegExp(`["'\`]${s.id}:`).test(all)).map((s) => s.id));
}

// ── the graph is whole: nothing floats, and every link follows the grammar ──
{
  const rels = relations();
  const type = (r) => r.split(":")[0];
  none("every relationship follows GRAMMAR", rels.filter(([a, rel, b]) => !GRAMMAR.some(([x, r, y]) => x === type(a) && r === rel && (y === "*" || y === type(b)))).map((r) => r.join(" ")));
  none("GRAMMAR uses real types", GRAMMAR.flatMap(([a, , b]) => [a, b]).filter((t) => t !== "*" && !TYPES[t]));
  const from = (ref, rel) => rels.some(([a, r]) => a === ref && r === rel);
  const to = (ref, rel) => rels.some(([, r, b]) => b === ref && r === rel);
  none("every outcome has a metric and a capability", OUTCOMES.filter((o) => !from(`outcome:${o.id}`, "is measured by") || !to(`outcome:${o.id}`, "serves")).map((o) => o.id));
  none("every metric measures an outcome", METRICS.filter((m) => !to(`metric:${m.id}`, "is measured by")).map((m) => m.id));
  none("every capability has an outcome, an area and a screen", CAPABILITIES.filter((c) => !["serves", "runs on", "appears on"].every((r) => from(`capability:${c.id}`, r))).map((c) => c.id));
  none("every feed serves a capability", FEEDS.filter((f) => !to(`feed:${f.id}`, "uses")).map((f) => f.id));
  none("every screen shows a capability", SURFACES.filter((s) => !to(`surface:${s.id}`, "appears on")).map((s) => s.id));
  none("every area has a capability and files", AREAS.filter((a) => !to(`area:${a.id}`, "runs on") || !to(`area:${a.id}`, "implements")).map((a) => a.id));
  none("screens are built in files that exist", SURFACES.filter((s) => !existsSync(new URL(s.file, root))).map((s) => s.id));
  for (const [name, l] of Object.entries({ OUTCOMES, METRICS, SURFACES, CAPABILITIES, STAGES, MILESTONES, FEATURES, AREAS, ROUTES, STORES })) check(`${name} ids unique`, ids(l).size === l.length);
}

// ── the roadmap: features, tickets and ROADMAP.md agree ──
{
  const stage = Object.fromEntries(STAGES.map((s, i) => [s.id, i]));
  const byId = Object.fromEntries(FEATURES.map((f) => [f.id, f]));
  const ticket = Object.fromEntries(SEED.map((t) => [t.key, t]));
  const lanes = ids(TRACKS);
  none("features sit in a real lane and stage", FEATURES.filter((f) => !(f.stage in stage) || !lanes.has(f.lane)).map((f) => f.id));
  none("capabilities sit in a real lane", CAPABILITIES.filter((c) => !lanes.has(c.lane) || !["live", "planned"].includes(c.status)).map((c) => c.id));
  none("milestones sit in a real stage", MILESTONES.filter((m) => !(m.stage in stage)).map((m) => m.id));
  none("every ticket belongs to a feature", SEED.filter((t) => !featureOf(t)).map((t) => t.key));
  none("no ticket is in two features", SEED.filter((t) => new Set([featureOf(t), ...FEATURES.filter((f) => f.tickets.includes(t.key))]).size > 1).map((t) => t.key));
  none("features name real tickets", FEATURES.flatMap((f) => f.tickets.filter((k) => !ticket[k]).map((k) => `${f.id}:${k}`)));
  none("work in Now and Next has a ticket", FEATURES.filter((f) => ["now", "next"].includes(f.stage) && !f.tickets.length).map((f) => f.id));
  none("a feature never comes before what it waits for", FEATURES.flatMap((f) => f.after.filter((a) => !byId[a] || stage[byId[a].stage] > stage[f.stage]).map((a) => `${f.id} after ${a}`)));
  const loops = (id, seen = []) => (seen.includes(id) ? true : (byId[id]?.after || []).some((a) => loops(a, [...seen, id])));
  none("no feature waits for itself", FEATURES.filter((f) => loops(f.id)).map((f) => f.id));
  none("planned capabilities are on the roadmap", CAPABILITIES.filter((c) => c.status === "planned" && !FEATURES.some((f) => f.stage !== "live" && f.improves.includes(c.id))).map((c) => c.id));

  // A ticket named under "## Now" in ROADMAP.md must belong to a feature in Now, and so on.
  const md = read("docs/product/ROADMAP.md");
  const sections = Object.fromEntries(md.split(/^## /m).slice(1).map((s) => [s.split(/\W/)[0], s]));
  none("ROADMAP.md and the features agree on when", STAGES.filter((s) => s.section).flatMap((s) => {
    if (!sections[s.section]) return [`no "## ${s.section}" section`];
    return [...sections[s.section].matchAll(/`([a-z0-9-]+)`/g)].map((m) => ticket[m[1]]).filter((t) => t && featureOf(t)?.stage !== s.id).map((t) => `${t.key} is under ${s.label}, its feature is in ${featureOf(t)?.stage}`);
  }));
  check("ROADMAP.md lanes are current (node scripts/ontology.mjs --write)", md === withLanes(md));
}

// ── impact: a change finds its reviewers ──
{
  const who = (...f) => Object.keys(impactOf(f).reviewers);
  // Named one by one, so editing the map can't quietly drop a reviewer from them.
  const SAFETY = ["worker.js", "functions/marine/conditions.js", "functions/digest.js", "functions/seo.js", "functions/heartbeat.js", "src/feeds.js", "src/boats.js", "src/App.jsx", "src/Landing.jsx",
    "src/VerdictMark.jsx", "src/icons.jsx", "src/styles.css", "src/tokens.css", "src/summary.js", "src/units.js", "src/regions.js", "wrangler.jsonc", "package.json", ".github/workflows/feed-health.yml",
    "scripts/check-feeds.mjs", "scripts/test-billing.mjs"];
  const SECURE = ["worker.js", "functions/marine/conditions.js", "functions/digest.js", "functions/auth.js", "functions/seo.js", "functions/tickets.js", "src/Takeover.jsx", "src/Cams.jsx", "src/monetize.jsx",
    "src/auth.jsx", "src/Pro.jsx", "src/AccountPage.jsx", "src/AdminPage.jsx", "wrangler.jsonc", "package.json", ".github/workflows/ci.yml"];
  const GATE = ["src/ontology.js", "src/product-map.js", "src/code-map.js", "scripts/ontology.mjs", "scripts/test-ontology.mjs", ".claude/commands/release-review.md", "CLAUDE.md", "docs/product/HOW-WE-WORK.md"];
  none("anything that can move or show a verdict needs the safety lead", [...SAFETY, ...GATE].filter((f) => !who(f).includes("marine-data-scientist")));
  none("sensitive files and the gate need security", [...SECURE, ...GATE].filter((f) => !who(f).includes("security-engineer")));
  // A page can load any script, so every page and script in public/ needs security.
  const pages = [...readdirSync(root), ...readdirSync(new URL("public/", root), { recursive: true }).map((f) => `public/${f}`)].filter((f) => /\.(html|m?js)$/.test(f) && f !== "vite.config.js");
  none("every page and public script needs security", pages.filter((f) => !who(f).includes("security-engineer")));
  check("admin styles don't need the safety lead", !who("src/admin/roadmap.css").includes("marine-data-scientist"));
  {
    const onMain = { ...impactOf(["src/Pro.jsx"]), unmapped: [] };
    const both = mergeImpact(impactOf(["src/hit.js"]), onMain);
    check("a branch can't drop the reviewers main asks for", "security-engineer" in both.reviewers && both.areas.includes("billing"));
    // Loads a past version of the map from git, the way --impact reads main's.
    let git = true; try { execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, stdio: "ignore" }); } catch { git = false; console.log("  - no git here: past map not checked"); }
    const past = git && await ontologyAt("HEAD");
    if (past) check("a past version of the map loads and answers", past.impactOf(["src/Pro.jsx"]).areas.includes("billing"));
    check("a deleted file is found in main's map", mergeImpact(impactOf(["src/gone.js"]), onMain).unmapped.length === 0);
  }
  check("boater screens need design", ["src/App.jsx", "src/Landing.jsx", "src/AccountPage.jsx", "src/Pro.jsx", "src/auth.jsx", "src/styles.css"].every((f) => who(f).includes("ux-designer")));
  none("the safety promise always brings the safety lead", FILES.filter((f) => impactOf([f.id]).outcomes.includes("never-misled") && !who(f.id).includes("marine-data-scientist")).map((f) => f.id));
  check("a dead feature link falls back to the key", featureOf({ key: "checkable-call", links: ["feature:renamed-away"] })?.id === "checkable-call");
  check("the legal page needs legal", who("public/legal.html").includes("legal-compliance"));
  check("every change needs QA and DevOps", ["qa-engineer", "devops-sre"].every((a) => who("README.md").includes(a)));
  check("a verdict change names the safety promise", impactOf(["functions/marine/conditions.js"]).outcomes.includes("never-misled"));
  check("an unknown file is reported", impactOf(["src/nope.js"]).unmapped.join() === "src/nope.js");
  check("the longest folder wins", fileEntry("public/guides/new.html").areas[0] === "guides" && fileEntry("public/x.png").areas[0] === "web-app");
}

// ── staffing ──
{
  const agentFiles = readdirSync(new URL(".claude/agents/", root)).map((f) => f.replace(/\.md$/, "")).sort();
  check("agents match .claude/agents", JSON.stringify(AGENTS.map((a) => a.id).filter((a) => a !== "owner").sort()) === JSON.stringify(agentFiles));
  const staffed = [...AREAS, ...FEEDS];
  none("everything has an owner and an independent reviewer", staffed.filter((e) => !e.owner || !e.reviewers?.length || e.reviewers.includes(e.owner)).map((e) => e.id));
  none("verdict feeds have the safety lead", FEEDS.filter((f) => ["input", "floor"].includes(f.role) && ![f.owner, ...f.reviewers].includes("marine-data-scientist")).map((f) => f.id));
  const { refs, entities } = ontologyCatalog();
  // The ticket link picker shows the first few matches, so places and areas come before files and routes.
  const last = (t) => entities.findLastIndex((e) => e.type === t), first = (t) => entities.findIndex((e) => e.type === t);
  check("launches and areas are found before files and routes", ["spot", "area", "feed"].every((t) => first(t) >= 0 && ["file", "route", "store"].every((x) => last(t) < first(x))));
  none("every relationship resolves", relations().flatMap(([a, rel, b]) => [a, b].filter((r) => !refs.has(r)).map((r) => `${a} ${rel} ${b}: ${r}`)));
  none("no agent backs itself up", AGENTS.filter((a) => a.backup === a.id || a.escalatesTo === a.id).map((a) => a.id));
  // Escalation must always end at the owner, never in a circle.
  none("escalation reaches the owner", AGENTS.filter((a) => { let x = a; for (let i = 0; x && x.id !== "owner" && i < 10; i++) x = AGENTS.find((y) => y.id === x.escalatesTo); return x?.id !== "owner"; }).map((a) => a.id));
  none("connected sources have a feed", SOURCES.filter((s) => !s.planned && !FEEDS.some((f) => f.source === s.id)).map((s) => s.id));
  none("planned sources have none", SOURCES.filter((s) => s.planned && FEEDS.some((f) => f.source === s.id)).map((s) => s.id));
  check("feed ids unique", ids(FEEDS).size === FEEDS.length);
}

// ── monitoring ──
{
  none("verdict feeds have a probe", FEEDS.filter((f) => ["input", "floor"].includes(f.role) && !f.probe).map((f) => f.id));
  none("probes exist", FEEDS.filter((f) => f.probe && !PROBES[f.probe]).map((f) => f.id));
  none("unprobed feeds say how we'd notice", FEEDS.filter((f) => !f.probe && !f.watch).map((f) => f.id));
  const keys = new Set(SEED.map((t) => t.key));
  none("every fail-safe gap has a ticket", FEEDS.filter((f) => f.failsafe === "gap" && !keys.has(f.ticket)).map((f) => `${f.id}:${f.ticket}`));
  none("feeds without a gap don't name a ticket", FEEDS.filter((f) => f.failsafe === "ok" && f.ticket).map((f) => f.id));
  none("job files exist", LOOPS.filter((l) => !existsSync(new URL(l.file, root))).map((l) => l.id));
  const scheduled = readdirSync(new URL(".github/workflows/", root)).filter((f) => /^\s+schedule:/m.test(read(`.github/workflows/${f}`))).map((f) => `.github/workflows/${f}`);
  none("every scheduled workflow is listed", scheduled.filter((f) => !LOOPS.some((l) => l.file === f)));
  check("docs/ONTOLOGY.md is current (node scripts/ontology.mjs --write)", existsSync(DOC) && readFileSync(DOC, "utf8") === renderDoc());
}

// ── feed-health classifiers ──
{
  const state = (name, r, want) => check(name, r.state === want, `${r.state}: ${r.detail}`);
  state("fresh forecast", classifyAge(300), "healthy");
  state("ageing forecast", classifyAge(720), "degraded");
  state("stale forecast", classifyAge(1080), "down");
  state("undated forecast", classifyAge(null), "degraded");

  const now = Date.UTC(2026, 11, 27, 13, 0);
  const row = (hh, wspd, wvht) => `#YY MM DD hh mm WDIR WSPD GST WVHT\n#yr\n2026 12 27 ${hh} 00 240 ${wspd} MM ${wvht} MM`;
  check("buoy: recent wind is fresh", parseBuoyFresh(row("12", "5.0", "MM"), now));
  check("buoy: 3 h old is not", !parseBuoyFresh(row("10", "5.0", "1.0"), now));
  check("buoy: all readings missing is not", !parseBuoyFresh(row("12", "MM", "MM"), now));
  check("buoy: empty or HTML is not", !parseBuoyFresh("", now) && !parseBuoyFresh("<html>Not found</html>", now));
  check("no seasonal lake buoy is a canary", !CANARIES.some((id) => /^45\d{3}$/.test(id)));
  state("two silent stations are tolerated", classifyBuoys(CANARIES.slice(2)), "healthy");
  state("half silent", classifyBuoys(CANARIES.slice(3)), "degraded");
  state("feed outage", classifyBuoys(CANARIES.slice(5)), "down");

  const spot = (o = {}) => ({ spot: "x", status: 200, ms: 900, body: { alertsOk: true, hourly: Array(48).fill({}), freshness: { forecastAgeMinutes: 200 }, recommendation: { level: "GO", noData: false }, ...o } });
  state("site healthy", classifyApi([spot(), spot(), spot()]), "healthy");
  state("one spot failing", classifyApi([spot(), spot(), { spot: "x", status: 500, body: null }]), "degraded");
  state("all spots failing", classifyApi(Array(3).fill({ spot: "x", status: 0, body: null })), "down");
  state("no data at two spots", classifyApi([spot(), ...Array(2).fill(spot({ recommendation: { level: "CAUTION", noData: true } }))]), "down");
  state("hourly rows missing at one spot", classifyApi([spot(), spot({ hourly: [] })]), "degraded");
  state("hourly rows missing at two spots", classifyApi([spot(), spot({ hourly: [] }), spot({ hourly: [] })]), "down");
  const http500 = { spot: "x", status: 500, body: null };
  state("one failing spot doesn't hide no data", classifyApi([http500, ...Array(2).fill(spot({ recommendation: { level: "CAUTION", noData: true } }))]), "down");
  state("one failing spot doesn't hide old forecasts", classifyApi([http500, spot({ freshness: { forecastAgeMinutes: 2000 } }), spot()]), "down");
  state("GO with no forecast age is SEV1", falseGo([spot({ freshness: { forecastAgeMinutes: null } })]), "down");
  state("GO with no hourly rows is SEV1", falseGo([spot({ hourly: [] })]), "down");
  state("failed request isn't a false GO", falseGo([http500, spot()]), "healthy");
  state("alerts failing everywhere", classifyAlertsOk([spot({ alertsOk: false }), spot({ alertsOk: false })]), "down");
  state("GO with alerts missing is SEV1", falseGo([spot(), spot({ alertsOk: false })]), "down");
  state("GO on a stale forecast is SEV1", falseGo([spot({ freshness: { forecastAgeMinutes: 1080 } })]), "down");
  state("GO with no data is SEV1", falseGo([spot({ recommendation: { level: "GO", noData: true } })]), "down");
  state("CAUTION on missing alerts is right", falseGo([spot({ alertsOk: false, recommendation: { level: "CAUTION" } })]), "healthy");
  const tiles = (n, bad) => Array.from({ length: n }, (_, i) => (i < bad ? { level: null, windKt: null } : { level: "GO", windKt: 5 }));
  state("summary healthy", classifySummary(tiles(100, 4)), "healthy");
  state("summary degraded", classifySummary(tiles(100, 10)), "degraded");
  state("summary down", classifySummary(tiles(100, 21)), "down");
  state("summary empty", classifySummary([]), "down");
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
