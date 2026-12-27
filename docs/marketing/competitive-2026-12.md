# Competitive scan and public-feedback review, December 2026

Prepared 2026-12-27 by product-marketing-manager, as outside evidence for the roadmap.

**How to read this**
- [O] = page opened and read. [S] = seen only as a search-result summary; re-check before quoting publicly.
- Complaints are **proxy feedback from other products' users and public forums, not from our users.** Counts are rough, not a survey, and skew to whatever search surfaces.
- Prices are as listed on the day, mostly US App Store, and often do not state the billing period. No competitor was installed or tested. "Not stated" means the pages read did not say, not that the feature is absent.

## Verdict
**A GO / CAUTION / NO-GO label no longer sets us apart.** At least four other products advertise one, including a Lake Erie local. What is still open to us is a call a boater can check in seconds (reading, forecast, camera, age of each), free NO-GO email alerts, and local launch-level detail. Say "see the call, then check it", not "we give you a verdict".

## 1. Direct verdict rivals

| Product | For | How it answers | Worth learning | Price | Offline / alerts | Age and confidence |
|---|---|---|---|---|---|---|
| Boat or Nope ([site][bon] [O], [company release, Dec 21][bonpr] [O]) | US boaters; 8,500+ harbors incl. Great Lakes ports (company claim) | Boat / Caution / Nope tuned to the boat, plus Incomplete | Boat presets and own limits; best window; source readings visible; marina widgets | Not stated | Offline not stated; tracks NWS marine warnings | Stale or missing wave feed gives Incomplete or caps at Caution |
| SeaLegs AI ([site][sl] [O], [App Store][slas] [O]) | Trip planners, offshore anglers | GO / CAUTION / NO-GO per day, up to 10 days | Trip-specific verdict; alert when the forecast changes; "silent when it doesn't" | Free; Plus $5.99 or $49.99, Pro $9.99 or $79.99 | Offline not stated; push | Shows a confidence score |
| BoatNGo ([App Store][bng] [O]) | Small-boat owners, anglers | Daily score plus GO / CAUTION / NO-GO | Hull style and length feed the score; inlet currents | Free with limits; $59.99/yr | Offline not stated; alerts in Pro | Says to recheck before departure |
| Western Basin Daily ([how it works][wbd] [O]) | Western Lake Erie, by boat length | GO / CAUTION / NO-GO / No data per zone, from NWS forecast | Headline needs 4+ good hours in a row; public source-status list | Not stated | Not stated | Hides ratings when data is over 6 hours old |
| BoatCast ([Google Play][bc] [S]) | General boaters | Good / Fair / Poor with reasons | Plain-language reasons | Unverified | Unverified | Unverified |

## 2. Tools boaters use and interpret themselves

