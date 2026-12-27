# shouldiboat.com Roadmap

Last updated: 2026-12-27. Seed tickets: `docs/product/backlog-seed.json`.

## Principles
1. Safety first. Never call GO on missing or stale data; verdict changes need `marine-data-scientist` review.
2. The verdict is the product. It is fast on a phone, and ads and sponsors never obscure or influence it.
3. Prove what we shipped before building more.
4. No roadmap call without a feedback signal. We currently have no GA4 baseline.
5. Pre-season deadline: ready by **2027-03-15**, season starts about April 1.

Tracks: `[product]` `[data]` `[safety]` `[debt]` `[revenue]` (ops and growth items sit in the closest track).

## Now (Dec 27 to Jan 10)
1. **P0** `[safety]` Close out PRs #53, #69, #71, #77, open since Nov 6. The current `main` checkout already seems to contain the #69, #71 and #77 behavior, so check on GitHub, merge what is missing and close the rest. (`security-engineer`; owner merges)
2. **P0** `[revenue]` Prove the paid path: webhook secret and Pro price IDs set, one real checkout grants Pro, no failing webhook deliveries. (`backend-engineer`; owner action)
3. **P0** `[safety]` Prove NO-GO alert emails send from the hourly cron, then add cron heartbeat and uptime alerts. (`devops-sre`)
4. **P1** `[data]` Baseline the funnel (`spot_view`, `signup_gate_view`, `signup_gate_click`, `subscribe_click`, `share_verdict`, `wrong_call_click`) from GA4, AdSense and Stripe exports. (`revenue-analyst`; blocked on owner)
5. **P1** `[revenue]` AdSense: confirm Search Console indexing of the guides, then request re-review. (`seo-content-strategist`; owner action)
6. **P1** `[revenue]` Sponsor kit (rate card, one-pager, 20 paying prospects). Marinas budget Jan to Mar; the 25 link-partner leads are not sponsor pipeline. (`sales-sponsorships`)
7. **P1** `[safety]` Fix launch facts: pulled winter buoys shown as live (45027, 45004), and finish the Huron/Ontario wind-exposure headings. Verdicts unaffected. (`marine-data-scientist`)
8. **P1** `[product]` Ship admin Tickets (SIB-n IDs linked to ontology) and seed this backlog. (`backend-engineer`; `security-engineer` review)

## Next (Jan 11 to Mar 15, pre-season)
### Safety and forecast
- **P1** `[safety]` Spring readiness audit: every spot's buoys, zones and fallbacks, stale limits, and buoy redeployment behavior. (`marine-data-scientist`)
- **P1** `[safety]` Cold-water and offshore-wind warnings that are prominent in spring; they add caution and never relax a verdict. (`marine-data-scientist`)
- **P2** `[safety]` One table-driven test suite for headline, hourly, tile and email verdicts, so they cannot disagree. (`qa-engineer`)

### Learning from users
- **P1** `[data]` "Wrong call?" in-app report that stores verdict, inputs and timestamp as a ticket; today it is a mailto. (`product-manager` spec, then `backend-engineer`)
- **P1** `[data]` Restart the weekly review (last one Nov 6): funnel, wrong calls, errors, revenue. (`revenue-analyst`)
- **P2** `[data]` Test with five real boaters (kayak, charter, new boater) before April. (`ux-designer`)

### Product
- **P1** `[product]` On CAUTION and NO-GO, put calmer nearby launches directly under the verdict. (`ux-designer`)
- **P2** `[product]` Landing and location picker show live verdict chips and distance; missing data shows as "No data". (`frontend-engineer`)
- **P2** `[product]` Verify which November UX fixes landed (contrast, 44px tap targets) and close the gaps. (`qa-engineer`)

### Webcams (carried over from the November cam audit)
Sources: `docs/ops/cams-great-lakes-audit-2026-11.md`, `docs/ops/cams-coastal-review-2026-11.md`, `docs/design/cams-ux-review-2026-11.md`.
- **P1** `[product]` Daylight view-check of cams added on operator labels only (Grand Haven x2, Erie Yacht Club x2, Put-in-Bay Ship House and Condo, Manistee), and of the held-out cams (Petoskey Visitors Bureau, Marquette WMTA, Drummond Island, Whitefish Point, Bayfield Inn, Erie Bayfront). Disable or restore each from the admin cam page. (`webcam-curator`; owner can do it in a desktop browser)
- **P1** `[safety]` Photo cams: have the server status check read each image's Last-Modified and flag photos older than 60 minutes as stale. Today the chip says "time taken unknown". (`backend-engineer`; `marine-data-scientist` review)
- **P2** `[product]` Fill spots with no honest cam nearby: Marquette (Windy replay only), Bath NC, Grand Isle, Westport, Juneau, Ketchikan, Sitka, Seward, Homer; about 28 more spots have a single cam. (`webcam-curator`)
- **P2** `[product]` Send the cam-owner outreach drafts (Michigan Tech, Superior Watershed Partnership, WMTA, Tawas Bay Weather, Town of Newfane, Lake Metroparks, FishUSA, Milwaukee Sailing Center) and confirm ODOT TripCheck hotlink terms for the Oregon bar cams. (`webcam-curator` drafts; owner sends)
- **P2** `[product]` Windy fallback cams: let the admin disable them (reports are recorded, but the disabled list does not apply server-side), and tighten the title filter that can pick a non-water view. (`backend-engineer`)
- **P2** `[product]` Cam data model: add `verified` date, `view` and `seasonal` fields; show "last verified" and report history in admin. (`backend-engineer`, `webcam-curator`)
- **P3** `[product]` Batch cam-report emails into a daily digest (each report emails the admin today, up to 12 an hour per IP). (`backend-engineer`)
- **P3** `[product]` Remaining UX review items: thumbnails in the cam picker, a dead-feed beacon to admin, and no third-party thumbnail request before the visitor taps play. (`frontend-engineer`)

