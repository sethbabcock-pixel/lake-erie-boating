# Follow-ups

Smaller open items from finished work, kept in full so the roadmap stays short. Add yours here under the matching heading, not in `ROADMAP.md`. If it needs an owner and a date, make it a ticket in `backlog-seed.json` instead.

`/discovery` goes through this list monthly: each item becomes a ticket, gets done alongside related work, or is deleted. Anything here that could make a verdict too permissive goes straight to a ticket.

## Now (Dec 27 to Jan 10)

   - Owner action that removes the blocker: connect Google Search Console and GA4 to Claude in claude.ai connector settings, so agents read them directly instead of waiting for exports.
   - Gap: the static guide pages (`public/guides/*.html`) set Consent Mode but never load GA4, so guide visits from SEO and community posts are invisible in GA4. Add the same consent-gated tag as the app. (`frontend-engineer`; `security-engineer` review, since it adds a script to pages)
5. **P1** `[revenue]` AdSense: confirm Search Console indexing, then request re-review. The site-side fixes are live: region-page intros, https and `.html` redirects, canonicals, and IndexNow submission (Nov 8). Owner checklist: (a) URL Inspection on `/carolina` shows a last crawl on or after Nov 8, (b) the "Crawled – currently not indexed" list is mostly `/spot/*` pages, then (c) AdSense, Sites, Request review. If guides or region pages appear in (b), send the list to `seo-content-strategist` before resubmitting. (`seo-content-strategist`; owner action)

## Safety and forecast

- **P2** `[safety]` Stale-forecast follow-ups from PR #99 (strips and weekend email now cap GO at CAUTION on an 18 h+ forecast):
  - Weekend email: say why a day is CAUTION when it was capped for an old forecast (`d.stale`). (`backend-engineer`; `marine-data-scientist` copy review)
  - Spot page: mark hours and days capped for an old forecast (`stale: true`, unused in `src/` today). (`ux-designer` spec, then `frontend-engineer`)
  - Decide the policy for an unknown forecast age (NWS omits `updateTime`): today it counts as fresh, the one remaining path to GO without a known age. Measure how often it happens first. (`marine-data-scientist`)

## Product