| Product | For | How it answers | Worth learning | Price | Offline / alerts | Age and confidence |
|---|---|---|---|---|---|---|
| Windy.com ([App Store][wc] [O]) | Weather-literate users | Raw model maps | Time slider, model layers | Premium listed $2.99 / $24.99 / $29.99 | Offline not stated; custom wind alerts | Model choice; a reviewer warns the display can look exact |
| Windy.app ([App Store][wa] [O]) | Wind sports, sailing, fishing | Raw forecast per spot | Wind, gust and wave alerts; setting an alert favorites the spot | $9.99 to $164.99 | Offline mode; push | Model choice; age not stated |
| PredictWind ([App Store][pw] [O]) | Cruisers, sailors | Raw models, departure and routing tools | Alerts on your own conditions | Free; Basic $29/yr, Standard $249/yr, Pro $499/yr | Separate [Offshore app][pwo] [S] stores data; alerts yes | Multiple models |
| Windfinder ([App Store][wf] [O]) | Wind sports, boaters | Raw forecast plus station readings | Alerts for calm days as well as windy | Plus $1.99/mo or $12.99/yr | Offline not stated; alerts in Plus | Age display not stated |
| Buoyweather ([App Store][bw] [O]) | Offshore anglers, boaters | Raw marine forecast | Long range as the paid line | Premium $14.99/mo, $79.99 to $95.99/yr | Not stated | Not stated |
| FishWeather, WindAlert family ([App Store][fw] [O]) | Anglers | Station readings plus forecast | **Free** wind alerts by email, text or in-app | Paid tiers up to $179.99 | Offline not stated | "Real-time"; no age figure stated |
| Savvy Navvy ([App Store][sn] [O]) | Navigation and passage planning | Route plus departure comparison | Departure-time comparison | $99 to $169 | "Improved offline support" | Not stated |
| Navionics / Garmin Boating ([App Store][nv] [O]) | Chart users | Charts, weather and buoys as layers | Downloaded areas | $49.99/yr US and Canada | Offline charts | Not stated |
| BoatUS app ([App Store][bus] [O]) | Members (towing) | Conditions and tides, 5 days | Pick your own buoy and tide station | Free | Small craft advisories | Not stated |
| GLOS Seagull and Seagull Coast ([Seagull][sg] [O], [Coast][sgc] [O]) | Great Lakes boaters, anglers, paddlers, swimmers | Buoy data and hazard information; no verdict stated | **Free** threshold alerts by text, in-app or email | Free (Seagull); Coast not stated | Offline not stated | Real-time and delayed data |
| NWS marine forecasts ([Great Lakes text][nws] [S], [tabular trial][cle] [S]) | Everyone; the official source | Text and experimental tables, advisories | It is the baseline boaters cross-check | Free | Not reviewed | Issue time (not verified on page) |

**Deep Zoom** (named in the brief): no product by that name was found. Unverified; the owner should supply a link.

### Where we win and lose
| | Us (from our code and docs) | How to talk about it |
|---|---|---|
| Win | Verdict with reasons, no account needed; cams beside it; NO-GO email alerts and daily email free with an account | "The call, the reason, and a look at the water where we have a camera." Do not promote alerts until Now #3 proves they send. |
| Win | Data age and stale notice already shipped (`src/App.jsx`) | "You can see how old the reading is." |
| Lose | Alerts are email only; Seagull and FishWeather advertise free text alerts | Do not claim "instant alerts". |
| Lose | No offline view; limits need sign-in and only flag, not tune, the call | Say nothing until shipped. |
| Lose | Coverage and models far thinner than Windy or PredictWind | Do not compete on maps. "Use them to dig in; use us to decide what to check." |

## 3. What people complain about or ask for (proxy feedback)

