// Product ontology: what maps to what, from a promise to boaters down to the
// file that keeps it. Every "thing" has a typed ref like `outcome:never-misled`,
// `area:verdicts` or `pr:69`, and every relationship follows GRAMMAR below.
//
//   src/product-map.js  why and what: outcomes, capabilities, screens, the roadmap
//   src/code-map.js     how: files, API routes, stored records
//   src/feeds.js        outside data
//   this file           areas, owners, jobs, tickets, and how it all connects
//
// npm test fails when something in the repo isn't mapped (scripts/test-ontology.mjs).
//
// Pure data + helpers, no browser or Worker APIs: imported by the admin UI
// (src/admin/TicketsPage.jsx) and by the Worker (functions/tickets.js), which
// adds the server-only catalogs (launch spots, buoys, guides).
import { REGIONS } from "./regions.js";
import { FEEDS } from "./feeds.js";
import { OUTCOMES, METRICS as RAW_METRICS, SURFACES, CAPABILITIES, STAGES, MILESTONES, FEATURES, featureOf } from "./product-map.js";
import { FILES, ROUTES, STORES, fileEntry } from "./code-map.js";

export { FEEDS, OUTCOMES, SURFACES, CAPABILITIES, STAGES, MILESTONES, FEATURES, featureOf, FILES, ROUTES, STORES, fileEntry };
// The fail-safe number is counted, so it can't go stale.
export const METRICS = RAW_METRICS.map((m) => (m.id === "fail-safe-gaps" ? { ...m, now: `${FEEDS.filter((f) => f.failsafe === "gap").length} of ${FEEDS.length}` } : m));

export const slugify = (s) => String(s || "").toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

