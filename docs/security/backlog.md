# Security backlog

Open items that were found in reviews and deliberately deferred. Each item notes where it came from.

## Enforce `frame-src` (from the Windy cam URL review, Nov 2026)

**Where:** `worker.js`. `frame-src` is only in `CSP_REPORT_ONLY`. The enforced
`Content-Security-Policy` header has only `frame-ancestors`, `base-uri` and `object-src`.

**Why:** Cam players are iframes built from data (Windy API, admin custom cams).
`safeWindyPlayer()` and the URI-encoded provider ids in `camSrc()` protect this today.
An enforced `frame-src` would be a browser-side backstop if one of those checks regresses.

**Why deferred:** The frame allowlist also covers AdSense/GAM, Funding Choices and Stripe.
A missing host in an enforced policy blanks ads or checkout. Before promoting it:
1. Review `/api/csp-report` for `frame-src` violations over at least 2 weeks of normal traffic.
2. Add any legitimate hosts that are missing.
3. Move only the `frame-src` directive into the enforced header and keep the rest report-only.
4. Smoke-test ads, the consent banner, Stripe checkout and every cam provider (YouTube,
   Angelcam, WetMet, IPCamLive, Ozolio, Windy) on a preview deploy.

Owner: devops-sre (deploy), security-engineer (review).

**Status (2026-12-27):** The cam players (#106) and GA4 / consent-banner endpoints (#109)
are allowlisted. The `csp:` keys in the `USERS` KV store held 0 violations for the
last 7 days (reports expire after 7 days). Before treating that as "clean", confirm the
collector still works: trigger one known violation on a preview deploy and check that
a `csp:` key appears.

### Small CSP follow-ups (from the #106 / #109 reviews)
- **Watch for, don't add speculatively:** `https://www.google.ca` (GA4 Signals sends
  to local Google domains; there are many Canadian visitors) and `https://adservice.google.com`
  in `connect-src`. Add either one as an exact host only if it shows up in reports.
  Never add `*.google.com`.
- **Least privilege:** `https://api.stripe.com` in `connect-src` is unused (checkout is
  a redirect and Stripe.js isn't loaded). Remove it.
- **Before enforcing `script-src`:** www.youtube.com is allowed only at the paths
  `/iframe_api` and `/s/player/`, which keeps its JSONP endpoints out. Keep it that way.
  `script-src` still has `'unsafe-inline'`/`'unsafe-eval'` and `img-src https:`,
  so connect-src is not yet a real exfiltration control; plan nonces separately.
- **Optional privacy:** switching YouTube cams to `youtube-nocookie.com`
  (frame-src + the IFrame API `host` option) would be a privacy improvement;
  check with `legal-compliance` first.
