# shouldiboat.com Roadmap

Last updated: 2026-12-27 (added open items from the November UX review, photo and cam work, #95 and #98; and from the Nov 6 launch session: #49, #52, #60, #72). Seed tickets: `docs/product/backlog-seed.json`.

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
   - Owner action that removes the blocker: connect Google Search Console and GA4 to Claude in claude.ai connector settings, so agents read them directly instead of waiting for exports.
   - Gap: the static guide pages (`public/guides/*.html`) set Consent Mode but never load GA4, so guide visits from SEO and community posts are invisible in GA4. Add the same consent-gated tag as the app. (`frontend-engineer`; `security-engineer` review, since it adds a script to pages)
5. **P1** `[revenue]` AdSense: confirm Search Console indexing, then request re-review. The site-side fixes are live: region-page intros, https and `.html` redirects, canonicals, and IndexNow submission (Nov 8). Owner checklist: (a) URL Inspection on `/carolina` shows a last crawl on or after Nov 8, (b) the "Crawled – currently not indexed" list is mostly `/spot/*` pages, then (c) AdSense, Sites, Request review. If guides or region pages appear in (b), send the list to `seo-content-strategist` before resubmitting. (`seo-content-strategist`; owner action)
6. **P1** `[revenue]` Sponsor kit (rate card, one-pager, 20 paying prospects). Marinas budget Jan to Mar; the 25 link-partner leads are not sponsor pipeline. (`sales-sponsorships`)
   - `/advertise` (#72) hides its Pricing and Audience sections until real figures exist: fill `RATES` (starting prices the owner will honor, with the unit) and `AUDIENCE` (measured, dated page views and visitors) in `public/advertise.html`. Never estimate either. (owner provides; `legal-compliance` checks the wording)
   - One-page sponsor agreement / insertion order, attorney-reviewed: creative rights and indemnity, our right to reject or remove creative, no verdict wording or safety claims in creative, the banner runs whatever the day's call, payment and refunds, no guaranteed views. (`legal-compliance` drafts; attorney; owner)
   - Before the first sale, from the #72 legal review: the end-of-run report is a manual owner task; `/api/admin/sponsor-stats` caps at 120 days; two campaigns with the same scope and overlapping dates leave the second with no views, so never sell overlapping same-scope dates. (`sales-sponsorships`, `backend-engineer`)
7. **P1** `[safety]` Fix launch facts: pulled winter buoys shown as live (45027, 45004), and finish the Huron/Ontario wind-exposure headings. Verdicts unaffected. (`marine-data-scientist`)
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

### Spot geometry and alert follow-ups
Left open by the Nov 6–7 work (PRs #68, #80–#96). Each one can change verdicts, so each needs `marine-data-scientist` review. Fold them into the spring readiness audit where they overlap.
- **P1** `[safety]` Spots with no real wave cell anywhere they sample: Olympia, Berkeley, Sausalito, Alameda, Redwood City and Bath NC. They're rated on wind alone. Decide whether no waves caps them at CAUTION, and whether missing seas should block GO on ocean spots the way they already do on the Great Lakes.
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

### Tech debt
- **P2** `[debt]` Split `functions/marine/conditions.js` (about 2,700 lines: spot data, fetchers, verdict engine) behind the tests above, with no behavior change. (`backend-engineer`)
- **P2** `[debt]` Split `functions/auth.js` (about 1,700 lines) into auth, billing, admin and email. (`backend-engineer`; `security-engineer` review)
- **P3** `[debt]` `PUT /api/prefs` stores whatever object the client sends: allow only known keys and cap the size (low, from the #49 security review). (`backend-engineer`; `security-engineer` review)
- **P3** `[debt]` Every page logged `Uncaught (in promise) undefined` in the November UX review; trace and fix it. Also measure desktop spot-page layout shift in production with filled ads: 0.14 in local tests, mostly unfilled ad slots collapsing. (`frontend-engineer`)
- **P2** `[debt]` Restore scheduled jobs: add the repo to the failing weekly guide-writer task (owner action), and confirm Cam health is still enabled. Then dispatch the `run-script` workflow with `scripts/check-cams.mjs`: the YouTube cams added in #95 and #98 (California, Chicago, Milwaukee, Port Huron, Duluth, Lorain) were checked only by oEmbed, YouTube's live listing and a thumbnail, and the Detroit River cam on its title alone. (`devops-sre`)

### Revenue and growth
- **P1** `[revenue]` Founding-sponsor outreach, target 3 signed before April 1. (`sales-sponsorships`)
- **P2** `[revenue]` Community posts: `docs/marketing/campaigns/winter-2026-community-playbook.md` is on main, but its Nov 13 to Dec 11 dates have passed. Re-date it for Jan to Mar (Florida, Gulf and SoCal in season, Great Lakes from March). Before the first post: verify each community's self-promotion rules (unverified when drafted), pick the 3 Facebook groups left as placeholders, and replace the guessed founder story in posts 5 and 8. Owner posts. (`growth-marketer`)
- **P2** `[revenue]` Link partners: verify the 25 prospects in `docs/sales/link-partner-outreach.md` on each business's own site (found via listings only; check the four flagged stale ones first), then the owner sends. Second batch: Louisiana and Florida Atlantic inlets. The emails don't promise a site listing because there's no partners page. Add one only if this converts. (`sales-sponsorships`; owner sends)
- **P3** `[revenue]` Ramp QR flyers: print and post `docs/marketing/print/ramp-flyers-winter-2026.pdf` (46 Florida, Gulf, SoCal and Hawaii launches, `utm_source=flyer`) at ramps and bait shops. Add Great Lakes pages before April. (owner)
- **P1** `[revenue]` Confirm the affiliate tag in `src/monetize.jsx` (`AMAZON_TAG`) is the Associates account's real tracking ID; MONETIZATION.md once used that exact string as its example. Amazon closes new accounts without 3 qualifying sales in 180 days. (owner)
- **P3** `[revenue]` Gear block: add real ASINs for a few "Our pick" cards, drop the "Top rated" badge on plain search links, and lead with PFD and VHF on NO-GO days (UX review item 10). Never guess an ASIN. (`frontend-engineer`)
- **P2** `[revenue]` Merch go/no-go on Feb 15; no spend before then. (`merch-manager`)
- **P2** `[safety]` Legal leftovers: EEA/UK consent approach, sticky-ad label, Amazon disclosure wording. Also from `docs/legal/review-2026-11-branch.md`: an attorney confirms the spot-page disclaimer ("You are responsible for the decision to boat") against the Terms, and the Commons photo credit format and CC BY-SA scope. Smaller items: soften the GO summary "Looks good to boat." (needs `marine-data-scientist`), hedge the GO share text, mention the cookieless `/api/adstat` counts in the privacy policy, and add a rights note and credit field to admin photo uploads. From the #72 review: Google Fonts load from Google's servers before consent on every page; self-host them or disclose it in the privacy policy. (`legal-compliance`)

## Later (season 2027, April onward)
- **P2** `[product]` Offline and weak-signal mode: last verdict shown with its age, never presented as current. (`frontend-engineer`)
- **P2** `[data]` Monthly verdict-accuracy review from wrong-call reports against observations. (`marine-data-scientist`)
- **P2** `[product]` Craft-aware explanations (kayak/SUP, small boat, offshore), same verdict logic. (`product-manager`)
- **P2** `[revenue]` Pro conversion and yearly-plan experiments once there is a baseline. (`growth-marketer`)
- **P3** `[debt]` Shared header, footer and theme for guides, about, advertise and legal pages; retire `public/adtest.html` if `/admin#ads` covers it. (`frontend-engineer`)
- **P3** `[debt]` Split `src/App.jsx`, `src/styles.css` and `scripts/test-billing.mjs` as they are touched. (`frontend-engineer`)
- **P3** `[safety]` Enforce CSP `frame-src` after two weeks of clean reports (`docs/security/backlog.md`). When `script-src` moves to hashes, recompute them for the inline theme scripts in `index.html`, `account.html` and `admin.html`. (`devops-sre`)
- **P3** `[product]` Launch photos: 129 of 130 have one; find one for Cross Village. Replace weak picks: Rochester (parking lot), Port Clinton (mostly farmland), Middle River (bare trees), Sackets Harbor (grey beach 4.5 km off), Charleston (hazy), Cleveland (dull), Cape May (parking lot), Marco Island (soft aerial). Key Largo and Marathon match their spot only by the uploader's title. Owner photos beat all of these: Admin, Homepage hero, Photo by launch. (`frontend-engineer`)
- **P3** `[product]` The freshness line under the verdict names every buoy that fed it. The API already returns `freshness.buoys`; `FreshLine` in `src/App.jsx` and the launch-facts card still name one station. Display only. (`frontend-engineer`)
- **P3** `[product]` The header location picker truncates long spot names at 390px ("St. Augustin…"). (`frontend-engineer`)
- **P3** `[product]` Auth: on password reset, add a hidden `autocomplete="username"` field so password managers save to the right account; scope link-based sign-in (needs a security design first). (`frontend-engineer`; `security-engineer` review)
- **P3** `[debt]` Verify the Windy water-category cam fallback in production (`fetchWindyCams` category ids were never confirmed; check the `windy` field of `/marine/cams` for a coastal spot with no curated cam). (`backend-engineer`)
- **P3** `[debt]` `public/spots/` holds about 27 MB of photos in git; move them to R2 or Cloudflare Images if the set keeps growing. (`devops-sre`)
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
