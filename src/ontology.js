// Product ontology: the shared vocabulary that tickets, the roadmap and the
// admin console use to talk about the product. Every "thing" has a typed ref
// like `region:greatlakes`, `area:verdicts` or `pr:69`, so a ticket can say
// exactly what it touches and the admin can see every open ticket against a
// region, data source, team or page.
//
// Pure data + helpers, no browser or Worker APIs: imported by the admin UI
// (src/admin/TicketsPage.jsx) and by the Worker (functions/tickets.js), which
// adds the server-only catalogs (launch spots, buoys, guides).
import { REGIONS } from "./regions.js";
import { FEEDS } from "./feeds.js";

export { FEEDS };

export const slugify = (s) => String(s || "").toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

// Entity types. `pattern` types (pr, page, issue) aren't listed in the
// catalog; any value matching the pattern is a valid ref.
export const TYPES = {
  area: { label: "Product area", plural: "Product areas" },
  track: { label: "Track", plural: "Tracks" },
  region: { label: "Region", plural: "Regions" },
  water: { label: "Water body", plural: "Water bodies" },
  spot: { label: "Launch spot", plural: "Launch spots" },
  buoy: { label: "Buoy / station", plural: "Buoys & stations" },
  guide: { label: "Guide", plural: "Guides" },
  source: { label: "Data source", plural: "Data sources" },
  feed: { label: "Data feed", plural: "Data feeds" },
  loop: { label: "Recurring job", plural: "Recurring jobs" },
  agent: { label: "Team", plural: "Teams" },
  pr: { label: "Pull request", plural: "Pull requests", pattern: /^[1-9]\d{0,5}$/ },
  issue: { label: "GitHub issue", plural: "GitHub issues", pattern: /^[1-9]\d{0,5}$/ },
  page: { label: "Site page", plural: "Site pages", pattern: /^\/(?!\/)[a-z0-9/_.#-]{0,79}$/i },
};

// The tracks every roadmap item and ticket belongs to.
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
  { id: "ads", label: "Ads", desc: "AdSense / GAM placements and consent.", owner: "revenue-analyst", reviewers: ["legal-compliance", "ux-designer"] },
  { id: "sponsors", label: "Sponsors", desc: "Takeovers and sponsor reporting.", owner: "sales-sponsorships", reviewers: ["legal-compliance", "ux-designer"] },
  { id: "guides", label: "Guides", desc: "Editorial guides in public/guides/.", owner: "seo-content-strategist", reviewers: ["marine-data-scientist", "legal-compliance"] },
  { id: "seo", label: "SEO", desc: "Server-rendered meta, sitemap, indexing (functions/seo.js).", owner: "seo-content-strategist", reviewers: ["backend-engineer"] },
  { id: "cams", label: "Live cams", desc: "Water-view cams per spot (src/cams.js).", owner: "webcam-curator", reviewers: ["frontend-engineer"] },
  { id: "admin", label: "Admin console", desc: "/admin and /api/admin/*.", owner: "backend-engineer", reviewers: ["security-engineer"] },
  { id: "analytics", label: "Analytics", desc: "GA4 events, funnels, KPIs.", owner: "revenue-analyst", reviewers: ["legal-compliance"] },
  { id: "infra", label: "Infrastructure", desc: "Worker, KV, wrangler, CI, monitoring.", owner: "devops-sre", reviewers: ["security-engineer"] },
  { id: "design-system", label: "Design system", desc: "Tokens, components, accessibility.", owner: "ux-designer", reviewers: ["frontend-engineer"] },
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
  for (const e of extra) if (e && TYPES[e.type] && e.id) add(e.type, e);
  return out;
}

// Every relationship as [from, relation, to], all typed refs: who owns what,
// who reviews it, what each feed drives, what each job watches, who backs up whom.
export function relations() {
  const out = [];
  const add = (from, rel, to) => { if (to) out.push([from, rel, to]); };
  const staffed = (ref, e) => { add(`agent:${e.owner}`, "owns", ref); (e.reviewers || []).forEach((r) => add(`agent:${r}`, "reviews", ref)); };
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