- **P1** `[product]` On CAUTION and NO-GO, put calmer nearby launches directly under the verdict. Shipped in #95 (Nov 7): verify on a NO-GO day and close. (`ux-designer`)
- **P2** `[product]` Landing and location picker show live verdict chips and distance; missing data shows as "No data". Mostly shipped in #95 ("Right now" strip, picker verdicts, NO DATA state): verify and close the gaps. (`frontend-engineer`)
- **P2** `[product]` Fill webcam gaps. Dana Point (nearest cam 22 mi) and Santa Barbara (31 mi) have none within 15 mi. Chicago has one (Lakefront Live, a 24/7 YouTube stream that drops off air and is hidden while down). Cleveland has one in-town cam. Other candidates were EarthCam or had embedding disabled, so this needs outreach: Dana Wharf, Stearns Wharf or a Santa Barbara yacht club, a Chicago harbor or river-mouth operator, the Port of Cleveland, and Axis (permission for the Milwaukee Summerfest feed). (`webcam-curator` drafts; owner sends)
- **P2** `[product]` Guides at 360px (all 28 pages checked; everything else passes): the warnings table in `small-craft-advisory-explained.html` is 311px wide in a 258px scroller, so the Meaning column is cut off with no scroll hint, and the scroller has no `tabindex` or label. Stack `.tblwrap` rows on phones (wind range and meaning under each warning) in `public/guides/guides.css`. Same PR: cut `.card` padding to about 16px on phones (the reading column is 258px, about 28 characters per line). The 360px checks of the spot page, homepage, account and admin pages are done (fixed in #70, #79, #85, #88). (`frontend-engineer`; `qa-engineer` sign-off)
- **P3** `[debt]` Every page logs "Uncaught (in promise) undefined" from Google's AdSense or Funding Choices consent scripts, not site code (it goes away when those are blocked; blocking `guide-ad.js` changes nothing). Check on a real phone outside the sandbox whether visitors see it; if so, see whether a consent or ad setting causes it. (`revenue-analyst`)

## Webcams (carried over from the November cam audit)

Sources: `docs/ops/cams-great-lakes-audit-2026-11.md`, `docs/ops/cams-coastal-review-2026-11.md`, `docs/design/cams-ux-review-2026-11.md`.
- **P1** `[product]` Daylight view-check of cams added on operator labels only (Grand Haven x2, Erie Yacht Club x2, Put-in-Bay Ship House and Condo, Manistee), and of the held-out cams (Petoskey Visitors Bureau, Marquette WMTA, Drummond Island, Whitefish Point, Bayfield Inn, Erie Bayfront). Disable or restore each from the admin cam page. (`webcam-curator`; owner can do it in a desktop browser)
- **P1** `[safety]` Photo cams: have the server status check read each image's Last-Modified and flag photos older than 60 minutes as stale. Today the chip says "time taken unknown". (`backend-engineer`; `marine-data-scientist` review)
- **P2** `[product]` Fill spots with no honest cam nearby: Marquette (Windy replay only), Bath NC, Grand Isle, Westport, Juneau, Ketchikan, Sitka, Seward, Homer; about 28 more spots have a single cam. (`webcam-curator`)
- **P2** `[product]` Send the cam-owner outreach drafts (Michigan Tech, Superior Watershed Partnership, WMTA, Tawas Bay Weather, Town of Newfane, Lake Metroparks, FishUSA, Milwaukee Sailing Center) and confirm ODOT TripCheck hotlink terms for the Oregon bar cams. (`webcam-curator` drafts; owner sends)
- **P2** `[product]` Windy fallback cams: let the admin disable them (reports are recorded, but the disabled list does not apply server-side), and tighten the title filter that can pick a non-water view. (`backend-engineer`)
- **P2** `[product]` Cam data model: add `verified` date, `view` and `seasonal` fields; show "last verified" and report history in admin. (`backend-engineer`, `webcam-curator`)
- **P3** `[product]` Batch cam-report emails into a daily digest (each report emails the admin today, up to 12 an hour per IP). (`backend-engineer`)
- **P3** `[product]` Remaining UX review items: thumbnails in the cam picker, a dead-feed beacon to admin, and no third-party thumbnail request before the visitor taps play. (`frontend-engineer`)

## Spot geometry and alert follow-ups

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
- **P3** `[debt]` Parser test for nearshore products whose zone header wraps onto a second line (none in current products).
- **P3** `[debt]` When the zone-alert lookup fails, cache the directory summary for ~60 s instead of 10 min. Share zone-alert results between the summary and digest calls in one cron run.
- No action: Everett, Seward and Whittier are rated on more exposed water than their own launch (stricter, accepted).

## Buoy fallback follow-ups

Left open by PR #61 (Nov 6: temps-only stations no longer count as the live buoy). Items that touch verdict text need `marine-data-scientist` review.
- **P2** `[safety]` Gear block and verdict disagree on cold water near 60°F. The gear block gets the rounded water temp, so 59.6°F shows as 60 and the cold-water gear is hidden while the verdict still shows the cold-shock reason. Pass the unrounded value. (`frontend-engineer`)
- **P2** `[debt]` Browser tests for the footer "Source:" line, the launch-facts card (`BuoyFact`) and the gear block at 360px and desktop. They are checked by code review only today. Include a temps-only station, which the offline tests cover but no live station has shown yet. (`qa-engineer`)
- **P3** `[safety]` Waves-only buoy with light forecast wind (under 12 kt): no reason says the wind is forecast. Only the wind tile does. Add a short "Wind from forecast" reason. (`marine-data-scientist`)
- **P3** `[data]` `fetchBuoy` keeps temps from the first station with any temperature. If that station reports air only, a later station's water temp is dropped and the tile falls back to `waterBuoys` or the nearshore text. Pick water and air separately. (`backend-engineer`)
- Fold into the spring readiness audit: a temps-only station listed ahead of the wind/wave buoy now supplies the Water/Air tiles and the cold-water reason. Confirm the order in each spot's `buoys` list puts the right station first.

## Tech debt

- **P2** `[debt]` Restore scheduled jobs: add the repo to the failing weekly guide-writer task (owner action), and confirm Cam health is still enabled. Then dispatch the `run-script` workflow with `scripts/check-cams.mjs`: the YouTube cams added in #95 and #98 (California, Chicago, Milwaukee, Port Huron, Duluth, Lorain) were checked only by oEmbed, YouTube's live listing and a thumbnail, and the Detroit River cam on its title alone. Cam health shows as active (Dec 27), but its latest runs are from Aug 24 to Sep 21: confirm the weekly runs happen, verify cams, and are not all rate-limited. (`devops-sre`)

## Revenue and growth

- **P2** `[revenue]` Community posts: `docs/marketing/campaigns/winter-2026-community-playbook.md` is on main, but its Nov 13 to Dec 11 dates have passed. Re-date it for Jan to Mar (Florida, Gulf and SoCal in season, Great Lakes from March). Before the first post: verify each community's self-promotion rules (unverified when drafted), pick the 3 Facebook groups left as placeholders, and replace the guessed founder story in posts 5 and 8. Owner posts. (`growth-marketer`)
- **P2** `[revenue]` Link partners: verify the 25 prospects in `docs/sales/link-partner-outreach.md` on each business's own site (found via listings only; check the four flagged stale ones first), then the owner sends. Second batch: Louisiana and Florida Atlantic inlets. The emails don't promise a site listing because there's no partners page. Add one only if this converts. (`sales-sponsorships`; owner sends)
- **P3** `[revenue]` Ramp QR flyers: print and post `docs/marketing/print/ramp-flyers-winter-2026.pdf` (46 Florida, Gulf, SoCal and Hawaii launches, `utm_source=flyer`) at ramps and bait shops. Add Great Lakes pages before April. (owner)
- **P3** `[revenue]` Release note for the gust and missing-data fixes (#55, #59): lake verdicts now count gusts in the headline, hourly strip, week and tiles; the ocean headline without a buoy uses forecast gusts; missing live wind, or missing waves on the Great Lakes, now gives CAUTION instead of GO. Copy never promises safety. (`product-marketing-manager`; `marine-data-scientist` check)
- **P2** `[safety]` Legal leftovers: EEA/UK consent approach, sticky-ad label, Amazon disclosure wording. Also from `docs/legal/review-2026-11-branch.md`: an attorney confirms the spot-page disclaimer ("You are responsible for the decision to boat") against the Terms, and the Commons photo credit format and CC BY-SA scope. Smaller items: soften the GO summary "Looks good to boat." (needs `marine-data-scientist`), hedge the GO share text, mention the cookieless `/api/adstat` counts in the privacy policy, and add a rights note and credit field to admin photo uploads. (`legal-compliance`)

## Later (season 2027, April onward)

- **P3** `[safety]` Enforce CSP `frame-src` after two weeks of clean reports (`docs/security/backlog.md`). When `script-src` moves to hashes, recompute them for the inline theme scripts in `index.html`, `account.html` and `admin.html`. (`devops-sre`)
- **P3** `[product]` Launch photos: 129 of 130 have one; find one for Cross Village. Replace weak picks: Rochester (parking lot), Port Clinton (mostly farmland), Middle River (bare trees), Sackets Harbor (grey beach 4.5 km off), Charleston (hazy), Cleveland (dull), Cape May (parking lot), Marco Island (soft aerial). Key Largo and Marathon match their spot only by the uploader's title. Owner photos beat all of these: Admin, Homepage hero, Photo by launch. (`frontend-engineer`)
- **P3** `[product]` The freshness line under the verdict names every buoy that fed it. The API already returns `freshness.buoys`; `FreshLine` in `src/App.jsx` and the launch-facts card still name one station. Display only. (`frontend-engineer`)
- **P3** `[product]` The header location picker truncates long spot names at 390px ("St. Augustin…"). (`frontend-engineer`)
- **P3** `[product]` Auth: on password reset, add a hidden `autocomplete="username"` field so password managers save to the right account; scope link-based sign-in (needs a security design first). (`frontend-engineer`; `security-engineer` review)
- **P3** `[debt]` Verify the Windy water-category cam fallback in production (`fetchWindyCams` category ids were never confirmed; check the `windy` field of `/marine/cams` for a coastal spot with no curated cam). (`backend-engineer`)
- **P3** `[debt]` `public/spots/` holds about 27 MB of photos in git; move them to R2 or Cloudflare Images if the set keeps growing. (`devops-sre`)
- **P3** `[product]` Seasonal cam recheck in May: Little Traverse Bay ferry cam, Superior Watershed Presque Isle stream, and other summer-only feeds. (`webcam-curator`)
