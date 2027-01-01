# shouldiboat.com Roadmap

Last updated: 2026-12-31. Tickets: `/admin#tickets`, seeded from `docs/product/backlog-seed.json` (names in `code` are ticket keys). Smaller leftovers from finished work: `docs/product/FOLLOW-UPS.md`.

## Where we're going

**By April 1, a boater can see the call, see what it's based on, and trust that we'd tell them if we didn't know.**

A GO / CAUTION / NO-GO label no longer sets us apart: at least four other products advertise one, including a western Lake Erie local. What we can own is a call that is easy to check, honest about missing data, and local.

## The big picture

The clickable version, with live ticket progress, is at `/admin#roadmap`. Time runs right to left: start at the lane name and read left. This table is drawn from `FEATURES` in `src/product-map.js` by `node scripts/ontology.mjs --write`. To move a feature, change it there and in the sections below; `npm test` checks they agree.

<!-- lanes:start -->
| ← Later: Make the call mine (Season 2027) | ← Next: Make the call checkable (Jan 11 to Mar 15) | ← Now: Make the call safe (Dec 27 to Jan 10) | Lane |
|---|---|---|---|
|  | P1 Every feed fails safe<br>P1 Ready for spring water | P0 No GO without the data behind it<br>P0 NO-GO alerts proven to send | **Safety & forecast** |
| P2 Alerts that fit the trip<br>P2 My boat, no account needed<br>P2 Last call offline | P1 The checkable call<br>P1 Old or missing data is obvious<br>P1 Honest times, calmer places | P1 Readable in sunlight<br>P1 More launches on coasts we cover | **Product & site** |
| P2 Publish how often we're right | P1 Was this call right?<br>P2 Five sessions with real boaters | P1 Know our traffic and funnel | **Learning** |
| P2 Pro price and plan tests | P1 Three founding sponsors<br>P3 Merch: go or no-go | P0 Paying for Pro works end to end<br>P1 Sponsor kit and outreach<br>P1 AdSense approval | **Revenue** |
| P3 The call on marina sites | P2 "See the call, then check it" |  | **Growth** |
| P3 React and Vite upgrades | P1 One verdict engine<br>P1 Account data is safe<br>P1 Current, repeatable builds<br>P2 One look everywhere<br>P2 Legal review closed out |  | **Tech debt** |
| P3 Lock down embedded content | P2 Someone watches the watchers<br>P1 Agents can read the board | P1 The team runs on schedule<br>P1 Dead cams replaced | **Ops & security** |
<!-- lanes:end -->

## What the team found

| Input | Finding | Evidence |
|---|---|---|
| Safety | Several broken-feed cases can still show GO, and official wave heights written as "ft" are ignored even on a normal day. This outranks everything else. | `docs/forecast/fail-safe-audit-2026-12.md` |
| Competitors | The verdict is now common. Free text alerts and boat-type limits are where rivals lead. | `docs/marketing/competitive-2026-12.md` |
| Boaters (public reviews and forums, **not our users**) | Top complaint: the forecast didn't match the water. Then billing traps, badly timed alerts, missing buoys. | same |
| UX | Of November's top 10 issues, 1 is fixed, 8 are partly fixed and 1 is open: the verdict word is too faint in light mode. | `docs/design/ux-debt-2026-12.md` |
| Reliability | Cam health stopped after Sep 21 and nobody noticed. If NWS is down, NO-GO alerts stop while the cron reports ok. | `docs/ops/reliability-plan.md` |
| Tech debt | 16 items. Two files hold most of the risk. No production dependency advisories. | `docs/engineering/tech-debt-register.md` |

**Our biggest blind spot is our own customers.** We have no traffic baseline and no stored feedback, so everything above except safety is a best guess until the January items land.

## Principles
1. Safety first. Never call GO on missing or stale data; verdict changes need `marine-data-scientist` review.
2. The verdict is the product: fast on a phone, never obscured or influenced by ads or sponsors.
3. Prove what we shipped before building more.
4. Finish before starting: two agent PRs waiting on the owner means no new build.
5. One build in four pays down tech or design debt.
6. Ready by **2027-03-15**; the season starts about April 1.

