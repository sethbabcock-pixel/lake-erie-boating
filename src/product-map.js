// The "why" and "what" of the product, and how it changes over time. Part of
// the ontology (src/ontology.js):
//
//   outcome     a promise to boaters or to the business, measured by a metric
//   capability  something the product does that serves an outcome
//   surface     a screen or email where a capability appears
//   feature     a roadmap item: improves capabilities, delivered by tickets
//   stage       a step in the roadmap; features move through stages over time
//
// The swim-lane roadmap (/admin#roadmap) and the lane table in
// docs/product/ROADMAP.md are both drawn from FEATURES, so moving a feature here
// moves it everywhere. Why something is on the roadmap stays in ROADMAP.md.
//
// scripts/test-ontology.mjs fails when a ticket has no feature, a feature
// improves nothing, a capability has no owner area, screen or outcome, or
// ROADMAP.md puts a ticket in a different stage than this file does.

export const OUTCOMES = [
  { id: "never-misled", label: "Never told GO when we don't know", for: "Boaters", desc: "Missing, stale or misread data must never produce a GO.", metrics: ["fail-safe-gaps", "false-go"] },
  { id: "can-check-the-call", label: "Can see the call and check it", for: "Boaters", desc: "The verdict reads at a glance, with what it's based on, how old it is and a look at the water.", metrics: ["ux-top-10", "low-contrast-verdicts"] },
  { id: "right-place-and-time", label: "Finds a good place and time to go", for: "Boaters", desc: "Any launch, the best hours, and a calmer option when this one is rough.", metrics: ["funnel"] },
  { id: "fits-my-boat-and-trip", label: "Gets an answer for their boat and trip", for: "Boaters", desc: "Personal limits can add caution. They never relax a verdict.", metrics: ["funnel"] },
  { id: "warned-in-time", label: "Hears about a NO-GO before leaving home", for: "Boaters", desc: "Alerts should arrive on time, and we should know when they can't.", metrics: ["alert-cron-healthy"] },
  { id: "we-learn", label: "We know if the calls are right", for: "The business", desc: "Boaters tell us, and we can measure it.", metrics: ["call-accuracy", "funnel"] },
  { id: "found-when-planning", label: "Boaters find us when planning a trip", for: "The business", desc: "Search, guides and word of mouth.", metrics: ["funnel"] },
  { id: "pays-its-way", label: "The site pays its way", for: "The business", desc: "Pro, sponsors, ads and gear, without touching a verdict.", metrics: ["founding-sponsors", "funnel"] },
  { id: "runs-itself", label: "It keeps working without the owner watching", for: "The business", desc: "Problems are caught by us, not by boaters, and code stays cheap to change.", metrics: ["site-up", "large-files", "unused-css", "dev-advisories"] },
];

// `now` null = nobody has measured it yet. Sources: ROADMAP.md "Tracked weekly",
// docs/ops/reliability-plan.md, scripts/debt-metrics.mjs. The fail-safe number is
// counted from src/feeds.js in src/ontology.js, so it stays true.
export const METRICS = [
  { id: "fail-safe-gaps", label: "Feeds with a fail-safe gap", now: null, target: "0", by: "Mar 15", source: "src/feeds.js" },
  { id: "false-go", label: "GO shown on stale or missing data", now: null, target: "never", by: "always", source: "Feed health job, for the cases it can see" },
  { id: "alert-cron-healthy", label: "Hourly alert job healthy", now: null, target: "99% of checks", by: "rolling 30 days", source: "Uptime job" },
  { id: "site-up", label: "Home page and conditions answer", now: null, target: "99.5% of checks", by: "rolling 30 days", source: "Uptime job" },
  { id: "ux-top-10", label: "November UX top 10 fixed", now: "1", target: "10", by: "Mar 15", source: "docs/design/ux-debt-2026-12.md" },
  { id: "low-contrast-verdicts", label: "Verdict labels too faint to read", now: "several", target: "0", by: "Mar 15", source: "docs/design/ux-debt-2026-12.md" },
  { id: "call-accuracy", label: "Boaters who say the call was right", now: null, target: "set after a baseline", by: "season 2027", source: "was-this-call-right" },
  { id: "funnel", label: "Visits, sign-ups and Pro starts", now: null, target: "baseline first", by: "Jan 10", source: "GA4 and Stripe exports" },
  { id: "founding-sponsors", label: "Founding sponsors signed", now: null, target: "3", by: "Apr 1", source: "docs/sales/pipeline.md" },
  { id: "large-files", label: "Code files over 800 lines", now: "4", target: "2", by: "Mar 15", source: "scripts/debt-metrics.mjs" },
  { id: "unused-css", label: "Unused CSS classes", now: "36", target: "0", by: "Mar 15", source: "scripts/debt-metrics.mjs" },
  { id: "dev-advisories", label: "Dev dependency advisories", now: "8", target: "0", by: "Mar 15", source: "scripts/debt-metrics.mjs" },
];