| Theme | Approx. sources | Evidence | Confidence |
|---|---|---|---|
| A. Forecast did not match the water, waves most of all | 9 | [Lake Erie app review: forecast wind wrong at Vermilion, turned back][leb] [O]; [PredictWind reviews][pw] [O]; [Windfinder reviews][wf] [O]; [Buoyweather reviews][bw] [O]; [Windy forum][wfp] [O]; [Walleye.com][wal] [S]; [Michigan Sportsman][ms] [S]; [Cruisers Forum, Lake Michigan][cf] [S]; [The Hull Truth][tht] [S] | High |
| B. Price, paywall and billing friction | 7 | [Savvy Navvy trial charge][sn] [O]; [PredictWind hard to cancel][pw] [O]; [FishWeather paid access failed][fw] [O]; [Windy "free items removed"][wfr] [S]; [Windy Trustpilot][wtp] [S]; [Navionics price rise][nvp] [S]; [Windfinder Plus][wfs] [S] | High |
| C. Alerts wrong, confusing or at bad times | 4 | [Windy alert text "10-75 mph"; staff said it was the user's set range][wa1] [O]; [PredictWind alert fires on a single hour][pw] [O]; [Windy alert never arrived][wa2] [S]; [Windy Lookout, wants alert times][wl] [S] | Medium |
| D. Buoy missing or not yet deployed, no wave reading | 3 | [Lake Erie app review: no waves for my area][leb] [O]; [Walleye.com asks where 45005 is][w45] [S]; [Walleye.com on late buoy deployment][w45b] [S]. Context: [45005 history is May to October][ndbc] [S]; [2025 report of network funding risk][mlive] [S] | Medium |
| E. Need the last forecast with no signal | 3, all Windy | [Request 1][off1] [O]; [kayaker request][off2] [O]; [offline forecast not visible][off3] [S] | Medium-low |
| F. Ads in the way, or shown to payers | 2 | [Windfinder accidental taps][wf] [O]; [FishWeather ads while paying][fw] [O] | Low |
| G. Sources disagree; which one to trust | 3 | [The Hull Truth][tht] [S]; [Walleye.com blending sites][wal] [S]; [Windy.com reviewer on model granularity][wc] [O] | Medium-low |

Not found: a clear public demand for a single verdict, or complaints about too many alerts. Reddit threads did not surface. Several forums refused fetching and rest on search summaries.

## 4. Conclusions

**Table stakes we lack**
1. Alerts beyond email, with user control over when they fire.
2. A last-known view on weak signal, clearly marked as old.
3. "My boat" limits before sign-up (rivals offer boat type or length).

We already have hourly, week-ahead, best window, stale notice and comfort limits; do not re-plan those.

**Gaps that fit us** (not seen filled in the pages read; not proof nobody does it)
- Call, latest reading, forecast and camera together, with disagreement said out loud.
- An honest off-season state: which buoys are out and what the call rests on.
- A wrong-call loop where the boater sees what happened.

**Do not copy**
- A numeric score or confidence percentage we cannot back with measured accuracy. Any confidence wording needs `marine-data-scientist`.
- AI chat or "AI forecast" framing.
- Chart, routing or model-map features.
- Paywalling safety information, trial-to-charge traps, hard cancellation, ads near tap targets.
- "Safe", "safe to go", "guaranteed", "accurate" or "never miss". A label is planning help, not clearance to leave the dock.

## 5. Ranked opportunities (8)

| # | Opportunity | Evidence | Confidence | Roadmap |
|---|---|---|---|---|
| 1 | **Make the call checkable.** Under the verdict: observed vs forecast, age of each, camera; flag when they disagree. Verdict logic unchanged unless `marine-data-scientist` says so | A, G; [Boat or Nope][bonpr] | High on need | Extends shipped freshness work; new |
| 2 | **Spring buoy-gap state.** Per launch: "no wave reading yet, this call uses the forecast" | D | Medium-high | Supports Now #7 and Spring readiness audit |
| 3 | **Alerts that fit the trip.** Pick days and send time; require a window, not one good hour; then assess text or push | C; [Seagull][sg], [FishWeather][fw] offer text | Medium | Prove email first (Now #3); controls and channels are new |
| 4 | **Wrong-call report with follow-up.** Capture inputs; publish monthly what changed | A | High on need, untested on use | Supports Next "Wrong call?" and Later accuracy review |
| 5 | **"My boat" without sign-up.** Stored on the device; may add caution, never relax it | [Boat or Nope][bonpr], [BoatNGo][bng], [WBD][wbd] | Medium (rival supply, not demand) | Pulls a slice of Later "craft-aware" forward |
| 6 | **Last-known verdict on weak signal**, never shown as current | E | Medium-low | Supports Later offline mode |
| 7 | **Marina widget** carrying verdict and age, as a sponsor or partner item | [Boat or Nope offers one][bonpr] | Low until a marina asks | New; test inside Now #6 sponsor outreach |
| 8 | **Calmer launches under the verdict** | Little outside evidence; our UX review is the case | Low (external) | Already Next P1 |

Test 1, 4, 5 and 7 with the five real boaters already planned, before building beyond the smallest version.

## 6. Hand-offs
- **product-manager:** score 1 to 7; decide whether 1 and 2 make the pre-season cut.
- **marine-data-scientist:** items 1, 2, 3 and 5; any "forecast vs observed" wording.
- **legal-compliance:** "see the call, then check it" and any comparison naming a rival.
- **growth-marketer:** do not lead with "go/no-go app" as if unique. Lead with local, checkable, free NO-GO alerts.
- **seo-content-strategist:** candidate pages on why a forecast and the water differ, and what happens to buoys in winter.
- **sales-sponsorships:** marina widget is an idea to ask about, not a product to sell.
- `docs/marketing/positioning.md` does not exist yet; write it from this scan.

[bon]: https://boatornope.com/
[bonpr]: https://fortune.com/press-releases/boat-or-nope-expands-noaa-wind-maps-go-no-go-calls-2026-12-21/
[sl]: https://www.sealegs.ai/
[slas]: https://apps.apple.com/us/app/id6739193930
[bng]: https://apps.apple.com/us/app/boatngo-marine-weather/id6759305866
[wbd]: https://westernbasindaily.com/how-it-works/
[bc]: https://play.google.com/store/apps/details?id=com.boatcast.app
[wc]: https://apps.apple.com/us/app/windy-com-weather-radar/id1161387262
[wa]: https://apps.apple.com/us/app/windy-app/id997079492
[pw]: https://apps.apple.com/us/app/predictwind-marine-forecasts/id477048487
[pwo]: https://help.predictwind.com/articles/2884508-how-to-use-the-ios-offshore-app
[wf]: https://apps.apple.com/us/app/windfinder-wind-weather-map/id336829635
[wfs]: https://justuseapp.com/en/app/336829635/windfinder-wind-weather-map/reviews
[bw]: https://apps.apple.com/us/app/buoyweather-marine-forecasts/id686664992
[fw]: https://apps.apple.com/us/app/fishweather-marine-forecasts/id555644333
[sn]: https://apps.apple.com/us/app/savvy-navvy-boat-navigation/id1479182650
[nv]: https://apps.apple.com/us/app/navionics-boating/id744920098
[nvp]: https://www.wavveboating.com/?p=16552
[bus]: https://apps.apple.com/us/app/boatus-boat-weather-tides/id1210410671
[sg]: https://glos.org/seagull/
[sgc]: https://glos.org/seagull-coast/
[nws]: https://www.weather.gov/marine/greatlakestext
[cle]: https://www.weather.gov/cle/news_Modernized_Open_Water_Forecast
[leb]: https://apps.apple.com/us/app/lake-erie-boating-weather/id1252426674
[wfp]: https://community.windy.com/topic/12892/problems-since-changing-from-free-to-paid
[wal]: https://community.walleye.com/western-lake-erie-fishing-reports/9884-websites-wind-wave-forecasts.html
[ms]: https://www.michigan-sportsman.com/threads/wind-finder.761441/
[cf]: https://www.cruisersforum.com/forums/f2/problems-with-predictwind-in-lake-michigan-238024.html
[tht]: https://www.thehulltruth.com/northeast/1176756-noaa-vs-other-weather-apps.html
[wfr]: https://community.windy.com/topic/24068/free-items-removed/28
[wtp]: https://uk.trustpilot.com/review/windy.com
[wa1]: https://community.windy.com/topic/38602/wind-notifications-are-useless
[wa2]: https://community.windy.com/topic/39239/notifications-bug
[wl]: https://apps.apple.com/us/app/windy-lookout/id1499541244
[w45]: https://community.walleye.com/western-lake-erie-fishing-reports/16882-weather-bouy-noaa-45005-a.html
[w45b]: https://community.walleye.com/western-lake-erie-fishing-reports/16402-weather-buoy.html
[ndbc]: https://www.ndbc.noaa.gov/station_history.php?station=45005
[mlive]: https://www.mlive.com/environment/2025/04/severe-cuts-at-noaa-would-kill-great-lakes-data-buoy-network.html
[off1]: https://community.windy.com/topic/36210/request-for-offline-access-to-last-downloaded-weather-forecasts
[off2]: https://community.windy.com/topic/43858/suggestion-no-cached-data-when-no-internet-connection
[off3]: https://community.windy.com/topic/13727/forecast-not-visible-when-offline-even-for-a-short-time