## Now (Dec 27 to Jan 10)

| # | Pri | Outcome | Tickets | Lead |
|---|---|---|---|---|
| 1 | **P0** | A broken or misread feed can't produce a GO | `read-wave-heights-written-as-ft` (smallest, first), `verdict-no-go-without-rated-hour`, `verdict-no-go-without-marine-text`, `match-marine-text-periods-by-issue-time`, `missing-forecast-layers-are-unknown` (P1) | marine-data-scientist |
| 2 | **P0** | NO-GO alerts are proven to send, and we hear about it when they can't | `prove-no-go-alert-emails-send-from-the-hourly-cron`, `heartbeat-flag-cron-runs-with-no-forecast-data` (raised from P2), `nogo-alerts-check-buoy-readings` (P1) | devops-sre |
| 3 | **P0** | The paid path works end to end | `prove-the-stripe-checkout-to-pro-path-in-production`, and PR #117 for the billing leftovers | backend-engineer, owner |
| 4 | **P1** | The org runs on a schedule and its watchers are proven | `switch-on-the-org-loops`, `restore-the-weekly-guide-writer-and-confirm-cam-health-runs`, `replace-dead-cams-issue-39` | devops-sre, owner |
| 5 | **P1** | The verdict is readable in sunlight | `readable-verdicts` | frontend-engineer |
| 6 | **P1** | We know our traffic and funnel | `baseline-the-ga4-funnel-and-revenue-kpis` (needs owner exports) | revenue-analyst |
| 7 | **P1** | Sponsor outreach can start while marinas set budgets | PR #116 | sales-sponsorships, owner |
| 8 | **P1** | Boaters find a call close to where they launch (owner's ask, Jan 1; only coasts we already cover) | `add-26-florida-and-gulf-launches`, then `cams-and-photos-for-the-new-gulf-launches` and `fill-the-next-coast` | marine-data-scientist |

AdSense re-review (`confirm-indexing-and-request-adsense-re-review`) stays with the owner and doesn't use build time.

## Next (Jan 11 to Mar 15, pre-season)

### Trust the call
- **P1** `trust-states-stale-offline-failed`: a failed refresh or old data is visible where people are looking.
- **P1** `checkable-call`: reading, forecast, age and camera together. Our main answer to rivals and to the top complaint.
- **P1** `honest-times-and-alternatives`: spot-local times, daylight windows, only calmer alternatives. Finishes `show-calmer-nearby-launches-under-caution-and-no-go`.
- **P1** `spring-buoy-gap-state` and `spring-data-readiness-audit-for-all-spots`: ready before the buoys return.
- **P1** `comfort-limits-say-when-data-is-missing`: my boat's limits never say "within" without the data.
- **P1** `correct-wind-exposure-for-huron-and-ontario-launches`.
- **P1** `surface-cold-water-and-offshore-wind-risk-in-spring`.
- **P1** `keep-daily-wind-range-when-daily-forecast-fails`, `wave-floor-from-every-watched-zone`, `use-latest-buoy-wave-value`, `sheltered-spots-without-wave-data`, `dont-cache-failed-point-lookups`; **P2** `decide-policy-for-unknown-forecast-age`, `mark-stale-capped-hours-and-days-on-the-spot-page`, `weekend-email-explains-stale-forecast-caution`, `say-when-water-temperature-is-missing`.

### Listen to customers
- **P1** `store-in-app-wrong-call-reports-with-the-verdict-snapshot`: today it's an email link.
- **P1** `was-this-call-right`: one tap, yes or no, so we can measure accuracy and not just complaints.
- **P2** `run-five-boater-sessions`: five sessions with real boaters before April (kayak, angler, charter, new boater). Test the checkable call and boat limits with them before building further.
- Monthly `/discovery` turns feedback, competitors and UX into at most three roadmap changes.

### Reliability
- **P1** `agents-can-read-the-ticket-board`: without it the build loop can't see status or your comments.
- **P2** `require-green-up-to-date-ci-before-merge` (owner setting), `worker-watches-scheduled-jobs`, `external-uptime-monitor`, `enable-workers-logs-observability`, `email-alert-on-worker-5xx-spikes`.

### Debt burn-down
In this order, one build in four:
1. **P1** `one-source-for-verdict-thresholds`
2. **P1** `delete-account-removes-email-from-built-pages-and-requests` (privacy), `billing-and-prefs-write-race`
3. **P1** `current-node-and-reproducible-deploys`, `move-contact-email-out-of-source` (owner picks the address)
4. **P2** `one-verdict-test-suite-across-headline-hourly-tiles-and-emai`, `lint-and-coverage-gate`
5. **P2** `one-shell-for-static-pages`, `one-token-source-and-dead-css`, `wet-hands-targets`
6. **P2** `paginate-kv-lists`, then split `conditions.js` and `auth.js` one slice at a time

| Tracked weekly | Dec 27 | Mar 15 target |
|---|---|---|
| Feeds with a fail-safe gap | 9 of 23 | 0 |
| November UX top 10 fixed | 1 | 10 |
| Verdict labels under 4.5:1 contrast | several | 0 |
| Files over 800 lines | 4 | 2 |
| Unused CSS classes | 36 | 0 |
| Dev dependency advisories | 8 | 0 |

### Revenue and growth
- **P1** `sign-three-founding-sponsors`: 3 signed before April 1.
- **P2** `write-positioning-see-the-call`, then the community posts campaign. Don't promote NO-GO alerts until item 2 above is proven.
- **P2** `resolve-remaining-legal-review-items`. Merch go/no-go on Feb 15, no spend before.

## Later (season 2027)
- **P2** `alerts-that-fit-the-trip`: days, times and window length; then assess text or push.
- **P2** `my-boat-without-an-account`: may add caution, never relax a verdict.
- **P2** Last verdict offline, clearly marked as old.
- **P2** Monthly accuracy report from customer answers against observations, published once it's sound.
- **P2** Pro conversion and yearly-plan experiments, once there's a baseline.
- **P3** Marina widget, only if a marina asks during sponsor outreach.
- **P3** Enforce CSP `frame-src`; `react-and-vite-major-versions`; `delete-merged-branches`.

## RICE for the discretionary bets
Estimates without traffic data; rescore after the January baseline. Score = reach (1-10) x impact (0.5-3) x confidence / effort (weeks). Safety and verification work isn't ranked; it goes first.

| Bet | R | I | C | E | Score |
|---|---|---|---|---|---|
| Readable verdicts | 10 | 1 | 0.9 | 0.5 | 18.0 |
| Honest times and alternatives | 8 | 2 | 0.8 | 1 | 12.8 |
| Stale, offline and failed states | 7 | 2 | 0.8 | 1 | 11.2 |
| Checkable call | 8 | 2 | 0.7 | 1.5 | 7.5 |
| Stored wrong-call report + one tap | 6 | 2 | 0.8 | 1.5 | 6.4 |
| Sponsor kit and outreach | 4 | 3 | 0.5 | 1 | 6.0 |
| Spring buoy-gap state | 5 | 1 | 0.7 | 0.75 | 4.7 |
| One shell for static pages | 7 | 1 | 0.6 | 1 | 4.2 |
| My boat without an account | 5 | 2 | 0.5 | 2 | 2.5 |
| Alerts that fit the trip | 3 | 2 | 0.5 | 2 | 1.5 |
| Merch | 2 | 0.5 | 0.5 | 3 | 0.2 |

Cut first if capacity runs short: merch, alert controls, my boat, static-page shell.

## Not doing
- New regions before the spring readiness audit is done.
- A numeric score or confidence percentage we can't back with measured accuracy.
- Chat features, routing, charts or model maps. Windy and PredictWind do those well.
- More SEO page volume until AdSense approves.
- Paywalling safety information: verdicts and NO-GO alerts stay free.
- A framework rewrite or native app.
