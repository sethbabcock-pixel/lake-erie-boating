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
   - #71 (webhook dedupe, tombstones) is superseded by #58, #62, #66, #74 and #78, already on `main`: close it.
   - #53's webhook half (require `purpose=adfree`, multi-`v1` signature rotation, paid/async gate) is also on `main`. Close it, but first port the three pieces that are only in #53 onto current `main` as a fresh PR (it won't rebase cleanly):
     - The admin comp toggle: record who comped a member and when (`comp.by`/`comp.at`, admin views only), "Pro (paid)" vs "Pro (free comp)" labels, and a warning on paying members that the switch doesn't stop Stripe charges.
     - Clear `stripeSubId` when the recorded subscription is deleted, so a former subscriber shows as Free and can be comped. This must fit `main`'s "switch to a second live subscription" logic.
     - `MONETIZATION.md` sections: "Stripe Dashboard settings" (webhook events, customer portal, Smart Retries, receipts) and "Giving someone free Pro (comps)".
2. **P0** `[revenue]` Prove the paid path: webhook secret and Pro price IDs set, one real checkout grants Pro, no failing webhook deliveries. (`backend-engineer`; owner action)
   - As of Nov 7 the Stripe account was **not activated** (charges and payouts off, business details never submitted) and production ran on **test** keys, so visitors saw "Go Pro" but real cards were declined. Test mode itself was set up correctly.
   - Owner steps, in order: (a) activate the account in the Stripe Dashboard; (b) in live mode, create the Pro price, the webhook to `https://shouldiboat.com/stripe/webhook` with `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `customer.subscription.updated` and `customer.subscription.deleted`, the customer portal (cancel and update card), Smart Retries with cancel-after-failure, and receipts; (c) put the live `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` and `STRIPE_PRICE_ID` (plus `STRIPE_PRICE_ID_YEARLY` if used) into Cloudflare Worker secrets; (d) buy Pro with your own card, then refund and cancel it.
   - Owner decisions: price ($2.99/mo in test mode vs the $4.99/mo plus $29.99/yr suggested in `MONETIZATION.md`), and whether to hide "Go Pro" until live (deleting `STRIPE_SECRET_KEY` in Cloudflare turns billing off).
   - Cleanup: remove the test-mode `api.stripe.com` network secret from the "ascentia" Claude environment; every session there can use it.
3. **P0** `[safety]` Prove NO-GO alert emails send from the hourly cron, then add cron heartbeat and uptime alerts. (`devops-sre`)
4. **P1** `[data]` Baseline the funnel (`spot_view`, `signup_gate_view`, `signup_gate_click`, `subscribe_click`, `share_verdict`, `wrong_call_click`) from GA4, AdSense and Stripe exports. (`revenue-analyst`; blocked on owner)
   - Owner action that removes the blocker: connect Google Search Console and GA4 to Claude in claude.ai connector settings, so agents read them directly instead of waiting for exports.
   - Gap: the static guide pages (`public/guides/*.html`) set Consent Mode but never load GA4, so guide visits from SEO and community posts are invisible in GA4. Add the same consent-gated tag as the app. (`frontend-engineer`; `security-engineer` review, since it adds a script to pages)
5. **P1** `[revenue]` AdSense: confirm Search Console indexing, then request re-review. The site-side fixes are live: region-page intros, https and `.html` redirects, canonicals, and IndexNow submission (Nov 8). Owner checklist: (a) URL Inspection on `/carolina` shows a last crawl on or after Nov 8, (b) the "Crawled – currently not indexed" list is mostly `/spot/*` pages, then (c) AdSense, Sites, Request review. If guides or region pages appear in (b), send the list to `seo-content-strategist` before resubmitting. (`seo-content-strategist`; owner action)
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

### Tech debt
- **P2** `[debt]` Split `functions/marine/conditions.js` (about 2,700 lines: spot data, fetchers, verdict engine) behind the tests above, with no behavior change. (`backend-engineer`)
- **P2** `[debt]` Split `functions/auth.js` (about 1,700 lines) into auth, billing, admin and email. (`backend-engineer`; `security-engineer` review)
- **P2** `[debt]` Restore scheduled jobs: add the repo to the failing weekly guide-writer task (owner action), and confirm Cam health is still enabled. (`devops-sre`)

### Revenue and growth
- **P1** `[revenue]` Founding-sponsor outreach, target 3 signed before April 1. (`sales-sponsorships`)
- **P2** `[revenue]` Community posts: `docs/marketing/campaigns/winter-2026-community-playbook.md` is on main, but its Nov 13 to Dec 11 dates have passed. Re-date it for Jan to Mar (Florida, Gulf and SoCal in season, Great Lakes from March). Before the first post: verify each community's self-promotion rules (unverified when drafted), pick the 3 Facebook groups left as placeholders, and replace the guessed founder story in posts 5 and 8. Owner posts. (`growth-marketer`)
- **P2** `[revenue]` Link partners: verify the 25 prospects in `docs/sales/link-partner-outreach.md` on each business's own site (found via listings only; check the four flagged stale ones first), then the owner sends. Second batch: Louisiana and Florida Atlantic inlets. The emails don't promise a site listing because there's no partners page. Add one only if this converts. (`sales-sponsorships`; owner sends)
- **P3** `[revenue]` Ramp QR flyers: print and post `docs/marketing/print/ramp-flyers-winter-2026.pdf` (46 Florida, Gulf, SoCal and Hawaii launches, `utm_source=flyer`) at ramps and bait shops. Add Great Lakes pages before April. (owner)
- **P2** `[revenue]` Merch go/no-go on Feb 15; no spend before then. (`merch-manager`)
- **P2** `[safety]` Admin hygiene: before adding any address to `ADMIN_EMAIL`, check KV for an existing `user:<address>`. If a password account exists, have the person use "Forgot password" or sign in with Google first. That covers the one gap #76 can't close in code: an account someone else confirmed before the address was listed. Put this rule in `docs/ops/`. (`devops-sre`)
- **P2** `[safety]` Legal leftovers: EEA/UK consent approach, sticky-ad label, Amazon disclosure wording. (`legal-compliance`)

## Later (season 2027, April onward)
- **P2** `[product]` Offline and weak-signal mode: last verdict shown with its age, never presented as current. (`frontend-engineer`)
- **P2** `[data]` Monthly verdict-accuracy review from wrong-call reports against observations. (`marine-data-scientist`)
- **P2** `[product]` Craft-aware explanations (kayak/SUP, small boat, offshore), same verdict logic. (`product-manager`)
- **P2** `[revenue]` Pro conversion and yearly-plan experiments once there is a baseline. (`growth-marketer`)
- **P3** `[debt]` Shared header, footer and theme for guides, about, advertise and legal pages; retire `public/adtest.html` if `/admin#ads` covers it. (`frontend-engineer`)
- **P3** `[debt]` Split `src/App.jsx`, `src/styles.css` and `scripts/test-billing.mjs` as they are touched. (`frontend-engineer`)
- **P3** `[safety]` Enforce CSP `frame-src` after two weeks of clean reports (`docs/security/backlog.md`). (`devops-sre`)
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
