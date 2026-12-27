# Tech debt register (code, build, data, repo)

Measured 2026-12-27 (UTC) at `5b0c684`, Node 22.24. Design and old-page debt is audited separately by `ux-designer`.
No rewrite, no framework change: every item is an incremental PR through `/release-review`.

Reviewers below are in addition to QA, DevOps and code review, which always sign off.
MDS = `marine-data-scientist`, SEC = `security-engineer`, DES = `ux-designer`, LEG = `legal-compliance`.
Line numbers are as of the commit above.

## Safety rules for this list

- **Pin behaviour with tests before refactoring:** verdict code (DEBT-01, 06), billing and account writes (DEBT-02, 07). A refactor PR changes no test expectation.
- Already well covered (lines): `conditions.js` 94.6%, `digest.js` 100%. Weak: `auth.js` functions 60.9%, `seo.js` 60.9% lines, `src/**/*.jsx` has no tests at all.
- Move code in small slices (one seam per PR), keeping the old module's exports as re-exports.

## Register (table order = burn-down order)

| ID | Area | Evidence | Risk if left | Size | Owner | Reviewers | Done when |
|---|---|---|---|---|---|---|---|
| DEBT-01 | Safety: verdict thresholds copied into UI | `src/App.jsx:759-760` hardcodes 15/22 kt and 2.5/4 ft; `functions/marine/conditions.js:1748-1779` owns them and rates ocean seas differently (4/7 ft plus period) | Hour-strip tints disagree with the verdict (ocean 4 ft tints "bad", verdict is CAUTION); a threshold change misses the UI. `monetize.jsx:224` repeats 15 kt (gear only) | S | frontend-engineer | MDS, DES | One exported threshold module, profile-aware, imported by Worker and UI; test asserts tint matches `riskLevel` for lake and ocean; M3 = 0 |
| DEBT-02 | Account and billing writes (last write wins) | Whole-record read/modify/write: `auth.js:285-290`, `:681`, `:1542-1544`, `:1617`; `emailKey` puts across signup, prefs, favorites, webhook | A prefs save racing a Stripe webhook can restore stale `adFree`; KV is eventually consistent | M | backend-engineer | SEC | Test reproduces the interleaving; billing fields live in their own key (old records still parse) or writes go through one serializer; test passes |
| DEBT-03 | Dependencies (dev toolchain) | M2 = 8 advisories (1 critical, 4 high, 3 moderate); `npm audit --omit=dev` = 0. 6 have non-major fixes; `vite` and `esbuild` need a major | Dev server and build machine exposure; not in production runtime | S then M | devops-sre | SEC | `npm audit fix` PR leaves only vite/esbuild; Vite major PR brings M2 = 0 with identical page smoke test |
| DEBT-04 | Build and runtime versions | CI and cam workflows use Node 20 (end of life April 2026), `run-script.yml` uses 22; no `engines` or `.nvmrc`; `wrangler.jsonc` builds with `npm install`, CI with `npm ci`; `compatibility_date` 2024-11-01; no `observability` | Deploy can resolve different packages than CI tested; runtime fixes and logs missed | S | devops-sre | SEC (config) | Node 22+ everywhere from one file; deploy uses `npm ci`; compat date bumped after `npm test` and `wrangler dev` pass; Workers Logs on |
| DEBT-05 | No lint or typecheck; no coverage gate | No ESLint, TypeScript or JSDoc check in `package.json` or repo root | Unused code and typos ship; refactors below are unguarded | S | devops-sre | none | ESLint (unused vars/imports, hooks rules) runs in CI with 0 errors; CI fails if line coverage drops under 89% (today 89.13%) |
| DEBT-06 | Oversized: verdict engine | `conditions.js` 2,709 lines: spot data, fetchers, grid, alerts, text parsing, recommendation, cams, HTTP handler. `GO/CAUTION/NO-GO` rank map repeated at `:784`, `:1235`, `:1900` and `App.jsx:398` | Any edit risks a verdict; slow review | L (6 PRs) | backend-engineer | MDS | Seams in order: `spots`, `upstream` (`:282-455`), `alerts` (`:808-1245`), `cams` (`:2072-2310`), `marine-text` (`:1419-1580`), `verdict` (`:1746-1990`); no file over 800 lines; one rank map; tests unchanged. Do cams first after spots (not verdict code, uncovered at `:2084-2149`, so test it first) |
| DEBT-07 | Oversized and under-tested: `auth.js` | 1,727 lines holding sessions, Google sign-in, Stripe, email, CSP, config, ads, sponsors, cam reports, uploads. Untested ranges: `:758-761`, `:841-1147`, `:1305-1323`, `:1480-1487` | Public write endpoints and logout can regress silently | L | backend-engineer | SEC | First PR adds tests for each uncovered route (authz and input cases); then split into `session`, `billing`, `email`, `admin`, `metrics`; no file over 800 lines |
| DEBT-08 | KV: one namespace, capped lists, counters | `USERS` holds users, sessions, tokens, tickets, ads, caches, assets, heartbeat. Unpaginated `limit: 1000` lists at `auth.js:803`, `:1160-1161`, `:1031`, `:1505`. Counters are get then put (`:89-91`, `:1059-1060`). Tickets are one key (`tickets.js:87-96`). Digest reads every user one by one (`digest.js:109-120`) | Admin totals go wrong past 1,000; account deletion can leave keys behind past 1,000; lost increments weaken rate limits; concurrent ticket edits overwrite | M | backend-engineer | SEC | All lists paginate (test with 1,001 keys), deletion first; key-prefix inventory documented in `docs/engineering/`; ticket save rejects stale revision. Namespace split or D1 only when a metric demands it |
| DEBT-09 | PII in source | A personal contact address is hardcoded in the upstream User-Agent, `conditions.js:18` | Personal address published in the repo and sent to third parties | S | backend-engineer | SEC, LEG | Owner picks a role address; it comes from config; no personal address in `functions/` |
| DEBT-10 | Account page shipped twice | `src/main.jsx:4,15` still imports `AccountPage` (383 lines) although `account.html` loads `account-entry.jsx`; comment says `worker.js` serves the SPA for `/account` but it has no such route | Extra bytes on every visit; two entry paths drift | S | frontend-engineer | DES | Confirm `/account` serves `account.html` in preview, drop the fallback, M5 falls |
| DEBT-11 | Oversized UI files | `App.jsx` 1,507 (`App()` alone from `:962`), `styles.css` 1,506 lines / 113 kB, `Landing.jsx` 747; 90 kB built CSS | Slow changes; no UI tests to catch breakage | M | frontend-engineer | DES | Add component smoke tests first; move `HourStrip`, `LocationPicker`, freshness helpers to own files; split CSS by page/component; no file over 800 lines |
| DEBT-12 | Dead code and CSS | M4 = 36 classes in `styles.css` with no reference (e.g. `.nf-*`, `.gate-*`, `.gear-*`); unused exports `monthlyLabel` (`Pro.jsx:35`), `IconX`, `IconMail` (`icons.jsx:61,78`), `camKindLabel` (`cams.js:349`), `GAM_ENABLED`, `gamPath` (`sponsor.js:41-42`) | Noise hides real behaviour | S | frontend-engineer | DES | Each candidate checked for dynamic use, then removed; M4 = 0 |
| DEBT-13 | Test harness is one file | `scripts/test-billing.mjs` 3,408 lines, mostly verdict/alert/cam tests despite its name; unstubbed IndexNow calls log errors as "unexpected stripe call" | Hard to find gaps; real failures get buried | M | qa-engineer | MDS | Split into `test/{billing,auth,verdict,alerts,cams,worker}` with shared stubs; same number of checks passing; quiet output |
| DEBT-14 | One-off scripts and data | `scripts/cam-candidates*.json` (4 files, 1,923 lines); `scout-batch.mjs`, `probe-cam-pages.mjs` used only via Run script, referenced in ops docs | Stale inputs get re-run | S | webcam-curator | none | Consumed candidate files deleted or moved under `docs/ops/`; `scripts/README.md` lists each script and its caller |
| DEBT-15 | Remote branches | 58 heads; of 57 non-main, 46 are merged (25 ancestors of `main`; 43 match a merged PR head; union 46), 11 are not. Open PRs: #116, #117 | Lost work hides among finished branches | S | devops-sre | owner approves deletes | Auto-delete on merge enabled; 46 merged branches deleted by the owner; each of the other 9 non-PR branches triaged; M6 under 10 |
| DEBT-16 | Major versions behind | 4 packages: `react`, `react-dom` 18 to 19; `vite` 5 to 8; `@vitejs/plugin-react` 4 to 6 | Upgrade gets harder with time | M | frontend-engineer | DES | Vite pair done under DEBT-03; React 19 after DEBT-11 smoke tests exist |

