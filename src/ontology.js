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

export const AREAS = [
  { id: "verdicts", label: "Verdicts", desc: "GO / CAUTION / NO-GO logic (functions/marine/)." },
  { id: "alerts", label: "Alerts & digest", desc: "Hourly cron, NO-GO / GO alerts, weekend email (functions/digest.js)." },
  { id: "accounts", label: "Accounts & auth", desc: "Sign-up, sessions, verification (functions/auth.js)." },
  { id: "billing", label: "Billing", desc: "Stripe checkout, webhooks, Pro status." },
  { id: "ads", label: "Ads", desc: "AdSense / GAM placements and consent." },
  { id: "sponsors", label: "Sponsors", desc: "Takeovers and sponsor reporting." },
  { id: "guides", label: "Guides", desc: "Editorial guides in public/guides/." },
  { id: "seo", label: "SEO", desc: "Server-rendered meta, sitemap, indexing (functions/seo.js)." },
  { id: "cams", label: "Live cams", desc: "Water-view cams per spot (src/cams.js)." },
  { id: "admin", label: "Admin console", desc: "/admin and /api/admin/*." },
  { id: "analytics", label: "Analytics", desc: "GA4 events, funnels, KPIs." },
  { id: "infra", label: "Infrastructure", desc: "Worker, KV, wrangler, CI, monitoring." },
  { id: "design-system", label: "Design system", desc: "Tokens, components, accessibility." },
];

export const SOURCES = [
  { id: "nws", label: "NWS marine forecasts", desc: "api.weather.gov zones, alerts, land forecasts." },
  { id: "ndbc", label: "NDBC buoys", desc: "Wave, wind and water-temp observations." },
  { id: "nos-coops", label: "NOAA CO-OPS", desc: "Water levels and tides." },
  { id: "windy", label: "Windy", desc: "Webcams API." },
  { id: "ga4", label: "Google Analytics 4", desc: "Traffic and funnel events." },
  { id: "adsense", label: "Google AdSense", desc: "Ad approval, fill, RPM." },
  { id: "search-console", label: "Search Console", desc: "Indexing and search performance." },
  { id: "stripe", label: "Stripe", desc: "Pro subscriptions and webhooks." },
];

// Mirrors docs/ORG.md / .claude/agents/.
export const AGENTS = [
  ["product-manager", "Product"], ["ux-designer", "Design"], ["frontend-engineer", "Engineering"],
  ["backend-engineer", "Engineering"], ["devops-sre", "Engineering"], ["webcam-curator", "Engineering"],
  ["qa-engineer", "Quality"], ["marine-data-scientist", "Forecast & Safety"], ["security-engineer", "Security"],
  ["product-marketing-manager", "Marketing"], ["seo-content-strategist", "Marketing"], ["growth-marketer", "Marketing"],
  ["sales-sponsorships", "Sales"], ["revenue-analyst", "Revenue"], ["merch-manager", "Revenue"],
  ["customer-support", "Support"], ["legal-compliance", "Legal"], ["owner", "CEO"],
].map(([id, team]) => ({ id, label: id === "owner" ? "Owner (CEO)" : id, team }));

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
  AGENTS.forEach((e) => add("agent", { ...e, desc: e.team }));
  for (const r of REGIONS) {
    add("region", { id: r.slug, label: r.title, href: `/${r.slug}` });
    for (const w of r.lakes) add("water", { id: slugify(w), label: w, parent: `region:${r.slug}` });
  }
  for (const e of extra) if (e && TYPES[e.type] && e.id) add(e.type, e);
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
