# Sponsor rate card (DRAFT, not approved)

Owner: sales-sponsorships. Drafted 2026-12-27 for ticket SIB-7 (Jan to Mar budget window). Pitch: [sponsor-pitch.md](sponsor-pitch.md). Public page: https://shouldiboat.com/advertise

**Do not send any price until the owner (with product-manager) approves it. Terms go to legal-compliance before anyone signs.**

**Internal document. Do not forward this file to a prospect: it contains pricing reasoning and notes on other publishers. Send only an approved extract (packages, what a sponsor gets and never gets).**

Every sponsor-facing extract must include: "Sponsorships are labeled "Sponsored" and never influence GO / CAUTION / NO-GO verdicts, conditions data or safety content. shouldiboat.com is a planning aid, not an official forecast or a safety device."

## Packages (all prices DRAFT, USD)

| Package | Where the banner shows | Week | Month | Season (May 1 to Sep 30) |
|---|---|---|---|---|
| **Spot** | One launch page | $35 | $99 | $425 |
| **Lake Erie Launches** | The 9 Lake Erie launch pages (bundle of Spot targets) | $95 | $279 | $1,190 |
| **Region: Great Lakes** | The Great Lakes region page and launch pages on **all five lakes** | $135 | $399 | $1,695 |
| **Site-wide** | Homepage, region pages and launch pages in every region | $240 | $699 | $2,975 |

One sponsor banner shows per page. There is no rotation or shared placement. The season dates suit the Great Lakes; quote other regions by week or month.

## What "Region" means, and who wins a page

- **There is no Lake Erie region.** The Region buy for Lake Erie waters is "Great Lakes", which covers all five lakes (`src/regions.js`). It is priced as a five-lake buy.
- **The more local campaign wins on its own pages** (`src/sponsor-target.js`): a launch target beats a region target, which beats site-wide. A Region or Site-wide buyer does not appear on a launch page that someone else has bought. Say this before they pay.
- Lake Erie Launches counts as launch targeting, so it beats a Region or Site-wide campaign on those 9 pages.

## Lake Erie Launches: what can be sold today

It can be sold now, as one campaign with the 9 launches picked in `/admin`, Sponsor takeovers: `toledo`, `port-clinton`, `put-in-bay`, `sandusky`, `vermilion`, `cleveland`, `fairport`, `conneaut`, `erie`. It is **not** a region, so:

- It does not show on the Great Lakes region page or the homepage.
- A new or custom-built Lake Erie launch page is not included unless someone adds it to the campaign.
- A single Spot sponsor and the bundle rank equally on the same page. The campaign higher in the admin list wins, so **put the Spot campaign above the bundle** and tell the bundle buyer in writing which launches are excluded. Suggested adjustment (needs approval): take $30 per month off the bundle for each excluded launch.
- The report gives one total for the campaign, with no launch-by-launch split.

Coverage gap: there are no New York or Ontario launch pages on Lake Erie, and no Michigan Lake Erie page (Toledo / Maumee Bay is the nearest).

## Seasonal and early-commit offers (DRAFT)

| Offer | Terms |
|---|---|
| Early commit | Season package booked and paid by March 31: 15% off |
| Spring start | Month package for April, for dealers, service yards and schools selling before launch: list price |
| Founding sponsor | First season only: the same renewal price is offered for the following season. Limit: first 5 sponsors |

Discounts do not stack.

| Business type | Suggested package |
|---|---|
| Marina, charter, rental, bait and tackle | Spot, month or season, on their launch |
| Boat dealer or service yard | Lake Erie Launches, or Spot on the home launch |
| Sailing or boating school | Spot, April to June |
| Marine insurer | Lake Erie Launches |
| Brand selling across the lakes or nationally | Region or Site-wide |

## What a sponsor gets

- A hero banner with logo, headline, short line, button, link and brand colors, labeled **"Sponsored"**. On desktop the sponsor color also fills the page background and clicks through; on touch devices the background does not click.
- A preview before launch.
- A day-by-day report of views, clicks and click-through rate, sent at the end of the run. Season packages: also a monthly interim report (pulled by hand).
- Views are pages shown with the banner, not unique visitors. Counts are cookieless, from our own system, are not independently audited, may include some automated traffic, and can differ from other tools.
- Banners also show to Pro subscribers unless the campaign is set otherwise.

## What a sponsor never gets