Branches not merged: `adoring-goodall-dlzvra`, `affectionate-keller-le4k6h` (moved after its merge), `elegant-cerf-9sm3z4`, `elegant-cerf-9sm3z4-sub-guard`, `friendly-goodall-dx3w0t`, `serene-keller-hw0qrv`, `sib-1-billing-auth-remnants`, `sib-1-partial-data-copy`, `sib-7-sponsor-kit`, `webhook-dedupe` (all `claude/`), and `cloudflare/workers-autoconfig`.

## Suggested pace

1. Weeks 1-2: DEBT-01, 03 (audit fix), 04, 05, 09.
2. Weeks 3-6: DEBT-02, 07 tests, 08 pagination, 10, 12, 15.
3. Then one slice per week from DEBT-06, 07, 11, 13; 14 and 16 as they fit.

## Weekly metrics

Run from the repo root after `npm ci` on Node 22. Lower is better except M7.

| ID | Metric | Baseline |
|---|---|---|
| M1 | Files over 800 lines, and lines above 800 | `4 4249` |
| M2 | npm advisories | `8` |
| M3 | Threshold literals in `src/` | `3` (includes `monetize.jsx`) |
| M4 | Unreferenced CSS classes (heuristic) | `36` |
| M5 | Gzip bytes of all built JS | `145229` |
| M6 | Remote heads | `58` |
| M7 | Line coverage, all loaded non-test files | `89.13` |

One command prints all of them beside the baseline (used by `/weekly-review`):

```bash
node scripts/debt-metrics.mjs
```
