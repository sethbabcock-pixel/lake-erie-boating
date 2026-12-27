# Reliability plan: shouldiboat.com

Owner: devops-sre. Drafted 2026-12-27. Companion to `monitoring.md` (what exists and the runbook).
Sizes: S = under a day, M = 1-3 days, L = more.

## State on 2026-12-27 (~13:40 UTC)

- `uptime.yml` merged ~13:30 UTC, **0 runs so far**, so it is unproven. `/api/health` said `never` (normal before the first hourly cron). Recheck after 14:00 UTC.
- Cam health, last run 2026-09-21. **Known:** 15 runs, all up to that date; `main` had no commit between 07-20 and about 10-22, past GitHub's 60-day limit; `cams-coastal-review-2026-11.md` recorded `disabled_inactivity` on 11-09; the API now says `active`; no scheduled run since. **Inferred:** GitHub auto-disabled it in late September and it was re-enabled some time after 11-09. **Unknown:** when. If before 12-21, at least one Monday run is missing for another reason.
- **Test:** the next slot is Mon 12-28 13:00 UTC. Past runs started up to 6.5 h late, so check after 20:00 UTC. No run: disable and re-enable the workflow, or change its `cron:` line (owner).
- Issue #39 (DEAD cams) has been open since 08-24 with no comments. An alert with no assigned responder does nothing.
- Apart from merge-day activity, `main` was last pushed 11-11: 46 quiet days, 14 short of GitHub disabling **both** monitors. It will happen again in the next quiet spell.

## 1. Coverage map

| Failure | Detected today? By what, how fast | Gap |
|---|---|---|
| Site down | Uptime: home 200, 15-min schedule (GitHub may delay or drop runs) | Unproven; blank page from broken JS passes |
| API slow or 5xx | Uptime: one spot, 25 s timeout with 2 retries | No latency record; one lake only |
| Worker exceptions | KV `ops:worker-error`, shown on `/admin` | No alert, no rate |
| Cron dead | `/api/health` 503 after 135 min, seen by Uptime | Depends on Uptime running |
| Cron throws | Admin email at once (max 1 per 6 h), plus health | Email path is Brevo itself |
| Cron OK but no data (NWS down) | **No**: heartbeat says ok, no alerts are sent | Missed NO-GO alerts, silent |
| Emails all failing | `email_failing` on the next run that sends | Quiet hours hide it; partial failure and non-cron mail only logged |
| Brevo quota, bounces, spam | **No** (Brevo dashboard only) | No bounce or quota check |
| NWS outage | **No**: API still answers 200; verdict drops to CAUTION or no-call | Probe (section 4) |
| Stale-but-200 NWS data | Users see it (GO capped at 18 h); nobody is told | Probe |
| NDBC outage or silent buoy | **No**; a hanging NDBC adds up to 12 s per station tried | Probe |
| Windy / cam hosts | Weekly cam health (see above); Windy: **No** | Stopped for 3 months unnoticed |
| Stripe webhook | Admin email only when a subscription lookup fails 3 times | Bad signature or missing secret is silent here; rely on Stripe's own failure emails (setting not verified) |
| KV quota | Read failure: `kv_error`. Write failure: heartbeat goes `stale` | Cause mislabelled; no usage warning |
| Certificate / domain expiry | Only once expired (curl fails) | No advance warning; domain auto-renew not verified |
| Scheduled workflow stops | **No** | Section 3 |
| Bad deploy | CI on PR and push; Uptime afterwards | CI on push does not block Workers Builds; no post-deploy smoke test; branch protection not verified |

## 2. SLOs (rolling 30 days, free tooling)

| # | SLO | Target | Measured from |
|---|---|---|---|
| 1 | Home and conditions API answer 200 | 99.5% of completed Uptime runs | Actions run history |
| 2 | Alert cron healthy (`/api/health` 200) | 99% of runs; no failure over 3 h between 09:00 and 23:00 UTC | Uptime runs and issues |
| 3 | Conditions current (`alertsOk` true, forecast age under 1080 min) | 98% of probe runs | Feed probe |
| 4 | Conditions response time | 95% under 8 s | Probe `time_total` |
| 5 | No GO on stale or missing alert/forecast data | 100%, no budget | Probe; any breach is SEV1 |

Failures are counted per step, so a heartbeat failure does not burn SLO 1. Fewer than 1,000 completed runs in 30 days means the sample is too thin: report it, do not claim the number.
An upstream outage does not burn budget if the site degraded correctly (no false GO); record it separately.

