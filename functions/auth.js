// Accounts backend for shouldiboat.com — Cloudflare KV + Web Crypto.
// Routes (handled by worker.js):
//   POST /auth/register {email,password}
//   POST /auth/login    {email,password}
//   POST /auth/logout
//   POST /auth/forgot {email}        -> email a password-reset link (Brevo)
//   POST /auth/reset  {token,password}-> set a new password, sign in
//   GET  /auth/me
//   GET  /auth/google              -> redirect to Google
//   GET  /auth/google/callback
//   PUT  /api/prefs     {prefs}
//   PUT  /api/favorites {favorites}
//   GET  /api/site-config           -> public homepage hero + today's takeover
//   GET/PUT /api/admin/config       -> admin-only site config (hero, takeovers)
//   GET  /api/admin/notifications   -> admin-only email/notification log
//   POST /api/hit                   -> public cookieless visit/visitor beacon
//   POST /api/adstat                -> public sampled ad fill beacon
//   POST /api/sponsor-hit           -> public sponsor view/click beacon
//   GET  /api/admin/sponsor-stats   -> admin-only sponsor views/clicks
//   GET  /api/admin/adstats         -> admin-only ad fill rates by placement/day
//   GET  /api/admin/stats           -> admin-only account/traffic stats
//   GET  /api/admin/users           -> admin-only user search
//   GET/POST /api/admin/user        -> admin-only user detail + flag toggle
//   POST /api/admin/upload          -> admin image upload (stored in KV)
//   /api/admin/tickets[/SIB-n], /api/admin/ontology -> admin ticketing (functions/tickets.js)
//   GET  /api/asset/<id>            -> serve an uploaded image
//   GET  /api/billing-status        -> admin-only Stripe config diagnostics
//   GET  /api/plans                 -> public Pro plan prices (live from Stripe)
//   POST /api/checkout {plan}       -> start Stripe Checkout (Pro, month|year)
//   GET  /api/subscription          -> current subscription details
//   POST /api/subscription {action} -> cancel | resume (at period end)
//   POST /api/portal                -> Stripe billing portal
//   POST /stripe/webhook            -> subscription lifecycle -> adFree
// Email/password needs only the USERS KV namespace. Google sign-in also needs
// GOOGLE_CLIENT_ID + GOOGLE_CLIENT_SECRET secrets.

import { resolveMarineContext } from "./marine/conditions.js";
import { ADSENSE_DEFAULTS, AD_PLACEMENTS, sanitizeAds } from "../src/ads-config.js";
import { REGIONS } from "../src/regions.js";
import { handleTickets } from "./tickets.js";
import { CAMS, applyCamConfig } from "../src/cams.js";

const SESSION_DAYS = 30;
const enc = new TextEncoder();

const json = (obj, status = 200, headers = {}) =>
  new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json", ...headers } });

const bufToHex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const hexToBuf = (hex) => new Uint8Array(hex.match(/.{2}/g).map((h) => parseInt(h, 16)));
const randHex = (n) => bufToHex(crypto.getRandomValues(new Uint8Array(n)));

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let m = 0;
  for (let i = 0; i < a.length; i++) m |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return m === 0;
}

// PBKDF2 work factor. Capped at 100k because Cloudflare Workers' Web Crypto
// rejects PBKDF2 iteration counts above 100000 ("iteration counts above 100000
// are not supported") — a higher value throws and breaks signup + login.
// Existing hashes record their own iteration count (passIter) and are
// transparently re-hashed to this value on the user's next successful login.
const PBKDF2_ITERATIONS = 100000;
const LEGACY_PBKDF2_ITERATIONS = 100000;
async function pbkdf2(password, saltHex, iterations = PBKDF2_ITERATIONS) {
  const salt = hexToBuf(saltHex);
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations, hash: "SHA-256" }, key, 256);
  return bufToHex(bits);
}

