# Fail-safe audit: can a broken feed still show GO?

2026-12-27 · `marine-data-scientist` · read-only audit of `main` at 5b0c684.

**Yes, in several ways.** This breaks standing rule 1 (never call GO on missing or stale data). Alerts are handled safely; the forecasts and the marine text are not.

"Tested" means reproduced against the real code with every network call stubbed. Findings 1 to 12 were not seen live: on Dec 27 all feeds were healthy. Finding 13, added after the audit, is live today. Line numbers are in `functions/marine/conditions.js` unless noted.

| # | Severity | How GO gets through | Where | Evidence | Ticket |
|---|---|---|---|---|---|
| 1 | High | **Marine text fails, or its zone isn't found.** The open-water wave floor returns silently, and the text's age is never checked. | 1255, 1504, 2357, 2540-2549 | Tested. Sandusky, grid 0.7 ft, text 4-6 ft: NO-GO with the text, GO without it on page, tile, week, digest and GO email. Calm text 72 h old: GO, no warning. | `verdict-no-go-without-marine-text` |
| 2 | High | **Hourly forecast fails, grid is fine.** Gusts and storms only reach the headline through hourly rows. | 408, 449, 1991, 2564-2593 | Tested. Thunderstorm, and separately a 28 kt gust: page GO while the tile says NO-GO. | `verdict-no-go-without-rated-hour` |
| 3 | High | **Text misread before 6 AM.** Between a new early-morning issuance and 6 AM local, TODAY is pinned to the previous night, so daytime gets TONIGHT's waves. | 1513-1525, 2441 | Tested. 5 AM EST, TODAY 4-6 ft, TONIGHT 1 ft: hours from 6 AM read GO and the digest offers "6am-9pm". The digest runs at 10:00 UTC, 5 AM Eastern in winter. | `match-marine-text-periods-by-issue-time` |
| 4 | High | **All NWS forecasts and text fail, one calm buoy reports.** | 2021-2036 | Tested. Page GO; only reason: "Waves ~0.7 ft, manageable". | `verdict-no-go-without-rated-hour` |
| 5 | Medium | **Grid fails, daily wind and text work.** Missing gusts aren't mentioned. | 586, 2593, 2606 | Tested. Real gust 28 kt: page GO. | `verdict-no-go-without-rated-hour` (lake, ocean); `missing-forecast-layers-are-unknown` (sheltered) |
| 6 | Medium | **Sheltered water with wind but no waves.** The no-waves rule skips 31 sheltered launches. | 1801, 2027-2036 | Tested. | `sheltered-spots-without-wave-data` |
| 7 | Medium | **Newest buoy row has no wave value.** Only the first row is read. | 319 | Tested. A 5.9 ft reading 30 min old is ignored. | `use-latest-buoy-wave-value` |
| 8 | Medium | **Calm buoy just under 2 h old overrides a rougher forecast.** | 2007, 2602, 2629 | Tested. Page GO, current hour and tile CAUTION. | `verdict-no-go-without-rated-hour` |
| 9 | Medium | **Missing fields read as harmless.** No update time counts as current; missing rain as 0%; missing gusts ignored. | 431, 1851-1856, 2011, 2323, 2549 | Tested (update time, gusts). | `missing-forecast-layers-are-unknown` |
| 10 | Low to medium | **A brief outage is saved** for searched points: "not marine" for 7 days, a default office for 60 days. | 1347, 1408-1409 | Tested that both records are stored and outlive recovery. That the wrong office then triggers #1 is inferred. | `dont-cache-failed-point-lookups` |
| 11 | Low | **An open tab keeps its GO.** The homepage doesn't refresh or show an age. | `src/App.jsx:499`, `src/Landing.jsx:676`, `src/summary.js:11` | Code reading only. | `trust-states-stale-offline-failed` |
| 12 | Low | **Alerts edge cases.** An old 200 response counts as checked; with alerts down, days beyond 48 h can stay GO (deliberate). | 924-928, 1072, 1098-1102 | Code reading only. | Watch; no ticket yet |
| 13 | High | **Official waves written as "ft" aren't read.** `periodWaveFt` matches only "feet" and "foot", so the wave floor is skipped even when every feed is healthy. Also reported in PR #131, which estimates about 20 spots. | 1434 | Pattern checked against live text: "Seas 3 to 4 ft" (AMZ364, Tybee) reads as no waves. Effect on verdicts not measured yet. | `read-wave-heights-written-as-ft` |

## Recommended fix order

0. **Read "ft" as well as "feet"** (13). It's the smallest fix, and like 3 it needs no broken feed. It can also make a call more permissive where the text fills in missing grid waves, so compare every spot before and after.
1. **GO only if the current hour is rated GO** (the rule GO emails already use, line 2425). By code reading this closes 2, 4 and 8 on the page, and 5 on lake and ocean spots. The 31 sheltered launches still need missing gusts to cap the call (`missing-forecast-layers-are-unknown`). It doesn't help when only the daily forecast is missing (`keep-daily-wind-range-when-daily-forecast-fails`). It only adds caution.
2. Missing, unparsed or stale marine text caps the call at CAUTION and says why (1).
3. Match text periods by name and issue time (3).
4. Findings 6, 7, 9 and 10, each with a test that fails first.

Each fix needs tests on every surface: headline, hour strip, tile, week, digest window and GO email.

## What already fails safe

- **Alerts down, forecast up:** page, tile and the next 48 h go to CAUTION; digest windows and GO emails are withheld.
- **Everything down:** NO DATA.
- **Old data:** buoys 2 to 3 h old and forecasts 18 h or older cap the call at CAUTION.
- **No lake buoys (normal in winter):** GO is possible on the forecast alone, and the page says so. That leans fully on fixes 1 to 3.

## Limits of this audit

Live feed behaviour wasn't tested. The feed-health probe checks for GO on missing alerts, missing data or an old forecast, but it can't see findings 1 to 3 and 5 to 9, because the API doesn't say which feed was missing. Adding that to the `freshness` block should be part of fix 2.