- Any influence over a GO / CAUTION / NO-GO verdict, thresholds, conditions data, alerts or safety content.
- An unlabeled placement, or copy that looks like editorial content or a verdict.
- Verdict wording or colors, or claims about conditions or safety, in the creative.
- Wording that ties the sponsor to the forecast or the call (for example "today's forecast brought to you by"). Leave the eyebrow blank or use it for the business name or town.
- Any statement or suggestion that shouldiboat.com endorses, recommends or has vetted the sponsor.
- Removal of the banner or the verdict on NO-GO days. The banner shows whatever the call is.
- A guaranteed number of views, clicks or customers.

## Traffic (owner to fill from GA4; never estimate)

| Measure | Value |
|---|---|
| Monthly pageviews, Lake Erie launches | `[OWNER: monthly pageviews, Lake Erie region]` |
| Monthly pageviews, Great Lakes | `[OWNER: monthly pageviews, Great Lakes region]` |
| Monthly pageviews, site-wide | `[OWNER: monthly pageviews, site-wide]` |
| Monthly pageviews, the prospect's launch | `[OWNER: monthly pageviews, launch]` |
| Period and source | `[OWNER: month(s), GA4]` |

GA4 is consent-gated, so it may count fewer views than the sponsor report does.

## Pricing assumptions — owner must approve

### Published comparables (checked 2026-12-27)

| Source | Published price | How comparable |
|---|---|---|
| [Lakeland Boating 2026 media kit](https://lakelandboating.com/wp-content/uploads/2025/09/LB2026_Display_SEP25_LP.pdf) (Great Lakes magazine website) | Banners $315 to $525 per month; e-newsletter $210 to $315 per week | Closest match by waters and audience type. An established publisher, not hyperlocal |
| [Gull Lake, MI site (Lakes Online)](https://gullmi.uslakes.info/Promo/) | Banners $75 to $150 per month; text link $32 per month or $300 per year | Small single-lake site. No rate date (2026 copyright) |
| [Sport Fishing magazine](https://www.sport-fishing.com/pages/advertise) | Banners $75 and $200 per month | National, saltwater. Undated |
| [GreatLakesBass.com](https://www.greatlakesbass.com/advertise/) | Top banner $4 per 1,000 ad views; 5,000 minimum | CPM reference for a small banner. Undated |

No Lake Erie local rate card for launch-page takeovers was found.

### Basis for each number (judgment calls, not market facts)

| Price | Basis |
|---|---|
| Spot $99 per month | Within the small-lake banner range ($75 to $150). Exclusive top-of-page placement argues for more than the low end; unproven traffic argues against more than the high end |
| Weekly rates ($35 / $95 / $135 / $240) | About 1.5 times each monthly rate pro-rated, so month is the better buy |
| Lake Erie Launches $279 | Under Lakeland's smallest web banner ($315); about 31% of 9 Spots bought separately ($891) |
| Great Lakes $399 | Between Lakeland's $315 and $525, because it spans all five lakes; kept above the Lake Erie bundle |
| Site-wide $699 | 1.75 times Great Lakes. No comparable found. Weakest number here |
| Season | About 4.25 months' price for 5 months (15% off monthly), rounded |
| Early commit 15% | Judgment: rewards cash in the Jan to Mar window |

### Flat fee versus CPM check (run once GA4 numbers exist)

Sell as a flat fee: it is simple for small businesses and matches the local comparables. Then check the effective CPM (price divided by monthly views, times 1,000). Monthly views needed for the draft price to equal a given CPM:

| Package | at $4 CPM (small-banner reference) | at $15 CPM (assumed takeover premium, unsourced) |
|---|---|---|
| Spot $99 | 24,750 | 6,600 |
| Lake Erie $279 | 69,750 | 18,600 |
| Great Lakes $399 | 99,750 | 26,600 |
| Site-wide $699 | 174,750 | 46,600 |

These are arithmetic thresholds, **not** traffic figures. If real views are well below the right-hand column, lower the price or sell on locality and say plainly what the views are.

### Decisions needed

1. Approve or change each price, the season dates and the discounts.
2. Approve the founding-sponsor renewal promise and the excluded-launch adjustment (legal-compliance for wording).
3. Payment, cancellation and refund terms; creative approval rules, especially for insurance advertisers (legal-compliance).
4. After approval, decide whether to publish starting prices (`RATES` in `public/advertise.html`).

## Operating note

The admin report reads at most the last 120 days of a campaign. A May to September season is longer than that, so save the report monthly (or enter the season as monthly campaigns).