**Error-budget rule** (checked in `/weekly-review`):
- Over 50% spent: each deploy needs a written rollback step; reliability ticket goes to the top of the queue.
- 100% spent: only reliability, security and safety fixes merge until the window recovers. Only the owner may override, noted on the PR.

## 3. Who watches the watchers

GitHub cannot be trusted to report that GitHub stopped running. Use the Worker, which already has an hourly cron and admin email.

1. **Worker watches GitHub (M).** Once a day, GET `https://api.github.com/repos/sethbabcock-pixel/lake-erie-boating/actions/workflows/<file>/runs?per_page=1` (public, no token) for `uptime.yml`, `feed-health.yml`, `cam-health.yml`. Alert if the newest run is older than 3 h, 8 h and 9 days respectively. A 403/429 (shared-IP rate limit) is "unknown"; alert only after 3 unknown days. Use a generic User-Agent (`shouldiboat-monitor`).
2. **GitHub watches the Worker** (exists): `/api/health`.
3. **Outside both (S, owner):** a free external monitor on `/` and `/api/health`, emailing the owner. Covers both failing together.
4. **Weekly review** lists last-run time of every scheduled job (including the guide-writer, already known to be failing) and every open `uptime`, `feed-health`, `cam-health` issue older than 7 days.

An issue does not wake an agent. Autonomy needs a scheduled triage session (owner sets up) that reads open alert issues daily.

## 4. Feed-health probe

**Built** as `scripts/check-feeds.mjs` and `feed-health.yml`. Where it differs from the design below, the script is right: a failing check is confirmed by a second try 10 minutes later in the same run, not by the next run 3 hours later, so no state is stored; and all feeds share one issue. One clean run closes the issue, `degraded` never opens one, requests time out at 25 s without their own retries, Windy is checked every run, and there is no `skipped` state. The false-GO check covers three spots, and counts a GO with no forecast age or no hourly rows. The 72-hour single-station rule isn't built.

`.github/workflows/feed-health.yml` running `scripts/check-feeds.mjs`. Schedule `41 */3 * * *` plus manual. Permissions `contents: read`, `issues: write`.

Request rules: `User-Agent: shouldiboat-feed-probe (https://shouldiboat.com)` (no personal address), 15 s timeout, 2 retries 20 s apart, sequential, about 20 requests per run. Each check yields `healthy`, `degraded`, `down`, or `skipped`.

`NWS=https://api.weather.gov`, `SITE=https://shouldiboat.com`. Age = now minus the timestamp, in minutes.