// Entity types. `pattern` types (pr, page, issue) aren't listed in the
// catalog; any value matching the pattern is a valid ref.
export const TYPES = {
  outcome: { label: "Outcome", plural: "Outcomes" },
  capability: { label: "Capability", plural: "Capabilities" },
  feature: { label: "Roadmap feature", plural: "Roadmap features" },
  metric: { label: "Metric", plural: "Metrics" },
  surface: { label: "Screen", plural: "Screens" },
  area: { label: "Product area", plural: "Product areas" },
  track: { label: "Track", plural: "Tracks" },
  region: { label: "Region", plural: "Regions" },
  water: { label: "Water body", plural: "Water bodies" },
  spot: { label: "Launch spot", plural: "Launch spots" },
  buoy: { label: "Buoy / station", plural: "Buoys & stations" },
  guide: { label: "Guide", plural: "Guides" },
  source: { label: "Data source", plural: "Data sources" },
  feed: { label: "Data feed", plural: "Data feeds" },
  file: { label: "Code file", plural: "Code files" },
  route: { label: "API route", plural: "API routes" },
  store: { label: "Stored record", plural: "Stored records" },
  loop: { label: "Recurring job", plural: "Recurring jobs" },
  agent: { label: "Team", plural: "Teams" },
  pr: { label: "Pull request", plural: "Pull requests", pattern: /^[1-9]\d{0,5}$/ },
  issue: { label: "GitHub issue", plural: "GitHub issues", pattern: /^[1-9]\d{0,5}$/ },
  page: { label: "Site page", plural: "Site pages", pattern: /^\/(?!\/)[a-z0-9/_.#-]{0,79}$/i },
};

// The only relationships allowed: [from, relation, to]. "*" = any type.
export const GRAMMAR = [
  ["outcome", "is measured by", "metric"],
  ["capability", "serves", "outcome"],
  ["capability", "appears on", "surface"],
  ["capability", "runs on", "area"],
  ["capability", "uses", "feed"],
  ["feature", "improves", "capability"],
  ["feature", "comes after", "feature"],
  ["feature", "is on track", "track"],
  ["surface", "is built in", "file"],
  ["file", "implements", "area"],
  ["route", "belongs to", "area"],
  ["route", "is handled by", "file"],
  ["store", "belongs to", "area"],
  ["feed", "comes from", "source"],
  ["feed", "drives", "area"],
  ["loop", "watches", "*"],
  ["agent", "owns", "*"],
  ["agent", "reviews", "*"],
  ["agent", "is backed up by", "agent"],
  ["agent", "escalates to", "agent"],
];

// The tracks every roadmap item and ticket belongs to: the roadmap's swim lanes.
export const TRACKS = [
  { id: "safety", label: "Safety & forecast", desc: "Verdict correctness, data freshness, alerts." },
  { id: "product", label: "Product & site", desc: "Features and UX boaters see." },
  { id: "data", label: "Learning", desc: "Analytics, user feedback, wrong-call reports, experiments." },
  { id: "revenue", label: "Revenue", desc: "AdSense, Pro subscriptions, sponsors, affiliate, merch." },
  { id: "growth", label: "Growth", desc: "SEO, guides, community, email." },
  { id: "debt", label: "Tech debt", desc: "Modernizing old code, pages and tooling." },
  { id: "ops", label: "Ops & security", desc: "Deploys, monitoring, incidents, security fixes." },
];

// `owner` is accountable; `reviewers` look at every change before release, on top
// of the reviewers every PR gets (docs/product/HOW-WE-WORK.md).
export const AREAS = [
  { id: "verdicts", label: "Verdicts", desc: "GO / CAUTION / NO-GO logic (functions/marine/).", owner: "marine-data-scientist", reviewers: ["backend-engineer", "qa-engineer"] },
  { id: "alerts", label: "Alerts & digest", desc: "Hourly cron, NO-GO / GO alerts, weekend email (functions/digest.js).", owner: "backend-engineer", reviewers: ["marine-data-scientist", "devops-sre"] },
  { id: "accounts", label: "Accounts & auth", desc: "Sign-up, sessions, verification (functions/auth.js).", owner: "backend-engineer", reviewers: ["security-engineer"] },
  { id: "billing", label: "Billing", desc: "Stripe checkout, webhooks, Pro status.", owner: "backend-engineer", reviewers: ["security-engineer", "revenue-analyst"] },
  { id: "ads", label: "Ads", desc: "AdSense / GAM placements and consent.", owner: "revenue-analyst", reviewers: ["legal-compliance", "ux-designer", "security-engineer"] },
  { id: "sponsors", label: "Sponsors", desc: "Takeovers and sponsor reporting.", owner: "sales-sponsorships", reviewers: ["legal-compliance", "ux-designer"] },
  { id: "guides", label: "Guides", desc: "Editorial guides in public/guides/.", owner: "seo-content-strategist", reviewers: ["marine-data-scientist", "legal-compliance"] },
  { id: "seo", label: "SEO", desc: "Server-rendered meta, sitemap, indexing (functions/seo.js).", owner: "seo-content-strategist", reviewers: ["backend-engineer"] },
  { id: "cams", label: "Live cams", desc: "Water-view cams per spot (src/cams.js).", owner: "webcam-curator", reviewers: ["frontend-engineer"] },
  { id: "admin", label: "Admin console", desc: "/admin and /api/admin/*.", owner: "backend-engineer", reviewers: ["security-engineer"] },
  { id: "analytics", label: "Analytics", desc: "GA4 events, funnels, KPIs.", owner: "revenue-analyst", reviewers: ["legal-compliance"] },
  { id: "infra", label: "Infrastructure", desc: "Worker, KV, wrangler, CI, monitoring.", owner: "devops-sre", reviewers: ["security-engineer"] },
  { id: "design-system", label: "Design system", desc: "Tokens, components, accessibility.", owner: "ux-designer", reviewers: ["frontend-engineer"] },
  { id: "web-app", label: "Site and launch pages", desc: "What boaters see and use: launch page, home, search (src/).", owner: "frontend-engineer", reviewers: ["ux-designer", "qa-engineer"] },
  { id: "spots", label: "Launches & regions", desc: "Launch spots, waters, regions and searched points.", owner: "marine-data-scientist", reviewers: ["backend-engineer", "seo-content-strategist"] },
  { id: "support", label: "Boater requests", desc: "Wrong calls, launch requests, cam reports, replies.", owner: "customer-support", reviewers: ["product-manager"] },
  { id: "policies", label: "Terms & disclaimers", desc: "Terms, privacy and safety wording (public/legal.html).", owner: "legal-compliance", reviewers: ["marine-data-scientist", "product-manager"] },
  { id: "merch", label: "Merch", desc: "Branded gear. Nothing built yet.", owner: "merch-manager", reviewers: ["revenue-analyst", "legal-compliance"] },
  { id: "org", label: "How we work", desc: "Roadmap, tickets, ontology, agents and commands.", owner: "product-manager", reviewers: ["devops-sre"] },
];

export const SOURCES = [
  { id: "nws", label: "NWS marine forecasts", desc: "api.weather.gov zones, alerts, land forecasts." },
  { id: "ndbc", label: "NDBC buoys", desc: "Wave, wind and water-temp observations." },
  { id: "nos-coops", label: "NOAA CO-OPS", desc: "Water levels and tides. Planned: no code reads it yet.", planned: true },
  { id: "windy", label: "Windy", desc: "Webcams API." },
  { id: "ga4", label: "Google Analytics 4", desc: "Traffic and funnel events." },
  { id: "adsense", label: "Google AdSense", desc: "Ad approval, fill, RPM." },
  { id: "search-console", label: "Search Console", desc: "Indexing and search performance." },
  { id: "stripe", label: "Stripe", desc: "Pro subscriptions and webhooks." },
  { id: "brevo", label: "Brevo", desc: "Every email we send." },
  { id: "cam-hosts", label: "Cam hosts", desc: "YouTube, IPCamLive, Angelcam, WetMet, Ozolio, agency photos." },
  { id: "geocoders", label: "Geocoders", desc: "Zippopotam and OpenStreetMap Nominatim." },
  { id: "google-signin", label: "Google sign-in", desc: "OAuth accounts." },
  { id: "amazon", label: "Amazon Associates", desc: "Affiliate gear links." },
];

// Mirrors .claude/agents/ (checked by scripts/test-ontology.mjs).
// [id, team, backup, escalates to]. The backup steps in when the owner is stuck
// or wrote the change being reviewed; escalation is who settles a disagreement.
export const AGENTS = [
  ["product-manager", "Product", "product-marketing-manager", "owner"],
  ["ux-designer", "Design", "frontend-engineer", "product-manager"],
  ["frontend-engineer", "Engineering", "backend-engineer", "product-manager"],
  ["backend-engineer", "Engineering", "devops-sre", "product-manager"],
  ["devops-sre", "Engineering", "backend-engineer", "owner"],
  ["webcam-curator", "Engineering", "frontend-engineer", "product-manager"],
  ["qa-engineer", "Quality", "devops-sre", "owner"],
  // No backup: a verdict change waits for this agent (it holds the safety veto).
  ["marine-data-scientist", "Forecast & Safety", null, "owner"],
  ["security-engineer", "Security", null, "owner"],
  ["product-marketing-manager", "Marketing", "growth-marketer", "product-manager"],
  ["seo-content-strategist", "Marketing", "growth-marketer", "product-marketing-manager"],
  ["growth-marketer", "Marketing", "product-marketing-manager", "product-marketing-manager"],
  ["sales-sponsorships", "Sales", "growth-marketer", "owner"],
  ["revenue-analyst", "Revenue", "sales-sponsorships", "owner"],
  ["merch-manager", "Revenue", "growth-marketer", "revenue-analyst"],
  ["customer-support", "Support", "product-manager", "product-manager"],
  ["legal-compliance", "Legal", null, "owner"],
  ["owner", "CEO", null, null],
].map(([id, team, backup, escalatesTo]) => ({ id, label: id === "owner" ? "Owner (CEO)" : id, team, backup, escalatesTo }));

// Work that happens on a schedule. `runner`: cloudflare-cron, github-actions
// (`file` is the workflow) or claude (`file` is the command it runs).
// `status`: live, or ready = built, waiting for the owner to switch it on.
// `maxGapHours`: longer than this without a run means the job itself is broken.
export const LOOPS = [
  { id: "alert-cron", label: "Hourly alerts and digest", cadence: "hourly", runner: "cloudflare-cron", file: "wrangler.jsonc", status: "live", maxGapHours: 3, owner: "backend-engineer", watches: ["area:alerts"] },
  { id: "uptime", label: "Uptime", cadence: "every 15 min", runner: "github-actions", file: ".github/workflows/uptime.yml", status: "live", maxGapHours: 3, owner: "devops-sre", watches: ["area:infra", "loop:alert-cron", "feed:brevo-email"] },
  { id: "feed-health", label: "Feed health", cadence: "every 3 hours", runner: "github-actions", file: ".github/workflows/feed-health.yml", status: "live", maxGapHours: 8, owner: "devops-sre", watches: ["source:nws", "source:ndbc", "feed:windy-cams", "area:verdicts"] },
  { id: "cam-health", label: "Cam health", cadence: "Mondays", runner: "github-actions", file: ".github/workflows/cam-health.yml", status: "live", maxGapHours: 216, owner: "webcam-curator", watches: ["source:cam-hosts"] },
  { id: "ops-watch", label: "Operations check", cadence: "daily", runner: "claude", file: ".claude/commands/ops-watch.md", status: "ready", maxGapHours: 30, owner: "devops-sre", watches: ["loop:uptime", "loop:feed-health", "loop:cam-health"] },
  { id: "build-next", label: "Build the next roadmap item", cadence: "Tuesdays and Thursdays", runner: "claude", file: ".claude/commands/build-next.md", status: "ready", maxGapHours: 130, owner: "product-manager", watches: ["track:safety", "track:product", "track:debt"] },
  { id: "weekly-review", label: "Weekly review", cadence: "Mondays", runner: "claude", file: ".claude/commands/weekly-review.md", status: "ready", maxGapHours: 180, owner: "product-manager", watches: ["track:revenue", "track:ops", "track:debt", "loop:ops-watch", "loop:build-next"] },
  { id: "discovery", label: "Customer and competitor discovery", cadence: "monthly", runner: "claude", file: ".claude/commands/discovery.md", status: "ready", maxGapHours: 800, owner: "product-manager", watches: ["track:data", "area:design-system"] },
];

// Ticket vocabulary.
export const TICKET_TYPES = ["bug", "feature", "chore", "debt", "research"];
export const PRIORITIES = ["P0", "P1", "P2", "P3"];
export const STATUSES = [
  { id: "backlog", label: "Backlog" },
  { id: "todo", label: "To do" },
  { id: "in_progress", label: "In progress" },
  { id: "review", label: "In review" },
  { id: "blocked", label: "Blocked" },
  { id: "done", label: "Done" },
];
export const STATUS_IDS = STATUSES.map((s) => s.id);

// Catalog of every listed entity: [{ ref, type, id, label, desc?, parent?, href? }].
// `extra` lets the Worker add spots/buoys/guides it alone knows about.
export function buildCatalog(extra = []) {
  const out = [];
  const add = (type, e) => out.push({ ref: `${type}:${e.id}`, type, ...e });
  // This is search order in the ticket link picker, so files and routes come last.
  TRACKS.forEach((e) => add("track", e));
  AREAS.forEach((e) => add("area", e));
  SOURCES.forEach((e) => add("source", e));
  FEEDS.forEach((f) => add("feed", { id: f.id, label: f.label, desc: `${f.provides}. If it fails: ${f.onFailure}`, parent: `source:${f.source}`, owner: f.owner, reviewers: f.reviewers, gap: f.failsafe === "gap" }));
  LOOPS.forEach((l) => add("loop", { id: l.id, label: l.label, desc: `${l.cadence} · ${l.status}`, owner: l.owner }));
  AGENTS.forEach((e) => add("agent", { ...e, desc: e.team }));
  for (const r of REGIONS) {
    add("region", { id: r.slug, label: r.title, href: `/${r.slug}` });
    for (const w of r.lakes) add("water", { id: slugify(w), label: w, parent: `region:${r.slug}` });
  }
  OUTCOMES.forEach((e) => add("outcome", { id: e.id, label: e.label, desc: e.desc }));
  CAPABILITIES.forEach((e) => add("capability", { id: e.id, label: e.label, desc: `${e.desc}${e.status === "planned" ? " Planned, not built." : ""}${e.caveat ? ` ${e.caveat}.` : ""}` }));
  FEATURES.forEach((e) => add("feature", { id: e.id, label: e.label, desc: e.change, owner: e.owner, stage: e.stage }));
  METRICS.forEach((e) => add("metric", { id: e.id, label: e.label, desc: `Now: ${e.now ?? "not measured"}. Target: ${e.target}, ${e.by}.` }));
  SURFACES.forEach((e) => add("surface", { id: e.id, label: e.label, desc: e.path || "", href: e.path && !e.path.includes("{") ? e.path : undefined }));
  FILES.forEach((e) => add("file", { id: e.id, label: e.id, desc: e.desc, href: `${REPO_URL}/${e.id.endsWith("/") ? "tree" : "blob"}/main/${e.id}` }));
  ROUTES.forEach((e) => add("route", { id: e.id, label: e.id, desc: `${e.desc}. ${e.access}` }));
  STORES.forEach((e) => add("store", { id: e.id, label: `${e.id}:`, desc: `${e.desc}${e.personal ? ". Personal data" : ""}` }));
  for (const e of extra) if (e && TYPES[e.type] && e.id) add(e.type, e);
  return out;
}

// Every relationship as [from, relation, to], all typed refs, following GRAMMAR.
// Ticket links are extra: tickets point at refs, and features list ticket keys.
export function relations() {
  const out = [];
  const add = (from, rel, to) => { if (to) out.push([from, rel, to]); };
  const staffed = (ref, e) => { add(`agent:${e.owner}`, "owns", ref); (e.reviewers || []).forEach((r) => add(`agent:${r}`, "reviews", ref)); };
  for (const o of OUTCOMES) o.metrics.forEach((m) => add(`outcome:${o.id}`, "is measured by", `metric:${m}`));
  for (const c of CAPABILITIES) {
    const ref = `capability:${c.id}`;
    c.outcomes.forEach((x) => add(ref, "serves", `outcome:${x}`));
    c.surfaces.forEach((x) => add(ref, "appears on", `surface:${x}`));
    c.areas.forEach((x) => add(ref, "runs on", `area:${x}`));
    c.feeds.forEach((x) => add(ref, "uses", `feed:${x}`));
  }
  for (const f of FEATURES) {
    const ref = `feature:${f.id}`;
    add(`agent:${f.owner}`, "owns", ref);
    add(ref, "is on track", `track:${f.lane}`);
    f.improves.forEach((x) => add(ref, "improves", `capability:${x}`));
    f.after.forEach((x) => add(ref, "comes after", `feature:${x}`));
  }
  SURFACES.forEach((x) => add(`surface:${x.id}`, "is built in", `file:${fileEntry(x.file)?.id}`));
  FILES.forEach((x) => x.areas.forEach((a) => add(`file:${x.id}`, "implements", `area:${a}`)));
  for (const x of ROUTES) { add(`route:${x.id}`, "belongs to", `area:${x.area}`); add(`route:${x.id}`, "is handled by", `file:${x.file}`); }
  STORES.forEach((x) => add(`store:${x.id}`, "belongs to", `area:${x.area}`));
  AREAS.forEach((a) => staffed(`area:${a.id}`, a));
  for (const f of FEEDS) {
    staffed(`feed:${f.id}`, f);
    add(`feed:${f.id}`, "comes from", `source:${f.source}`);
    f.areas.forEach((a) => add(`feed:${f.id}`, "drives", `area:${a}`));
  }
  for (const l of LOOPS) {
    staffed(`loop:${l.id}`, l);
    l.watches.forEach((w) => add(`loop:${l.id}`, "watches", w));
  }
  for (const a of AGENTS) {
    add(`agent:${a.id}`, "is backed up by", a.backup && `agent:${a.backup}`);
    add(`agent:${a.id}`, "escalates to", a.escalatesTo && `agent:${a.escalatesTo}`);
  }
  return out;
}

// Sign-offs every PR gets, whatever it touches (docs/product/HOW-WE-WORK.md).
export const ALWAYS_REVIEW = ["qa-engineer", "devops-sre"];

// What a set of changed files puts at stake: areas, promises, roadmap features,
// data, and who must sign off. `unmapped` files belong to nothing yet.
export function impactOf(paths) {
  const uniq = (a) => [...new Set(a)];
  const entries = paths.map((p) => [p, fileEntry(p)]);
  const files = uniq(entries.map(([, e]) => e).filter(Boolean));
  const areas = AREAS.filter((a) => files.some((f) => f.areas.includes(a.id)));
  const ids = areas.map((a) => a.id);
  const code = files.map((f) => f.id);
  const caps = CAPABILITIES.filter((c) => c.areas.some((a) => ids.includes(a)));
  // A promise is only at stake through something that's live.
  const outcomes = OUTCOMES.filter((o) => caps.some((c) => c.status === "live" && c.outcomes.includes(o.id)));
  const why = {};
  const need = (who, reason) => { (why[who] ||= []).push(reason); };
  ALWAYS_REVIEW.forEach((a) => need(a, "every PR"));
  areas.forEach((a) => [a.owner, ...a.reviewers].forEach((w) => need(w, a.label)));
  files.forEach((f) => f.signoff.forEach((w) => need(w, f.id)));
  const safety = outcomes.find((o) => o.id === "never-misled");
  if (safety) need("marine-data-scientist", safety.label);
  // Data in these areas, or behind the routes these files handle.
  const routes = ROUTES.filter((r) => code.includes(r.file));
  const dataAreas = [...ids, ...routes.map((r) => r.area)];
  return {
    unmapped: entries.filter(([, e]) => !e).map(([p]) => p),
    areas: ids,
    capabilities: caps.map((c) => c.id),
    outcomes: outcomes.map((o) => o.id),
    features: FEATURES.filter((f) => f.stage !== "live" && f.improves.some((c) => caps.some((x) => x.id === c))).map((f) => f.id),
    feeds: FEEDS.filter((f) => code.includes(f.code.split(":")[0])).map((f) => f.id),
    routes: routes.map((r) => r.id),
    personalData: STORES.filter((s) => s.personal && dataAreas.includes(s.area)).map((s) => s.id),
    reviewers: Object.fromEntries(Object.entries(why).map(([k, v]) => [k, uniq(v)])),
  };
}

export const parseRef = (ref) => {
  const m = /^([a-z]+):(.+)$/.exec(String(ref || "").trim());
  return m && TYPES[m[1]] ? { type: m[1], id: m[2] } : null;
};

// A ref is valid if its type is known and it's either in the catalog or
// matches the type's pattern (pr:69, page:/admin).
export function isValidRef(ref, catalogRefs) {
  const p = parseRef(ref);
  if (!p || p.id.length > 80) return false;
  const pat = TYPES[p.type].pattern;
  if (pat) return pat.test(p.id);
  return catalogRefs ? catalogRefs.has(`${p.type}:${p.id}`) : /^[a-z0-9-]{1,80}$/.test(p.id);
}

export const REPO_URL = "https://github.com/sethbabcock-pixel/lake-erie-boating";

// Where a ref points, for the admin UI.
export function refHref(ref, entity) {
  const p = parseRef(ref);
  if (!p) return null;
  if (p.type === "pr") return `${REPO_URL}/pull/${p.id}`;
  if (p.type === "issue") return `${REPO_URL}/issues/${p.id}`;
  if (p.type === "page") return p.id;
  return entity?.href || null;
}
