# Ontology: feeds, areas, teams and jobs

Generated from `src/ontology.js` and `src/feeds.js` by `node scripts/ontology.mjs --write`. Edit those, not this file: `npm test` fails if they disagree.

Every ticket links to these entities, and `/admin#tickets` → Ontology shows the open work on each one.

```mermaid
flowchart LR
  source[Data source] --> feed[Data feed]
  feed -->|drives| area[Product area]
  agent[Agent] -->|owns / reviews| feed
  agent -->|owns / reviews| area
  loop[Recurring job] -->|watches| feed
  loop -->|watches| area
  agent -->|runs| loop
  ticket[Ticket] -->|links to| feed
  ticket -->|links to| area
```

## Fail-safe gaps

**9 of 23 feeds** can leave a boater with a more permissive answer, or without a warning, when they fail. Evidence: `docs/forecast/fail-safe-audit-2026-12.md`.

| Feed | When it fails | Ticket that fixes it |
|---|---|---|
| NWS point lookup | Daily, hourly and grid forecasts vanish together. Normally shows NO DATA, but one calm buoy can still give GO. | `verdict-no-go-without-rated-hour` |
| NWS day/night forecast | Wind falls back to the current hour of the hourly forecast, which can be lower than the top of the daily range. | `keep-daily-wind-range-when-daily-forecast-fails` |
| NWS hourly forecast | The hour strip disappears without a reason, and gusts and storms drop out of the headline, so it can say GO while the directory says NO-GO. | `verdict-no-go-without-rated-hour` |
| NWS forecast grid | Tiles show No data and the week disappears, but the headline can still say GO without mentioning that gusts are missing. | `verdict-no-go-without-rated-hour` |
| NWS marine text forecast | The wave floor disappears without a reason, so a NO-GO can become GO on the page, tiles, week and emails. Its age is never checked. Wave heights written as "ft" aren't read at all (`read-wave-heights-written-as-ft`). | `verdict-no-go-without-marine-text` |
| NWS structured zone forecast | Falls back to the marine text forecast. A 404 is normal, so the text forecast is what we probe. But a reply with no readable waves replaces the text, and its age isn't checked. | `verdict-no-go-without-marine-text` |
| NWS marine zone lookup | A searched point reads "not boatable water", and that wrong answer is kept for 7 days. Built-in launches are unaffected. | `dont-cache-failed-point-lookups` |
| NDBC buoy wind and waves | Next station, then the forecast, with "No live buoy here". If the newest row lacks a wave value, a recent rough reading is ignored. | `use-latest-buoy-wave-value` |
| NDBC water temperature | Falls back to a temperature in the NWS text. Without that too, the cold-water warning disappears silently. | `say-when-water-temperature-is-missing` |

## Conditions and cam feeds

| Feed | Provides | Role | Trusted for | Owner | Reviewed by | Watched by |
|---|---|---|---|---|---|---|
| **NWS point lookup**<br>`nws-points` | Links to every other forecast for a launch, plus time zone and office | Verdict input | not checked | marine-data-scientist | backend-engineer | Feed health: `nws-points` |
| **NWS day/night forecast**<br>`nws-daily` | Sustained wind and direction when no buoy reports; local weather card | Verdict input | 18 h | marine-data-scientist | backend-engineer | Feed health: `nws-daily` |
| **NWS hourly forecast**<br>`nws-hourly` | Hour-by-hour wind, rain and storms; carries gusts and storms into the headline | Verdict input | 18 h | marine-data-scientist | backend-engineer | Feed health: `nws-hourly` |
| **NWS forecast grid**<br>`nws-grid` | Waves, period, gusts, 7-day outlook, directory tiles, GO windows in emails | Verdict input | 18 h | marine-data-scientist | backend-engineer | Feed health: `nws-grid` |
| **NWS marine text forecast**<br>`nws-marine-text` | Official open-water waves, which raise the calmer near-ramp grid waves and fill in where the grid has none | Verdict input | not checked | marine-data-scientist | backend-engineer | Feed health: `nws-marine-text` |
| **NWS structured zone forecast**<br>`nws-marine-zone` | First choice for marine periods, though NWS rarely fills it | Verdict input | not checked | marine-data-scientist | backend-engineer | Feed health: `nws-marine-text` |
| **NWS active alerts**<br>`nws-alerts` | Small craft advisories, gale and storm warnings, bar and land warnings | Can only add caution | not checked | marine-data-scientist | backend-engineer | Feed health: `nws-alerts` |
| **NWS marine zone lookup**<br>`nws-zone-lookup` | Zone and water type for searched and user-built locations | Verdict input | not checked | marine-data-scientist | backend-engineer | Feed health: `nws-zone-lookup` |
| **NDBC buoy wind and waves**<br>`ndbc-buoys` | Measured wind, gusts, wave height and period (many lake buoys are out November to April) | Verdict input | 120 min | marine-data-scientist | backend-engineer | Feed health: `ndbc` |
| **NDBC water temperature**<br>`ndbc-water-temp` | Water temperature and the cold-shock warning line (many lake buoys are out November to April) | Display only | 3 h | marine-data-scientist | ux-designer | Feed health: `ndbc` |
| **Windy webcams**<br>`windy-cams` | Nearby water cams where we have no curated one | Display only | n/a | webcam-curator | frontend-engineer | Feed health: `windy` |
| **Windy weather map**<br>`windy-map` | Interactive wind, wave and radar map | Display only | n/a | frontend-engineer | ux-designer | monthly UX walkthrough |
| **YouTube live cams**<br>`youtube-cams` | Most curated cams | Display only | n/a | webcam-curator | frontend-engineer | weekly Cam health run |
| **Other video cams**<br>`embedded-cams` | Curated cams not on YouTube | Display only | n/a | webcam-curator | frontend-engineer | weekly Cam health run |
| **Still-image cams**<br>`snapshot-cams` | Still photos of the water | Display only | n/a | webcam-curator | frontend-engineer | weekly Cam health run |

