// Feed-health probe: are the upstream data feeds, and the verdicts built on
// them, alive and fresh? Spec: docs/ops/reliability-plan.md section 4.
// Runs every 3 hours in .github/workflows/feed-health.yml.
//
//   node scripts/check-feeds.mjs [--confirm-after <seconds>]
//
// Each check is healthy | degraded | down. A check that isn't healthy is tried
// again after --confirm-after seconds, and only the second answer counts, so a
// blip never opens an issue. Exit codes: 0 = nothing down, 1 = something down
// (report in feed-report.json), 2 = the probe itself broke.
//
// PROBES ids are referenced by `probe` in src/feeds.js; scripts/test-ontology.mjs
// fails if a feed that feeds a verdict has no probe.
import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const NWS = "https://api.weather.gov";
const SITE = "https://shouldiboat.com";
const UA = "shouldiboat-feed-probe (https://shouldiboat.com)";
const POINTS = ["41.46,-82.71", "25.765,-80.135"]; // Sandusky, Miami
const API_SPOTS = ["sandusky", "miami", "seattle"];
// Year-round stations only. The 45xxx lake buoys are pulled every winter.
export const CANARIES = ["THLO1", "SBIO1", "VAKF1", "41009", "WPOW1", "GISL1", "LJAC1"];
const FORECAST_WARN_MIN = 720, FORECAST_MAX_MIN = 1080; // 1080 = the Worker's own forecast limit

const result = (state, detail) => ({ state, detail });
const ageMin = (iso, now) => { const t = Date.parse(iso); return Number.isFinite(t) ? Math.round((now - t) / 60000) : null; };
const worst = (list) => list.find((r) => r.state === "down") || list.find((r) => r.state === "degraded") || list[0];
// All failing = down, some failing = degraded.
const quorum = (bad, total, what) => (!bad ? result("healthy", `${total}/${total} ${what}`) : result(bad === total ? "down" : "degraded", `${bad}/${total} ${what} failing`));

// ── classifiers (pure; unit-tested in scripts/test-ontology.mjs) ──
export function classifyAge(age, warn = FORECAST_WARN_MIN, max = FORECAST_MAX_MIN) {
  if (age == null) return result("degraded", "no timestamp");
  if (age >= max) return result("down", `${age} min old`);
  return result(age >= warn ? "degraded" : "healthy", `${age} min old`);
}

export function parseBuoyFresh(text, now) {
  const row = String(text || "").split("\n").find((l) => l.trim() && !l.startsWith("#"));
  if (!row) return false;
  const c = row.trim().split(/\s+/);
  const t = Date.UTC(+c[0], +c[1] - 1, +c[2], +c[3], +c[4]);
  if (!Number.isFinite(t) || (now - t) / 60000 >= 180) return false; // same skip limit as the Worker
  return [c[6], c[7], c[8]].some((v) => v != null && v !== "MM"); // WSPD, GST, WVHT
}

export function classifyBuoys(freshIds) {
  const silent = CANARIES.filter((id) => !freshIds.includes(id));
  const detail = `${freshIds.length}/${CANARIES.length} year-round stations fresh${silent.length ? `; silent: ${silent.join(", ")}` : ""}`;
  return result(freshIds.length >= 5 ? "healthy" : freshIds.length >= 3 ? "degraded" : "down", detail);
}

// `list`: [{ spot, status, ms, body }] from /marine/conditions?spot=...
export function classifyApi(list) {
  const bad = list.filter((r) => r.status !== 200 || !r.body?.recommendation);
  if (bad.length === list.length) return quorum(bad.length, list.length, "spots");
  // One failing spot must not hide worse trouble at the others.
  const failing = bad.length;
  list = list.filter((r) => !bad.includes(r));
  const noData = list.filter((r) => r.body.recommendation.noData === true).length;
  if (noData >= 2) return result("down", `${noData} spots have no forecast data`);
  const old = list.filter((r) => (r.body.freshness?.forecastAgeMinutes ?? 0) >= FORECAST_MAX_MIN).length;
  if (old) return result("down", `${old} spot(s) on a forecast over ${FORECAST_MAX_MIN} min old`);
  const noHours = list.filter((r) => !(r.body.hourly || []).length).length;
  if (noHours >= 2) return result("down", `${noHours} spots have no hourly forecast`);
  const notes = [];
  if (failing) notes.push(`${failing}/${failing + list.length} spots failing`);
  if (noData) notes.push("1 spot has no forecast data");
  if (list.some((r) => (r.body.freshness?.forecastAgeMinutes ?? Infinity) >= FORECAST_WARN_MIN)) notes.push("forecast old or undated");
  if (list.some((r) => r.ms > 8000)) notes.push("slower than 8 s");
  if (list.some((r) => (r.body.hourly || []).length < 24)) notes.push("under 24 hourly rows");
  return result(notes.length ? "degraded" : "healthy", notes.join("; ") || `${list.length} spots current`);
}