### Tech debt
- **P2** `[debt]` Split `functions/marine/conditions.js` (about 2,700 lines: spot data, fetchers, verdict engine) behind the tests above, with no behavior change. (`backend-engineer`)
- **P2** `[debt]` Split `functions/auth.js` (about 1,700 lines) into auth, billing, admin and email. (`backend-engineer`; `security-engineer` review)
- **P2** `[debt]` Restore scheduled jobs: add the repo to the failing weekly guide-writer task (owner action). Cam health was re-enabled (active as of Dec 27); confirm its weekly runs verify cams and are not all rate-limited. (`devops-sre`)

### Revenue and growth
- **P1** `[revenue]` Founding-sponsor outreach, target 3 signed before April 1. (`sales-sponsorships`)
- **P2** `[revenue]` Merge and schedule the community posts campaign (on a branch); owner sends. (`growth-marketer`)
- **P2** `[revenue]` Merch go/no-go on Feb 15; no spend before then. (`merch-manager`)
- **P2** `[safety]` Legal leftovers: EEA/UK consent approach, sticky-ad label, Amazon disclosure wording. (`legal-compliance`)

## Later (season 2027, April onward)
- **P2** `[product]` Offline and weak-signal mode: last verdict shown with its age, never presented as current. (`frontend-engineer`)
- **P2** `[data]` Monthly verdict-accuracy review from wrong-call reports against observations. (`marine-data-scientist`)
- **P2** `[product]` Craft-aware explanations (kayak/SUP, small boat, offshore), same verdict logic. (`product-manager`)
- **P2** `[revenue]` Pro conversion and yearly-plan experiments once there is a baseline. (`growth-marketer`)
- **P3** `[debt]` Shared header, footer and theme for guides, about, advertise and legal pages; retire `public/adtest.html` if `/admin#ads` covers it. (`frontend-engineer`)
- **P3** `[debt]` Split `src/App.jsx`, `src/styles.css` and `scripts/test-billing.mjs` as they are touched. (`frontend-engineer`)
- **P3** `[safety]` Enforce CSP `frame-src` after two weeks of clean reports (`docs/security/backlog.md`). (`devops-sre`)
- **P3** `[product]` Seasonal cam recheck in May: Little Traverse Bay ferry cam, Superior Watershed Presque Isle stream, and other summer-only feeds. (`webcam-curator`)
- **P3** `[revenue]` Cleveland Boat Show presence, if dates and venue are confirmed. (`sales-sponsorships`)

## RICE for the discretionary bets
Estimates without traffic data; rescore after the January baseline. Score = reach (1-10) x impact (0.5-3) x confidence / effort (person-weeks). Safety and verification work is not RICE-ranked; it goes first.

| Bet | R | I | C | E | Score |
|---|---|---|---|---|---|
| Sponsor kit and outreach | 4 | 3 | 0.5 | 1 | 6.0 |
| Calmer launches under the verdict | 7 | 2 | 0.8 | 1 | 11.2 |
| In-app wrong-call report | 5 | 2 | 0.8 | 1 | 8.0 |
| Verdict chips on landing and picker | 8 | 1 | 0.8 | 1.5 | 4.3 |
| Offline mode | 6 | 2 | 0.5 | 3 | 2.0 |
| Craft-aware explanations | 4 | 2 | 0.5 | 4 | 1.0 |
| Merch | 2 | 0.5 | 0.5 | 3 | 0.2 |

Cut first if capacity runs short: merch, boat show, craft-aware explanations.

## Not doing
- New regions before the spring readiness audit is done.
- More SEO page volume until AdSense approves (sitemap was cut from 116 to 27 URLs).
- Paywalling safety information: verdicts and NO-GO alerts stay free.
- A framework rewrite or native app.
- Merch spend before the Feb 15 decision.
