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
  const rec = {
    lastRun: new Date(started).toISOString(),
    durationMs: now() - started,
    ok: !error,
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

// "ok" | "stale" | "error" | "never" for a heartbeat record.
export function cronState(rec, nowMs = Date.now()) {
  if (!rec || !rec.lastRun) return { state: "never", ageMin: null };
  const ageMin = Math.round((nowMs - Date.parse(rec.lastRun)) / 60000);
  if (ageMin > CRON_STALE_MIN) return { state: "stale", ageMin };
  if (!rec.ok) return { state: "error", ageMin };
  return { state: "ok", ageMin };
}

// Public health body: liveness and cron freshness only, no counts or messages.
export async function publicHealth(env, nowMs = Date.now()) {
  const rec = env.USERS ? await env.USERS.get(CRON_KEY, "json").catch(() => null) : null;
  const { state, ageMin } = cronState(rec, nowMs);
  const ok = state === "ok";
  return { status: ok ? 200 : 503, body: { ok, cron: { state, lastRun: rec ? rec.lastRun : null, ageMin } } };
}

// Admin health body: the full heartbeat plus the last Worker error.
export async function adminHealth(env, nowMs = Date.now()) {
  const rec = await env.USERS.get(CRON_KEY, "json").catch(() => null);
  const workerError = await env.USERS.get(WORKER_ERR_KEY, "json").catch(() => null);
  return { cron: rec ? { ...rec, ...cronState(rec, nowMs), staleAfterMin: CRON_STALE_MIN } : { ...cronState(null), staleAfterMin: CRON_STALE_MIN }, workerError };
}