## Business feeds

| Feed | Provides | If it fails | Owner | Reviewed by | Watched by |
|---|---|---|---|---|---|
| **Stripe API and webhooks**<br>`stripe-api` | Checkout, Pro status, live prices | Prices hide and Pro reads "coming soon". A webhook with a wrong secret fails silently on our side. | backend-engineer | security-engineer, revenue-analyst | Stripe's own failure emails, weekly review |
| **Brevo email**<br>`brevo-email` | NO-GO alerts, digests, sign-up and reset emails | Boaters miss NO-GO alerts. The health check only notices when every email in a run fails. | backend-engineer | security-engineer, devops-sre | /api/health, through the Uptime job |
| **ZIP and place lookup**<br>`geocoding` | Coordinates for a searched town or ZIP | "Couldn't look up that place right now". Built-in launches still work. | backend-engineer | security-engineer | monthly UX walkthrough |
| **Google sign-in**<br>`google-oauth` | One-tap accounts | Google sign-in fails; email and password still work. | backend-engineer | security-engineer | monthly UX walkthrough |
| **GA4 events**<br>`ga4-events` | Funnel events: spot_view, signup_gate_view, subscribe_click, share_verdict, wrong_call_click | We stop learning. Boaters see nothing. | revenue-analyst | legal-compliance | weekly review |
| **AdSense ads**<br>`adsense-ads` | Ad revenue | Ad slots collapse. | revenue-analyst | legal-compliance, ux-designer | fill rate in /admin#ads |
| **Amazon gear links**<br>`amazon-links` | Affiliate revenue | Links go to a dead or untagged page. | revenue-analyst | legal-compliance | weekly review |
| **Search indexing**<br>`search-indexing` | Organic traffic | New pages are found more slowly. | seo-content-strategist | backend-engineer | weekly review |

Planned, not connected: NOAA CO-OPS.

## Product areas