const htmlEscape = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const emailKey = (email) => `user:${email.trim().toLowerCase()}`;
const sessKey = (token) => `sess:${token}`;
// Reject control chars, HTML/quote metacharacters, and over-long addresses.
const validEmail = (e) => typeof e === "string" && e.length <= 254 && /^[^@\s<>"'`]+@[^@\s<>"'`]+\.[^@\s<>"'`]+$/.test(e);
// Best-effort per-IP rate limit (fixed window in KV). Fails open so a KV hiccup
// never locks people out of auth. Cloudflare WAF rate-limit rules are the edge
// backstop; this is defense-in-depth against brute force.
async function rateLimit(env, request, action, max, windowSec) {
  try {
    const ip = request.headers.get("CF-Connecting-IP") || request.headers.get("X-Forwarded-For") || "unknown";
    const bucket = Math.floor(Date.now() / 1000 / windowSec);
    const key = `rl:${action}:${ip}:${bucket}`;
    const n = Number(await env.USERS.get(key)) || 0;
    if (n >= max) return false;
    await env.USERS.put(key, String(n + 1), { expirationTtl: windowSec * 2 });
    return true;
  } catch (e) { return true; }
}
// Password policy: 8+ chars with a letter, a number, and a special character.
// Returns an error string, or null if the password is acceptable.
function passwordProblem(pw) {
  if (typeof pw !== "string" || pw.length < 8) return "Password must be at least 8 characters.";
  if (pw.length > 200) return "Password is too long.";
  if (!/[A-Za-z]/.test(pw)) return "Password must include a letter.";
  if (!/[0-9]/.test(pw)) return "Password must include a number.";
  if (!/[^A-Za-z0-9]/.test(pw)) return "Password must include a special character (e.g. ! ? @ # $).";
  return null;
}

function cookie(name, value, maxAgeSec) {
  const parts = [`${name}=${value}`, "Path=/", "HttpOnly", "Secure", "SameSite=Lax"];
  parts.push(maxAgeSec === 0 ? "Max-Age=0" : `Max-Age=${maxAgeSec}`);
  return parts.join("; ");
}
function getCookie(request, name) {
  const c = request.headers.get("Cookie") || "";
  const m = c.match(new RegExp(`(?:^|; )${name}=([^;]+)`));
  return m ? m[1] : null;
}

// ── Pro plan ──────────────────────────────────────────────────────────────────
// One paid plan. The stored entitlement flag stays `adFree` (every existing
// subscriber already has it, and the webhook sets it), so "Pro" = adFree. Safety
// information is never paywalled: verdicts, the week ahead, the daily digest and
// NO-GO alerts stay free. Pro adds convenience: no Google ads, unlimited starred ports,
// GO alerts (a starred port turns GO mid-day) and the Thursday weekend outlook.
export const FREE_FAVORITES_MAX = 3;
export const PRO_PREFS = ["goAlerts", "weekendEmail"]; // prefs only Pro members can switch on
export const isPro = (u) => !!(u && u.adFree);

const publicUser = (u) => ({ email: u.email, prefs: u.prefs || {}, favorites: u.favorites || [], adFree: !!u.adFree, pro: isPro(u), limits: { favorites: isPro(u) ? null : FREE_FAVORITES_MAX }, via: u.via || "password", created: u.created || null, hasSubscription: !!u.stripeSubId, emailVerified: u.emailVerified !== false, emailOptOut: !!u.emailOptOut });

// ── Admin-managed site config (homepage hero + sponsor takeovers) ─────────────
const isoDay = (d = new Date()) =>
  `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
const DEFAULT_SITE_CONFIG = {
  hero: { image: "/hero-sunset.svg", video: "", headline: "Should I boat{spot} today?", sub: "", showVerdict: true },
  takeovers: [],
  gam: { networkCode: "" },
  notifyEmails: [], // recipients for admin notices (signups etc.); empty → owner default
  cams: { disabled: [], custom: [] }, // live-cam overrides: built-ins turned off + admin-added feeds
  ads: ADSENSE_DEFAULTS, // AdSense on/off, publisher ID, slot IDs (src/ads-config.js)
};
// Site owner — admin by default so /admin works with no Cloudflare setup.
// Admins come from the ADMIN_EMAIL Worker variable: one address, or several
// separated by commas (e.g. "a@x.com, b@y.com"). Unset or empty → DEFAULT_ADMIN;
// set but with no valid address → nobody (fails closed).
// Deliberately not editable from /admin, so one admin can't add another.
const DEFAULT_ADMIN = "seth.babcock@gmail.com";
function adminList(env) {
  const raw = String(env.ADMIN_EMAIL || "").trim();
  if (!raw) return [DEFAULT_ADMIN];
  // Set but with no valid address (e.g. a typo) → no admins, rather than
  // silently handing admin back to the default owner.
  const list = raw.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter(validEmail);
  if (!list.length && !adminList.warned) { adminList.warned = true; console.warn("ADMIN_EMAIL is set but contains no valid email; /admin is locked."); }
  return [...new Set(list)];
}
// Who may get a password-reset link: anyone with a password, or a verified
// password-type account without one. The link goes to the inbox, which is the
// proof of ownership.
const canSetPassword = (u) => !!(u && (u.pass || (u.via !== "google" && u.emailVerified !== false)));
// An admin must have proved they own the address: an unverified password
// account (explicit emailVerified === false) never gets admin, even if listed.
const isAdmin = (env, u) => !!(u && u.emailVerified !== false && adminList(env).includes(String(u.email || "").toLowerCase()));
// Admin views of a user — never expose the password hash/salt or tokens.
const adminUserSummary = (u) => ({
  email: u.email, created: u.created || null, via: u.via || "password",
  adFree: !!u.adFree, hasSubscription: !!u.stripeSubId, favorites: (u.favorites || []).length,
  boatType: (u.prefs && u.prefs.boatType) || null,
});
const adminUserView = (u) => ({
  ...adminUserSummary(u),
  stripeCustomerId: u.stripeCustomerId || null,
  hasStripeCustomer: !!u.stripeCustomerId,
  comp: u.adFree && u.comp ? { by: u.comp.by || null, at: u.comp.at || null } : null,
  prefs: u.prefs || {},
  favoriteSpots: u.favorites || [],
});
const safeUrl = (u) => (/^(https?:\/\/|\/(?!\/))/i.test(u || "") ? u : "");
// Absolute https: URL (normalized) or "". Used for admin-entered links that
// end up as an href/src on public pages.
export const httpsUrl = (u) => {
  if (typeof u !== "string" || !u) return "";
  try { const url = new URL(u); return url.protocol === "https:" ? url.href : ""; } catch { return ""; }
};
// Header photos are uploads or bundled files only: never a third-party host
// that every visitor's browser would hit.
const ownImageUrl = (u) => (/^\/(api\/asset\/[a-z0-9]+|spots\/[a-z0-9-]+\.(jpe?g|webp|png))$/i.test(u || "") ? u : "");
function sanitizeSiteConfig(input) {
  const c = input && typeof input === "object" ? input : {};
  const str = (v, n) => (typeof v === "string" ? v.slice(0, n) : "");
  const hero = c.hero && typeof c.hero === "object" ? c.hero : {};
  const gam = c.gam && typeof c.gam === "object" ? c.gam : {};
  const takeovers = (Array.isArray(c.takeovers) ? c.takeovers : []).slice(0, 50).map((t) => ({
    id: str(t.id, 60) || randHex(4),
    sponsor: str(t.sponsor, 120), start: str(t.start, 10), end: str(t.end, 10),
    eyebrow: str(t.eyebrow, 120), headline: str(t.headline, 160), sub: str(t.sub, 240),
    cta: str(t.cta, 40), href: str(t.href, 400), logo: str(t.logo, 400), bgImage: str(t.bgImage, 400),
    bg: str(t.bg, 40), fg: str(t.fg, 40), accent: str(t.accent, 40), accentFg: str(t.accentFg, 40),
    hideForAdFree: !!t.hideForAdFree,
    // Targeting (src/sponsor-target.js): empty both = everywhere.
    regions: (Array.isArray(t.regions) ? t.regions : []).filter((r) => REGIONS.some((x) => x.slug === r)),
    spots: [...new Set((Array.isArray(t.spots) ? t.spots : []).map((x) => str(x, 60)).filter((x) => /^[a-z0-9-]{1,60}$/.test(x)))].slice(0, 200),
  })).filter((t) => t.sponsor || t.headline)
    // Links render as <a href> for every visitor: only web or site-relative URLs.
    .map((t) => ({ ...t, href: safeUrl(t.href), logo: safeUrl(t.logo), bgImage: safeUrl(t.bgImage) }));
  return {
    hero: {
      image: str(hero.image, 400) || DEFAULT_SITE_CONFIG.hero.image,
      video: str(hero.video, 400),
      headline: str(hero.headline, 160) || DEFAULT_SITE_CONFIG.hero.headline,
      sub: str(hero.sub, 240),
      showVerdict: hero.showVerdict !== false,
      // Per-region hero photo (REGIONS slug → URL); unset regions use the main
      // image, or the coastal illustration for warm-water regions.
      regions: Object.fromEntries(Object.entries(hero.regions && typeof hero.regions === "object" ? hero.regions : {})
        .filter(([k, v]) => REGIONS.some((r) => r.slug === k) && typeof v === "string" && ownImageUrl(v.slice(0, 400)))
        .map(([k, v]) => [k, v.slice(0, 400)])),
      // Per-launch header photo (spot id → uploaded image URL); overrides the
      // bundled photo in src/spot-photos.js. Ids are slugs (built pages included).
      spots: Object.fromEntries(Object.entries(hero.spots && typeof hero.spots === "object" ? hero.spots : {})
        .filter(([k, v]) => /^[a-z0-9-]{1,60}$/.test(k) && typeof v === "string" && ownImageUrl(v.slice(0, 400)))
        .slice(0, 300)
        .map(([k, v]) => [k, v.slice(0, 400)])),
    },
    takeovers,
    gam: { networkCode: str(gam.networkCode, 30) },
    ads: sanitizeAds(c.ads),
    notifyEmails: (Array.isArray(c.notifyEmails) ? c.notifyEmails : []).slice(0, 20)
      .map((e) => str(e, 200).trim().toLowerCase()).filter((e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)),
    cams: (() => {
      const cams = c.cams && typeof c.cams === "object" ? c.cams : {};
      return {
        disabled: (Array.isArray(cams.disabled) ? cams.disabled : []).slice(0, 300)
          .map((n) => str(n, 160)).filter(Boolean),
        // A snapshot cam's id is its image URL and its link is where "Open
        // this cam" goes (an <a href> on the site), so both must be https URLs;
        // a bad link is dropped, a bad image URL drops the entry.
        custom: (Array.isArray(cams.custom) ? cams.custom : []).slice(0, 100).map((e) => {
          const kind = str(e.kind, 20);
          const id = str(e.id, 500).trim();
          return {
            name: str(e.name, 160), lake: str(e.lake, 40) || "Lake Erie",
            lat: Number(e.lat) || 0, lon: Number(e.lon) || 0,
            kind, id: kind === "img" ? httpsUrl(id) : id, link: httpsUrl(str(e.link, 500).trim()),
          };
        }).filter((e) => e.name && e.id),
      };
    })(),
  };
}

// Server-added Windy fallback cams (fetchWindyCams in marine/conditions.js) are
// named `${label} (Windy)` or `${label} (Windy · replay)` with label <= 72 chars.
// They are not in the cam lists, so request-cam accepts exactly that shape.
export const WINDY_CAM_NAME = /^[^\u0000-\u001f]{1,72} \(Windy(?: · replay)?\)$/;

// Per-cam reports (POST /api/request-cam with { cam, reason }).
export const CAM_REPORT_REASONS = ["not-water", "offline", "wrong-place", "other"];

// Group stored camreq records by cam name for the admin cams page:
// { [cam]: { count, reasons: { reason: n }, last } }. Records without a cam
// (plain suggestions, and every record written before this existed) are skipped.
export function groupCamReports(requests) {
  const out = Object.create(null);
  for (const r of Array.isArray(requests) ? requests : []) {
    if (!r || typeof r.cam !== "string" || !r.cam) continue;
    const g = (out[r.cam] ||= { count: 0, reporters: 0, reasons: {}, last: "", _rh: new Set() });
    if (r.rh) g._rh.add(r.rh);
    const reason = CAM_REPORT_REASONS.includes(r.reason) ? r.reason : "other";
    g.count++;
    g.reasons[reason] = (g.reasons[reason] || 0) + 1;
    if ((r.at || "") > g.last) g.last = r.at || "";
  }
  for (const g of Object.values(out)) { g.reporters = g._rh.size || Math.min(g.count, 1); delete g._rh; }
  return { ...out };
}

async function createSession(env, email) {
  const token = randHex(32);
  await env.USERS.put(sessKey(token), email, { expirationTtl: SESSION_DAYS * 86400 });
  return token;
}
async function userFromRequest(env, request) {
  const token = getCookie(request, "sib_session");
  if (!token) return null;
  const email = await env.USERS.get(sessKey(token));
  if (!email) return null;
  const u = await env.USERS.get(emailKey(email), "json");
  return u ? { ...u, _token: token } : null;
}
async function saveUser(env, u) {
  const { _token, ...store } = u;
  await env.USERS.put(emailKey(u.email), JSON.stringify(store));
}

// ── Stripe (Pro plan) ────────────────────────────────────────────────────────
const STRIPE_PRICE = "price_1TmmTRD2Xq09ZtSPFFRrN1jH"; // $2.99/mo recurring (original ad-free price)
// Monthly: STRIPE_PRICE_ID overrides the built-in price. Yearly: optional
// STRIPE_PRICE_ID_YEARLY; when unset the yearly option is simply hidden.
const priceFor = (env, plan) => plan === "year" ? (env.STRIPE_PRICE_ID_YEARLY || "") : (env.STRIPE_PRICE_ID || STRIPE_PRICE);

// Public plan list with live amounts from Stripe (edge-cached for an hour), so
// the price shown on the site is always the price Checkout will charge.
async function loadPlans(env) {
  if (!env.STRIPE_SECRET_KEY) return [];
  const ids = [["month", priceFor(env, "month")], ["year", priceFor(env, "year")]].filter(([, id]) => id);
  const cache = typeof caches !== "undefined" && caches.default ? caches.default : null;
  const key = new Request(`https://sib-plans.local/${ids.map(([, id]) => id).join(",")}`);
  if (cache) { const hit = await cache.match(key).catch(() => null); if (hit) return hit.json(); }
  const plans = [];
  for (const [plan, id] of ids) {
    const r = await stripeGET(env, `prices/${encodeURIComponent(id)}`).catch(() => null);
    if (r && r.id && r.active !== false) plans.push({ id: plan, amount: r.unit_amount ?? null, currency: r.currency || "usd", interval: r.recurring?.interval || plan });
  }
  // Cache misses too (briefly): a misconfigured price or a Stripe outage must
  // not turn every public GET into Stripe API calls.
  if (cache) await cache.put(key, new Response(JSON.stringify(plans), { headers: { "Cache-Control": `public, max-age=${plans.length ? 3600 : 60}` } })).catch(() => {});
  return plans;
}
async function stripeAPI(env, path, params) {
  const r = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(params),
  });
  return r.json();
}
async function stripeGET(env, path) {
  const r = await fetch(`https://api.stripe.com/v1/${path}`, {
    headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}` },
  });
  return r.json();
}
// Is this subscription live (active/trialing) right now, per Stripe?
// → { ok, status, customer } on a definite answer (404 = gone → ok:false);
// → null when Stripe is unreachable or errors, so the caller can fail closed.
// With { invoice: true } it also expands latest_invoice and reports
// invoicePaid (a delayed ACH/SEPA first payment can leave the sub "active"
// while its invoice is still open/processing).
async function stripeSubLive(env, subId, { invoice = false } = {}) {
  try {
    const q = invoice ? "?expand[]=latest_invoice" : "";
    const r = await fetch(`https://api.stripe.com/v1/subscriptions/${encodeURIComponent(subId)}${q}`, {
      headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}` },
      signal: AbortSignal.timeout(8000),
    });
    if (r.status === 404) return { ok: false, status: "missing", customer: null };
    if (!r.ok) return null;
    const s = await r.json();
    if (!s || typeof s.status !== "string") return null;
    const customer = typeof s.customer === "string" ? s.customer : s.customer?.id || null;
    const invoicePaid = s.latest_invoice && typeof s.latest_invoice === "object" ? s.latest_invoice.status === "paid" : null;
    return { ok: s.status === "active" || s.status === "trialing", status: s.status, customer, invoicePaid };
  } catch (e) {
    return null;
  }
}
// Another live, paid ad-free subscription on this customer (not `excludeId`)?
// Used when the recorded one ends, so a user paying for two isn't cut off.
// → { id } (another qualifying sub), { id: null } (none), or null when
// Stripe can't answer (callers retry, then fall back to revoking).
async function stripeOtherLiveAdfreeSub(env, customer, excludeId) {
  if (!customer) return { id: null };
  try {
    const q = `customer=${encodeURIComponent(customer)}&status=all&limit=20&expand[]=data.latest_invoice`;
    const r = await fetch(`https://api.stripe.com/v1/subscriptions?${q}`, {
      headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) return null;
    const list = await r.json();
    const subs = Array.isArray(list?.data) ? list.data : [];
    const hit = subs.find((s) => s && s.id && s.id !== excludeId
      && (s.customer === customer || s.customer?.id === customer)
      && s.metadata?.purpose === "adfree"
      && (s.status === "active" || s.status === "trialing")
      && s.latest_invoice && typeof s.latest_invoice === "object" && s.latest_invoice.status === "paid");
    return { id: hit ? hit.id : null };
  } catch (e) {
    return null;
  }
}
async function stripeDELETE(env, path) {
  const r = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}` },
  });
  return r.json();
}
// Normalize a Stripe subscription object into the shape the account page needs.
// current_period_end moved to the item level in recent API versions, so read both.
function subSummary(s) {
  const item = s.items?.data?.[0] || {};
  const price = item.price || {};
  return {
    status: s.status,
    cancelAtPeriodEnd: !!s.cancel_at_period_end,
    currentPeriodEnd: s.current_period_end || item.current_period_end || null,
    cancelAt: s.cancel_at || null,
    amount: price.unit_amount ?? null,
    currency: price.currency || null,
    interval: price.recurring?.interval || null,
  };
}
// Verify the Stripe-Signature header (HMAC-SHA256 over `t.payload`).
// During webhook-secret rotation Stripe sends one `v1=` per active secret, so
// the event is accepted if ANY of them matches. Only `v1` (HMAC-SHA256) counts;
// other schemes (e.g. `v0`) are ignored.
async function stripeVerify(rawBody, sigHeader, secret) {
  if (!sigHeader) return false;
  let t = null;
  const v1s = [];
  for (const kv of sigHeader.split(",")) {
    const i = kv.indexOf("=");
    if (i <= 0) continue;
    const k = kv.slice(0, i).trim(), v = kv.slice(i + 1).trim();
    if (k === "t") { if (t !== null) return false; t = v; } // a second timestamp is malformed
    else if (k === "v1" && v) v1s.push(v);
  }
  if (!t || !/^\d+$/.test(t) || !v1s.length || v1s.length > 8) return false; // cap: rotation sends a handful at most
  if (Math.abs(Date.now() / 1000 - Number(t)) > 300) return false; // 5-min replay window
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const expected = bufToHex(await crypto.subtle.sign("HMAC", key, enc.encode(`${t}.${rawBody}`)));
  let ok = false;
  for (const v of v1s) ok = timingSafeEqual(expected, v) || ok; // check every value; no early exit
  return ok;
}

// Delete every token key (sessions, confirm and reset links) that points at
// an address. Pages through the whole prefix: a single list() stops at 1,000.
async function purgeKeysFor(env, addr, prefixes = ["sess:", "verify:", "reset:"]) {
  // Collect first, delete after: deleting while paging can shift a cursor.
  const doomed = [];
  for (const prefix of prefixes) {
    let cursor;
    do {
      const list = await env.USERS.list({ prefix, limit: 1000, ...(cursor ? { cursor } : {}) });
      for (const k of list.keys) {
        if ((await env.USERS.get(k.name)) === addr) doomed.push(k.name);
      }
      cursor = list.list_complete ? null : list.cursor;
    } while (cursor);
  }
  for (const name of doomed) await env.USERS.delete(name);
}

// Google's registered redirect URI uses https. A bare http://shouldiboat.com
// hit (common on mobile before HSTS is cached) would otherwise make url.origin
// http:// and trigger redirect_uri_mismatch. Force https — and let an explicit
// canonical base (e.g. https://shouldiboat.com) override host + scheme entirely.
function googleRedirectUri(env, url) {
  const base = env.OAUTH_REDIRECT_BASE
    ? env.OAUTH_REDIRECT_BASE.replace(/\/+$/, "")
    : `https://${url.host}`;
  return `${base}/auth/google/callback`;
}

