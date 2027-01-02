// Worker entry for Cloudflare Workers Builds (static assets + API).
//
// The Worker runs first for every request (run_worker_first in wrangler.jsonc)
// so the canonical-host redirect and security headers cover page loads too;
// static assets are served through the ASSETS binding in route(). Keeping
// conditions.js as a module means the same code also works as a Pages Function.
import { onRequest, cachedSummary, refreshSummary } from "./functions/marine/conditions.js";
import { handleAuth, alertAdmins } from "./functions/auth.js";
import { withHeartbeat, recordWorkerError, publicHealth } from "./functions/heartbeat.js";
import { runScheduled } from "./functions/digest.js";
import { robotsTxt, sitemapXml, seoForPath, seoForBuiltSpot, injectSeo, INDEXNOW_KEY, indexNowIfChanged } from "./functions/seo.js";

// Baseline security headers applied to every response. These are intentionally
// conservative: no script/style CSP directives, so the Google Ads/Analytics/
// Stripe stack keeps working, while still hardening clickjacking, MIME sniffing,
// referrer leakage, transport security, and base-tag/plugin injection.
// Report-only CSP: browsers report violations to /api/csp-report but nothing is
// blocked, so it can't break the ads/analytics/Stripe stack. We watch the
// reports, tighten the allowlist, then promote this to an enforced policy.
// Webcam players (camSrc() in src/cams.js) must stay in frame-src: YouTube,
// Angelcam, WetMet, IPCamLive, Ozolio (*.ozolio.com) and Windy (*.windy.com).
// YouTube is also in script-src, path-limited to the IFrame API that YouTubeCam
// loads (/iframe_api → /s/player/…/www-widgetapi.js) so its JSONP endpoints stay out.
const CSP_REPORT_ONLY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://pagead2.googlesyndication.com https://*.googlesyndication.com https://www.googletagmanager.com https://www.google-analytics.com https://*.google-analytics.com https://securepubads.g.doubleclick.net https://*.doubleclick.net https://www.googletagservices.com https://js.stripe.com https://adservice.google.com https://fundingchoicesmessages.google.com https://ep1.adtrafficquality.google https://ep2.adtrafficquality.google https://*.adtrafficquality.google https://static.cloudflareinsights.com https://www.youtube.com/iframe_api https://www.youtube.com/s/player/",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "img-src 'self' data: https:",
  "font-src 'self' data: https://fonts.gstatic.com",
  "connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://*.doubleclick.net https://pagead2.googlesyndication.com https://*.googlesyndication.com https://ep1.adtrafficquality.google https://ep2.adtrafficquality.google https://*.adtrafficquality.google https://api.stripe.com https://region1.google-analytics.com https://www.googletagmanager.com https://www.google.com https://fundingchoicesmessages.google.com",
  "frame-src 'self' https://googleads.g.doubleclick.net https://tpc.googlesyndication.com https://*.doubleclick.net https://*.googlesyndication.com https://ep1.adtrafficquality.google https://ep2.adtrafficquality.google https://*.adtrafficquality.google https://js.stripe.com https://*.stripe.com https://www.google.com https://fundingchoicesmessages.google.com https://embed.windy.com https://*.windy.com https://*.ozolio.com https://www.youtube.com https://v.angelcam.com https://api.wetmet.net https://www.ipcamlive.com",
  "frame-ancestors 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "report-uri /api/csp-report",
].join("; ");

// Today's verdicts for server-rendered pages, from the edge-cached directory
// summary. Capped at 1.5s so a cold cache never stalls a page load; the fetch
// keeps running in the background (waitUntil) and warms the cache for the
// next request. null = render without live data.
async function liveSummary(env, ctx) {
  const p = cachedSummary(env).catch(() => null);
  if (ctx && ctx.waitUntil) ctx.waitUntil(p);
  return Promise.race([p, new Promise((r) => setTimeout(() => r(null), 1500))]);
}

// The schedule that sends email (must match wrangler.jsonc; tested).
const HOURLY_CRON = "0 * * * *";

// Client-side routes the SPA serves that have no server-rendered SEO page.
const SPA_ROUTES = /^\/(preview|account)\/?$/;