// `file` renders or sends it.
export const SURFACES = [
  { id: "home", label: "Home and region pages", path: "/", file: "src/Landing.jsx" },
  { id: "spot-page", label: "Launch page", path: "/spot/{launch}", file: "src/App.jsx" },
  { id: "account-page", label: "Account page", path: "/account", file: "src/AccountPage.jsx" },
  { id: "sign-in", label: "Sign-in window", file: "src/auth.jsx" },
  { id: "guides", label: "Guides", path: "/guides/", file: "public/guides/index.html" },
  { id: "emails", label: "Alert and digest emails", file: "functions/digest.js" },
  { id: "advertise", label: "Advertise page", path: "/advertise", file: "public/advertise.html" },
  { id: "about-and-legal", label: "About and legal pages", path: "/legal", file: "public/legal.html" },
  { id: "admin", label: "Admin console", path: "/admin", file: "src/AdminPage.jsx" },
];

// `lane` is the roadmap track it sits in. `status`: live, or planned = not
// built, and some feature on the roadmap creates it. `caveat` = live, but the
// roadmap says something about it isn't proven or finished.
const cap = (id, lane, label, desc, outcomes, areas, surfaces, feeds = [], status = "live", caveat = null) => ({ id, lane, label, desc, outcomes, areas, surfaces, feeds, status, caveat });
export const CAPABILITIES = [
  cap("the-call", "safety", "GO, CAUTION or NO-GO", "One verdict per launch from wind, waves, storms and official warnings.",
    ["never-misled", "can-check-the-call"], ["verdicts"], ["spot-page", "home", "emails"],
    ["nws-points", "nws-daily", "nws-hourly", "nws-grid", "nws-marine-text", "nws-marine-zone", "nws-alerts", "ndbc-buoys"]),
  cap("nogo-alerts", "safety", "NO-GO alerts", "Free email when the forecast for a saved launch turns NO-GO. Buoy readings aren't checked yet.",
    ["warned-in-time", "never-misled"], ["alerts"], ["emails", "account-page"], ["nws-points", "nws-grid", "nws-marine-text", "nws-alerts", "brevo-email"], "live", "Not yet proven to send"),
  cap("cold-water-warning", "safety", "Cold-water warning", "Water temperature and the cold-shock line.",
    ["never-misled", "can-check-the-call"], ["verdicts"], ["spot-page"], ["ndbc-water-temp", "nws-marine-text"]),

  cap("why-this-call", "product", "Why this call", "Reasons, readings, sources and how old they are.",
    ["can-check-the-call", "never-misled"], ["verdicts", "web-app"], ["spot-page"], ["ndbc-buoys", "nws-marine-text", "nws-marine-zone", "nws-daily", "nws-alerts"]),
  cap("hours-and-week", "product", "Hour by hour and the week", "The best hours today and the 7-day outlook.",
    ["right-place-and-time", "can-check-the-call"], ["verdicts", "web-app"], ["spot-page"], ["nws-hourly", "nws-grid", "nws-marine-text", "nws-alerts"]),
  cap("water-cams", "product", "Live water cams", "Cameras that show the water near the launch.",
    ["can-check-the-call"], ["cams"], ["spot-page"], ["windy-cams", "youtube-cams", "embedded-cams", "snapshot-cams"]),
  cap("weather-map", "product", "Weather map", "Interactive wind, wave and radar map.",
    ["can-check-the-call"], ["web-app"], ["spot-page"], ["windy-map"]),
  cap("find-a-launch", "product", "Find a launch", "Search, regions, nearby and saved launches with today's calls.",
    ["right-place-and-time"], ["spots", "web-app"], ["home", "spot-page"], ["geocoding", "nws-grid", "nws-marine-text", "nws-alerts"]),
  cap("any-water", "product", "A page for any launch", "Boaters build a page for a launch we don't list.",
    ["right-place-and-time"], ["spots", "web-app"], ["home", "spot-page"], ["nws-zone-lookup", "nws-points", "geocoding"]),
  cap("calmer-nearby", "product", "Calmer launches nearby", "Somewhere better to go when this launch is rough.",
    ["right-place-and-time"], ["web-app", "spots"], ["spot-page"], ["nws-grid", "nws-marine-text", "nws-alerts"]),
  cap("my-boat", "product", "My boat's limits", "Boat type and comfort limits, checked against conditions.",
    ["fits-my-boat-and-trip"], ["accounts", "verdicts"], ["account-page", "spot-page"], ["ndbc-buoys", "nws-grid"]),
  cap("account", "product", "Account and saved launches", "Sign up, save launches, manage emails, delete everything.",
    ["fits-my-boat-and-trip", "warned-in-time"], ["accounts"], ["sign-in", "account-page"], ["google-oauth", "brevo-email"]),
  cap("offline-call", "product", "Last call when offline", "The last verdict without a signal, clearly marked as old.",
    ["can-check-the-call"], ["web-app", "verdicts"], ["spot-page"], [], "planned"),

  cap("tell-us", "data", "Tell us we're wrong", "Report a wrong call, ask for a launch, suggest a cam.",
    ["we-learn"], ["support", "analytics"], ["spot-page", "home", "admin"], ["ga4-events"]),
  cap("measure-use", "data", "Measure what boaters do", "Visits, sign-ups and Pro starts, with consent.",
    ["we-learn"], ["analytics"], ["home", "spot-page", "admin"], ["ga4-events"]),
  cap("proven-accuracy", "data", "Published accuracy", "How often the call matched the water.",
    ["we-learn", "never-misled"], ["analytics", "verdicts"], ["about-and-legal"], [], "planned"),

  cap("pro", "revenue", "Pro", "No ads, GO alerts and the weekend outlook. Safety stays free.",
    ["pays-its-way"], ["billing", "alerts"], ["account-page", "emails"], ["stripe-api", "brevo-email", "nws-points", "nws-hourly", "nws-grid", "nws-marine-text", "nws-alerts", "ndbc-buoys"], "live", "Checkout not yet proven"),
  cap("sponsor-takeovers", "revenue", "Sponsor takeovers", "Labeled local sponsors by region or launch.",
    ["pays-its-way"], ["sponsors"], ["home", "spot-page", "advertise", "admin"], []),
  cap("ads-and-gear", "revenue", "Ads and gear links", "AdSense and Amazon, labeled and away from the verdict.",
    ["pays-its-way"], ["ads"], ["home", "spot-page", "guides"], ["adsense-ads", "amazon-links"]),
  cap("merch-shop", "revenue", "Merch", "Branded gear, only if the numbers work.",
    ["pays-its-way"], ["merch"], ["home"], [], "planned"),

  cap("boating-guides", "growth", "Boating guides", "Plain-language safety and local guides.",
    ["found-when-planning"], ["guides"], ["guides"], ["search-indexing"]),
  cap("search-pages", "growth", "Pages search engines can read", "Every launch and region has its own page with today's call.",
    ["found-when-planning"], ["seo", "spots"], ["home", "spot-page"], ["search-indexing", "nws-grid", "nws-marine-text", "nws-alerts"]),
  cap("share-the-call", "growth", "Share the call", "Send a launch's verdict to the crew.",
    ["found-when-planning"], ["web-app"], ["spot-page"], ["ga4-events"]),
  cap("marina-widget", "growth", "Call on a marina's site", "A labeled widget, only if a marina asks.",
    ["found-when-planning", "pays-its-way"], ["sponsors", "web-app"], ["advertise"], [], "planned"),

  cap("one-codebase", "debt", "Code that's safe to change", "Tests run on every change. One set of thresholds and one look are still to come.",
    ["runs-itself"], ["infra", "design-system"], ["admin"], [], "live", "Thresholds and styles still copied"),
  cap("clear-terms", "debt", "Clear terms and disclaimers", "What we promise, what we don't, and how data is used.",
    ["never-misled", "pays-its-way"], ["policies"], ["about-and-legal"], []),

  cap("site-watch", "ops", "We notice when it breaks", "Checks on the site, the alert job, the feeds and the cams.",
    ["runs-itself", "warned-in-time"], ["infra"], ["admin"], [], "live", "Cam checks stopped in September"),
  cap("admin-console", "ops", "Run it from admin", "Ads, sponsors, cams, users, inbox, tickets and the roadmap.",
    ["runs-itself"], ["admin"], ["admin"], []),
  cap("agent-team", "ops", "A team of agents", "Agents build, review and report, and the owner decides.",
    ["runs-itself"], ["org"], ["admin"], [], "live", "Schedule not switched on yet"),
];

