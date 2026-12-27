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

## Stripe webhook follow-ups (from the #65, #75 and #100 reviews, Nov 2026)

**Where:** `functions/auth.js`, the `/stripe/webhook` handler.

**Why deferred:** each is Low severity and none can be triggered by an attacker. The
`security-engineer` review of #100 said ship with these as follow-ups. Any fix here touches
payments, so it needs a `security-engineer` review before merge.

1. **Welcome email while `past_due`** (#100 Low-2, user-visible). The matched
   `customer.subscription.updated` branch counts `past_due` as active, so a recorded sub can
   be granted, and sent "Your Pro plan is active", while payment is failing. Fix: send the
   welcome only when the live status is `active` or `trialing` (hoist the status from the
   live lookup). Add a test that a second `updated` for an already-granted sub sends no welcome.
2. **Admin revoke doesn't stick** (#100 Low-3). Turning ad-free off in the admin page doesn't
   touch Stripe, so the sub's next `updated` re-grants it and now also sends a welcome
   email. Fix: an admin-revoke flag the webhook respects, or at minimum a note next to the
   admin toggle that the sub must also be cancelled in Stripe.
3. **Blocked repoint across Stripe customers** (#100 Low-1). If the stored-sub guard keeps a
   live sub on customer A and the new sub is on customer B, adoption rejects B because the
   customer differs, so a paying user can stay without ad-free. Very unlikely, because
   `/api/checkout` reuses the stored customer. Fix: when blocking, record `stripeCustomerId`
   only if none is stored, or let adoption accept a customer whose `stripecust:` index maps
   to this user.
4. **Buyer-typed address fallback** (#65 review, L2). For a `purpose=adfree` session with no
   `client_reference_id`, the webhook binds the sub to the address the buyer typed at
   checkout. Only possible if a Payment Link or dashboard session is ever tagged `adfree`.
   Fix: for tagged sessions, trust only `client_reference_id`.
5. **Smaller items.**
   - A failing checkout lookup for a deleted account still alerts the admins and keeps that
     account's address in an admin notification for 30 days. Skip the alert when the
     account is gone.
   - `SUB_HOLDS` doesn't include `incomplete`, so the stored-sub guard is narrower than its
     comment says. Adoption covers the gap; fix the comment or the list.
   - The lookup-failure counter and the duplicate alert aren't atomic in KV, so concurrent
     deliveries can send zero or two alerts. Accept unless it shows up in practice.

Owner: backend-engineer (fix), security-engineer (review).