export function classifyAlertsOk(list) {
  const answered = list.filter((r) => r.status === 200 && r.body);
  if (!answered.length) return result("degraded", "conditions API gave no answer to read alertsOk from");
  return quorum(answered.filter((r) => r.body.alertsOk !== true).length, answered.length, "spots with alerts loaded");
}

// The rule the product stands on: never GO on missing or stale data. A GO with no
// forecast age or no hourly rows means the forecasts didn't load (audit finding 4).
export function falseGo(list) {
  const hits = list.filter((r) => r.body?.recommendation?.level === "GO"
    && (r.body.alertsOk !== true || r.body.recommendation.noData === true || !(r.body.hourly || []).length || (r.body.freshness?.forecastAgeMinutes ?? Infinity) >= FORECAST_MAX_MIN));
  return hits.length ? result("down", `SEV1: GO on missing or stale data at ${hits.map((h) => h.spot).join(", ")}`) : result("healthy", "no GO on missing or stale data");
}

export function classifySummary(spots) {
  if (!Array.isArray(spots) || !spots.length) return result("down", "no spots in summary");
  const empty = spots.filter((s) => s.level == null || s.windKt == null).length;
  const pct = Math.round((100 * empty) / spots.length);
  return result(pct > 20 ? "down" : pct >= 5 ? "degraded" : "healthy", `${empty}/${spots.length} launches without a verdict or wind`);
}

// ── requests ──
async function get(url, { json = true, headers = {} } = {}) {
  const t0 = Date.now();
  try {
    const r = await fetch(url, { headers: { "User-Agent": UA, ...headers }, signal: AbortSignal.timeout(25000) });
    const body = json ? await r.json().catch(() => null) : await r.text();
    return { status: r.status, ms: Date.now() - t0, body };
  } catch (e) {
    return { status: 0, ms: Date.now() - t0, body: null };
  }
}
const ok = (r) => r.status >= 200 && r.status < 300 && !!r.body;

async function nwsForecast(kind) { // "forecast" (daily) | "forecastHourly" | "forecastGridData"
  const out = [];
  for (const p of POINTS) {
    const pt = await get(`${NWS}/points/${p}`);
    const url = pt.body?.properties?.[kind];
    // Only ever follow the NWS's own URL.
    const r = typeof url === "string" && url.startsWith(`${NWS}/`) ? await get(url) : null;
    const props = r && ok(r) ? r.body.properties : null;
    const filled = kind === "forecastGridData" ? (props?.windSpeed?.values?.length || 0) > 0 : (props?.periods?.length || 0) >= (kind === "forecastHourly" ? 24 : 2);
    out.push(props && filled ? classifyAge(ageMin(props.updateTime, Date.now())) : result("down", "no usable data"));
  }
  return out.filter((r) => r.state === "down").length === 1 ? result("degraded", "1/2 points failing") : worst(out);
}

let apiMemo = null; // one set of site requests shared by three checks
const api = () => (apiMemo ||= Promise.all(API_SPOTS.map(async (spot) => ({ spot, ...(await get(`${SITE}/marine/conditions?spot=${spot}`)) }))));

