// One shared fetch of the per-spot directory summary (/marine/conditions?summary)
// so the landing page, header location picker and "calmer launches nearby" all
// reuse a single request. Cached briefly; failures are never cached.
let cache = null; // { t, p }
const TTL = 120000;
export function getSummary() {
  if (cache && Date.now() - cache.t < TTL) return cache.p;
  const p = fetch("/marine/conditions?summary")
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      const list = d && Array.isArray(d.spots) ? d.spots : null;
      if (!list) { cache = null; return []; }
      list.madeAt = Date.parse(d.updatedAt) || 0; // when these calls were made; 0 = unknown, treated as expired
      return list;
    })
    .catch(() => { cache = null; return []; });
  cache = { t: Date.now(), p };
  return p;
}

// Calls this old are dropped, not shown: with no refresh getting through, every
// chip, dot and tally falls back to "No data" rather than an old GO.
const EXPIRES = 2 * 3600e3;
const current = (list) => {
  if (!list.length || Date.now() - list.madeAt < EXPIRES) return list;
  const blank = list.map((s) => ({ ...s, level: null, windKt: null, waveFt: null }));
  blank.madeAt = list.madeAt;
  return blank;
};

// Keeps a page's calls current: every 10 minutes while visible, and when the
// tab comes back. A failed refresh keeps the last calls (the map dates them and
// flags old ones) until they expire. Returns the cleanup, so it can be an effect's whole body.
export function watchSummary(set) {
  let alive = true;
  const load = () => getSummary().then((list) => { if (alive) set((old) => {
    // Keep what we have when a refresh fails, or answers late with older calls.
    const keep = old && (!list.length || (old.length && list.madeAt < old.madeAt));
    return current(keep ? old : list);
  }); });
  const again = () => {
    if (document.visibilityState !== "visible") return;
    set((old) => old && current(old)); // before the network answers, if it does
    load();
  };
  load();
  const t = setInterval(again, 10 * 60000);
  document.addEventListener("visibilitychange", again);
  return () => { alive = false; clearInterval(t); document.removeEventListener("visibilitychange", again); };
}

export const milesBetween = (a, b) => {
  if (!a || !b || a.lat == null || a.lon == null || b.lat == null || b.lon == null) return null;
  const R = 3958.8, rad = (d) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