// Roadmap stages, in time order. `says` is what a boater could say by then.
// `section` is the matching heading in docs/product/ROADMAP.md.
export const STAGES = [
  { id: "live", label: "Live today", when: "December 2026", theme: "The starting point", says: "I can see a call for my launch." },
  { id: "now", label: "Now", when: "Dec 27 to Jan 10", section: "Now", theme: "Make the call safe", says: "If they don't know, they say so." },
  { id: "next", label: "Next", when: "Jan 11 to Mar 15", section: "Next", theme: "Make the call checkable", says: "I can check it myself in seconds." },
  { id: "later", label: "Later", when: "Season 2027", section: "Later", theme: "Make the call mine", says: "It fits my boat and my trip. Once the numbers are sound, they publish how often they're right." },
];
export const MILESTONES = [
  { id: "merch-decision", label: "Merch go or no-go", when: "Feb 15", stage: "next" },
  { id: "season-ready", label: "Ready for the season", when: "Mar 15", stage: "next" },
  { id: "season-starts", label: "Season starts", when: "about Apr 1", stage: "later" },
];

// A feature is what the roadmap shows; its tickets are the work. `after` = must
// come first. `gate` = what it waits for besides other features. A new ticket
// joins a feature by its key here, or by linking to `feature:<id>` in admin.
// When every ticket is done, move the feature to stage "live" (steps in
// docs/product/HOW-WE-WORK.md, "Moving something on the roadmap").
const feat = (id, lane, stage, priority, owner, label, change, improves, tickets, more = {}) => ({ id, lane, stage, priority, owner, label, change, improves, tickets, after: [], ...more });
export const FEATURES = [
  // ── Safety & forecast ──
  feat("no-false-go", "safety", "now", "P0", "marine-data-scientist", "No GO without the data behind it", "A broken or misread feed can't produce a GO.",
    ["the-call", "nogo-alerts"], ["read-wave-heights-written-as-ft", "verdict-no-go-without-rated-hour", "verdict-no-go-without-marine-text", "match-marine-text-periods-by-issue-time", "missing-forecast-layers-are-unknown"]),
  feat("alerts-proven", "safety", "now", "P0", "devops-sre", "NO-GO alerts proven to send", "We know alerts go out, and we hear about it when they can't.",
    ["nogo-alerts", "site-watch"], ["prove-no-go-alert-emails-send-from-the-hourly-cron", "heartbeat-flag-cron-runs-with-no-forecast-data"]),
  feat("every-feed-fails-safe", "safety", "next", "P1", "marine-data-scientist", "Every feed fails safe", "Losing any data source adds caution or says what's missing.",
    ["the-call", "why-this-call", "cold-water-warning", "any-water", "my-boat"], ["keep-daily-wind-range-when-daily-forecast-fails", "wave-floor-from-every-watched-zone", "use-latest-buoy-wave-value", "sheltered-spots-without-wave-data", "dont-cache-failed-point-lookups", "decide-policy-for-unknown-forecast-age", "weekend-email-explains-stale-forecast-caution", "say-when-water-temperature-is-missing"], { after: ["no-false-go"] }),
  feat("ready-for-spring", "safety", "next", "P1", "marine-data-scientist", "Ready for spring water", "Cold water, offshore wind and missing buoys are handled before the season.",
    ["the-call", "cold-water-warning", "why-this-call", "search-pages"], ["spring-buoy-gap-state", "spring-data-readiness-audit-for-all-spots", "correct-wind-exposure-for-huron-and-ontario-launches", "surface-cold-water-and-offshore-wind-risk-in-spring", "launch-facts-show-pulled-winter-buoys-as-live", "name-the-operator-of-non-noaa-great-lakes-buoys"]),

  // ── Product & site ──
  feat("readable-in-sunlight", "product", "now", "P1", "frontend-engineer", "Readable in sunlight", "Every verdict can be read on a phone at the ramp.",
    ["the-call"], ["readable-verdicts"]),
  feat("checkable-call", "product", "next", "P1", "ux-designer", "The checkable call", "Reading, forecast, age and camera sit together under the verdict.",
    ["why-this-call", "water-cams"], ["checkable-call"]),
  feat("honest-states", "product", "next", "P1", "frontend-engineer", "Old or missing data is obvious", "A failed refresh or stale forecast shows where people are looking.",
    ["why-this-call", "hours-and-week"], ["trust-states-stale-offline-failed", "mark-stale-capped-hours-and-days-on-the-spot-page"]),
  feat("better-options", "product", "next", "P1", "frontend-engineer", "Honest times, calmer places", "Local times, daylight hours, and only alternatives that are calmer.",
    ["hours-and-week", "calmer-nearby"], ["honest-times-and-alternatives", "show-calmer-nearby-launches-under-caution-and-no-go"]),
  feat("more-coast", "product", "now", "P1", "marine-data-scientist", "More launches on coasts we cover", "Boaters find a call close to where they actually launch.",
    ["find-a-launch", "search-pages"], ["add-22-florida-and-gulf-launches", "add-the-big-bend-and-port-st-joe", "region-maps-on-the-homepage", "cams-and-photos-for-the-new-gulf-launches", "fill-the-next-coast", "build-the-launch-summary-on-the-cron", "share-forecasts-on-the-digest-run", "turn-on-the-launch-summary-refresh", "no-go-call-without-the-marine-text", "use-the-latest-marine-text", "built-pages-use-the-right-text-office", "watch-the-launch-summary-refresh", "list-featured-pages-from-one-record", "separate-storage-for-previews", "say-when-city-list-calls-are-old", "link-regions-from-the-server-rendered-homepage"]),
  feat("trip-alerts", "product", "later", "P2", "product-manager", "Alerts that fit the trip", "Boaters choose days, times and window length.",
    ["nogo-alerts", "pro"], ["alerts-that-fit-the-trip"], { after: ["alerts-proven"] }),
  feat("my-boat-for-everyone", "product", "later", "P2", "product-manager", "My boat, no account needed", "Limits for my boat can add caution, never relax a verdict.",
    ["my-boat"], ["my-boat-without-an-account"], { after: ["boater-sessions"] }),
  feat("offline-verdict", "product", "later", "P2", "frontend-engineer", "Last call offline", "The last verdict shows without a signal, clearly marked as old.",
    ["offline-call"], [], { after: ["honest-states"] }),

  // ── Learning ──
  feat("traffic-baseline", "data", "now", "P1", "revenue-analyst", "Know our traffic and funnel", "First real numbers on visits, sign-ups and Pro.",
    ["measure-use"], ["baseline-the-ga4-funnel-and-revenue-kpis"], { gate: "Owner exports GA4, AdSense and Stripe" }),
  feat("was-it-right", "data", "next", "P1", "product-manager", "Was this call right?", "One tap to answer, and wrong-call reports we can look into.",
    ["tell-us"], ["store-in-app-wrong-call-reports-with-the-verdict-snapshot", "was-this-call-right"]),
  feat("boater-sessions", "data", "next", "P2", "product-manager", "Five sessions with real boaters", "Kayaker, angler, charter captain and new boater try the checkable call.",
    ["tell-us", "why-this-call", "my-boat"], ["run-five-boater-sessions"], { after: ["checkable-call"] }),
  feat("accuracy-report", "data", "later", "P2", "marine-data-scientist", "Publish how often we're right", "A monthly report, answers against observations, once it's sound.",
    ["proven-accuracy"], [], { after: ["was-it-right"] }),

  // ── Revenue ──
  feat("paid-path-works", "revenue", "now", "P0", "backend-engineer", "Paying for Pro works end to end", "A real checkout turns on Pro, proven in production.",
    ["pro", "account"], ["prove-the-stripe-checkout-to-pro-path-in-production", "stripe-webhook-follow-ups-from-pr-100", "close-out-stale-prs-53-69-71-77"], { prs: [117], gate: "Owner runs one real checkout" }),
  feat("sponsor-kit", "revenue", "now", "P1", "sales-sponsorships", "Sponsor kit and outreach", "Rate card, one-pager and 20 prospects while marinas set budgets.",
    ["sponsor-takeovers"], ["build-sponsor-kit-and-20-paying-sponsor-prospects"], { prs: [116], gate: "Owner approves pricing and sends" }),
  feat("adsense-approval", "revenue", "now", "P1", "seo-content-strategist", "AdSense approval", "Pages indexed, then a re-review.",
    ["ads-and-gear", "search-pages"], ["confirm-indexing-and-request-adsense-re-review"], { gate: "Owner requests the review" }),
  feat("founding-sponsors", "revenue", "next", "P1", "sales-sponsorships", "Three founding sponsors", "Signed before April 1.",
    ["sponsor-takeovers"], ["sign-three-founding-sponsors"], { after: ["sponsor-kit"] }),
  feat("merch-call", "revenue", "next", "P3", "merch-manager", "Merch: go or no-go", "Decide on Feb 15. No spend before.",
    ["merch-shop"], ["decide-merch-go-no-go-on-feb-15"]),
  feat("pro-experiments", "revenue", "later", "P2", "revenue-analyst", "Pro price and plan tests", "Try conversion ideas once there's a baseline.",
    ["pro"], [], { after: ["paid-path-works", "traffic-baseline"] }),

  // ── Growth ──
  feat("see-the-call-launch", "growth", "next", "P2", "product-marketing-manager", "\"See the call, then check it\"", "New positioning, then community posts.",
    ["share-the-call", "boating-guides"], ["write-positioning-see-the-call", "merge-and-schedule-the-community-posts-campaign"], { after: ["alerts-proven", "checkable-call"] }),
  feat("widget-for-marinas", "growth", "later", "P3", "sales-sponsorships", "The call on marina sites", "Built only if a marina asks for it.",
    ["marina-widget"], [], { after: ["sponsor-kit"], gate: "A marina asks" }),

  // ── Tech debt ──
  feat("one-verdict-engine", "debt", "next", "P1", "backend-engineer", "One verdict engine", "Page, tiles and emails use the same thresholds and tests.",
    ["one-codebase", "the-call", "nogo-alerts"], ["one-source-for-verdict-thresholds", "one-verdict-test-suite-across-headline-hourly-tiles-and-emai", "split-conditions-js-into-data-fetchers-and-verdict-engine"], { after: ["no-false-go"] }),
  feat("safe-account-data", "debt", "next", "P1", "backend-engineer", "Account data is safe", "Saves stop undoing each other, and deleting an account removes the email everywhere.",
    ["account", "pro", "one-codebase"], ["billing-and-prefs-write-race", "delete-account-removes-email-from-built-pages-and-requests", "paginate-kv-lists", "split-auth-js-into-auth-billing-admin-and-email"]),
  feat("current-toolchain", "debt", "next", "P1", "devops-sre", "Current, repeatable builds", "Node 22, locked installs, linting and a role email address.",
    ["one-codebase"], ["current-node-and-reproducible-deploys", "move-contact-email-out-of-source", "lint-and-coverage-gate"]),
  feat("one-look", "debt", "next", "P2", "frontend-engineer", "One look everywhere", "Guides, static pages and the app share one design, with bigger tap targets.",
    ["one-codebase", "boating-guides"], ["one-shell-for-static-pages", "one-token-source-and-dead-css", "wet-hands-targets"]),
  feat("terms-review", "debt", "next", "P2", "legal-compliance", "Legal review closed out", "Consent, ad labels and Amazon wording settled.",
    ["clear-terms", "ads-and-gear"], ["resolve-remaining-legal-review-items"]),
  feat("major-upgrades", "debt", "later", "P3", "frontend-engineer", "React and Vite upgrades", "Major versions, plus a cleanup of old branches.",
    ["one-codebase"], ["react-and-vite-major-versions", "delete-merged-branches"], { after: ["current-toolchain"] }),

  // ── Ops & security ──
  feat("org-on-schedule", "ops", "now", "P1", "owner", "The team runs on schedule", "Daily, weekly and monthly jobs run, and work is mapped and visible.",
    ["agent-team", "admin-console", "boating-guides"], ["switch-on-the-org-loops", "restore-the-weekly-guide-writer-and-confirm-cam-health-runs", "ship-the-admin-tickets-system-and-seed-the-backlog", "swim-lane-roadmap-and-full-product-ontology"], { gate: "Owner switches the jobs on" }),
  feat("dead-cams-replaced", "ops", "now", "P1", "webcam-curator", "Dead cams replaced", "The cams reported in August are fixed or gone.",
    ["water-cams"], ["replace-dead-cams-issue-39"]),
  feat("watch-the-watchers", "ops", "next", "P2", "devops-sre", "Someone watches the watchers", "We hear about errors and stopped checks within hours.",
    ["site-watch"], ["add-uptime-worker-error-and-cron-heartbeat-alerts", "worker-watches-scheduled-jobs", "external-uptime-monitor", "enable-workers-logs-observability", "email-alert-on-worker-5xx-spikes"]),
  feat("agents-see-the-board", "ops", "next", "P1", "backend-engineer", "Agents can read the board", "Builds start from live ticket status and your comments.",
    ["agent-team", "admin-console"], ["agents-can-read-the-ticket-board"]),
  feat("strict-embeds", "ops", "later", "P3", "backend-engineer", "Lock down embedded content", "Browsers block frames we didn't approve.",
    ["water-cams", "ads-and-gear", "site-watch"], []),
];

// The feature a ticket belongs to: a direct `feature:` link wins, then its key.
export function featureOf(ticket) {
  // A link to a feature that was renamed or removed is ignored: live tickets keep old links.
  return FEATURES.find((f) => (ticket.links || []).includes(`feature:${f.id}`)) || FEATURES.find((f) => !!ticket.key && f.tickets.includes(ticket.key)) || null;
}