export const PROBES = {
  "nws-points": async () => {
    const rs = [];
    for (const p of POINTS) rs.push(await get(`${NWS}/points/${p}`));
    return quorum(rs.filter((r) => !ok(r) || !r.body.properties?.forecastGridData).length, rs.length, "point lookups");
  },
  "nws-grid": () => nwsForecast("forecastGridData"),
  "nws-daily": () => nwsForecast("forecast"),
  "nws-hourly": () => nwsForecast("forecastHourly"),
  "nws-zone-lookup": async () => {
    const rs = [];
    for (const p of POINTS) rs.push(await get(`${NWS}/zones?type=marine&point=${p}`));
    return quorum(rs.filter((r) => !ok(r) || !r.body.features?.length).length, rs.length, "zone lookups");
  },
  "nws-alerts": async () => {
    const rs = [await get(`${NWS}/alerts/active?zone=LEZ144,LEZ143`), await get(`${NWS}/alerts/active?point=${POINTS[0]}`)];
    return quorum(rs.filter((r) => !ok(r) || !Array.isArray(r.body.features)).length, rs.length, "alert queries"); // an empty list is healthy
  },
  "nws-marine-text": async () => {
    // The coastal product decides; the Great Lakes one (NSH) may stop for ice season.
    const winter = [11, 0, 1, 2].includes(new Date().getUTCMonth());
    const read = async (type, office) => {
      const l = await get(`${NWS}/products/types/${type}/locations/${office}`);
      const p = l.body?.["@graph"]?.[0];
      const r = p?.id ? await get(`${NWS}/products/${encodeURIComponent(p.id)}`) : null;
      return r && ok(r) && r.body.productText ? classifyAge(ageMin(p.issuanceTime, Date.now()), 720, 1440) : result("down", "no product text");
    };
    const cwf = await read("CWF", "MFL"), nsh = await read("NSH", "CLE");
    return winter && nsh.state !== "healthy" ? result(cwf.state, `coastal ${cwf.detail}; Great Lakes text out for winter`) : worst([cwf, nsh]);
  },
  ndbc: async () => {
    const now = Date.now(), fresh = [];
    for (const id of CANARIES) {
      const r = await get(`https://www.ndbc.noaa.gov/data/realtime2/${id}.txt`, { json: false, headers: { Range: "bytes=0-2047" } });
      if (ok(r) && parseBuoyFresh(r.body, now)) fresh.push(id);
    }
    return classifyBuoys(fresh);
  },
  "site-conditions": async () => classifyApi(await api()),
  "site-alerts": async () => classifyAlertsOk(await api()),
  "site-false-go": async () => falseGo(await api()),
  "site-summary": async () => {
    const r = await get(`${SITE}/marine/conditions?summary`);
    return r.status === 200 ? classifySummary(r.body?.spots) : result("down", `HTTP ${r.status}`);
  },
  windy: async () => { // never "down": a missing cam is cosmetic
    const r = await get(`${SITE}/marine/conditions/cams?lake=probe&lat=41.46&lon=-82.71&fresh=1`);
    return String(r.body?.windy || "").startsWith("ok") ? result("healthy", "answering") : result("degraded", "no Windy cams");
  },
};

async function run(ids) {
  const out = {};
  apiMemo = null;
  // Hosts in parallel; requests to one host in sequence.
  const groups = { nws: [], ndbc: [], site: [] };
  for (const id of ids) groups[id.startsWith("nws") ? "nws" : id === "ndbc" ? "ndbc" : "site"].push(id);
  await Promise.all(Object.values(groups).map(async (g) => { for (const id of g) out[id] = await PROBES[id](); }));
  return out;
}

async function main() {
  const i = process.argv.indexOf("--confirm-after");
  const wait = i > 0 ? Number(process.argv[i + 1]) : 0;
  if (!Number.isFinite(wait) || wait < 0 || wait > 1800) throw new Error("--confirm-after must be 0-1800 seconds");
  const res = await run(Object.keys(PROBES));
  // A false GO is reported from the first sighting, whatever the retry says.
  const firstFalseGo = res["site-false-go"];
  const retry = Object.keys(res).filter((id) => res[id].state !== "healthy");
  // The second look at the site always re-checks for a false GO.
  if (retry.length && !retry.includes("site-false-go")) retry.push("site-false-go");
  if (retry.length && wait) {
    console.log(`Not healthy, checking again in ${wait}s: ${retry.join(", ")}`);
    await new Promise((r) => setTimeout(r, wait * 1000));
    Object.assign(res, await run(retry));
    if (firstFalseGo.state === "down") res["site-false-go"] = firstFalseGo;
  }
  for (const [id, r] of Object.entries(res)) console.log(`${r.state.toUpperCase().padEnd(9)} ${id.padEnd(16)} ${r.detail}`);
  const down = Object.entries(res).filter(([, r]) => r.state === "down").map(([id]) => id).sort();
  writeFileSync("feed-report.json", JSON.stringify({ at: new Date().toISOString(), down, results: res }, null, 1));
  process.exitCode = down.length ? 1 : 0;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch((e) => { console.error(e); process.exitCode = 2; });