// ── Email (Brevo) + admin notifications ──────────────────────────────────────
const EMAIL_FROM = "noreply@shouldiboat.com";
const EMAIL_FROM_NAME = "shouldiboat.com";
// Rough plain-text version of an HTML body (spam filters favor multipart mail).
const textFromHtml = (html) =>
  String(html || "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<a[^>]*href="([^"]*)"[^>]*>(.*?)<\/a>/gi, "$2 ($1)")
    .replace(/<\/(p|div|h\d|li|tr)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&").replace(/&nbsp;/g, " ")
    .replace(/[ \t]+/g, " ").replace(/\n\s*\n\s*\n/g, "\n\n").trim();
export async function sendEmail(env, to, subject, htmlBody) {
  if (!env.BREVO_API_KEY) return { ok: false, error: "BREVO_API_KEY not configured" };
  try {
    const recipients = (Array.isArray(to) ? to : [to]).map((e) => ({ email: e }));
    const resp = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": env.BREVO_API_KEY,
        "Content-Type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({
        sender: { email: env.EMAIL_FROM || EMAIL_FROM, name: EMAIL_FROM_NAME },
        to: recipients,
        subject,
        htmlContent: htmlBody,
        textContent: textFromHtml(htmlBody), // plain-text part improves spam scoring
      }),
    });
    if (resp.ok) return { ok: true, error: null };
    let detail = "";
    try { detail = (await resp.text()).slice(0, 300); } catch (e) { /* ignore */ }
    return { ok: false, error: `Brevo ${resp.status}${detail ? `: ${detail}` : ""}` };
  } catch (e) { return { ok: false, error: String(e) }; }
}
async function adminEmails(env) {
  const cfg = await env.USERS.get("site:config", "json").catch(() => null);
  const fromCfg = cfg && Array.isArray(cfg.notifyEmails) ? cfg.notifyEmails : [];
  const legacy = await env.USERS.get("admin:emails", "json").catch(() => null);
  const list = fromCfg.length ? fromCfg : (Array.isArray(legacy) && legacy.length ? legacy : adminList(env));
  return [...new Set(list.map((e) => String(e).trim().toLowerCase()).filter(Boolean))];
}
// Footer for non-essential (relationship/marketing) email only — NOT for
// transactional mail like verification, password reset, or receipts.
export const emailFooter = (unsubUrl) => unsubUrl ? `<p style="color:#99a;font-size:12px;margin-top:24px;font-family:system-ui,sans-serif">You're receiving this because you have a shouldiboat.com account. <a href="${unsubUrl}" style="color:#99a">Unsubscribe from non-essential emails</a>.</p>` : "";
const welcomeHtml = (unsubUrl) => `<div style="font-family:system-ui,sans-serif"><h2>Welcome aboard</h2><p>Thanks for joining <b>shouldiboat.com</b>, your quick GO / CAUTION / NO-GO call for boating conditions.</p><ul><li>Save your favorite launch spots</li><li>Set comfort limits tuned to your boat</li><li>Go Pro anytime: no Google ads, unlimited ports, GO alerts, and a weekend outlook email</li></ul><p><a href="https://shouldiboat.com" style="display:inline-block;background:#008BA8;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">Open shouldiboat.com</a></p></div>${emailFooter(unsubUrl)}`;
const adFreeHtml = () => `<div style="font-family:system-ui,sans-serif"><h2>Welcome to Pro</h2><p>Thanks for supporting shouldiboat.com. Your Pro plan is active:</p><ul><li><b>No Google display ads</b> anywhere on the site (local sponsor banners, always labeled, may still appear)</li><li><b>Unlimited starred ports</b></li><li><b>GO alerts</b>: an email when a starred port turns GO during the day</li><li><b>Weekend outlook</b>: every Thursday, Saturday and Sunday at your ports</li></ul><p>Switch the alerts on in your <a href="https://shouldiboat.com/account">account</a>, where you can also manage or cancel anytime.</p></div>`;
const verifyHtml = (link) => `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:520px;color:#1a2b38">
  <h2 style="margin:0 0 10px">Confirm your email address</h2>
  <p style="line-height:1.55;margin:0 0 14px">Thanks for creating a <b>shouldiboat.com</b> account, the quick GO / CAUTION / NO-GO call for boating conditions. To finish setting up your account, please confirm this is your email address.</p>
  <p style="margin:18px 0"><a href="${link}" style="display:inline-block;background:#008BA8;color:#fff;padding:12px 22px;border-radius:8px;text-decoration:none;font-weight:600">Confirm my email</a></p>
  <p style="line-height:1.5;color:#5b6b78;font-size:14px;margin:0 0 12px">Or paste this link into your browser:<br><a href="${link}" style="color:#008BA8;word-break:break-all">${link}</a></p>
  <p style="line-height:1.5;color:#5b6b78;font-size:14px;margin:0">This link expires in 24 hours. If you didn't create a shouldiboat.com account, you can safely ignore this email. No account is activated without confirmation.</p>
  <hr style="border:none;border-top:1px solid #e3e9ee;margin:22px 0">
  <p style="color:#8a99a6;font-size:12px;margin:0"><a href="https://shouldiboat.com" style="color:#8a99a6">shouldiboat.com</a> · Live boating conditions</p>
</div>`;

// Stable per-user unsubscribe token + reverse index (created lazily, never expires).
export async function ensureUnsubToken(env, user) {
  if (user.unsubToken) return user.unsubToken;
  const t = randHex(16);
  user.unsubToken = t;
  await env.USERS.put(emailKey(user.email), JSON.stringify(user));
  await env.USERS.put(`unsub:${t}`, user.email);
  return t;
}
// Send the (non-essential) welcome email, honoring the opt-out flag.
async function welcomeNotify(env, user, url) {
  if (user.emailOptOut) return { emailSent: false, emailError: "opted_out" };
  const t = await ensureUnsubToken(env, user);
  const unsubUrl = `${siteBase(env, url)}/unsubscribe?u=${t}`;
  return notify(env, "welcome", { email: user.email }, { to: user.email, subject: "Welcome to shouldiboat.com", html: welcomeHtml(unsubUrl), ttlDays: 7 });
}
// Always log a KV notification (success or failure); send the email if given.
export async function notify(env, type, context, mail) {
  let emailSent = false, emailError = null;
  if (mail && mail.to && (!Array.isArray(mail.to) || mail.to.length) && mail.subject && mail.html) {
    const r = await sendEmail(env, mail.to, mail.subject, mail.html);
    emailSent = r.ok; emailError = r.error;
  }
  const ts = Date.now();
  try {
    await env.USERS.put(`admin:notification:${ts}:${randHex(3)}`,
      JSON.stringify({ type, ...context, emailSent, emailError, timestamp: new Date(ts).toISOString() }),
      { expirationTtl: (mail && mail.ttlDays ? mail.ttlDays : 7) * 86400 });
  } catch (e) { /* ignore */ }
  return { emailSent, emailError };
}
// Fire-and-forget in prod (ctx.waitUntil); await when there's no ctx (tests).
async function runBg(ctx, promise) {
  if (ctx && typeof ctx.waitUntil === "function") { ctx.waitUntil(promise.catch(() => {})); return; }
  try { await promise; } catch (e) { /* ignore */ }
}
const siteBase = (env, url) => (env.OAUTH_REDIRECT_BASE ? env.OAUTH_REDIRECT_BASE.replace(/\/+$/, "") : `https://${url.host}`);

