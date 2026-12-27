# SIB-7 sponsor kit: compliance review

Reviewed 2026-12-27 by legal-compliance (not a lawyer). Items marked **Attorney** need a real one.

Files: `docs/sales/` rate-card.md, sponsor-pitch.md, prospects-sib7.md, outreach-sib7.md, pipeline.md. Checked against `public/advertise.html`, `public/legal.html`, `src/Takeover.jsx`, `src/sponsor-target.js`, `functions/auth.js`.

**Verdict: OK to send after the owner fills the placeholders.** This covers the intro emails and pitch, which quote no prices. It does not cover sending rates or taking money: that waits for approved prices and written terms. Fix O1 before any campaign goes live.

## Fixed in the drafts

| # | Severity | Where | Issue and rule | Change |
|---|---|---|---|---|
| F1 | High | sponsor-pitch.md | Linked prospects to rate-card.md, which holds internal pricing reasoning and notes on other publishers | Link removed; rate card marked internal |
| F2 | High | sponsor-pitch.md headline and opening | "Decide about today" and "the question we answer" suggested we make the go/no-go decision (CLAUDE.md rule 3) | Softened; planning-aid line added |
| F3 | Medium | outreach signature block | Short trust line did not mention safety content or that the app is not a safety device | Full line added to the block that goes on every email |
| F4 | Medium | outreach signature and Touch 2 | CAN-SPAM wants a clear ad identification and non-misleading subjects ([FTC guide](https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business)). "Re:" implies a prior exchange | "This is an advertisement" added; "Re:" became "Following up:"; monitored reply-to required |
| F5 | Low | outreach subjects #2, 5, 8, 9, 13, 14, 16 | Some read as an existing listing or a promised result | Made plain |
| F6 | Medium | outreach #5, #13 (insurers) | "A natural spot to mention boat coverage" and similar could read as us backing coverage or steering buyers | Now says flat-fee paid advertising, no selling, quoting, recommending or referring insurance, no endorsement |
| F7 | Low | outreach Touch 3 | "Held for your dates" implied a hold we have no policy for | "Check whether it is open" |
| F8 | Medium | rate-card.md | Nothing barred "forecast brought to you by" wording or implied endorsement | Both added to "never gets"; pitch marked DRAFT |
| F9 | Low | rate-card.md reporting | View counts have no audit or bot filter in the beacon handler (`functions/auth.js:1058`) | Disclosed |
| F10 | Low | pipeline.md, prospects-sib7.md | "Sponsored"/"Ad" label mismatch; Port Erie email source was unclear; terms not required before payment | Corrected |

## Checks that passed

- **Figures:** no traffic, audience or performance numbers are invented. All are placeholders. The CPM table is labeled as arithmetic.
- **Superlatives and competitors:** none in prospect-facing copy. Comparables stay internal.
- **Labeling:** the live banner always shows "Sponsored" (`src/Takeover.jsx:104`). Targeting order matches `src/sponsor-target.js`. Targeting does not read the verdict.
- **Contacts:** all 12 published email addresses in the prospect table were re-checked today and match their cited pages (Sutherland's is from the City of Ashtabula directory; Port Erie's is on its own site). No person's address was guessed. Phone numbers and contact forms were not all re-checked. Lake Shore's address is written "[at]" on its site: fine to type by hand, do not harvest addresses by script.

## Open: owner or engineering

**O1. High. `src/admin/SponsorsPage.jsx:10`.** New campaigns default to the eyebrow "Today's forecast brought to you by". This ties a sponsor to the forecast and contradicts the rate card. Set the default to `""` (the "Sponsored" tag still shows). The commented example at `src/sponsor.js:19` should change too. Needs a ticket. Until then, clear the field by hand.

**O2. Medium. Creative rules are manual.** Verdict wording is not checked, and the verdict-color warning does not block saving. Owner reviews every creative before launch.