| Check | Request | Healthy | Degraded | Down |
|---|---|---|---|---|
| NWS points | `$NWS/points/41.46,-82.71`, `$NWS/points/25.765,-80.135` | 200 with `properties.forecastGridData`, `forecast`, `forecastHourly` | one point fails | both fail |
| NWS grid | the `forecastGridData` URL from each point | `properties.updateTime` age under 720; `windSpeed.values` non-empty | age 720-1079, or `updateTime` missing | non-200, empty, or age 1080+ (code's `forecastMin`) |
| NWS hourly | the `forecastHourly` URL from each point | 24+ `properties.periods`, `updateTime` age under 720 | 720-1079 or missing | non-200, under 24, or 1080+ |
| Alerts | `$NWS/alerts/active?zone=LEZ144,LEZ143` and `?point=41.46,-82.71` | 200 with a `features` array (**empty is healthy**) | one fails | both fail |
| Marine text | `$NWS/products/types/NSH/locations/CLE`, `.../CWF/locations/MFL` | newest `@graph[0].issuanceTime` age under 720, and `$NWS/products/{id}` has `productText` | age 720-1439 | non-200, empty, or 1440+ |

Do **not** probe `$NWS/zones/marine/{zone}/forecast` as a health signal: it returned 404 for LEZ144 today and the code falls back to the text product.
NSH only, December to April: an old or empty Great Lakes product is `skipped` if CWF is healthy (ice season; confirm the office's schedule with marine-data-scientist).

**NDBC** `https://www.ndbc.noaa.gov/data/realtime2/{id}.txt` (send `Range: bytes=0-2047`, accept 200 or 206). First non-`#` line; columns 1-5 are UTC time. Fresh = age under 180 (the code's skip limit) and at least one of WSPD (col 7), GST (8), WVHT (9) is not `MM`.

- Year-round canaries: `THLO1`, `SBIO1`, `VAKF1`, `41009`, `WPOW1`, `GISL1`, `LJAC1`. All were reporting today.
- Healthy: 5+ fresh. Degraded: 3-4. Down (feed outage): 2 or fewer.
- A single silent canary is listed in the run summary; raise it only after 72 h, as SEV4.
- Seasonal buoys match `^45\d{3}$` (`isSeasonalBuoy` in the code). Never alert on them November to April: today 45005 and 45167 are 404 and 45164 and 45176 are stale since 11-18. May to October, list silent ones weekly; do not page.

**Our API**: `$SITE/marine/conditions?spot=sandusky`, `?spot=miami`, `?spot=seattle`, and `$SITE/marine/conditions?summary`.

| Field | Healthy | Degraded | Down |
|---|---|---|---|
| HTTP, time | 200, under 8 s | 8-25 s | non-200 or over 25 s |
| `alertsOk` | `true` | `false` at one spot | `false` at all three |
| `freshness.forecastAgeMinutes` | under 720 | 720-1079, or `null` | 1080+ |
| `recommendation.noData` | `false` | `true` at one spot | `true` at two or more |
| `freshness.stale` | empty or `buoy` only | contains `forecast` | n/a |
| `hourly` length | 24+ | under 24 | 0 |
| summary `spots[]` | under 5% with `level` or `windKt` null | 5-20% | over 20% |

`freshness.buoy: null` is not a fault (normal in winter). `null` wave height on a few summary spots is normal.
**Invariant (SEV1 at once):** `recommendation.level == "GO"` with `alertsOk false`, `noData true`, or forecast age 1080+.

**Windy (once a day):** `$SITE/marine/conditions/cams?lake=probe&lat=41.46&lon=-82.71&fresh=1`. `windy` starting `ok:` is healthy; `error` or `no-key` is degraded (SEV4).

**Avoiding false alarms:** open an issue only when the same check is `down` on 2 consecutive runs or `degraded` on 3 (the invariant is immediate). Keep state in the issue body or an Actions cache, not commits. One issue labelled `feed-health` per upstream, commented only on state change, closed after 2 healthy runs. Label it `upstream` when NOAA fails but the site degrades correctly. Reuse the bot-only dedupe pattern in `uptime.yml`. Put no response text into workflow commands. Unit-test the classifier with fixtures, including winter 404s.

## 5. Incidents

| Level | Meaning | Start within |
|---|---|---|
| SEV1 | False GO, site down, user data or payment exposure | at once |
| SEV2 | NO-GO alerts not sending, conditions broadly degraded, paid access wrong | 4 h |
| SEV3 | One upstream or region degraded, correctly shown | 1 day |
| SEV4 | Cams, one buoy, cosmetic | weekly review |

First responder: `devops-sre`. Hand off: verdict or data to `marine-data-scientist`; auth, payments, data to `security-engineer` (and `backend-engineer` for the fix); cams to `webcam-curator`; user replies drafted by `customer-support`. These response times are targets: nothing meets them unless the triage session in section 3 exists and the owner reads email.

| Agent may do alone | Owner only |
|---|---|
| Read-only probes, logs and run history | Merge, push to `main`, roll back in Cloudflare |
| Open or update issues and tickets, write the postmortem | Secrets, dashboards (Cloudflare, Brevo, Stripe, registrar) |
| Prepare a revert or fix PR and run `/release-review` | Enable, disable or dispatch workflows |
| Draft user or vendor messages | Send anything; change SLOs or override the budget rule |

Postmortem for every SEV1 and SEV2: `docs/ops/incidents/<date>-<slug>.md`. Missed NO-GO alerts count as user impact.

## 6. Ranked gaps

| Rank | Gap | Size |
|---|---|---|
| 1 | NWS outage means no verdicts and no NO-GO alerts while the heartbeat says ok (ticket `heartbeat-flag-cron-runs-with-no-forecast-data`) | S |
| 2 | No watcher for stopped workflows; prove Uptime runs, check Cam health 12-28, add external monitor | S, then M |
| 3 | No feed or freshness monitoring (section 4) | M |
| 4 | No responder: alerts are not triaged (#39); set up daily triage | S |
| 5 | Worker errors alert nobody; Workers Logs off (`enable-workers-logs-observability`) | S, then M |
| 6 | Single-spot responses are not edge-cached by the Worker, so NOAA slowness reaches users. Any stale fallback must never serve a stale GO (marine-data-scientist review) | M |
| 7 | No post-deploy smoke test; require CI on `main`; confirm rollback steps | S |
| 8 | Stripe webhook and Brevo delivery failures mostly silent | M |
| 9 | No warning for certificate or domain expiry, KV quota | S |