export async function handleAuth(request, env, url, ctx) {
  const path = url.pathname;
  if (!env.USERS) return json({ error: "Accounts are not configured yet." }, 503);

  try {
  // ---- admin: tickets + ontology (functions/tickets.js) ----
  if (path === "/api/admin/ontology" || path === "/api/admin/tickets" || path.startsWith("/api/admin/tickets/")) {
    const u = await userFromRequest(env, request);
    if (!u) return json({ error: "Not signed in." }, 401);
    if (!isAdmin(env, u)) return json({ error: "Forbidden — not an admin account." }, 403);
    return await handleTickets(request, env, url, u);
  }

  // ---- register ----
  if (path === "/auth/register" && request.method === "POST") {
    if (!(await rateLimit(env, request, "register", 12, 600))) return json({ error: "Too many attempts. Please wait a few minutes and try again." }, 429);
    const { email, password, spot } = await request.json().catch(() => ({}));
    if (!validEmail(email)) return json({ error: "Enter a valid email." }, 400);
    { const pwErr = passwordProblem(password); if (pwErr) return json({ error: pwErr }, 400); }
    if (await env.USERS.get(emailKey(email), "json")) return json({ error: "An account with that email already exists." }, 409);
    const salt = randHex(16);
    const user = { id: randHex(8), email: email.trim().toLowerCase(), salt, pass: await pbkdf2(password, salt), passIter: PBKDF2_ITERATIONS, created: new Date().toISOString(), prefs: {}, favorites: [], adFree: false, via: "password", emailVerified: false };
    await env.USERS.put(emailKey(user.email), JSON.stringify(user));
    // Hard email verification for password accounts: no session until confirmed.
    const vtoken = randHex(20);
    await env.USERS.put(`verify:${vtoken}`, user.email, { expirationTtl: 86400 });
    // If they signed up from a spot page, the confirm link drops them back there.
    const backTo = typeof spot === "string" && /^[a-z0-9-]{1,40}$/.test(spot) ? `spot=${spot}&` : "";
    const link = `${siteBase(env, url)}/?${backTo}verify=${vtoken}`;
    await runBg(ctx, notify(env, "email_verification", { email: user.email }, {
      to: user.email, subject: "Confirm your email · shouldiboat.com",
      html: verifyHtml(link), ttlDays: 7,
    }));
    return json({ pending: true, email: user.email });
  }

  // ---- password reset: request a link ----
  if (path === "/auth/forgot" && request.method === "POST") {
    if (!(await rateLimit(env, request, "forgot", 10, 600))) return json({ error: "Too many requests. Please wait a few minutes and try again." }, 429);
    const { email } = await request.json().catch(() => ({}));
    const e = (email || "").trim().toLowerCase();
    if (validEmail(e)) {
      const user = await env.USERS.get(emailKey(e), "json");
      // Password accounts, plus verified non-Google accounts left without one
      // (an admin address whose registration password was dropped on verify).
      // Google users sign in with Google.
      if (user && canSetPassword(user)) {
        const token = randHex(20);
        await env.USERS.put(`reset:${token}`, e, { expirationTtl: 3600 });
        const link = `${siteBase(env, url)}/?reset=${token}`;
        await runBg(ctx, notify(env, "password_reset_request", { email: e }, {
          to: e, subject: "Reset your shouldiboat.com password",
          html: `<div style="font-family:system-ui,sans-serif"><h2>Reset your password</h2><p>Click below to set a new password. This link expires in 1 hour.</p><p><a href="${link}" style="display:inline-block;background:#008BA8;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">Reset password</a></p><p style="color:#667">If you didn't request this, you can ignore this email.</p></div>`,
        }));
      }
    }
    // Always the same response — don't reveal whether an account exists.
    return json({ ok: true });
  }

  // ---- password reset: set a new password with a token ----
  if (path === "/auth/reset" && request.method === "POST") {
    if (!(await rateLimit(env, request, "reset", 15, 600))) return json({ error: "Too many attempts. Please wait a few minutes and try again." }, 429);
    const { token, password } = await request.json().catch(() => ({}));
    if (!token) return json({ error: "Invalid reset link." }, 400);
    const email = await env.USERS.get(`reset:${token}`);
    if (!email) return json({ error: "This reset link is invalid or has expired." }, 400);
    { const pwErr = passwordProblem(password); if (pwErr) return json({ error: pwErr }, 400); }
    const user = await env.USERS.get(emailKey(email), "json");
    if (!user) return json({ error: "Account not found." }, 404);
    user.salt = randHex(16);
    user.pass = await pbkdf2(password, user.salt);
    user.passIter = PBKDF2_ITERATIONS;
    // The reset link was mailed to this address, so using it proves the owner
    // has the mailbox. An unverified account is verified now (the new password
    // replaces any a squatter set) and its pending confirm links are retired.
    // Otherwise the daily cleanup could delete a real member's account.
    const firstVerify = user.emailVerified === false;
    if (firstVerify) user.emailVerified = true;
    await env.USERS.put(emailKey(email), JSON.stringify(user));
    await env.USERS.delete(`reset:${token}`);
    if (firstVerify) await purgeKeysFor(env, email, ["verify:"]);
    const sess = await createSession(env, email);
    return json({ user: publicUser(user) }, 200, { "Set-Cookie": cookie("sib_session", sess, SESSION_DAYS * 86400) });
  }

  // ---- email verification: confirm with a token ----
  if (path === "/auth/verify" && request.method === "POST") {
    if (!(await rateLimit(env, request, "verify", 30, 600))) return json({ error: "Too many attempts. Please wait a few minutes and try again." }, 429);
    const { token } = await request.json().catch(() => ({}));
    if (!token) return json({ error: "Invalid verification link." }, 400);
    const email = await env.USERS.get(`verify:${token}`);
    if (!email) return json({ error: "This verification link is invalid or has expired." }, 400);
    const user = await env.USERS.get(emailKey(email), "json");
    if (!user) return json({ error: "Account not found." }, 404);
    const firstTime = user.emailVerified === false;
    user.emailVerified = true;
    // For an admin address, a verification click must never activate a
    // password the clicker didn't set (a squatter may have registered it).
    // Drop it: the admin signs in with Google or sets one via "Forgot password"
    // (allowed for this record by canSetPassword).
    if (firstTime && user.pass && adminList(env).includes(email)) { delete user.pass; delete user.salt; delete user.passIter; }
    await env.USERS.put(emailKey(email), JSON.stringify(user));
    await env.USERS.delete(`verify:${token}`);
    // The account is real now → fire the welcome + admin signup notice once.
    if (firstTime) {
      await runBg(ctx, Promise.all([
        notify(env, "signup", { email, via: "password" }, {
          to: await adminEmails(env), subject: "New shouldiboat.com signup",
          html: `<div style="font-family:system-ui,sans-serif"><h2>New signup</h2><p><b>${htmlEscape(email)}</b> just created an account (email/password).</p></div>`,
          ttlDays: 30,
        }),
        welcomeNotify(env, user, url),
      ]));
    }
    const sess = await createSession(env, email);
    return json({ user: publicUser(user) }, 200, { "Set-Cookie": cookie("sib_session", sess, SESSION_DAYS * 86400) });
  }

  // ---- email verification: resend the link ----
  if (path === "/auth/resend-verification" && request.method === "POST") {
    if (!(await rateLimit(env, request, "resend", 10, 600))) return json({ error: "Too many requests. Please wait a few minutes and try again." }, 429);
    const { email } = await request.json().catch(() => ({}));
    const e = (email || "").trim().toLowerCase();
    if (validEmail(e)) {
      const user = await env.USERS.get(emailKey(e), "json");
      if (user && user.pass && user.emailVerified === false) {
        const vtoken = randHex(20);
        await env.USERS.put(`verify:${vtoken}`, e, { expirationTtl: 86400 });
        const link = `${siteBase(env, url)}/?verify=${vtoken}`;
        // Await the send here (user-initiated, latency is fine) so a real
        // failure surfaces instead of a silent "on its way ✓".
        const r = await notify(env, "email_verification", { email: e }, {
          to: e, subject: "Confirm your email · shouldiboat.com",
          html: verifyHtml(link), ttlDays: 7,
        });
        if (!r.emailSent) return json({ error: "We couldn't send the email just now. Please try again in a moment." }, 502);
      }
    }
    return json({ ok: true }); // don't reveal whether the account exists/needs it
  }

  // ---- unsubscribe from non-essential email (token-based, no login) ----
  if (path === "/unsubscribe" && (request.method === "GET" || request.method === "POST")) {
    const t = url.searchParams.get("u") || "";
    const email = t ? await env.USERS.get(`unsub:${t}`) : null;
    const setOptOut = async (val) => {
      if (!email) return;
      const u = await env.USERS.get(emailKey(email), "json");
      if (u) { u.emailOptOut = val; await env.USERS.put(emailKey(email), JSON.stringify(u)); }
    };
    // One-click unsubscribe (RFC 8058): mail clients POST here automatically.
    if (request.method === "POST") { await setOptOut(true); return new Response("Unsubscribed", { status: 200 }); }
    // Human visit from the email footer link.
    const resub = url.searchParams.get("action") === "resubscribe";
    let inner;
    if (!email) {
      inner = `<h1>Link expired</h1><p>This unsubscribe link is no longer valid. You can manage email preferences from your <a href="/account">account</a>.</p>`;
    } else if (resub) {
      await setOptOut(false);
      inner = `<h1>You're resubscribed</h1><p>You'll receive occasional non-essential emails again. Account &amp; security emails are always sent.</p><p><a class="btn" href="/">Back to shouldiboat.com</a></p>`;
    } else {
      await setOptOut(true);
      inner = `<h1>You're unsubscribed</h1><p>We won't send you non-essential emails. Account &amp; security messages (verification, password resets, receipts) are still delivered.</p><p>Changed your mind? <a href="/unsubscribe?u=${encodeURIComponent(t)}&amp;action=resubscribe">Resubscribe</a>.</p><p><a class="btn" href="/">Back to shouldiboat.com</a></p>`;
    }
    const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Email preferences · shouldiboat.com</title><style>body{font-family:system-ui,-apple-system,sans-serif;background:#0b1d2a;color:#e7eef4;margin:0;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:24px}.card{background:#10293b;border:1px solid #1d3a4f;border-radius:14px;max-width:480px;padding:32px;box-shadow:0 8px 40px rgba(0,0,0,.35)}h1{margin:0 0 12px;font-size:22px}p{line-height:1.55;color:#b9c7d4}a{color:#36b3cf}.btn{display:inline-block;margin-top:16px;background:#008BA8;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none}</style></head><body><div class="card">${inner}</div></body></html>`;
    return new Response(page, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } });
  }

  // ---- CSP violation collector (public; from the report-only policy) ----
  if (path === "/api/csp-report" && request.method === "POST") {
    // Rate-limit so a hostile page can't flood KV via the public endpoint.
    if (!(await rateLimit(env, request, "csp", 40, 60))) return new Response(null, { status: 204 });
    try {
      const raw = await request.json().catch(() => null);
      // Accept both the classic {"csp-report":{...}} and Reporting-API [{...}] shapes.
      const r = raw && (raw["csp-report"] || (Array.isArray(raw) ? raw[0]?.body : raw.body) || raw) || {};
      const directive = String(r["effective-directive"] || r["violated-directive"] || r.effectiveDirective || "unknown").split(" ")[0].slice(0, 40);
      const blocked = String(r["blocked-uri"] || r.blockedURL || r.blockedURI || "").slice(0, 300);
      let host = "inline";
      try { if (blocked && blocked.startsWith("http")) host = new URL(blocked).host; else if (blocked) host = blocked.split(":")[0]; } catch (e) { /* keep */ }
      // Dedupe by (directive, host) so distinct violations collapse to few keys.
      await env.USERS.put(`csp:${directive}:${host}`.slice(0, 380),
        JSON.stringify({ directive, blocked, documentUri: String(r["document-uri"] || r.documentURL || "").slice(0, 300), timestamp: new Date().toISOString() }),
        { expirationTtl: 7 * 86400 });
    } catch (e) { /* ignore malformed reports */ }
    return new Response(null, { status: 204 });
  }

  // ---- admin: list recent CSP report-only violations ----
  if (path === "/api/admin/csp-reports" && request.method === "GET") {
    const u = await userFromRequest(env, request);
    if (!u) return json({ error: "Not signed in." }, 401);
    if (!isAdmin(env, u)) return json({ error: "Forbidden — not an admin account." }, 403);
    const list = await env.USERS.list({ prefix: "csp:", limit: 200 });
    const reports = [];
    for (const k of list.keys) { const v = await env.USERS.get(k.name, "json"); if (v) reports.push(v); }
    reports.sort((a, b) => (b.timestamp || "").localeCompare(a.timestamp || ""));
    return json({ reports: reports.slice(0, 100) });
  }

  // ---- login ----
  if (path === "/auth/login" && request.method === "POST") {
    if (!(await rateLimit(env, request, "login", 20, 600))) return json({ error: "Too many sign-in attempts. Please wait a few minutes and try again." }, 429);
    const { email, password } = await request.json().catch(() => ({}));
    if (!validEmail(email) || !password) return json({ error: "Email and password required." }, 400);
    const user = await env.USERS.get(emailKey(email), "json");
    if (!user || !user.pass) return json({ error: "Invalid email or password." }, 401);
    const iter = user.passIter || LEGACY_PBKDF2_ITERATIONS;
    const hash = await pbkdf2(password, user.salt, iter);
    if (!timingSafeEqual(hash, user.pass)) return json({ error: "Invalid email or password." }, 401);
    if (user.emailVerified === false) // explicit false = newer unverified account (old accounts grandfathered)
      return json({ error: "Please confirm your email first. Check your inbox for the verification link.", needsVerification: true, email: user.email }, 403);
    // Transparently upgrade the password hash to the current work factor.
    if (iter < PBKDF2_ITERATIONS) {
      user.salt = randHex(16);
      user.pass = await pbkdf2(password, user.salt, PBKDF2_ITERATIONS);
      user.passIter = PBKDF2_ITERATIONS;
      await env.USERS.put(emailKey(user.email), JSON.stringify(user));
    }
    const token = await createSession(env, user.email);
    return json({ user: publicUser(user) }, 200, { "Set-Cookie": cookie("sib_session", token, SESSION_DAYS * 86400) });
  }

  // ---- logout ----
  if (path === "/auth/logout" && request.method === "POST") {
    const token = getCookie(request, "sib_session");
    if (token) await env.USERS.delete(sessKey(token));
    return json({ ok: true }, 200, { "Set-Cookie": cookie("sib_session", "", 0) });
  }

  // ---- me ----
  if (path === "/auth/me" && request.method === "GET") {
    const u = await userFromRequest(env, request);
    return json({ user: u ? { ...publicUser(u), admin: isAdmin(env, u) } : null, billing: !!env.STRIPE_SECRET_KEY });
  }

  // ---- public site config (homepage hero + today's takeover) ----
  if (path === "/api/site-config" && request.method === "GET") {
    const stored = (await env.USERS.get("site:config", "json")) || {};
    const cfg = sanitizeSiteConfig({ ...DEFAULT_SITE_CONFIG, ...stored });
    const today = isoDay();
    // Every campaign live today; the page picks the most specific match for
    // its launch/region (src/sponsor-target.js). `takeover` stays for any
    // cached older client: the first everywhere campaign.
    const takeovers = cfg.takeovers.filter((t) => t.start && t.start <= today && today <= (t.end || t.start));
    const takeover = takeovers.find((t) => !t.regions.length && !t.spots.length) || null;
    return json({ hero: cfg.hero, takeover, takeovers, gam: cfg.gam, ads: cfg.ads });
  }

  // ---- admin: read / write full site config ----
  if (path === "/api/admin/config" && (request.method === "GET" || request.method === "PUT")) {
    const u = await userFromRequest(env, request);
    if (!u) return json({ error: "Not signed in." }, 401);
    if (!isAdmin(env, u)) return json({ error: "Forbidden — not an admin account." }, 403);
    if (request.method === "GET") {
      const stored = (await env.USERS.get("site:config", "json")) || {};
      return json({ config: sanitizeSiteConfig({ ...DEFAULT_SITE_CONFIG, ...stored }), adminEmail: u.email });
    }
    const body = await request.json().catch(() => ({}));
    const cfg = sanitizeSiteConfig(body.config);
    await env.USERS.put("site:config", JSON.stringify({ ...cfg, updatedAt: new Date().toISOString(), updatedBy: u.email }));
    return json({ config: cfg, savedAt: new Date().toISOString() });
  }

  // ---- admin: search users ----
  if (path === "/api/admin/users" && request.method === "GET") {
    const u = await userFromRequest(env, request);
    if (!u) return json({ error: "Not signed in." }, 401);
    if (!isAdmin(env, u)) return json({ error: "Forbidden — not an admin account." }, 403);
    const q = (url.searchParams.get("q") || "").trim().toLowerCase();
    const list = await env.USERS.list({ prefix: "user:", limit: 1000 });
    // Email is in the key, so we can filter without fetching every record.
    const matches = list.keys.filter((k) => !q || k.name.slice(5).toLowerCase().includes(q)).slice(0, 200);
    const users = [];
    for (const k of matches) {
      const rec = await env.USERS.get(k.name, "json");
      if (rec && rec.email) users.push(adminUserSummary(rec));
    }
    users.sort((a, b) => (b.created || "").localeCompare(a.created || ""));
    return json({ users, total: list.keys.length, shown: users.length });
  }

  // ---- admin: email/notification log (newest first) ----
  if (path === "/api/admin/notifications" && request.method === "GET") {
    const u = await userFromRequest(env, request);
    if (!u) return json({ error: "Not signed in." }, 401);
    if (!isAdmin(env, u)) return json({ error: "Forbidden — not an admin account." }, 403);
    const list = await env.USERS.list({ prefix: "admin:notification:", limit: 1000 });
    const recent = list.keys.slice(-150).reverse(); // keys sort ascending by ts → newest last
    const notifications = [];
    for (const k of recent) { const n = await env.USERS.get(k.name, "json"); if (n) notifications.push(n); }
    notifications.sort((a, b) => (b.timestamp || "").localeCompare(a.timestamp || ""));
    return json({ notifications: notifications.slice(0, 100) });
  }

  // ---- public: request a new location (demand signal for expansion) ----
  // Anyone can ask for a launch we don't cover yet, and optionally hand us the
  // local webcam URL (the part we can't automate). Stored as a demand list and
  // pinged to admins so we know where to expand next.
  if (path === "/api/request-location" && request.method === "POST") {
    if (!(await rateLimit(env, request, "locreq", 8, 3600))) return json({ error: "Too many requests. Try again later." }, 429);
    const body = await request.json().catch(() => ({}));
    const clean = (v, max) => String(v ?? "").replace(/[\u0000-\u001f]+/g, " ").trim().slice(0, max);
    const location = clean(body.location, 120);
    if (location.length < 2) return json({ error: "Please enter a location." }, 400);
    const webcam = clean(body.webcam, 300);
    const note = clean(body.note, 500);
    const u = await userFromRequest(env, request).catch(() => null);
    let email = clean(body.email, 254);
    if (email && !validEmail(email)) email = ""; // keep the request, drop a bad address
    email = email || (u && u.email) || "";
    const rec = { location, email, webcam, note, from: (u && u.email) || null, at: new Date().toISOString() };
    const ts = Date.now();
    try { await env.USERS.put(`locreq:${ts}:${randHex(3)}`, JSON.stringify(rec), { expirationTtl: 180 * 86400 }); } catch (e) { /* ignore */ }
    // KV-log always (shows in the admin notifications feed) + email admins if configured.
    const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const rows = [["Location", location], ["From", email || "(not given)"], ["Webcam", webcam || "(none)"], ["Note", note || "(none)"]]
      .map(([k, v]) => `<tr><td style="padding:2px 12px 2px 0;color:#5b6b78">${k}</td><td><b>${esc(v)}</b></td></tr>`).join("");
    const html = `<div style="font-family:system-ui,sans-serif;color:#1a2b38"><h2 style="margin:0 0 8px">New location request</h2><table style="border-collapse:collapse;font-size:14px">${rows}</table></div>`;
    const to = (await adminEmails(env))[0];
    runBg(ctx, notify(env, "location_request", { location, email, webcam }, to ? { to, subject: `Location request: ${location}`, html, ttlDays: 60 } : null));
    return json({ ok: true });
  }

  // ---- public: geocode a US ZIP or a place name -> lat/lon ----
  // ZIP via the key-less Zippopotam service; a place name ("Annapolis, MD") via
  // OpenStreetMap Nominatim. Both cached in KV so repeat lookups are instant and
  // we stay gentle on the upstreams. Fails soft — the UI just shows a note.
  if (path === "/api/geocode" && request.method === "GET") {
    if (!(await rateLimit(env, request, "geocode", 40, 3600))) return json({ error: "Too many lookups. Try again later." }, 429);
    const zip = (url.searchParams.get("zip") || "").trim();
    const q = (url.searchParams.get("q") || "").trim().slice(0, 120);
    if (zip) {
      if (!/^\d{5}$/.test(zip)) return json({ error: "Enter a 5-digit US ZIP code." }, 400);
      const cacheKey = `geo:zip:${zip}`;
      const cached = await env.USERS.get(cacheKey, "json").catch(() => null);
      if (cached) return json(cached);
      try {
        const resp = await fetch(`https://api.zippopotam.us/us/${zip}`, { signal: AbortSignal.timeout(6000), headers: { "User-Agent": "shouldiboat.com" } });
        if (!resp.ok) return json({ error: "That ZIP code wasn't found." }, 404);
        const d = await resp.json();
        const p = (d.places || [])[0];
        const lat = p && parseFloat(p.latitude), lon = p && parseFloat(p.longitude);
        if (!p || Number.isNaN(lat) || Number.isNaN(lon)) return json({ error: "That ZIP code wasn't found." }, 404);
        const place = `${p["place name"] || ""}, ${p["state abbreviation"] || p.state || ""}`.replace(/^,\s*|,\s*$/g, "");
        const out = { zip, lat, lon, place };
        await env.USERS.put(cacheKey, JSON.stringify(out), { expirationTtl: 30 * 86400 }).catch(() => {});
        return json(out);
      } catch (e) {
        return json({ error: "Couldn't look up that ZIP right now." }, 502);
      }
    }
    if (q.length >= 2) {
      const cacheKey = `geo:q:${q.toLowerCase()}`;
      const cached = await env.USERS.get(cacheKey, "json").catch(() => null);
      if (cached) return json(cached);
      try {
        const u = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=jsonv2&limit=1&countrycodes=us&addressdetails=1`;
        const resp = await fetch(u, { signal: AbortSignal.timeout(6000), headers: { "User-Agent": "shouldiboat.com (seth.babcock@gmail.com)" } });
        if (!resp.ok) return json({ error: "Couldn't look up that place right now." }, 502);
        const arr = await resp.json();
        const p = Array.isArray(arr) ? arr[0] : null;
        const lat = p && parseFloat(p.lat), lon = p && parseFloat(p.lon);
        if (!p || Number.isNaN(lat) || Number.isNaN(lon)) return json({ error: "No match for that place. Try a nearby town, or a ZIP." }, 404);
        const a = p.address || {};
        const town = a.city || a.town || a.village || a.hamlet || a.county || (p.display_name || "").split(",")[0];
        const st = a.state_code || a.state || "";
        const place = [town, st].filter(Boolean).join(", ") || q;
        const out = { q, lat, lon, place };
        await env.USERS.put(cacheKey, JSON.stringify(out), { expirationTtl: 30 * 86400 }).catch(() => {});
        return json(out);
      } catch (e) {
        return json({ error: "Couldn't look up that place right now." }, 502);
      }
    }
    return json({ error: "Enter a place or a 5-digit ZIP." }, 400);
  }

  // ---- admin: location-request demand list (newest first) ----
  if (path === "/api/admin/location-requests" && request.method === "GET") {
    const u = await userFromRequest(env, request);
    if (!u) return json({ error: "Not signed in." }, 401);
    if (!isAdmin(env, u)) return json({ error: "Forbidden — not an admin account." }, 403);
    const list = await env.USERS.list({ prefix: "locreq:", limit: 1000 });
    const recent = list.keys.slice(-200).reverse(); // keys sort ascending by ts → newest last
    const requests = [];
    for (const k of recent) { const r = await env.USERS.get(k.name, "json"); if (r) requests.push(r); }
    requests.sort((a, b) => (b.at || "").localeCompare(a.at || ""));
    return json({ requests: requests.slice(0, 150) });
  }

  // ---- public: report bad cams / suggest a better one for a spot ----
  if (path === "/api/request-cam" && request.method === "POST") {
    if (!(await rateLimit(env, request, "camreq", 12, 3600))) return json({ error: "Too many suggestions just now. Try again later." }, 429);
    const body = await request.json().catch(() => ({}));
    const clean = (v, max) => String(v ?? "").replace(/[\u0000-\u001f]+/g, " ").trim().slice(0, max);
    const spot = clean(body.spot, 120);
    const webcam = clean(body.webcam, 300);
    const note = clean(body.note, 500);
    // Optional per-cam report: { cam, reason }. reason must be one of
    // CAM_REPORT_REASONS; an unknown reason is a 400, not silently stored.
    const camName = clean(body.cam, 160);
    const reason = clean(body.reason, 20).toLowerCase();
    if (reason && !CAM_REPORT_REASONS.includes(reason)) return json({ error: "Unknown report reason." }, 400);
    if (reason && !camName) return json({ error: "Say which cam you are reporting." }, 400);
    if (!spot || (!webcam && !note && !camName)) return json({ error: "Add a webcam link or a note." }, 400);
    if (camName) {
      // Only cams the site actually lists (built-in or admin-added) can be reported.
      const cfg = await env.USERS.get("site:config", "json").catch(() => null);
      const known = new Set([...CAMS, ...applyCamConfig(cfg?.cams)].map((c) => c.name));
      if (!known.has(camName) && !WINDY_CAM_NAME.test(camName)) return json({ error: "Unknown cam." }, 400);
    }
    const u = await userFromRequest(env, request).catch(() => null);
    let email = clean(body.email, 254); if (email && !validEmail(email)) email = "";
    email = email || (u && u.email) || "";
    const lat = Number(body.lat), lon = Number(body.lon);
    // Hashed IP (never the raw address) so the admin can count unique reporters.
    const ipRaw = request.headers.get("CF-Connecting-IP") || request.headers.get("X-Forwarded-For") || "unknown";
    const rh = camName ? [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`camreq:${ipRaw}`)))].slice(0, 8).map((b) => b.toString(16).padStart(2, "0")).join("") : "";
    const rec = { spot, lat: Number.isFinite(lat) ? lat : null, lon: Number.isFinite(lon) ? lon : null, webcam, note, current: clean(body.current, 300), email, ...(camName ? { cam: camName, reason: reason || "other", rh } : {}), at: new Date().toISOString() };
    const ts = Date.now();
    try { await env.USERS.put(`camreq:r${String(1e13 - ts).padStart(14, "0")}:${randHex(3)}`, JSON.stringify(rec), { expirationTtl: 180 * 86400 }); } catch (e) { /* ignore */ }
    const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const rows = [["Spot", spot], ...(camName ? [["Reported cam", `${camName} (${rec.reason})`]] : []), ["Suggested cam", webcam || "(none)"], ["Note", note || "(none)"], ["Currently showing", rec.current || "(unknown)"], ["From", email || "(not given)"]]
      .map(([k, v]) => `<tr><td style="padding:2px 12px 2px 0;color:#5b6b78">${k}</td><td><b>${esc(v)}</b></td></tr>`).join("");
    const html = `<div style="font-family:system-ui,sans-serif;color:#1a2b38"><h2 style="margin:0 0 8px">Webcam suggestion</h2><table style="border-collapse:collapse;font-size:14px">${rows}</table></div>`;
    const to = (await adminEmails(env))[0];
    runBg(ctx, notify(env, "cam_request", { spot, webcam }, to ? { to, subject: `Webcam suggestion: ${spot}`, html, ttlDays: 60 } : null));
    return json({ ok: true });
  }
  if (path === "/api/admin/cam-requests" && request.method === "GET") {
    const u = await userFromRequest(env, request);
    if (!u) return json({ error: "Not signed in." }, 401);
    if (!isAdmin(env, u)) return json({ error: "Forbidden — not an admin account." }, 403);
    // New keys are reverse-time ("camreq:r…", newest sort first); legacy keys
    // are "camreq:<ms>" (oldest first) and age out within 180 days.
    const fresh = await env.USERS.list({ prefix: "camreq:r", limit: 200 });
    const legacy = await env.USERS.list({ prefix: "camreq:1", limit: 1000 });
    const names = [...fresh.keys.map((k) => k.name), ...legacy.keys.slice(-200).map((k) => k.name)];
    const requests = [];
    for (const n of names) { const r = await env.USERS.get(n, "json"); if (r) requests.push(r); }
    requests.sort((a, b) => (b.at || "").localeCompare(a.at || ""));
    const newest = requests.slice(0, 200);
    return json({ requests: newest.slice(0, 150).map(({ rh, ...r }) => r), byCam: groupCamReports(newest) });
  }

  // ---- public: build a page for a point (self-serve publish) ----
  // Resolves the marine context server-side (never trusts client-supplied
  // zone/office), stores it as a builtspot:<slug>, and returns the /spot slug.
  // Published pages are live + shareable immediately but stay noindex and out of
  // the directory until an admin features them (and an admin can disable/delete).
  if (path === "/api/build-page" && request.method === "POST") {
    const u = await userFromRequest(env, request).catch(() => null);
    if (!u) return json({ error: "Please sign in to build a page.", needsAuth: true }, 401);
    if (!(await rateLimit(env, request, "buildpage", 10, 3600))) return json({ error: "Too many pages built just now. Try again later." }, 429);
    const body = await request.json().catch(() => ({}));
    const lat = Math.round(parseFloat(body.lat) * 1e4) / 1e4, lon = Math.round(parseFloat(body.lon) * 1e4) / 1e4;
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return json({ error: "Invalid coordinates." }, 400);
    let name = String(body.name ?? "").replace(/[\u0000-\u001f]+/g, " ").trim().slice(0, 80);
    let mctx;
    try { mctx = await resolveMarineContext(lat, lon); } catch (e) { mctx = null; }
    if (!mctx) return json({ error: "That spot isn't on boatable water we can forecast." }, 422);
    if (!name) name = mctx.relName || `${lat}, ${lon}`;
    // Reuse an existing page for the same ~1 km cell instead of making duplicates.
    const cellKey = `builtcell:${Math.round(lat * 100) / 100},${Math.round(lon * 100) / 100}`;
    const existing = await env.USERS.get(cellKey);
    if (existing) {
      const rec = await env.USERS.get(`builtspot:${existing}`, "json").catch(() => null);
      if (rec && !rec.disabled) return json({ slug: existing, url: `/spot/${existing}`, existed: true });
    }
    const base = (name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40)) || "spot";
    const slug = `${base}-${randHex(2)}`;
    const rec = {
      slug, name, lat, lon,
      zone: mctx.zone, zoneName: mctx.zoneName, office: mctx.office, product: mctx.product,
      lake: mctx.lake, buoys: [], water: mctx.water || null, sea: mctx.sea ?? null,
      featured: false, disabled: false,
      createdAt: new Date().toISOString(), createdBy: u.email,
    };
    await env.USERS.put(`builtspot:${slug}`, JSON.stringify(rec));
    await env.USERS.put(cellKey, slug, { expirationTtl: 400 * 86400 });
    runBg(ctx, notify(env, "page_built", { name, slug, lake: mctx.lake }, null));
    return json({ slug, url: `/spot/${slug}` });
  }

  // ---- admin: built pages (feature / disable / delete) ----
  if (path === "/api/admin/built-spots" && request.method === "GET") {
    const u = await userFromRequest(env, request);
    if (!u) return json({ error: "Not signed in." }, 401);
    if (!isAdmin(env, u)) return json({ error: "Forbidden — not an admin account." }, 403);
    const list = await env.USERS.list({ prefix: "builtspot:", limit: 1000 });
    const spots = [];
    for (const k of list.keys) { const b = await env.USERS.get(k.name, "json"); if (b) spots.push(b); }
    spots.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
    return json({ spots });
  }
  if (path === "/api/admin/built-spot" && request.method === "POST") {
    const u = await userFromRequest(env, request);
    if (!u) return json({ error: "Not signed in." }, 401);
    if (!isAdmin(env, u)) return json({ error: "Forbidden — not an admin account." }, 403);
    const { slug, action } = await request.json().catch(() => ({}));
    const rec = slug ? await env.USERS.get(`builtspot:${slug}`, "json").catch(() => null) : null;
    if (!rec) return json({ error: "Page not found." }, 404);
    if (action === "delete") { await env.USERS.delete(`builtspot:${slug}`); return json({ ok: true, deleted: true }); }
    if (action === "feature") rec.featured = true;
    else if (action === "unfeature") rec.featured = false;
    else if (action === "disable") rec.disabled = true;
    else if (action === "enable") rec.disabled = false;
    else return json({ error: "Unknown action." }, 400);
    await env.USERS.put(`builtspot:${slug}`, JSON.stringify(rec));
    return json({ ok: true, spot: rec });
  }

  // ---- first-party hit beacon (public, cookieless): counts visits/visitors ----
  if (path === "/api/hit" && (request.method === "POST" || request.method === "GET")) {
    if (env.USERS) {
      const today = isoDay();
      const bump = async (key) => {
        const cur = Number(await env.USERS.get(key)) || 0;
        await env.USERS.put(key, String(cur + 1), { expirationTtl: 70 * 86400 });
      };
      await bump(`pv:${today}`); // a visit (page load)
      if (url.searchParams.get("v") === "1") await bump(`uv:${today}`); // a new daily visitor
    }
    return new Response(null, { status: 204 });
  }

  // ---- sponsor view/click beacon (public, cookieless) ----
  // Body {id, k:"v"|"c"}. Counts per campaign per UTC day under sp:<id>:<day>
  // so admin can report views and clicks to the sponsor. Only campaigns that
  // exist are counted (keeps stray ids from creating keys). Read-modify-write,
  // so a burst of simultaneous hits can undercount slightly.
  if (path === "/api/sponsor-hit" && request.method === "POST") {
    if (env.USERS) {
      const body = await request.json().catch(() => null);
      const id = body && typeof body.id === "string" ? body.id.slice(0, 60) : "";
      const k = body && body.k === "c" ? "c" : "v";
      const cfg = (await env.USERS.get("site:config", "json").catch(() => null)) || {};
      if (id && (cfg.takeovers || []).some((t) => t.id === id)) {
        const key = `sp:${id}:${isoDay()}`;
        const cur = (await env.USERS.get(key, "json").catch(() => null)) || { v: 0, c: 0 };
        cur[k] = (cur[k] || 0) + 1;
        await env.USERS.put(key, JSON.stringify(cur), { expirationTtl: 400 * 86400 });
      }
    }
    return new Response(null, { status: 204 });
  }

  // ---- admin: sponsor views/clicks per campaign over its run (max 120 days) ----
  if (path === "/api/admin/sponsor-stats" && request.method === "GET") {
    const u = await userFromRequest(env, request);
    if (!u) return json({ error: "Not signed in." }, 401);
    if (!isAdmin(env, u)) return json({ error: "Forbidden — not an admin account." }, 403);
    const cfg = sanitizeSiteConfig({ ...DEFAULT_SITE_CONFIG, ...((await env.USERS.get("site:config", "json")) || {}) });
    const today = isoDay(), DAY = 86400000;
    const out = {};
    for (const t of cfg.takeovers) {
      if (!t.start || t.start > today) { out[t.id] = { views: 0, clicks: 0, days: [] }; continue; }
      const end = (t.end || t.start) < today ? (t.end || t.start) : today;
      let d = Date.parse(`${t.start}T00:00:00Z`);
      const stop = Date.parse(`${end}T00:00:00Z`);
      if (stop - d > 120 * DAY) d = stop - 120 * DAY;
      const days = [];
      for (; d <= stop; d += DAY) {
        const day = isoDay(new Date(d));
        const c = (await env.USERS.get(`sp:${t.id}:${day}`, "json").catch(() => null)) || { v: 0, c: 0 };
        days.push({ date: day, views: c.v || 0, clicks: c.c || 0 });
      }
      out[t.id] = { views: days.reduce((a, x) => a + x.views, 0), clicks: days.reduce((a, x) => a + x.clicks, 0), days };
    }
    return json({ stats: out });
  }

  // ---- sampled ad fill beacon (public, cookieless) ----
  // Body {r:[{p:placement, s:status}]}; one batched request per sampled page
  // load. Aggregated per UTC day under ad:<day> so /admin can show fill rates.
  if (path === "/api/adstat" && request.method === "POST") {
    if (env.USERS) {
      const body = await request.json().catch(() => null);
      const rows = (body && Array.isArray(body.r) ? body.r : []).slice(0, 10)
        .filter((x) => x && AD_PLACEMENTS.some((p) => p.key === x.p) && ["filled", "unfilled", "noresponse"].includes(x.s));
      if (rows.length) {
        const key = `ad:${isoDay()}`;
        const cur = (await env.USERS.get(key, "json").catch(() => null)) || {};
        for (const { p, s } of rows) {
          cur[p] = cur[p] || { filled: 0, unfilled: 0, noresponse: 0 };
          cur[p][s] = (cur[p][s] || 0) + 1;
        }
        await env.USERS.put(key, JSON.stringify(cur), { expirationTtl: 70 * 86400 });
      }
    }
    return new Response(null, { status: 204 });
  }

  // ---- admin: ad fill rates, last 14 days ----
  if (path === "/api/admin/adstats" && request.method === "GET") {
    const u = await userFromRequest(env, request);
    if (!u) return json({ error: "Not signed in." }, 401);
    if (!isAdmin(env, u)) return json({ error: "Forbidden — not an admin account." }, 403);
    const DAY = 86400000, now = Date.now();
    const days = [];
    for (let i = 13; i >= 0; i--) {
      const d = isoDay(new Date(now - i * DAY));
      days.push({ date: d, byPlacement: (await env.USERS.get(`ad:${d}`, "json").catch(() => null)) || {} });
    }
    return json({ days, sampleRate: 0.25 });
  }

  // ---- admin: account/traffic stats (cached ~5 min) ----
  if (path === "/api/admin/stats" && request.method === "GET") {
    const u = await userFromRequest(env, request);
    if (!u) return json({ error: "Not signed in." }, 401);
    if (!isAdmin(env, u)) return json({ error: "Forbidden — not an admin account." }, 403);
    const cacheKey = new Request("https://sib-admin-stats.local/all");
    const cache = typeof caches !== "undefined" && caches.default ? caches.default : null;
    if (cache && url.searchParams.get("fresh") !== "1") {
      const hit = await cache.match(cacheKey);
      if (hit) return hit;
    }
    const userList = await env.USERS.list({ prefix: "user:", limit: 1000 });
    const sessList = await env.USERS.list({ prefix: "sess:", limit: 1000 });
    let total = 0, adFree = 0, google = 0, password = 0, withBoat = 0;
    const byDay = {};
    for (const k of userList.keys) {
      const rec = await env.USERS.get(k.name, "json");
      if (!rec || !rec.email) continue;
      total++;
      if (rec.adFree) adFree++;
      if (rec.via === "google") google++; else password++;
      if (rec.prefs && rec.prefs.boatType) withBoat++;
      if (rec.created) { const d = String(rec.created).slice(0, 10); byDay[d] = (byDay[d] || 0) + 1; }
    }
    const DAY = 86400000, now = Date.now();
    const signupsByDay = [], visitorsByDay = [], visitsByDay = [];
    for (let i = 29; i >= 0; i--) {
      const d = isoDay(new Date(now - i * DAY));
      signupsByDay.push({ date: d, count: byDay[d] || 0 });
      visitorsByDay.push({ date: d, count: Number(await env.USERS.get(`uv:${d}`)) || 0 });
      visitsByDay.push({ date: d, count: Number(await env.USERS.get(`pv:${d}`)) || 0 });
    }
    const sum = (arr) => arr.reduce((a, b) => a + b.count, 0);
    const stats = {
      totalUsers: total, adFree, freeUsers: total - adFree, via: { google, password }, withBoat,
      conversionPct: total ? Math.round((adFree / total) * 1000) / 10 : 0,
      activeSessions: sessList.keys.length,
      newToday: signupsByDay[signupsByDay.length - 1].count,
      new7d: sum(signupsByDay.slice(-7)), new30d: sum(signupsByDay),
      signupsByDay,
      visitorsToday: visitorsByDay[visitorsByDay.length - 1].count,
      visitors30: sum(visitorsByDay), visits30: sum(visitsByDay),
      visitorsByDay, visitsByDay,
      capped: userList.keys.length >= 1000 || sessList.keys.length >= 1000,
      generatedAt: new Date().toISOString(),
    };
    const resp = new Response(JSON.stringify({ stats }), {
      headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=300" },
    });
    if (cache) await cache.put(cacheKey, resp.clone());
    return resp;
  }

  // ---- admin: read / update a single user ----
  if (path === "/api/admin/user" && (request.method === "GET" || request.method === "POST")) {
    const u = await userFromRequest(env, request);
    if (!u) return json({ error: "Not signed in." }, 401);
    if (!isAdmin(env, u)) return json({ error: "Forbidden — not an admin account." }, 403);
    const email = request.method === "GET"
      ? (url.searchParams.get("email") || "").trim().toLowerCase()
      : ((await request.clone().json().catch(() => ({}))).email || "").trim().toLowerCase();
    if (!email) return json({ error: "email required." }, 400);
    const target = await env.USERS.get(emailKey(email), "json");
    if (!target) return json({ user: null }, 404);
    if (request.method === "GET") return json({ user: adminUserView(target) });
    // POST: either email a password-reset link, or toggle account flags.
    const body = await request.json().catch(() => ({}));
    if (body.action === "sendReset") {
      if (!canSetPassword(target)) return json({ error: "This user signs in with Google, so there's no password to reset." }, 400);
      const token = randHex(20);
      await env.USERS.put(`reset:${token}`, target.email, { expirationTtl: 3600 });
      const link = `${siteBase(env, url)}/?reset=${token}`;
      const r = await notify(env, "admin_password_reset", { email: target.email, by: u.email }, {
        to: target.email, subject: "Reset your shouldiboat.com password",
        html: `<div style="font-family:system-ui,sans-serif"><h2>Reset your password</h2><p>An admin started a password reset for your account. Click below to set a new password (expires in 1 hour).</p><p><a href="${link}" style="display:inline-block;background:#008BA8;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">Reset password</a></p></div>`,
      });
      return json({ ok: true, emailSent: r.emailSent, emailError: r.emailError });
    }
    // Manual override; never starts, changes or cancels Stripe billing. Turning
    // Pro on for someone with no subscription records it as a free comp (who,
    // when) so admins can tell comps from paying members.
    if (typeof body.adFree === "boolean") {
      // An unconfirmed sign-up may be a squatter's; a comp would also exempt
      // it from the daily cleanup of unconfirmed accounts.
      if (body.adFree && target.emailVerified === false) return json({ error: "This account hasn't confirmed its email yet. Ask them to confirm it first." }, 400);
      // A former subscriber from before ended subscriptions were cleared may
      // still carry a dead stripeSubId. Turning Pro on checks Stripe and drops
      // it if the subscription has ended, so the grant is recorded as a comp.
      // If Stripe can't answer, the id is kept (treated as paying).
      if (body.adFree && target.stripeSubId && env.STRIPE_SECRET_KEY) {
        const live = await stripeSubLive(env, target.stripeSubId);
        if (live && ["missing", "canceled", "incomplete_expired"].includes(live.status)) {
          // Still paying through another live ad-free sub (two checkouts)?
          // Then track that one and don't record a comp.
          const other = await stripeOtherLiveAdfreeSub(env, target.stripeCustomerId, target.stripeSubId);
          if (other) target.stripeSubId = other.id; // null = none; Stripe unanswered → keep the old id
        }
      }
      target.adFree = body.adFree;
      if (body.adFree && !target.stripeSubId) target.comp = { by: u.email, at: new Date().toISOString() };
      else delete target.comp;
    }
    await env.USERS.put(emailKey(target.email), JSON.stringify(target));
    return json({ user: adminUserView(target) });
  }

  // ---- serve an admin-uploaded image (public) ----
  if (path.startsWith("/api/asset/") && request.method === "GET") {
    const id = path.slice("/api/asset/".length);
    if (!/^[a-z0-9]+$/i.test(id)) return new Response("Not found", { status: 404 });
    const buf = await env.USERS.get(`asset:${id}`, "arrayBuffer");
    if (!buf) return new Response("Not found", { status: 404 });
    const ct = (await env.USERS.get(`asset:${id}:ct`)) || "image/jpeg";
    // Sandboxed: an uploaded SVG opened directly must not run script on our origin.
    const headers = { "Content-Type": ct, "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox" };
    if (/svg/i.test(ct)) headers["Content-Disposition"] = "attachment";
    return new Response(buf, { headers });
  }

  // ---- admin: upload an image (stored in KV, served at /api/asset/<id>) ----
  if (path === "/api/admin/upload" && request.method === "POST") {
    const u = await userFromRequest(env, request);
    if (!u) return json({ error: "Not signed in." }, 401);
    if (!isAdmin(env, u)) return json({ error: "Forbidden — not an admin account." }, 403);
    const ct = request.headers.get("Content-Type") || "";
    const isImage = /^image\/(png|jpeg|jpg|webp|gif|svg\+xml)$/i.test(ct);
    const isVideo = /^video\/(mp4|webm|quicktime)$/i.test(ct);
    if (!isImage && !isVideo) return json({ error: "Only images (PNG/JPG/WebP/GIF/SVG) or video (MP4/WebM) are allowed." }, 400);
    const buf = await request.arrayBuffer();
    if (!buf.byteLength) return json({ error: "Empty upload." }, 400);
    const cap = isVideo ? 12 * 1024 * 1024 : 4 * 1024 * 1024;
    if (buf.byteLength > cap) return json({ error: isVideo ? "Video too large: max 12 MB (use a short, compressed loop, or host on Cloudflare Stream)." : "Image too large: max 4 MB." }, 413);
    const id = randHex(8);
    await env.USERS.put(`asset:${id}`, buf);
    await env.USERS.put(`asset:${id}:ct`, ct);
    return json({ url: `/api/asset/${id}`, bytes: buf.byteLength });
  }

  // ---- save prefs / favorites ----
  if ((path === "/api/prefs" || path === "/api/favorites") && request.method === "PUT") {
    const u = await userFromRequest(env, request);
    if (!u) return json({ error: "Not signed in." }, 401);
    const body = await request.json().catch(() => ({}));
    if (path === "/api/prefs" && body.prefs && typeof body.prefs === "object") {
      const next = { ...body.prefs };
      // Pro-only toggles can't be switched on from a free account (keep any
      // existing value, so a lapsed member's settings come back if they return).
      if (!isPro(u)) for (const k of PRO_PREFS) if (next[k] && !(u.prefs || {})[k]) delete next[k];
      u.prefs = next;
    }
    if (path === "/api/favorites" && Array.isArray(body.favorites)) {
      const next = [...new Set(body.favorites.filter((x) => typeof x === "string"))].slice(0, 50);
      const had = (u.favorites || []).length;
      // Free plan: up to FREE_FAVORITES_MAX starred ports. Never strip ports a
      // member already has (e.g. after a Pro lapse); only block adding past the cap.
      if (!isPro(u) && next.length > Math.max(FREE_FAVORITES_MAX, had)) {
        return json({ error: `The free plan covers ${FREE_FAVORITES_MAX} starred ports. Go Pro for unlimited.`, upgrade: true, limit: FREE_FAVORITES_MAX, user: publicUser(u) }, 402);
      }
      u.favorites = next;
    }
    const { _token, ...store } = u;
    await env.USERS.put(emailKey(u.email), JSON.stringify(store));
    return json({ user: publicUser(u) });
  }

  // ---- email opt-out toggle (signed-in; complements the token /unsubscribe) ----
  if (path === "/api/email-optout" && request.method === "POST") {
    const u = await userFromRequest(env, request);
    if (!u) return json({ error: "Not signed in." }, 401);
    const body = await request.json().catch(() => ({}));
    u.emailOptOut = !!body.optOut;
    const { _token, ...store } = u;
    await env.USERS.put(emailKey(u.email), JSON.stringify(store));
    return json({ user: publicUser(u) });
  }

  // ---- Google OAuth ----
  if (path === "/auth/google" && request.method === "GET") {
    if (!env.GOOGLE_CLIENT_ID) return json({ error: "Google sign-in not configured." }, 503);
    // The Secure state cookie below only sticks over https; if the flow starts on
    // http (bare-domain mobile hit) the cookie is dropped and the callback fails
    // state validation. Upgrade to https first so the whole flow stays secure.
    if (url.protocol === "http:") {
      const https = new URL(url.toString());
      https.protocol = "https:";
      return new Response(null, { status: 302, headers: { Location: https.toString() } });
    }
    const state = randHex(16);
    const redirect = googleRedirectUri(env, url);
    const g = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    g.searchParams.set("client_id", env.GOOGLE_CLIENT_ID);
    g.searchParams.set("redirect_uri", redirect);
    g.searchParams.set("response_type", "code");
    g.searchParams.set("scope", "openid email");
    g.searchParams.set("state", state);
    return new Response(null, { status: 302, headers: { Location: g.toString(), "Set-Cookie": cookie("sib_oauth", state, 600) } });
  }
  if (path === "/auth/google/callback" && request.method === "GET") {
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return json({ error: "Google sign-in not configured." }, 503);
    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    if (!code || !state || state !== getCookie(request, "sib_oauth")) return new Response("Invalid OAuth state", { status: 400 });
    const tok = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ code, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: googleRedirectUri(env, url), grant_type: "authorization_code" }),
    }).then((r) => r.json()).catch(() => null);
    if (!tok || !tok.id_token) return new Response("OAuth exchange failed", { status: 502 });
    const payload = JSON.parse(atob(tok.id_token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    const email = (payload.email || "").toLowerCase();
    if (!email) return new Response("No email from Google", { status: 502 });
    // Only trust an address Google has verified; otherwise anyone could sign in
    // as (or claim admin for) an address they don't control.
    if (payload.email_verified !== true && payload.email_verified !== "true") return new Response("Your Google account's email address isn't verified.", { status: 403 });
    let user = await env.USERS.get(emailKey(email), "json");
    // An unverified password account was never proven to be its owner's:
    // anyone can register any address. Google has now verified the owner, so
    // promote the account and drop its password. Otherwise a squatter's
    // password would start working once the owner verified, which could hand
    // them the account (or admin). The rest of the record is kept: a squatter
    // can't write to it (no session until verified), and real members who
    // skipped verification and used Google sign-in may have favorites or Pro.
    if (user && user.emailVerified === false) {
      user = { ...user, emailVerified: true, via: "google" };
      delete user.pass; delete user.salt; delete user.passIter;
      await env.USERS.put(emailKey(email), JSON.stringify(user));
    }
    if (!user) {
      user = { id: randHex(8), email, created: new Date().toISOString(), prefs: {}, favorites: [], adFree: false, via: "google", emailVerified: true };
      await env.USERS.put(emailKey(email), JSON.stringify(user));
      await runBg(ctx, Promise.all([
        notify(env, "signup", { email, via: "google" }, {
          to: await adminEmails(env), subject: "New shouldiboat.com signup",
          html: `<div style="font-family:system-ui,sans-serif"><h2>New signup</h2><p><b>${htmlEscape(email)}</b> just created an account (Google).</p></div>`,
          ttlDays: 30,
        }),
        welcomeNotify(env, user, url),
      ]));
    }
    const token = await createSession(env, email);
    return new Response(null, { status: 302, headers: { Location: "/", "Set-Cookie": cookie("sib_session", token, SESSION_DAYS * 86400) } });
  }

  // ---- Pro plans (public): live prices for the upgrade UI ----
  if (path === "/api/plans" && request.method === "GET") {
    return json({ billing: !!env.STRIPE_SECRET_KEY, plans: await loadPlans(env), freeFavorites: FREE_FAVORITES_MAX });
  }

  // ---- Stripe: start checkout for Pro ----
  if (path === "/api/checkout" && request.method === "POST") {
    if (!env.STRIPE_SECRET_KEY) return json({ error: "Billing is not configured yet." }, 503);
    const u = await userFromRequest(env, request);
    if (!u) return json({ error: "Not signed in." }, 401);
    if (u.adFree) return json({ error: "You're already on Pro." }, 400);
    const reqBody = await request.json().catch(() => ({}));
    const plan = reqBody && reqBody.plan === "year" ? "year" : "month";
    const priceId = priceFor(env, plan);
    if (!priceId) return json({ error: "The yearly plan isn't available yet." }, 400);
    const params = {
      mode: "subscription",
      "line_items[0][price]": priceId,
      "metadata[plan]": plan,

      "line_items[0][quantity]": "1",
      success_url: `${url.origin}/?upgraded=1`,
      cancel_url: `${url.origin}/`,
      client_reference_id: u.email,
      allow_promotion_codes: "true",
      // Tag the session and its subscription so the webhook can tell ad-free
      // purchases apart from any other checkout on this Stripe account (merch).
      "metadata[purpose]": "adfree",
      "subscription_data[metadata][purpose]": "adfree",
    };
    if (u.stripeCustomerId) params.customer = u.stripeCustomerId;
    else params.customer_email = u.email;
    let session = await stripeAPI(env, "checkout/sessions", params);
    // A stale/invalid customer id (e.g. from another sandbox) → retry by email.
    if ((!session || !session.url) && params.customer && /customer/i.test(session?.error?.message || "")) {
      delete params.customer;
      params.customer_email = u.email;
      session = await stripeAPI(env, "checkout/sessions", params);
    }
    if (!session || !session.url) return json({ error: session?.error?.message || "Could not start checkout." }, 502);
    return json({ url: session.url });
  }

  // ---- Stripe: config diagnostics (admin-only, no secrets leaked) ----
  if (path === "/api/billing-status" && request.method === "GET") {
    const u = await userFromRequest(env, request);
    if (!u) return json({ error: "Not signed in." }, 401);
    if (!isAdmin(env, u)) return json({ error: "Forbidden — not an admin account." }, 403);
    const sk = env.STRIPE_SECRET_KEY || "";
    const mode = sk.startsWith("sk_live") ? "live" : sk.startsWith("sk_test") ? "test" : sk ? "unknown" : "none";
    const priceId = env.STRIPE_PRICE_ID || STRIPE_PRICE;
    const status = {
      secretKey: { present: !!sk, mode },
      webhookSecret: { present: !!env.STRIPE_WEBHOOK_SECRET },
      priceId,
      priceOverride: !!env.STRIPE_PRICE_ID,
      yearlyPriceId: env.STRIPE_PRICE_ID_YEARLY || null,
      email: { present: !!env.BREVO_API_KEY, provider: "brevo" },
    };
    // If we have a key, resolve the price live so you can confirm it actually
    // exists in this account/mode — the usual "No such price" cause of failures.
    if (sk) {
      const r = await fetch(`https://api.stripe.com/v1/prices/${encodeURIComponent(priceId)}`, {
        headers: { Authorization: `Bearer ${sk}` },
      }).then((x) => x.json()).catch(() => null);
      status.price = r && r.id
        ? { resolved: true, active: r.active, amount: r.unit_amount, currency: r.currency, interval: r.recurring?.interval || null, livemode: r.livemode }
        : { resolved: false, error: r?.error?.message || "lookup failed" };
      if (env.STRIPE_PRICE_ID_YEARLY) {
        const y = await stripeGET(env, `prices/${encodeURIComponent(env.STRIPE_PRICE_ID_YEARLY)}`).catch(() => null);
        status.yearlyPrice = y && y.id
          ? { resolved: true, active: y.active, amount: y.unit_amount, currency: y.currency, interval: y.recurring?.interval || null, livemode: y.livemode }
          : { resolved: false, error: y?.error?.message || "lookup failed" };
      }
      status.ready = !!sk && !!env.STRIPE_WEBHOOK_SECRET && status.price.resolved === true && status.price.active === true;
    } else {
      status.ready = false;
    }
    return json(status);
  }

  // ---- Stripe: subscription details (for the account page) ----
  if (path === "/api/subscription" && request.method === "GET") {
    if (!env.STRIPE_SECRET_KEY) return json({ error: "Billing is not configured yet." }, 503);
    const u = await userFromRequest(env, request);
    if (!u) return json({ error: "Not signed in." }, 401);
    if (!u.stripeSubId) return json({ subscription: null });
    const s = await stripeGET(env, `subscriptions/${encodeURIComponent(u.stripeSubId)}`);
    if (!s || s.error) return json({ subscription: null, error: s?.error?.message || "Could not load subscription." });
    return json({ subscription: subSummary(s) });
  }

  // ---- Stripe: cancel / resume at period end ----
  if (path === "/api/subscription" && request.method === "POST") {
    if (!env.STRIPE_SECRET_KEY) return json({ error: "Billing is not configured yet." }, 503);
    const u = await userFromRequest(env, request);
    if (!u) return json({ error: "Not signed in." }, 401);
    if (!u.stripeSubId) return json({ error: "No active subscription." }, 400);
    const { action } = await request.json().catch(() => ({}));
    if (action !== "cancel" && action !== "resume") return json({ error: "Unknown action." }, 400);
    // cancel_at_period_end keeps ad-free until the paid-through date; the
    // subscription.updated webhook leaves adFree on until it actually ends.
    const s = await stripeAPI(env, `subscriptions/${encodeURIComponent(u.stripeSubId)}`, {
      cancel_at_period_end: action === "cancel" ? "true" : "false",
    });
    if (!s || s.error) return json({ error: s?.error?.message || "Could not update subscription." }, 502);
    return json({ subscription: subSummary(s) });
  }

  // ---- Stripe: manage subscription (billing portal) ----
  if (path === "/api/portal" && request.method === "POST") {
    if (!env.STRIPE_SECRET_KEY) return json({ error: "Billing is not configured yet." }, 503);
    const u = await userFromRequest(env, request);
    if (!u) return json({ error: "Not signed in." }, 401);
    if (!u.stripeCustomerId) return json({ error: "No subscription found." }, 400);
    const session = await stripeAPI(env, "billing_portal/sessions", { customer: u.stripeCustomerId, return_url: `${url.origin}/` });
    if (!session || !session.url) return json({ error: session?.error?.message || "Could not open billing portal." }, 502);
    return json({ url: session.url });
  }

  // ---- delete account (irreversible) ----
  if (path === "/api/delete-account" && request.method === "POST") {
    const u = await userFromRequest(env, request);
    if (!u) return json({ error: "Not signed in." }, 401);
    const { email } = await request.json().catch(() => ({}));
    if ((email || "").trim().toLowerCase() !== u.email) return json({ error: "Type your email exactly to confirm deletion." }, 400);
    // Cancel any subscription immediately — stops future billing. No refund is
    // issued (consistent with our bill-forward, no-refund policy).
    if (env.STRIPE_SECRET_KEY && u.stripeSubId) {
      await stripeDELETE(env, `subscriptions/${encodeURIComponent(u.stripeSubId)}`).catch(() => {});
    }
    // Purge everything keyed to the account, tokens first: if the scan fails
    // partway (KV operation limit), the account still exists and the delete
    // can be retried, rather than leaving live sessions for a deleted address.
    await purgeKeysFor(env, u.email);
    await env.USERS.delete(emailKey(u.email));
    if (u.unsubToken) await env.USERS.delete(`unsub:${u.unsubToken}`);
    if (u.stripeCustomerId) await env.USERS.delete(`stripecust:${u.stripeCustomerId}`);
    await runBg(ctx, notify(env, "account_deleted", { email: u.email }, {
      to: await adminEmails(env), subject: "Account deleted · shouldiboat.com",
      html: `<div style="font-family:system-ui,sans-serif"><p><b>${htmlEscape(u.email)}</b> deleted their account.</p></div>`, ttlDays: 30,
    }));
    return json({ ok: true }, 200, { "Set-Cookie": cookie("sib_session", "", 0) });
  }

  // ---- Stripe: webhook (subscription lifecycle → adFree) ----
  if (path === "/stripe/webhook" && request.method === "POST") {
    // No secret configured → refuse outright; never verify against an empty key.
    if (!env.STRIPE_WEBHOOK_SECRET) return json({ error: "Billing is not configured yet." }, 503);
    const raw = await request.text();
    const ok = await stripeVerify(raw, request.headers.get("Stripe-Signature"), env.STRIPE_WEBHOOK_SECRET);
    if (!ok) return json({ error: "Bad signature" }, 400);
    let event;
    try { event = JSON.parse(raw); } catch { return json({ error: "Bad payload" }, 400); }
    const obj = event?.data?.object || {};
    // Stripe delivers at least once and retries for up to 3 days, re-signing
    // each retry with a fresh `t`, so the replay window doesn't catch them.
    // Skip any event id we've already processed. It's recorded only after the
    // event is handled, so a 5xx below still lets Stripe retry.
    const evtKey = typeof event?.id === "string" && event.id ? `stripeevt:${event.id}` : null;
    if (evtKey && await env.USERS.get(evtKey)) return json({ received: true, duplicate: true });
    const done = async (body = { received: true }) => {
      if (evtKey) await env.USERS.put(evtKey, "1", { expirationTtl: 7 * 86400 });
      return json(body);
    };
    // Returns the user as it was before the write (null if none), so callers
    // can tell whether anything actually changed.
    const setAdFree = async (email, value, extra = {}) => {
      if (!email) return null;
      const user = await env.USERS.get(emailKey(email), "json");
      if (!user) return null;
      await saveUser(env, { ...user, adFree: value, ...extra });
      return user;
    };
    // Only the ad-free subscription may flip ad-free. Other checkouts on the
    // same Stripe account (e.g. one-time merch payments) must not grant it or
    // overwrite a subscriber's stored subscription id.
    // Stripe lookups that fail return 503 so Stripe retries. Stripe gives up
    // after ~3 days, so a lookup that keeps failing would silently leave a
    // paying customer without ad-free. Alert the admins once per event, on
    // its 3rd failed delivery (ignores one-off blips).
    const lookupFailed = async (where, info = {}) => {
      if (evtKey) {
        const fk = `stripelookupfail:${event.id}`;
        const n = (parseInt(await env.USERS.get(fk), 10) || 0) + 1;
        await env.USERS.put(fk, String(n), { expirationTtl: 7 * 86400 });
        if (n === 3) {
          await runBg(ctx, notify(env, "stripe_lookup_failing",
            { where, eventId: event.id, eventType: event.type || null, ...info },
            { to: await adminEmails(env), subject: "shouldiboat: Stripe subscription lookup keeps failing",
              html: `<div style="font-family:system-ui,sans-serif"><h2>Stripe lookup keeps failing</h2><p>Webhook event <code>${htmlEscape(event.id)}</code> (${htmlEscape(event.type || "?")}) has failed 3 times because Stripe could not answer a subscription lookup (${htmlEscape(where)}) for <b>${htmlEscape(info.email || "?")}</b>, subscription <code>${htmlEscape(info.sub || "?")}</code>. Until this is fixed the event isn't applied, so ad-free may be wrong for this user. Stripe stops retrying after about 3 days.</p></div>`,
              ttlDays: 30 }));
        }
      }
      return json({ error: "Could not confirm subscription with Stripe; retry later." }, 503);
    };
    // Live status of the user's stored sub when it differs from `subId`:
    // "none" when there's nothing else stored, null when Stripe can't answer,
    // else Stripe's status ("missing" for a 404).
    const SUB_HOLDS = ["active", "trialing", "past_due"];
    const storedSubStatus = async (user, subId) => {
      if (!user || !user.stripeSubId || user.stripeSubId === subId) return "none";
      const s = await stripeSubLive(env, user.stripeSubId);
      return s ? s.status : null;
    };
    const purpose = obj.metadata?.purpose;
    const notAdFree = purpose != null && purpose !== "adfree";
    if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
      // Checkout sessions must carry purpose=adfree (every session created by
      // /api/checkout has since 2026-11-06; sessions expire within 24h), be a
      // subscription, and be paid. With async methods (ACH/SEPA) `completed`
      // can arrive `unpaid`; the grant then waits for `async_payment_succeeded`.
      const paid = obj.payment_status === "paid" || obj.payment_status === "no_payment_required";
      if (obj.mode !== "subscription" || !obj.subscription || purpose !== "adfree" || !paid) return done({ received: true, ignored: true });
      // The checkout snapshot can be days old (a retry after cancellation), so
      // confirm the subscription is live right now before granting. Fail
      // closed: if Stripe can't answer, return 503 so Stripe retries later.
      const email = (obj.client_reference_id || obj.customer_email || obj.customer_details?.email || "").toLowerCase();
      const owner = email ? await env.USERS.get(emailKey(email), "json") : null;
      // Reverse index first, so a later subscription.updated can find the user
      // even if the sub isn't live right now (e.g. past_due). Only for an
      // existing account: a late retry must not re-create the index (and keep
      // the email in KV) after the account was deleted.
      if (obj.customer && owner) await env.USERS.put(`stripecust:${obj.customer}`, email);
      const live = await stripeSubLive(env, obj.subscription);
      if (live === null) return lookupFailed("checkout", { email, sub: obj.subscription });
      const customerOk = !(obj.customer && live.customer && live.customer !== obj.customer);
      if (!live.ok || !customerOk) {
        // Paid checkout, but the sub isn't active/trialing yet (e.g. a retry
        // that lands while it's past_due). Record it as the user's ad-free
        // subscription WITHOUT granting, so the subscription.updated that
        // follows payment can match it and grant (it re-checks live status).
        // Only for recoverable states, with a confirmed customer match, and
        // never over a different subscription that's currently granting.
        const recoverable = ["past_due", "unpaid", "incomplete"].includes(live.status);
        const strictCustomer = !!(obj.customer && live.customer === obj.customer);
        if (owner && recoverable && strictCustomer && !(owner.adFree && owner.stripeSubId && owner.stripeSubId !== obj.subscription)) {
          // Nor over a different stored sub that is still live or in grace
          // (checked with Stripe, not the adFree flag): a stale retry for an
          // old unpaid sub must not displace a pending sub that's about to
          // be paid, or an active one after an admin revoke.
          const stored = await storedSubStatus(owner, obj.subscription);
          if (stored === null) return lookupFailed("checkout-stored", { email, sub: owner.stripeSubId });
          if (!SUB_HOLDS.includes(stored)) {
            await saveUser(env, { ...owner, stripeCustomerId: obj.customer, stripeSubId: obj.subscription });
          }
        }
        return done({ received: true, ignored: true });
      }
      // A different stored sub that is still billing means two live Pro
      // subscriptions (e.g. two checkout tabs). Ad-free follows the new one
      // (and switches back if it ends first); tell the admins so one can be
      // refunded/canceled by hand. Alert-only: if Stripe can't answer here,
      // grant anyway rather than hold up a paying customer.
      const storedNow = await storedSubStatus(owner, obj.subscription);
      if (storedNow && SUB_HOLDS.includes(storedNow)) {
        await runBg(ctx, notify(env, "adfree_duplicate_subscription",
          { email, customer: obj.customer || null, storedCustomer: owner.stripeCustomerId || null, trackedSub: obj.subscription, otherSub: owner.stripeSubId, otherStatus: storedNow },
          { to: await adminEmails(env), subject: "Duplicate shouldiboat Pro subscription",
            html: `<div style="font-family:system-ui,sans-serif"><h2>Duplicate Pro subscription</h2><p><b>${htmlEscape(email)}</b> now has two live ad-free subscriptions. Ad-free follows the new one, <code>${htmlEscape(obj.subscription)}</code> (customer <code>${htmlEscape(obj.customer || "?")}</code>). The other, <code>${htmlEscape(owner.stripeSubId)}</code> (${htmlEscape(storedNow)}${owner.stripeCustomerId && owner.stripeCustomerId !== obj.customer ? `, customer <code>${htmlEscape(owner.stripeCustomerId)}</code>` : ""}), is still billing. Please refund/cancel one in Stripe.</p></div>`,
            ttlDays: 30 }));
      }
      const prev = await setAdFree(email, true, { stripeCustomerId: obj.customer || null, stripeSubId: obj.subscription, comp: undefined }); // paid now, not a comp
      // Welcome only on a real state change, not on every redelivery.
      if (prev && (!prev.adFree || prev.stripeSubId !== obj.subscription)) {
        await runBg(ctx, notify(env, "adfree_activated", { email }, { to: email, subject: "Welcome to shouldiboat Pro", html: adFreeHtml(), ttlDays: 30 }));
      }
    } else if ((event.type === "customer.subscription.updated" || event.type === "customer.subscription.deleted") && !notAdFree) {
      const email = await env.USERS.get(`stripecust:${obj.customer}`);
      const user = email ? await env.USERS.get(emailKey(email), "json") : null;
      // Only the subscription we recorded as the user's ad-free plan may flip it.
      // A second subscription on the same customer, or a late event for an old
      // subscription after re-subscribing, is ignored. Users from before
      // stripeSubId was stored (unset) fall back to the customer mapping, but
      // only for untagged (legacy) subscriptions: a tagged one is stored as
      // stripeSubId when its paid checkout grants, so it must match. Otherwise
      // a legacy user's new, still-unpaid ACH subscription could grant early.
      // A comped member (no recorded subscription) is never touched by the
      // fallback, so a late or retried event for an ended subscription can't
      // switch a comp off.
      const matched = !!user && !!user.stripeSubId && user.stripeSubId === obj.id;
      if (user && (matched || (!user.stripeSubId && purpose == null && !user.comp))) {
        let active = event.type !== "customer.subscription.deleted" && ["active", "trialing", "past_due"].includes(obj.status);
        // Events can arrive late or out of order (a retried `updated` after
        // `deleted`), so a grant is confirmed against Stripe's live state.
        // Revokes need no check: failing toward revocation is safe.
        if (active && obj.id) {
          const live = await stripeSubLive(env, obj.id);
          if (live === null) return lookupFailed("subscription-update", { email, sub: obj.id });
          active = ["active", "trialing", "past_due"].includes(live.status);
        }
        // The recorded sub ended while the user was ad-free. If they're still
        // paying for another tagged, live, paid ad-free sub on the same
        // customer (e.g. two checkouts from two tabs), switch to it instead of
        // revoking, and tell the admins: a double subscription is a billing
        // issue (refund/cancel one).
        // If Stripe can't answer, return 503 so Stripe retries rather than cut
        // off a user who may still be paying. Stripe stops retrying after ~3
        // days, so this is bounded: once the lookup has been failing for this
        // event for 24h, revoke anyway (safe direction; the other sub's next
        // `updated` re-adopts it).
        if (!active && user.adFree && user.stripeSubId && user.stripeSubId === obj.id) {
          const found = await stripeOtherLiveAdfreeSub(env, obj.customer, obj.id);
          let other = found ? found.id : null;
          if (found === null && evtKey) {
            const failKey = `stripeevtfail:${event.id}`;
            const firstFail = Number(await env.USERS.get(failKey)) || 0;
            if (!firstFail) await env.USERS.put(failKey, String(Date.now()), { expirationTtl: 7 * 86400 });
            if (!firstFail || Date.now() - firstFail < 24 * 3600e3) {
              return json({ error: "Could not check other subscriptions with Stripe; retry later." }, 503);
            }
          }
          if (other) {
            await setAdFree(email, true, { stripeSubId: other });
            await runBg(ctx, notify(env, "double_subscription", { email, customer: obj.customer, ended: obj.id, now: other }, {
              to: await adminEmails(env), subject: "Double Pro subscription · shouldiboat.com",
              html: `<div style="font-family:system-ui,sans-serif"><p><b>${htmlEscape(email)}</b> had two Pro subscriptions on customer <code>${htmlEscape(String(obj.customer))}</code>. <code>${htmlEscape(String(obj.id))}</code> ended; ad-free now follows <code>${htmlEscape(other)}</code>. Check whether a refund is owed.</p></div>`,
              ttlDays: 30,
            }));
            return done();
          }
        }
        // When the recorded subscription ends, forget it: the member is no
        // longer a subscriber (Account page billing controls, admin "paid"
        // badge) and can be comped.
        const prevU = await setAdFree(email, active, event.type === "customer.subscription.deleted" && matched ? { stripeSubId: null } : {});
        // A recorded ad-free sub that becomes paid (e.g. stored while past_due
        // at checkout) is a real grant: welcome, once.
        if (active && purpose === "adfree" && prevU && !prevU.adFree) {
          await runBg(ctx, notify(env, "adfree_activated", { email }, { to: email, subject: "Welcome to shouldiboat Pro", html: adFreeHtml(), ttlDays: 30 }));
        }
      } else if (user && event.type === "customer.subscription.updated" && purpose === "adfree" && obj.id
                 && !user.adFree && ["active", "trialing"].includes(obj.status)
                 && (!user.stripeCustomerId || user.stripeCustomerId === obj.customer)) {
        // A tagged ad-free subscription on this user's own customer became
        // live, but it isn't the one we recorded. This happens when a stale
        // checkout retry for an older, still-pending subscription repointed
        // stripeSubId (e.g. two checkouts from two tabs), or the checkout
        // event was never delivered. The user isn't ad-free, so adopt it:
        // confirm live with Stripe (active/trialing, same customer), then
        // record and grant. Never replaces a subscription that's granting.
        // The latest invoice must be paid: with no checkout event to show the
        // payment settled, an ACH/SEPA sub that is "active" while its first
        // payment is still processing must not grant early.
        const live = await stripeSubLive(env, obj.id, { invoice: true });
        if (live === null) return lookupFailed("subscription-adopt", { email, sub: obj.id });
        if (live.ok && live.customer === obj.customer && live.invoicePaid === true) {
          const prev = await setAdFree(email, true, { stripeCustomerId: obj.customer, stripeSubId: obj.id, comp: undefined });
          if (prev && !prev.adFree) {
            await runBg(ctx, notify(env, "adfree_activated", { email }, { to: email, subject: "Welcome to shouldiboat Pro", html: adFreeHtml(), ttlDays: 30 }));
          }
        }
      }
    }
    return done();
  }

  return json({ error: "Not found" }, 404);
  } catch (e) {
    return json({ error: e && e.message ? e.message : "Server error" }, 500);
  }
}
