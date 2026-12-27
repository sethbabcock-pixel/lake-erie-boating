// Cron heartbeat + Worker error tracking (SIB-4).
//
// Every hourly cron run writes one KV record, `ops:cron`, whether it sent
// email, skipped (outside the alert windows) or threw. From it:
//   • /admin Settings shows when the cron last ran and how it went
//     (GET /api/admin/health, admin-only, functions/auth.js);
//   • GET /api/health answers 200/503 with no user data, so a free GitHub
//     Actions monitor (.github/workflows/uptime.yml) can alert the owner when
//     the cron goes quiet or the Worker is down.
// Uncaught request errors are recorded in `ops:worker-error`, throttled to one
// write per 10 minutes so an error storm can't burn the KV write quota.
// Runbook: docs/ops/monitoring.md.

export const CRON_KEY = "ops:cron";
export const WORKER_ERR_KEY = "ops:worker-error";
// First time a health check found no heartbeat at all. "never" is only a grace
// state: once this is older than CRON_STALE_MIN it reads as stale, so a cron
// that never fires after a deploy still trips the uptime monitor.
export const CRON_MISSING_KEY = "ops:cron-missing-since";
export const CRON_STALE_MIN = 135; // hourly cron: one missed run is tolerated, two is stale
const ERR_WRITE_GAP_MS = 10 * 60 * 1000;
const ERR_EMAIL_GAP_MS = 6 * 3600 * 1000;
let lastErrWrite = -Infinity; // per isolate

const clip = (s, n = 300) => String(s ?? "").replace(/[\u0000-\u001f]+/g, " ").slice(0, n);

// Run the cron job and record the outcome. Never throws: the heartbeat must be
// written even when the job fails, and a KV hiccup must not mask the result.
// onError(env, message) is called at most once per 6 hours (owner email).
export async function withHeartbeat(env, job, { now = () => Date.now(), onError } = {}) {
  const started = now();
  let result = null, error = null;
  try { result = await job(); } catch (e) { error = clip(e && e.stack ? e.stack : e, 600); }
  if (!env.USERS) return { result, error };
  const prev = await env.USERS.get(CRON_KEY, "json").catch(() => null);
  const failures = (result && result.failures) || 0;
  const sent = result ? ["digests", "alerts", "goAlerts", "weekends"].reduce((n, k) => n + (Number(result[k]) || 0), 0) : 0;
  const rec = {
    lastRun: new Date(started).toISOString(),
    durationMs: now() - started,
    ok: !error,
    // Every send in the run failed (e.g. Brevo key revoked): the cron is alive
    // but no alert reached anyone, so health reports it as down too.
    // A run with nothing to send (overnight skip, no NO-GO) proves nothing, so
    // it keeps the previous verdict instead of closing the alert early.
    emailFailing: error ? !!(prev && prev.emailFailing)
      : failures > 0 ? sent === 0
      : sent > 0 ? false : !!(prev && prev.emailFailing),
    result: result ? pick(result) : null,
    // Last time a run finished cleanly and last error, kept across runs.
    lastOk: error ? (prev && prev.lastOk) || null : new Date(started).toISOString(),
    lastError: error ? { at: new Date(started).toISOString(), message: error } : (prev && prev.lastError) || null,
    lastEmailFailure: failures ? { at: new Date(started).toISOString(), failures } : (prev && prev.lastEmailFailure) || null,
    errorAlertedAt: (prev && prev.errorAlertedAt) || null,
  };
  if (error && onError && !(rec.errorAlertedAt && started - Date.parse(rec.errorAlertedAt) < ERR_EMAIL_GAP_MS)) {
    rec.errorAlertedAt = new Date(started).toISOString();
    await Promise.resolve(onError(env, error)).catch(() => {});
  }
  await env.USERS.put(CRON_KEY, JSON.stringify(rec)).catch(() => {});
  return { result, error };
}

