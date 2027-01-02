// The "how" of the product: which area every file, API route and stored record
// belongs to. Part of the ontology (src/ontology.js). An area has an owner and
// reviewers, and capabilities run on it, so any changed file leads to the
// promises to boaters at stake and the people who must sign off:
//
//   node scripts/ontology.mjs --impact              this branch against main
//   node scripts/ontology.mjs --impact src/App.jsx  one or more files
//
// scripts/test-ontology.mjs fails when a file, route or KV record in the repo is
// missing here, so new code has to say what it's for before it can merge.

// [path, areas, what it does]. The first area is the main one; every area's
// reviewers look at a change. A path ending in "/" covers everything below it and
// the longest match wins, but code in src/, functions/ and scripts/ is listed
// file by file. A fourth item adds reviewers for that file alone.
const SECURITY = ["security-engineer"]; // third-party scripts or public endpoints
const GATE = ["security-engineer", "marine-data-scientist"]; // decides who signs off
export const FILES = [
  // Worker
  ["worker.js", ["infra", "seo", "verdicts"], "Entry point: routing, security headers, cron"],
  ["functions/marine/conditions.js", ["verdicts", "spots", "cams"], "Fetches the feeds and computes every verdict", SECURITY],
  ["functions/digest.js", ["alerts", "verdicts", "accounts"], "Hourly alerts, daily digest, weekend email, old-account cleanup"],
  ["functions/auth.js", ["accounts", "billing", "admin", "alerts", "sponsors", "ads", "support"], "Accounts, Stripe, admin API, requests and counters"],
  ["functions/heartbeat.js", ["infra", "alerts"], "Records cron runs and Worker errors"],
  ["functions/seo.js", ["seo", "spots", "verdicts"], "Server-rendered page text, sitemap, IndexNow", SECURITY],
  ["functions/tickets.js", ["admin", "org"], "Ticket board API"],

  // App
  ["src/main.jsx", ["web-app"], "Starts the main app"],
  ["src/App.jsx", ["web-app", "verdicts"], "Launch page and app shell"],
  ["src/Landing.jsx", ["web-app", "spots"], "Home and region pages, search, directory"],
  ["src/Cams.jsx", ["cams", "web-app"], "Cam player and cam reports", SECURITY],
  ["src/cams.js", ["cams"], "Curated cam list"],
  ["src/VerdictMark.jsx", ["design-system", "verdicts"], "Verdict icon and label"],
  ["src/WxIcon.jsx", ["design-system"], "Weather icons"],
  ["src/icons.jsx", ["design-system", "verdicts"], "Icon set"],
  ["src/styles.css", ["design-system", "verdicts"], "Site styles"],
  ["src/tokens.css", ["design-system", "verdicts"], "Colors, type and spacing"],
  ["src/links.js", ["support", "admin"], "Checks web addresses people submit"],
  ["src/contrast.js", ["design-system", "sponsors"], "Contrast checks"],
  ["src/motion.js", ["design-system"], "Reduced-motion helpers"],
  ["src/units.js", ["web-app", "verdicts"], "Wave height wording"],
  ["src/summary.js", ["web-app", "spots"], "Shared fetch of today's calls"],
  ["src/siteConfig.js", ["web-app"], "Loads site settings"],
  ["src/comfort.js", ["web-app", "verdicts"], "Checks readings against a boater's own limits"],
  ["src/LaunchMap.jsx", ["web-app", "verdicts"], "US map of launches and their calls"],
  ["src/RegionMaps.jsx", ["web-app", "verdicts"], "Homepage cards: each region as a small live map"],
  ["src/us-map.js", ["web-app"], "Places coordinates on the US map"],
  ["src/us-outline.js", ["web-app"], "Generated US outline for the map"],
  ["src/regions.js", ["spots"], "Regions and their waters"],
  ["src/region-intros.js", ["spots", "seo"], "Region page text"],
  ["src/spot-photos.js", ["spots"], "Launch photos and credits"],
  ["src/boats.js", ["verdicts", "accounts"], "Boat types and comfort limits"],
  ["src/auth.jsx", ["accounts", "web-app"], "Sign-in window and session"],
  ["src/AccountPage.jsx", ["accounts", "billing", "alerts", "web-app"], "Account page"],
  ["src/account-entry.jsx", ["accounts"], "Starts the account page"],
  ["src/Pro.jsx", ["billing", "web-app"], "Pro plans and prompts"],
  ["src/monetize.jsx", ["ads", "analytics", "web-app"], "Ads, gear links, consent and GA4 events"],
  ["src/ads-config.js", ["ads"], "Ad slot defaults"],
  ["src/Takeover.jsx", ["sponsors", "web-app"], "Hero and sponsor takeovers", SECURITY],
  ["src/sponsor.js", ["sponsors"], "Sponsor campaign defaults"],
  ["src/sponsor-target.js", ["sponsors"], "Which sponsor shows where"],
  ["src/hit.js", ["analytics"], "Cookieless page counter"],

  // Admin
  ["src/AdminPage.jsx", ["admin"], "Admin shell and navigation"],
  ["src/admin-entry.jsx", ["admin"], "Starts admin"],
  ["src/admin/ui.jsx", ["admin"], "Admin building blocks"],
  ["src/admin/admin.css", ["admin"], "Admin styles"],
  ["src/admin/OverviewPage.jsx", ["admin", "analytics"], "Daily numbers"],
  ["src/admin/AdsPage.jsx", ["admin", "ads"], "Ad settings and fill"],
  ["src/admin/SponsorsPage.jsx", ["admin", "sponsors"], "Sponsor campaigns and hero"],
  ["src/admin/CamsPage.jsx", ["admin", "cams"], "Cam overrides"],
  ["src/admin/ManagePages.jsx", ["admin", "accounts", "support"], "Users, built pages, inbox, settings"],
  ["src/admin/TicketsPage.jsx", ["admin", "org"], "Ticket board"],
  ["src/admin/RoadmapPage.jsx", ["admin", "org"], "Roadmap page"],
  ["src/admin/RoadmapBoard.jsx", ["admin", "org"], "Swim-lane roadmap"],
  ["src/admin/ProductMap.jsx", ["admin", "org"], "Clickable product map"],
  ["src/admin/roadmap.css", ["admin", "org"], "Roadmap and map styles"],

  // Ontology
  ["src/ontology.js", ["org"], "Ontology: types, owners and relationships", GATE],
  ["src/product-map.js", ["org"], "Outcomes, capabilities and the roadmap", GATE],
  ["src/code-map.js", ["org"], "This map of files, routes and records", GATE],
  ["src/feeds.js", ["org", "verdicts"], "Every outside data feed", GATE],

  // Scripts
  ["scripts/ontology.mjs", ["org"], "Ask the ontology, write its docs", GATE],
  ["scripts/test-ontology.mjs", ["org"], "Keeps the ontology true", GATE],
  ["scripts/test-tickets.mjs", ["admin", "org"], "Ticket board tests"],
  ["scripts/test-billing.mjs", ["billing", "accounts", "alerts", "verdicts"], "Billing, accounts, alerts and verdict tests"],
  ["scripts/test-summary.mjs", ["web-app", "verdicts"], "Tests that old or missing calls and readings never look fine"],
  ["scripts/build-us-map.mjs", ["web-app"], "Generates the US outline"],
  ["scripts/test-cams.mjs", ["cams"], "Cam list tests"],
  ["scripts/test-nws.mjs", ["verdicts"], "NWS check"],
  ["scripts/check-feeds.mjs", ["verdicts", "infra"], "Feed health probes"],
  ["scripts/check-cams.mjs", ["cams"], "Cam health check"],
  ["scripts/scout-cams.mjs", ["cams"], "Finds new cams"],
  ["scripts/scout-batch.mjs", ["cams"], "Finds new cams in bulk"],
  ["scripts/probe-cam-pages.mjs", ["cams"], "Looks for cam images on a page"],
  ["scripts/verify-cam-candidates.mjs", ["cams"], "Checks proposed cams"],
  ["scripts/lib/cam-net.mjs", ["cams"], "Shared cam network checks"],
  ["scripts/cam-candidates.json", ["cams"], "Proposed cams"],
  ["scripts/cam-candidates-east.json", ["cams"], "Proposed cams, East Coast"],
  ["scripts/cam-candidates-lakes.json", ["cams"], "Proposed cams, Great Lakes"],
  ["scripts/cam-candidates-west.json", ["cams"], "Proposed cams, West Coast"],
  ["scripts/debt-metrics.mjs", ["infra"], "Tech-debt numbers"],

  // Pages and assets
  ["index.html", ["web-app", "seo", "ads"], "Main page shell"],
  ["account.html", ["accounts"], "Account page shell"],
  ["admin.html", ["admin"], "Admin page shell"],
  ["public/", ["web-app"], "Icons, manifest and artwork", SECURITY],
  ["public/guides/", ["guides", "seo"], "Boating guides", SECURITY],
  ["public/spots/", ["spots"], "Launch photos"],
  ["public/legal.html", ["policies"], "Terms, privacy and disclaimers", SECURITY],
  ["public/about.html", ["policies", "seo"], "About page", SECURITY],
  ["public/advertise.html", ["sponsors"], "Advertise page", SECURITY],
  ["public/ads.txt", ["ads"], "Who may sell our ads"],
  ["public/adtest.html", ["ads"], "Ad test page"],

  // Build, deploy and automation
  ["wrangler.jsonc", ["infra", "alerts"], "Cloudflare config and cron schedules"],
  ["package.json", ["infra", "verdicts"], "Dependencies and commands"],
  ["package-lock.json", ["infra"], "Locked dependencies"],
  ["vite.config.js", ["infra"], "Build config"],
  [".gitignore", ["infra"], "Files git skips"],
  [".dev.vars.example", ["infra"], "Example local settings"],
  [".github/", ["infra"], "CI, uptime, feed and cam checks, PR template"],
  [".github/workflows/feed-health.yml", ["infra", "verdicts"], "Feed checks every 3 hours, and the false-GO alarm"],
  [".claude/", ["org"], "Agents and commands", GATE],

  // Docs
  ["CLAUDE.md", ["org"], "Operating manual", GATE],
  ["README.md", ["org"], "Read me"],
  ["MONETIZATION.md", ["billing", "ads", "sponsors"], "How revenue is wired"],
  ["docs/", ["org"], "Org chart and ontology"],
  ["docs/product/", ["org"], "Roadmap, tickets, specs"],
  ["docs/product/HOW-WE-WORK.md", ["org"], "How work moves and who signs off", GATE],
  ["docs/design/", ["design-system"], "Design reviews and specs"],
  ["docs/engineering/", ["infra"], "Tech-debt register"],
  ["docs/forecast/", ["verdicts"], "Forecast and safety audits"],
  ["docs/ops/", ["infra"], "Monitoring, reliability, incidents"],
  ["docs/ops/cams/", ["cams"], "Cam notes"],
  ["docs/security/", ["infra", "accounts"], "Security backlog"],
  ["docs/legal/", ["policies"], "Legal reviews"],
  ["docs/marketing/", ["guides", "seo"], "Positioning, campaigns, SEO"],
  ["docs/sales/", ["sponsors"], "Sponsor pipeline"],
  ["docs/merch/", ["merch"], "Merch plan"],
  ["docs/business/", ["analytics"], "Metrics and weekly reviews"],
  ["docs/support/", ["support"], "Support answers"],
].map(([path, areas, desc, signoff = []]) => ({ id: path, areas, desc, signoff }));

