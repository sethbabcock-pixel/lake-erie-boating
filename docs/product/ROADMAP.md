# shouldiboat.com Roadmap

Last updated: 2026-12-27 (added open items from the November UX review, photo and cam work, #95 and #98, from the gust-verdict fix and 360px checks, #55 to #88, from the Stripe webhook hardening in #58, #62, #66, #74 and #78, from the coastal cam audit, #81, #83, #86, and from the Nov 6 launch session: #49, #52, #60, #72). Seed tickets: `docs/product/backlog-seed.json`.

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
   - The Stripe webhook endpoint must be subscribed to `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `customer.subscription.updated` and `customer.subscription.deleted`. The hardening in #58 to #78 depends on all four (async bank payments, cancellations, two-tab recovery). Check the endpoint's event list in the Stripe dashboard.
   - The webhook now returns 503 when it can't confirm a subscription with Stripe, so Stripe retries. A run of 503 deliveries in the dashboard means Stripe API trouble or a missing `STRIPE_SECRET_KEY`, not bad signatures.
3. **P0** `[safety]` Prove NO-GO alert emails send from the hourly cron, then add cron heartbeat and uptime alerts. (`devops-sre`)
4. **P1** `[data]` Baseline the funnel (`spot_view`, `signup_gate_view`, `signup_gate_click`, `subscribe_click`, `share_verdict`, `wrong_call_click`) from GA4, AdSense and Stripe exports. (`revenue-analyst`; blocked on owner)
   - Owner action that removes the blocker: connect Google Search Console and GA4 to Claude in claude.ai connector settings, so agents read them directly instead of waiting for exports.
   - Gap: the static guide pages (`public/guides/*.html`) set Consent Mode but never load GA4, so guide visits from SEO and community posts are invisible in GA4. Add the same consent-gated tag as the app. (`frontend-engineer`; `security-engineer` review, since it adds a script to pages)
5. **P1** `[revenue]` AdSense: confirm Search Console indexing, then request re-review. The site-side fixes are live: region-page intros, https and `.html` redirects, canonicals, and IndexNow submission (Nov 8). Owner checklist: (a) URL Inspection on `/carolina` shows a last crawl on or after Nov 8, (b) the "Crawled – currently not indexed" list is mostly `/spot/*` pages, then (c) AdSense, Sites, Request review. If guides or region pages appear in (b), send the list to `seo-content-strategist` before resubmitting. (`seo-content-strategist`; owner action)
6. **P1** `[revenue]` Sponsor kit (rate card, one-pager, 20 paying prospects). Marinas budget Jan to Mar; the 25 link-partner leads are not sponsor pipeline. (`sales-sponsorships`)
   - `/advertise` (#72) hides its Pricing and Audience sections until real figures exist: fill `RATES` (starting prices the owner will honor, with the unit) and `AUDIENCE` (measured, dated page views and visitors) in `public/advertise.html`. Never estimate either. (owner provides; `legal-compliance` checks the wording)
   - One-page sponsor agreement / insertion order, attorney-reviewed: creative rights and indemnity, our right to reject or remove creative, no verdict wording or safety claims in creative, the banner runs whatever the day's call, payment and refunds, no guaranteed views. (`legal-compliance` drafts; attorney; owner)
   - Before the first sale, from the #72 legal review: the end-of-run report is a manual owner task; `/api/admin/sponsor-stats` caps at 120 days; two campaigns with the same scope and overlapping dates leave the second with no views, so never sell overlapping same-scope dates. (`sales-sponsorships`, `backend-engineer`)
7. **P1** `[safety]` Finish the Huron/Ontario wind-exposure headings on the launch-facts card. Verdicts unaffected. (Pulled winter buoys shown as live, 45027 and 45004, is done: #56 shows a station as live only if it reported in the last 3 h.) (`marine-data-scientist`)
8. **P1** `[product]` Ship admin Tickets (SIB-n IDs linked to ontology) and seed this backlog. (`backend-engineer`; `security-engineer` review)

## Next (Jan 11 to Mar 15, pre-season)
### Safety and forecast
- **P1** `[safety]` Spring readiness audit: every spot's buoys, zones and fallbacks, stale limits, and buoy redeployment behavior. (`marine-data-scientist`)
- **P1** `[safety]` Cold-water and offshore-wind warnings that are prominent in spring; they add caution and never relax a verdict. (`marine-data-scientist`)
- **P2** `[safety]` Stale-forecast follow-ups from PR #99 (strips and weekend email now cap GO at CAUTION on an 18 h+ forecast):
  - Weekend email: say why a day is CAUTION when it was capped for an old forecast (`d.stale`). (`backend-engineer`; `marine-data-scientist` copy review)
  - Spot page: mark hours and days capped for an old forecast (`stale: true`, unused in `src/` today). (`ux-designer` spec, then `frontend-engineer`)
  - Decide the policy for an unknown forecast age (NWS omits `updateTime`): today it counts as fresh, the one remaining path to GO without a known age. Measure how often it happens first. (`marine-data-scientist`)
- **P2** `[safety]` One table-driven test suite for headline, hourly, tile and email verdicts, so they cannot disagree. (`qa-engineer`)

### Learning from users
- **P1** `[data]` "Wrong call?" in-app report that stores verdict, inputs and timestamp as a ticket; today it is a mailto. (`product-manager` spec, then `backend-engineer`)
- **P1** `[data]` Restart the weekly review (last one Nov 6): funnel, wrong calls, errors, revenue. (`revenue-analyst`)
- **P2** `[data]` Test with five real boaters (kayak, charter, new boater) before April. (`ux-designer`)

### Product
- **P1** `[product]` On CAUTION and NO-GO, put calmer nearby launches directly under the verdict. Shipped in #95 (Nov 7): verify on a NO-GO day and close. (`ux-designer`)
- **P2** `[product]` Landing and location picker show live verdict chips and distance; missing data shows as "No data". Mostly shipped in #95 ("Right now" strip, picker verdicts, NO DATA state): verify and close the gaps. (`frontend-engineer`)
- **P2** `[product]` Fill webcam gaps. Dana Point (nearest cam 22 mi) and Santa Barbara (31 mi) have none within 15 mi. Chicago has one (Lakefront Live, a 24/7 YouTube stream that drops off air and is hidden while down). Cleveland has one in-town cam. Other candidates were EarthCam or had embedding disabled, so this needs outreach: Dana Wharf, Stearns Wharf or a Santa Barbara yacht club, a Chicago harbor or river-mouth operator, the Port of Cleveland, and Axis (permission for the Milwaukee Summerfest feed). (`webcam-curator` drafts; owner sends)
- **P2** `[product]` Verify which November UX fixes landed (contrast, 44px tap targets) and close the gaps. (`qa-engineer`)
- **P2** `[product]` Guides at 360px (all 28 pages checked; everything else passes): the warnings table in `small-craft-advisory-explained.html` is 311px wide in a 258px scroller, so the Meaning column is cut off with no scroll hint, and the scroller has no `tabindex` or label. Stack `.tblwrap` rows on phones (wind range and meaning under each warning) in `public/guides/guides.css`. Same PR: cut `.card` padding to about 16px on phones (the reading column is 258px, about 28 characters per line). The 360px checks of the spot page, homepage, account and admin pages are done (fixed in #70, #79, #85, #88). (`frontend-engineer`; `qa-engineer` sign-off)
- **P3** `[debt]` Every page logs "Uncaught (in promise) undefined" from Google's AdSense or Funding Choices consent scripts, not site code (it goes away when those are blocked; blocking `guide-ad.js` changes nothing). Check on a real phone outside the sandbox whether visitors see it; if so, see whether a consent or ad setting causes it. (`revenue-analyst`)

### Webcams (carried over from the November cam audit)
Sources: `docs/ops/cams-great-lakes-audit-2026-11.md`, `docs/ops/cams-coastal-review-2026-11.md`, `docs/design/cams-ux-review-2026-11.md`.
- **P1** `[product]` Daylight view-check of cams added on operator labels only (Grand Haven x2, Erie Yacht Club x2, Put-in-Bay Ship House and Condo, Manistee), and of the held-out cams (Petoskey Visitors Bureau, Marquette WMTA, Drummond Island, Whitefish Point, Bayfield Inn, Erie Bayfront). Disable or restore each from the admin cam page. (`webcam-curator`; owner can do it in a desktop browser)
- **P1** `[safety]` Photo cams: have the server status check read each image's Last-Modified and flag photos older than 60 minutes as stale. Today the chip says "time taken unknown". (`backend-engineer`; `marine-data-scientist` review)
- **P2** `[product]` Fill spots with no honest cam nearby: Marquette (Windy replay only), Houghton, Harbor Beach, Bath NC, Grand Isle, Westport, Astoria, Brookings, Juneau, Ketchikan, Sitka, Seward, Homer; about 28 more spots have a single cam. St. Simons, Charleston and Morehead City have no curated cam but show Windy water cams (checked by eye Nov 6). Coastal leads: `docs/ops/cams/2026-11-06-coastal-audit.md`. (`webcam-curator`)
- **P2** `[product]` Send the cam-owner outreach drafts (Michigan Tech, Superior Watershed Partnership, WMTA, Tawas Bay Weather, Town of Newfane, Lake Metroparks, FishUSA, Milwaukee Sailing Center) and confirm ODOT TripCheck hotlink terms for the Oregon bar cams. Coastal asks from the Nov 6 audit:
  - WebCOOS / SECOORA: public image URLs for their NOAA-funded cams at Charleston, Beaufort and Port Aransas.
  - Bath Harbor: their harbor live cam.
  - Express Watersports: the embed id for their Ozolio cam in Murrells Inlet.
  - The Harbor Beach marina cam.

  (`webcam-curator` drafts; owner sends)
- **P2** `[product]` Windy fallback cams: let the admin disable them (reports are recorded, but the disabled list does not apply server-side), and tighten the title filter that can pick a non-water view. (`backend-engineer`)
- **P2** `[product]` Cam data model: add `verified` date, `view` and `seasonal` fields; show "last verified" and report history in admin. (`backend-engineer`, `webcam-curator`)
- **P3** `[product]` Monthly visual cam pass. Open each cam's current frame and pull any that are frozen (on-screen date weeks old), point away from the water, or show an off-air card. `check-cams.mjs` and the player's watchdog miss these: a frozen stream still "plays", and a stale `*_live.jpg` thumbnail still returns 200. Include the Windy fallback cams. The Windy water-only filter was verified in production on Nov 6. (`webcam-curator`)
- **P3** `[product]` Batch cam-report emails into a daily digest (each report emails the admin today, up to 12 an hour per IP). (`backend-engineer`)
- **P3** `[product]` Remaining UX review items: thumbnails in the cam picker, a dead-feed beacon to admin, and no third-party thumbnail request before the visitor taps play. (`frontend-engineer`)

### Spot geometry and alert follow-ups
Left open by the Nov 6–7 work (PRs #68, #80–#96). Each one can change verdicts, so each needs `marine-data-scientist` review. Fold them into the spring readiness audit where they overlap.
- **P1** `[safety]` Spots with no real wave cell anywhere they sample: Olympia, Berkeley, Sausalito, Alameda, Redwood City and Bath NC. They're rated on wind alone. Lake and ocean spots already refuse GO without waves (headline and tiles). Decide whether `sheltered` should too: today a sheltered spot with light wind and no wave data can read GO, with the reason "Light wind reported; no wave data for this water". Changes verdicts, so do a before/after across the sheltered spots.
- **P1** `[safety]` Wave floor from every watched zone: Port Aransas (GMZ250) and Tybee (AMZ364) take their wave floor from `zone`, while their grid cells sit in an `alertZones` zone. Use the higher of `zone` and `alertZones`; this also covers Houghton's Keweenaw Bay side (LSZ246).
- **P2** `[safety]` Mackinaw City: also watch LMZ342 (west of the bridge) for alerts.
- **P2** `[safety]` Classifier: should Evacuation Immediate and Shelter In Place be NO-GO? They're CAUTION today.
- **P2** `[safety]` River-mouth Flood Warnings: opt-in flag for Toledo, Fairport, Rochester and Oswego, grading only river-gauge warnings. Calibrate against spring high water first.
- **P2** `[safety]` End digest windows and "be in by" about 1 h before a NO-GO alert starts. Have the "be in by" reason name the event ("Gale Warning") instead of "a marine warning".
- **P3** `[safety]` Grid steps for Newport RI and Port Huron (`gridSteps: [0.1, 0.22]`): their first sample lands on land or a placeholder.
- **P3** `[product]` Wording only, no verdict change: Chicago onshore/offshore (`sea: 45`); Houghton wind-read text for Portage Lake.
- **P3** `[safety]` Map "light chop" and "flat" in nearshore text to a 1 ft floor (Bath NC reads no floor today).
- **P3** `[safety]` Verdict copy follow-ups from the #52 and #60 reviews (wording only, no verdict change): reasons round wind for display, so 21.6 kt reads "Wind ~22 kt" under a CAUTION when 22 is the NO-GO line; reasons still quote a raw wave period that the tiles blank as implausible ("7 ft at 1s"); the weekend email can show GO for an inland or sheltered day with no wave data, so add a "waves —" note. (`marine-data-scientist`)
- **P3** `[safety]` Consider rating week-strip days on daylight hours only (6 to 20 local, like the digest window), so an overnight-only gust doesn't make a day CAUTION. This loosens calls: measure how often it changes a day first, and get `marine-data-scientist` review. (`marine-data-scientist`)
- **P3** `[debt]` Parser test for nearshore products whose zone header wraps onto a second line (none in current products).
- **P3** `[debt]` When the zone-alert lookup fails, cache the directory summary for ~60 s instead of 10 min. Share zone-alert results between the summary and digest calls in one cron run.
- No action: Everett, Seward and Whittier are rated on more exposed water than their own launch (stricter, accepted).

### Buoy fallback follow-ups
Left open by PR #61 (Nov 6: temps-only stations no longer count as the live buoy). Items that touch verdict text need `marine-data-scientist` review.
- **P2** `[safety]` Gear block and verdict disagree on cold water near 60°F. The gear block gets the rounded water temp, so 59.6°F shows as 60 and the cold-water gear is hidden while the verdict still shows the cold-shock reason. Pass the unrounded value. (`frontend-engineer`)
- **P2** `[debt]` Browser tests for the footer "Source:" line, the launch-facts card (`BuoyFact`), the gear block and the verdict reasons list at 360px and desktop (include the long "Waves are from the NWS forecast (no live wave reading)…" reason). They are checked by code review only today. Include a temps-only station, which the offline tests cover but no live station has shown yet. (`qa-engineer`)
- **P3** `[safety]` Waves-only buoy with light forecast wind (under 12 kt): no reason says the wind is forecast. Only the wind tile does. Add a short "Wind from forecast" reason. (`marine-data-scientist`)
- **P3** `[data]` `fetchBuoy` keeps temps from the first station with any temperature. If that station reports air only, a later station's water temp is dropped and the tile falls back to `waterBuoys` or the nearshore text. Pick water and air separately. (`backend-engineer`)
- Fold into the spring readiness audit: a temps-only station listed ahead of the wind/wave buoy now supplies the Water/Air tiles and the cold-water reason. Confirm the order in each spot's `buoys` list puts the right station first.

### Buoy and wave-data follow-ups
Left open by the Nov 6 buoy work (PRs #56, #61, #69, #73). The first two can change verdicts, so each needs `marine-data-scientist` review with a before/after.
- **P1** `[safety]` `periodWaveFt` only reads "feet"/"foot", not "ft". Coastal (CWF) and some Great Lakes products write "Seas 3 to 4 ft", so at about 20 spots the nearshore wave floor and the zone-text wave fallback are silently skipped, which can under-call waves. Fix moves risk toward caution. (`backend-engineer`)
- **P2** `[safety]` Vermilion has no `sea` bearing. Its point is a marine grid cell whose hourly forecast returns 404 ("Marine Forecast Not Supported"), and `fetchForecastsNear` only retries when `sea` is set, so the page has no hourly strip and no hourly wind fallback. Add `sea: 0`. (`backend-engineer`)
- **P3** `[product]` Footer "Source: Buoy X · N min ago" uses the server's `ageMinutes`, which drifts with the 5-minute cache. Reuse the facts card's `obsAge` (computed from `observedAt`). Display only. (`frontend-engineer`)
- **P3** `[product]` Facts card: a fresh station that reports only temperatures reads "hasn't reported wind or waves in the last 3 hours". "NDBC X is reporting, but not wind or waves" is more exact. Wording only. (`frontend-engineer`)
- Note for the spring readiness audit: `fetchBuoy` stops at the first fresh station with wind or waves, so a later station that has waves is not tried when the first has wind only. Accepted for now because the nearshore-floored forecast covers waves.

### Tech debt
- **P2** `[debt]` Split `functions/marine/conditions.js` (about 2,700 lines: spot data, fetchers, verdict engine) behind the tests above, with no behavior change. (`backend-engineer`)
- **P2** `[debt]` Split `functions/auth.js` (about 1,700 lines) into auth, billing, admin and email. (`backend-engineer`; `security-engineer` review)
- **P3** `[debt]` `PUT /api/prefs` stores whatever object the client sends: allow only known keys and cap the size (low, from the #49 security review). (`backend-engineer`; `security-engineer` review)
- **P3** `[debt]` Measure desktop spot-page layout shift in production with filled ads: 0.14 in local tests, mostly unfilled ad slots collapsing. (`frontend-engineer`)
- **P2** `[revenue]` Stripe webhook follow-ups from the #100 review: no "Pro is active" email while a sub is `past_due`, make an admin ad-free revoke stick, and three rarer edge cases. Details in `docs/security/backlog.md`. (`backend-engineer`; `security-engineer` review)
- **P2** `[debt]` Restore scheduled jobs: add the repo to the failing weekly guide-writer task (owner action), and confirm Cam health is still enabled. Then dispatch the `run-script` workflow with `scripts/check-cams.mjs`: the YouTube cams added in #95 and #98 (California, Chicago, Milwaukee, Port Huron, Duluth, Lorain) were checked only by oEmbed, YouTube's live listing and a thumbnail, and the Detroit River cam on its title alone. Cam health shows as active (Dec 27), but its latest runs are from Aug 24 to Sep 21: confirm the weekly runs happen, verify cams, and are not all rate-limited. (`devops-sre`)

### Billing webhook follow-ups
Optional items left by the security reviews of #58 to #78 (`/stripe/webhook` in `functions/auth.js`). None of them grants Pro wrongly. Any change needs `security-engineer` review.
- **P2** `[revenue]` Alert admins when a canceled subscription is revoked only because the second-subscription lookup kept failing for 24 h (#78). Today that revoke is silent, so a long Stripe outage that affected entitlements goes unnoticed. Consider shortening the window to 12 h. (`backend-engineer`)
- **P3** `[revenue]` The checkout grant skips the customer-match check when either the session or the subscription has no customer id. Real Stripe objects always carry one, so this isn't exploitable; make the check strict when the code is next touched. (`backend-engineer`)
- **P3** `[revenue]` Two deliveries arriving within seconds can both send the "Welcome to shouldiboat Pro" email, since KV has no compare-and-set. It's only a duplicate email; add a per-subscription `welcomed:` marker if it shows up in support. (`backend-engineer`)

### Revenue and growth
- **P1** `[revenue]` Founding-sponsor outreach, target 3 signed before April 1. (`sales-sponsorships`)
- **P2** `[revenue]` Community posts: `docs/marketing/campaigns/winter-2026-community-playbook.md` is on main, but its Nov 13 to Dec 11 dates have passed. Re-date it for Jan to Mar (Florida, Gulf and SoCal in season, Great Lakes from March). Before the first post: verify each community's self-promotion rules (unverified when drafted), pick the 3 Facebook groups left as placeholders, and replace the guessed founder story in posts 5 and 8. Owner posts. (`growth-marketer`)
- **P2** `[revenue]` Link partners: verify the 25 prospects in `docs/sales/link-partner-outreach.md` on each business's own site (found via listings only; check the four flagged stale ones first), then the owner sends. Second batch: Louisiana and Florida Atlantic inlets. The emails don't promise a site listing because there's no partners page. Add one only if this converts. (`sales-sponsorships`; owner sends)
- **P3** `[revenue]` Ramp QR flyers: print and post `docs/marketing/print/ramp-flyers-winter-2026.pdf` (46 Florida, Gulf, SoCal and Hawaii launches, `utm_source=flyer`) at ramps and bait shops. Add Great Lakes pages before April. (owner)
- **P3** `[revenue]` Release note for the gust and missing-data fixes (#55, #59): lake verdicts now count gusts in the headline, hourly strip, week and tiles; the ocean headline without a buoy uses forecast gusts; missing live wind, or missing waves on the Great Lakes, now gives CAUTION instead of GO. Copy never promises safety. (`product-marketing-manager`; `marine-data-scientist` check)
- **P1** `[revenue]` Confirm the affiliate tag in `src/monetize.jsx` (`AMAZON_TAG`) is the Associates account's real tracking ID; MONETIZATION.md once used that exact string as its example. Amazon closes new accounts without 3 qualifying sales in 180 days. (owner)
- **P3** `[revenue]` Gear block: add real ASINs for a few "Our pick" cards, drop the "Top rated" badge on plain search links, and lead with PFD and VHF on NO-GO days (UX review item 10). Never guess an ASIN. (`frontend-engineer`)
- **P2** `[revenue]` Merch go/no-go on Feb 15; no spend before then. (`merch-manager`)
- **P2** `[safety]` Legal leftovers: EEA/UK consent approach, sticky-ad label, Amazon disclosure wording. Also from `docs/legal/review-2026-11-branch.md`: an attorney confirms the spot-page disclaimer ("You are responsible for the decision to boat") against the Terms, and the Commons photo credit format and CC BY-SA scope. Smaller items: soften the GO summary "Looks good to boat." (needs `marine-data-scientist`), hedge the GO share text, mention the cookieless `/api/adstat` counts in the privacy policy, and add a rights note and credit field to admin photo uploads. From the #72 review: Google Fonts load from Google's servers before consent on every page; self-host them or disclose it in the privacy policy. (`legal-compliance`)

## Later (season 2027, April onward)
- **P2** `[product]` Offline and weak-signal mode: last verdict shown with its age, never presented as current. (`frontend-engineer`)
- **P2** `[data]` Monthly verdict-accuracy review from wrong-call reports against observations. (`marine-data-scientist`)
- **P2** `[product]` Craft-aware explanations (kayak/SUP, small boat, offshore), same verdict logic. (`product-manager`)
- **P2** `[revenue]` Pro conversion and yearly-plan experiments once there is a baseline. (`growth-marketer`)
  - Before offering a free trial, confirm in Stripe test mode that a trial's $0 first invoice reports `paid`. Recovering a subscription the account isn't linked to (#66) requires a paid latest invoice, so a trial that comes in that way would not get Pro. (`backend-engineer`)
- **P3** `[debt]` Shared header, footer and theme for guides, about, advertise and legal pages; retire `public/adtest.html` if `/admin#ads` covers it. (`frontend-engineer`)
- **P3** `[debt]` Split `src/App.jsx`, `src/styles.css` and `scripts/test-billing.mjs` as they are touched. (`frontend-engineer`)
- **P3** `[safety]` Enforce CSP `frame-src` after two weeks of clean reports (`docs/security/backlog.md`). When `script-src` moves to hashes, recompute them for the inline theme scripts in `index.html`, `account.html` and `admin.html`. (`devops-sre`)
- **P3** `[product]` Launch photos: 129 of 130 have one; find one for Cross Village. Replace weak picks: Rochester (parking lot), Port Clinton (mostly farmland), Middle River (bare trees), Sackets Harbor (grey beach 4.5 km off), Charleston (hazy), Cleveland (dull), Cape May (parking lot), Marco Island (soft aerial). Key Largo and Marathon match their spot only by the uploader's title. Owner photos beat all of these: Admin, Homepage hero, Photo by launch. (`frontend-engineer`)
- **P3** `[product]` The freshness line under the verdict names every buoy that fed it. The API already returns `freshness.buoys`; `FreshLine` in `src/App.jsx` and the launch-facts card still name one station. Display only. (`frontend-engineer`)
- **P3** `[product]` The header location picker truncates long spot names at 390px ("St. Augustin…"). (`frontend-engineer`)
- **P3** `[product]` Auth: on password reset, add a hidden `autocomplete="username"` field so password managers save to the right account; scope link-based sign-in (needs a security design first). (`frontend-engineer`; `security-engineer` review)
- **P3** `[debt]` `public/spots/` holds about 27 MB of photos in git; move them to R2 or Cloudflare Images if the set keeps growing. (`devops-sre`)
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