// Only the counters; never user emails or anything else from the run.
function pick(r) {
  const out = {};
  for (const k of ["skipped", "digests", "alerts", "goAlerts", "weekends", "failures", "users"]) if (r[k] !== undefined) out[k] = r[k];
  return out;
}

// Record an uncaught request error (throttled). Returns nothing, never throws.
export async function recordWorkerError(env, err, path, nowMs = Date.now()) {
  if (!env || !env.USERS) return;
  // In-isolate throttle first, so an error storm doesn't cost a KV read each.
  if (nowMs - lastErrWrite < ERR_WRITE_GAP_MS && nowMs >= lastErrWrite) return;
  lastErrWrite = nowMs;
  try {
    const prev = await env.USERS.get(WORKER_ERR_KEY, "json").catch(() => null);
    if (prev && nowMs - Date.parse(prev.at) < ERR_WRITE_GAP_MS) return;
    await env.USERS.put(WORKER_ERR_KEY, JSON.stringify({
      at: new Date(nowMs).toISOString(),
      path: clip(path, 120),
      message: clip(err && err.message ? err.message : err, 300),
    }), { expirationTtl: 7 * 86400 });
  } catch (e) { /* ignore */ }
}

// "ok" | "stale" | "error" | "email_failing" | "never" for a heartbeat record
// ("kv_error" comes from loadCron when the heartbeat can't be read at all).
// missingSinceMs: when a health check first saw no heartbeat (see CRON_MISSING_KEY).
export function cronState(rec, nowMs = Date.now(), missingSinceMs = null) {
  if (!rec || !rec.lastRun) {
    if (missingSinceMs != null && nowMs - missingSinceMs > CRON_STALE_MIN * 60000) return { state: "stale", ageMin: null };
    return { state: "never", ageMin: null };
  }
  const ageMin = Math.round((nowMs - Date.parse(rec.lastRun)) / 60000);
  if (ageMin > CRON_STALE_MIN) return { state: "stale", ageMin };
  if (!rec.ok) return { state: "error", ageMin };
  if (rec.emailFailing) return { state: "email_failing", ageMin };
  return { state: "ok", ageMin };
}

// The heartbeat plus its state. With no heartbeat, remembers when that was
// first seen (one KV write, ever, until a heartbeat appears).
async function loadCron(env, nowMs) {
  if (!env.USERS) return { rec: null, state: "kv_error", ageMin: null };
  let rec;
  // A failed read is not "no heartbeat": report it as its own failure (503,
  // never a grace "never") and don't start the missing-since clock.
  try { rec = await env.USERS.get(CRON_KEY, "json"); } catch (e) { return { rec: null, state: "kv_error", ageMin: null }; }
  let missingSince = null;
  if (!rec || !rec.lastRun) {
    const v = await env.USERS.get(CRON_MISSING_KEY).catch(() => null);
    missingSince = v && Number.isFinite(Date.parse(v)) ? Date.parse(v) : null;
    if (missingSince == null) await env.USERS.put(CRON_MISSING_KEY, new Date(nowMs).toISOString()).catch(() => {});
  }
  return { rec, ...cronState(rec, nowMs, missingSince) };
}

// Public health body: liveness and cron freshness only, no counts or messages.
export async function publicHealth(env, nowMs = Date.now()) {
  const { rec, state, ageMin } = await loadCron(env, nowMs);
  const ok = state === "ok";
  return { status: ok ? 200 : 503, body: { ok, cron: { state, lastRun: rec ? rec.lastRun : null, ageMin } } };
}

// Admin health body: the full heartbeat plus the last Worker error.
export async function adminHealth(env, nowMs = Date.now()) {
  const { rec, state, ageMin } = await loadCron(env, nowMs);
  const workerError = await env.USERS.get(WORKER_ERR_KEY, "json").catch(() => null);
  return { cron: { ...(rec || {}), state, ageMin, staleAfterMin: CRON_STALE_MIN }, workerError };
}