// [path, area, who can call it, file, what it does]. A trailing * covers
// everything below. `access`: public, user, admin, or signed = verified by a
// signature instead of a session.
const AUTH = "functions/auth.js", COND = "functions/marine/conditions.js";
export const ROUTES = [
  ["/marine/conditions", "verdicts", "public", COND, "Verdict and conditions for one launch, or every call with ?summary"],
  ["/marine/cams", "cams", "public", COND, "Working cams for a water or point"],
  ["/api/health", "infra", "public", "worker.js", "Site and cron health"],
  ["/robots.txt", "seo", "public", "worker.js", "Crawler rules"],
  ["/sitemap.xml", "seo", "public", "worker.js", "All public pages"],
  ["/spot/*", "seo", "public", "worker.js", "Launch pages with server-rendered text"],
  ["/privacy", "policies", "public", "worker.js", "Redirect to the privacy section"],
  ["/privacy.html", "policies", "public", "worker.js", "Redirect to the privacy section"],

  ["/auth/register", "accounts", "public", AUTH, "Create an account"],
  ["/auth/login", "accounts", "public", AUTH, "Sign in"],
  ["/auth/logout", "accounts", "public", AUTH, "Sign out"],
  ["/auth/me", "accounts", "public", AUTH, "Who is signed in"],
  ["/auth/forgot", "accounts", "public", AUTH, "Send a reset email"],
  ["/auth/reset", "accounts", "public", AUTH, "Set a new password"],
  ["/auth/verify", "accounts", "public", AUTH, "Confirm an email address"],
  ["/auth/resend-verification", "accounts", "public", AUTH, "Send the confirmation again"],
  ["/auth/google", "accounts", "public", AUTH, "Start Google sign-in"],
  ["/auth/google/callback", "accounts", "public", AUTH, "Finish Google sign-in"],
  ["/api/prefs", "accounts", "user", AUTH, "Boat limits and email settings"],
  ["/api/favorites", "accounts", "user", AUTH, "Saved launches"],
  ["/api/delete-account", "accounts", "user", AUTH, "Delete an account"],
  ["/api/email-optout", "alerts", "user", AUTH, "Turn off emails"],
  ["/unsubscribe", "alerts", "public", AUTH, "One-click unsubscribe"],

  ["/api/plans", "billing", "public", AUTH, "Live Pro prices"],
  ["/api/checkout", "billing", "user", AUTH, "Start a Stripe checkout"],
  ["/api/subscription", "billing", "user", AUTH, "See, cancel or resume Pro"],
  ["/api/portal", "billing", "user", AUTH, "Open the Stripe portal"],
  ["/api/billing-status", "billing", "admin", AUTH, "Check the Stripe setup"],
  ["/stripe/webhook", "billing", "signed", AUTH, "Stripe events that turn Pro on or off"],

  ["/api/geocode", "spots", "public", AUTH, "ZIP or town to coordinates"],
  ["/api/build-page", "spots", "user", AUTH, "Make a page for an unlisted launch"],
  ["/api/request-location", "support", "public", AUTH, "Ask for a launch"],
  ["/api/request-cam", "support", "public", AUTH, "Suggest or report a cam"],
  ["/api/site-config", "web-app", "public", AUTH, "Public site settings"],
  ["/api/asset/*", "sponsors", "public", AUTH, "Uploaded images"],
  ["/api/hit", "analytics", "public", AUTH, "Count a page view"],
  ["/api/sponsor-hit", "sponsors", "public", AUTH, "Count a sponsor view or click"],
  ["/api/adstat", "ads", "public", AUTH, "Report whether an ad filled"],
  ["/api/csp-report", "infra", "public", AUTH, "Browser security reports"],

  ["/api/admin/config", "admin", "admin", AUTH, "Read and save site settings"],
  ["/api/admin/users", "admin", "admin", AUTH, "List users"],
  ["/api/admin/user", "admin", "admin", AUTH, "See one user, or send a password reset"],
  ["/api/admin/notifications", "admin", "admin", AUTH, "Email log"],
  ["/api/admin/health", "infra", "admin", AUTH, "Cron and error detail"],
  ["/api/admin/csp-reports", "infra", "admin", AUTH, "Browser security reports"],
  ["/api/admin/location-requests", "support", "admin", AUTH, "Launch requests"],
  ["/api/admin/cam-requests", "support", "admin", AUTH, "Cam suggestions"],
  ["/api/admin/built-spots", "spots", "admin", AUTH, "Pages boaters built"],
  ["/api/admin/built-spot", "spots", "admin", AUTH, "Feature, disable or delete a built page"],
  ["/api/admin/sponsor-stats", "sponsors", "admin", AUTH, "Campaign results"],
  ["/api/admin/adstats", "ads", "admin", AUTH, "Ad fill rates"],
  ["/api/admin/stats", "analytics", "admin", AUTH, "Daily visits and users"],
  ["/api/admin/upload", "sponsors", "admin", AUTH, "Upload an image"],
  ["/api/admin/ontology", "org", "admin", "functions/tickets.js", "Everything a ticket can link to"],
  ["/api/admin/tickets", "org", "admin", "functions/tickets.js", "List and create tickets"],
  ["/api/admin/tickets/*", "org", "admin", "functions/tickets.js", "Edit, comment on or delete a ticket"],
].map(([id, area, access, file, desc]) => ({ id, area, access, file, desc }));

