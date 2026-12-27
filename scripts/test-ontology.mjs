// Keeps the ontology honest: every feed called by the Worker is described,
// staffed and watched; every relationship points at something real; the
// generated doc is current. Also unit-tests the feed-health classifiers.
// Offline.
//
//   node scripts/test-ontology.mjs
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { FEEDS, AREAS, SOURCES, AGENTS, LOOPS, relations } from "../src/ontology.js";
import { ontologyCatalog } from "../functions/tickets.js";
import { PROBES, CANARIES, classifyAge, parseBuoyFresh, classifyBuoys, classifyApi, classifyAlertsOk, classifySummary, falseGo } from "./check-feeds.mjs";
import { renderDoc, DOC } from "./ontology.mjs";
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

// ── staffing ──
{
  const agentFiles = readdirSync(new URL(".claude/agents/", root)).map((f) => f.replace(/\.md$/, "")).sort();
  check("agents match .claude/agents", JSON.stringify(AGENTS.map((a) => a.id).filter((a) => a !== "owner").sort()) === JSON.stringify(agentFiles));
  const staffed = [...AREAS, ...FEEDS];
  none("everything has an owner and an independent reviewer", staffed.filter((e) => !e.owner || !e.reviewers?.length || e.reviewers.includes(e.owner)).map((e) => e.id));
  none("verdict feeds have the safety lead", FEEDS.filter((f) => ["input", "floor"].includes(f.role) && ![f.owner, ...f.reviewers].includes("marine-data-scientist")).map((f) => f.id));
  const { refs } = ontologyCatalog();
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