function withSecurityHeaders(resp) {
  const h = new Headers(resp.headers);
  h.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  h.set("X-Content-Type-Options", "nosniff");
  h.set("X-Frame-Options", "SAMEORIGIN");
  h.set("Referrer-Policy", "strict-origin-when-cross-origin");
  // Allow first-party geolocation (the "find the nearest launch" button); still
  // deny mic/camera. (self) means our own origin may prompt, third parties can't.
  h.set("Permissions-Policy", "geolocation=(self), microphone=(), camera=()");
  h.set("Content-Security-Policy", "frame-ancestors 'self'; base-uri 'self'; object-src 'none'");
  h.set("Content-Security-Policy-Report-Only", CSP_REPORT_ONLY);
  return new Response(resp.body, { status: resp.status, statusText: resp.statusText, headers: h });
}

async function route(request, env, ctx) {
  const url = new URL(request.url);
  // Canonical host: send www.* to the bare domain (one host for SEO + sender reputation).
  if (url.hostname.startsWith("www.")) {
    url.hostname = url.hostname.slice(4);
    return Response.redirect(url.toString(), 301);
  }
  // Plain http on the real domain: one permanent hop to https, so Google
  // doesn't see an http copy of every page (Search Console "alternate page").
  if (url.protocol === "http:" && url.hostname.endsWith("shouldiboat.com")) {
    url.protocol = "https:";
    return Response.redirect(url.toString(), 301);
  }
  const p = url.pathname;
  // Guide URLs with .html: a permanent redirect to the clean URL (the assets
  // layer's own redirect is a temporary 307, which keeps both in Google's view).
  const gm = p.match(/^\/guides\/([a-z0-9-]+)\.html$/);
  if (gm) return Response.redirect(`${url.origin}/guides/${gm[1] === "index" ? "" : gm[1]}`, 301);
  if (p === `/${INDEXNOW_KEY}.txt`) return new Response(INDEXNOW_KEY, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
  // Liveness + cron freshness for the uptime monitor (.github/workflows/uptime.yml).
  // No user data; 503 when the hourly cron has gone stale or its last run threw.
  // Edge-cached for 30 s so hammering it can't drain the shared KV read quota.
  if (p === "/api/health" && (request.method === "GET" || request.method === "HEAD")) {
    const cache = typeof caches !== "undefined" ? caches.default : null;
    const key = new Request(`${url.origin}/api/health`);
    let body, status;
    const hit = cache && await cache.match(key).catch(() => null);
    if (hit) { status = hit.status; body = await hit.text(); }
    else {
      const h = await publicHealth(env);
      status = h.status; body = JSON.stringify(h.body);
      if (cache) {
        const put = cache.put(key, new Response(body, { status, headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=30" } })).catch(() => {});
        if (ctx && ctx.waitUntil) ctx.waitUntil(put);
      }
    }
    return new Response(request.method === "HEAD" ? null : body, { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
  }
  if (p.startsWith("/marine/")) return onRequest({ request, env, ctx });
  if (p.startsWith("/auth/") || p.startsWith("/api/") || p.startsWith("/stripe/") || p === "/unsubscribe") return handleAuth(request, env, url, ctx);
  // SEO endpoints (see functions/seo.js).
  if (p === "/robots.txt") return new Response(robotsTxt(), { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=86400" } });
  if (p === "/sitemap.xml") return new Response(await sitemapXml(env), { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
  // With run_worker_first (wrangler.jsonc) the Worker fronts every request so
  // the www redirect above applies to page loads, not just API calls — which
  // means assets must be served here instead of by the assets-first layer.
  if ((request.method === "GET" || request.method === "HEAD") && env.ASSETS) {
    // Old privacy URL: a real redirect, not a thin meta-refresh stub page.
    if (p === "/privacy" || p === "/privacy.html") return Response.redirect(`${url.origin}/legal#privacy`, 301);
    // SEO pages (home + /spot/<id>): serve the shell with per-page <head> meta
    // so each spot is its own indexable result, not one generic SPA page. A
    // /spot/<slug> that isn't a curated spot may be a user-built page (KV) —
    // indexable once featured, otherwise served noindex.
    let seo = seoForPath(p);
    if (seo && !seo.noindex) seo = seoForPath(p, await liveSummary(env, ctx));
    if (!seo) {
      const bm = p.match(/^\/spot\/([a-z0-9-]{1,60})\/?$/);
      if (bm) seo = await seoForBuiltSpot(env, bm[1]);
    }
    if (seo) {
      const shellUrl = new URL(request.url);
      shellUrl.pathname = "/index.html";
      const shell = await env.ASSETS.fetch(new Request(shellUrl, { headers: request.headers }));
      if (shell.ok) {
        const body = request.method === "HEAD" ? null : injectSeo(await shell.text(), seo);
        return new Response(body, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=300" } });
      }
    }
    // Fetch the app shell with a fresh GET (redirect: follow). The incoming
    // request defaults to redirect:"manual", which would pass through the
    // assets layer's /index.html→/ canonicalization 307 instead of resolving it.
    const fetchShell = () => {
      const shellUrl = new URL(request.url);
      shellUrl.pathname = "/index.html";
      return env.ASSETS.fetch(new Request(shellUrl, { headers: request.headers }));
    };
    // A real 404 for pages that don't exist (unknown /spot/ slugs, made-up
    // paths). The body is still the app shell, so a visitor lands on the
    // homepage UI, but the status tells crawlers there's no page here — a 200
    // with an empty body reads as a thin "soft 404".
    const notFound = async () => {
      const shell = await fetchShell();
      const html = request.method === "HEAD" ? null : (await shell.text()).replace("</head>", '<meta name="robots" content="noindex"></head>');
      return new Response(html, { status: 404, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=300" } });
    };
    if (p.startsWith("/spot/")) return notFound();
    const asset = await env.ASSETS.fetch(request);
    if (asset.status !== 404) return asset;
    // Known client-only routes still get the app shell with a 200.
    if (SPA_ROUTES.test(p)) return fetchShell();
    if (!/\.[a-z0-9]+$/i.test(p)) return notFound();
    return asset;
  }
  // Not an API route and not a servable static asset.
  return new Response("Not found", { status: 404 });
}

export default {
  async fetch(request, env, ctx) {
    try {
      return withSecurityHeaders(await route(request, env, ctx));
    } catch (e) {
      // Record it for /admin (throttled), then answer a plain 500 instead of
      // Cloudflare's error page. Workers Logs still gets the stack trace.
      const path = new URL(request.url).pathname;
      console.error("worker error", path, e && e.stack ? e.stack : String(e));
      const rec = recordWorkerError(env, e, path);
      if (ctx && ctx.waitUntil) ctx.waitUntil(rec); else await rec;
      return withSecurityHeaders(new Response("Something went wrong. Please try again.", { status: 500, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } }));
    }
  },
  // Hourly cron (wrangler.jsonc triggers): daily digest + NO-GO alert emails.
  // Every 10 minutes: rebuild the launch summary the homepage reads.
  async scheduled(event, env, ctx) {
    // Any schedule but the hourly one only refreshes, so a changed or extra
    // trigger can never send the emails twice.
    if (event.cron !== HOURLY_CRON) {
      ctx.waitUntil(refreshSummary(env).catch((e) => {
        console.error("summary refresh failed", e && e.stack ? e.stack : String(e));
        // Its own record, so repeats never hide a real request error.
        return env.USERS?.put("ops:summary-error", JSON.stringify({ at: new Date().toISOString(), message: String(e).slice(0, 300) }), { expirationTtl: 7 * 86400 }).catch(() => {});
      }));
      return;
    }
    // Wrapped in a heartbeat (functions/heartbeat.js): every run, skipped or
    // failed ones included, updates ops:cron for /admin and /api/health, and a
    // run that throws emails the admins (at most once per 6 hours).
    const at = new Date(event.scheduledTime);
    ctx.waitUntil(withHeartbeat(env, () => runScheduled(env, at.getUTCHours(), at), {
      onError: (e, msg) => alertAdmins(e, "cron_error", "Hourly cron failed · shouldiboat.com",
        `<p>The hourly cron (digest + NO-GO alerts) threw at ${at.toISOString()}. Alert emails may not have gone out.</p><pre>${String(msg).replace(/&/g, "&amp;").replace(/</g, "&lt;")}</pre><p>See /admin → Settings → Cron heartbeat, and docs/ops/monitoring.md.</p>`),
    }));
    // Announce changed pages to IndexNow engines (no-op unless CONTENT_UPDATED moved).
    ctx.waitUntil(indexNowIfChanged(env).catch((e) => {
      console.log("indexnow error", String(e));
      return env.USERS && env.USERS.put("indexnow:last", `${new Date().toISOString()} error ${String(e).slice(0, 300)}`);
    }));
  },
};