**O3. Medium. `public/advertise.html` (live, not edited).**
- Lines 148-149 and 159-160 show an "Ad" tag and "Sponsored by". The live banner shows "Sponsored". Use a single "Sponsored" tag in both mockups.
- Lines 142 and 215: replace "labeled as an ad" with `labeled "Sponsored"`.
- Line 142: "it can't be mistaken for a verdict" is stronger than the warning-only check. Proposed: "we avoid red, amber and green so it doesn't look like a verdict."
- Add near the footer: "shouldiboat.com is a planning aid, not an official forecast or a safety device."

**O4. Medium. `public/legal.html:93` (Terms section 8).** Direct sponsorships are not described. Proposed text to add, after attorney review: "Some banners are paid sponsorships sold by us, labeled "Sponsored". Sponsors never influence GO / CAUTION / NO-GO verdicts, conditions data or safety content. A sponsorship is not an endorsement. We are not responsible for a sponsor's products, services or claims."

**O5. Before sending.** Fill `[OWNER NAME]`, contact email and a valid postal address (street address, registered PO box or private mailbox). Fill or delete the traffic lines. Honor opt-outs within 10 business days. Keep a do-not-contact list. Contact-form versions need the same identification and opt-out. Resolve the Riverfront / Learn to Sail shared-address note.

**O6. Before quoting.** Approve prices, the founding-sponsor renewal promise and the excluded-launch credit. State the promise with an end date and what "renewal price" covers.

## Insurer outreach and sponsorship (Attorney)

The two emails are acceptable as revised. Before either agency pays:

- Charge a flat fee only. No per-lead, per-quote, per-policy or commission pricing, and no "get a quote through us". Ohio restricts insurance compensation to unlicensed persons ([ORC 3905.18](https://codes.ohio.gov/ohio-revised-code/section-3905.18)). Attorney to confirm that flat-fee, and also click-based, advertising is outside it.
- The agency is responsible for its ad's compliance, licensing and any carrier co-op approval, and for not misleading claims ([ORC 3901.21](https://codes.ohio.gov/ohio-revised-code/section-3901.21)).
- No "recommended", "partner", "official insurer" or "covered on GO days" wording, and nothing linking coverage to the day's call.
- Do not place insurance advice in our own guides, emails or social posts as part of the deal.

These statute points come from search summaries, not a full reading of the code.

## What a sponsor agreement must cover before money is taken (Attorney to draft)

1. **Parties and scope:** legal names, pages, dates, price, season definition, and that availability is confirmed in writing (one banner per page; overlapping sales and Spot-over-bundle exclusions listed).
2. **Payment:** when due, taxes, late or failed payment, discounts not stacking, any renewal promise. No auto-renewal unless expressly agreed.
3. **Cancellation and refunds:** by either side, notice period, pro-rating, refund if we reject creative and cannot agree a replacement, or end the campaign.
4. **Makegoods:** what happens if the banner does not show because of our outage or error (extra days or pro-rata refund, and that this is the only remedy). No guaranteed views, clicks or customers. Our counts control, and are not audited.
5. **Creative approval:** sponsor supplies and warrants rights to logos and images; claims are true and lawful; we may reject, edit with consent, or pull at any time, including for safety concerns, severe weather events or an incident involving the sponsor.
6. **Labeling:** every placement shows "Sponsored"; links carry `rel="sponsored"`; no native or editorial presentation ([FTC native advertising guide](https://www.ftc.gov/business-guidance/resources/native-advertising-guide-businesses)).
7. **No influence:** no effect on verdicts, thresholds, data, alerts or safety content; the banner shows on NO-GO days; no verdict wording or colors, condition or safety claims, or "forecast brought to you by".
8. **No endorsement** by either side beyond what is written; no use of our name, logo or verdict in the sponsor's own marketing without written approval.
9. **Liability:** planning-aid disclaimer; no warranty of uptime or results; cap at fees paid; no indirect damages; sponsor indemnifies us for its products, services and ad claims.
10. **Regulated or higher-risk advertisers:** insurance (above); charters confirm they hold required captain licensing.
11. **Data and reporting:** aggregate counts only; we share no visitor or account data.
12. **General:** governing law (Ohio), entire agreement, how changes are made, and the legal entity signing for shouldiboat.com.