| Area | Covers | Owner | Must review changes | Feeds behind it |
|---|---|---|---|---|
| **Verdicts**<br>`verdicts` | GO / CAUTION / NO-GO logic (functions/marine/). | marine-data-scientist | backend-engineer, qa-engineer | NWS point lookup, NWS day/night forecast, NWS hourly forecast, NWS forecast grid, NWS marine text forecast, NWS structured zone forecast, NWS active alerts, NWS marine zone lookup, NDBC buoy wind and waves, NDBC water temperature |
| **Alerts & digest**<br>`alerts` | Hourly cron, NO-GO / GO alerts, weekend email (functions/digest.js). | backend-engineer | marine-data-scientist, devops-sre | NWS point lookup, NWS hourly forecast, NWS forecast grid, NWS marine text forecast, NWS active alerts, NDBC buoy wind and waves, Brevo email |
| **Accounts & auth**<br>`accounts` | Sign-up, sessions, verification (functions/auth.js). | backend-engineer | security-engineer | Brevo email, ZIP and place lookup, Google sign-in |
| **Billing**<br>`billing` | Stripe checkout, webhooks, Pro status. | backend-engineer | security-engineer, revenue-analyst | Stripe API and webhooks |
| **Ads**<br>`ads` | AdSense / GAM placements and consent. | revenue-analyst | legal-compliance, ux-designer | AdSense ads, Amazon gear links |
| **Sponsors**<br>`sponsors` | Takeovers and sponsor reporting. | sales-sponsorships | legal-compliance, ux-designer | none |
| **Guides**<br>`guides` | Editorial guides in public/guides/. | seo-content-strategist | marine-data-scientist, legal-compliance | none |
| **SEO**<br>`seo` | Server-rendered meta, sitemap, indexing (functions/seo.js). | seo-content-strategist | backend-engineer | NWS point lookup, NWS forecast grid, NWS marine text forecast, NWS active alerts, Search indexing |
| **Live cams**<br>`cams` | Water-view cams per spot (src/cams.js). | webcam-curator | frontend-engineer | Windy webcams, YouTube live cams, Other video cams, Still-image cams |
| **Admin console**<br>`admin` | /admin and /api/admin/*. | backend-engineer | security-engineer | none |
| **Analytics**<br>`analytics` | GA4 events, funnels, KPIs. | revenue-analyst | legal-compliance | GA4 events |
| **Infrastructure**<br>`infra` | Worker, KV, wrangler, CI, monitoring. | devops-sre | security-engineer | none |
| **Design system**<br>`design-system` | Tokens, components, accessibility. | ux-designer | frontend-engineer | Windy weather map |

QA, DevOps and code review sign off on every PR in addition to these.

## How the agents are assigned to each other

| Agent | Team | Owns | Reviews | Backup | Escalates to |
|---|---|---|---|---|---|
| **product-manager** | Product | build-next, weekly-review, discovery | none | product-marketing-manager | owner |
| **ux-designer** | Design | design-system | ads, sponsors | frontend-engineer | product-manager |
| **frontend-engineer** | Engineering | none + 1 feed | cams, design-system | backend-engineer | product-manager |
| **backend-engineer** | Engineering | alerts, accounts, billing, admin, alert-cron + 4 feeds | verdicts, seo | devops-sre | product-manager |
| **devops-sre** | Engineering | infra, uptime, feed-health, ops-watch | alerts | backend-engineer | owner |
| **webcam-curator** | Engineering | cams, cam-health + 4 feeds | none | frontend-engineer | product-manager |
| **qa-engineer** | Quality | none | verdicts | devops-sre | owner |
| **marine-data-scientist** | Forecast & Safety | verdicts + 10 feeds | alerts, guides | none: work waits | owner |
| **security-engineer** | Security | none | accounts, billing, admin, infra | none: work waits | owner |
| **product-marketing-manager** | Marketing | none | none | growth-marketer | product-manager |
| **seo-content-strategist** | Marketing | guides, seo + 1 feed | none | growth-marketer | product-marketing-manager |
| **growth-marketer** | Marketing | none | none | product-marketing-manager | product-marketing-manager |
| **sales-sponsorships** | Sales | sponsors | none | growth-marketer | owner |
| **revenue-analyst** | Revenue | ads, analytics + 3 feeds | billing | sales-sponsorships | owner |
| **merch-manager** | Revenue | none | none | growth-marketer | revenue-analyst |
| **customer-support** | Support | none | none | product-manager | product-manager |
| **legal-compliance** | Legal | none | ads, sponsors, guides, analytics | none: work waits | owner |

Three agents have no backup on purpose. Safety, security and legal sign-off waits for that reviewer or goes to the owner.

## Recurring jobs

| Job | Runs | On | Status | Owner | Watches | Broken if silent for |
|---|---|---|---|---|---|---|
| **Hourly alerts and digest**<br>`wrangler.jsonc` | hourly | Cloudflare | live | backend-engineer | alerts | 3 h |
| **Uptime**<br>`.github/workflows/uptime.yml` | every 15 min | GitHub Actions | live | devops-sre | infra, alert-cron, brevo-email | 3 h |
| **Feed health**<br>`.github/workflows/feed-health.yml` | every 3 hours | GitHub Actions | live | devops-sre | nws, ndbc, windy-cams, verdicts | 8 h |
| **Cam health**<br>`.github/workflows/cam-health.yml` | Mondays | GitHub Actions | live | webcam-curator | cam-hosts | 216 h |
| **Operations check**<br>`.claude/commands/ops-watch.md` | daily | Claude schedule | ready, owner switches on | devops-sre | uptime, feed-health, cam-health | 30 h |
| **Build the next roadmap item**<br>`.claude/commands/build-next.md` | Tuesdays and Thursdays | Claude schedule | ready, owner switches on | product-manager | safety, product, debt | 130 h |
| **Weekly review**<br>`.claude/commands/weekly-review.md` | Mondays | Claude schedule | ready, owner switches on | product-manager | revenue, ops, debt, ops-watch, build-next | 180 h |
| **Customer and competitor discovery**<br>`.claude/commands/discovery.md` | monthly | Claude schedule | ready, owner switches on | product-manager | data, design-system | 800 h |