// Everything saved in the KV store, by key prefix. `personal` = it holds, or is
// keyed by, something about a person, so a change needs a privacy look.
export const STORES = [
  ["user", "accounts", true, "Account, boat limits, saved launches, Pro status"],
  ["sess", "accounts", true, "Signed-in sessions"],
  ["verify", "accounts", true, "Email confirmation links"],
  ["reset", "accounts", true, "Password reset links"],
  ["rl", "accounts", true, "Rate limits by IP address"],
  ["unsub", "alerts", true, "Unsubscribe links"],
  ["alerted", "alerts", true, "NO-GO alert already sent today"],
  ["goalerted", "alerts", true, "GO alert already sent today"],
  ["summary", "verdicts", false, "Every launch's call, rebuilt every 10 minutes"],
  ["lvl", "alerts", false, "Last verdict per launch"],
  ["stripecust", "billing", true, "Stripe customer to account"],
  ["stripeevt", "billing", false, "Stripe events already handled"],
  ["stripeevtfail", "billing", false, "Stripe events that failed"],
  ["stripelookupfail", "billing", false, "Stripe lookups that failed"],
  ["admin", "admin", true, "Admin list and email log"],
  ["site", "admin", true, "Site settings, and which admin saved them"],
  ["tickets", "org", true, "Ticket board, with admin emails on comments"],
  ["builtspot", "spots", true, "Pages boaters built"],
  ["builtcell", "spots", false, "Stops duplicate built pages"],
  ["geoctx2", "spots", false, "Marine zone for a searched point"],
  ["geo", "spots", false, "ZIP and place lookups"],
  ["locreq", "support", true, "Launch requests"],
  ["camreq", "support", true, "Cam suggestions"],
  ["asset", "sponsors", false, "Uploaded images"],
  ["sp", "sponsors", false, "Sponsor views and clicks by day"],
  ["ad", "ads", false, "Ad fill by day"],
  ["pv", "analytics", false, "Page views by day"],
  ["uv", "analytics", false, "Visitors by day"],
  ["csp", "infra", true, "Browser security reports, with page addresses"],
  ["ops", "infra", false, "Cron heartbeat, last Worker error and last summary error"],
  ["indexnow", "seo", false, "Last search-engine ping"],
].map(([id, area, personal, desc]) => ({ id, area, personal, desc }));

// The map entry for a path in the repo, or null: exact first, then the longest folder.
export function fileEntry(path) {
  return FILES.find((f) => f.id === path)
    || FILES.filter((f) => f.id.endsWith("/") && path.startsWith(f.id)).sort((a, b) => b.id.length - a.id.length)[0] || null;
}
