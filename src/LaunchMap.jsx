import React, { useEffect, useMemo, useRef, useState } from "react";
import VerdictMark, { levelClass } from "./VerdictMark.jsx";
import { MAP_W, MAP_H, project } from "./us-map.js";
import { fmtWaves } from "./units.js";

// Every covered launch plotted by its current call. Presentation only: it draws
// the levels in the directory summary and never derives one; a launch without a
// level is a hollow ring, never green. Shape + colour carry the level. The
// directory lower on the page is the same data as text.
const ORDER = ["unknown", "go", "caution", "nogo"]; // worst on top, so a GO never hides a NO-GO
const HIT_PX = 26;
export const STALE_MS = 30 * 60000; // same limit as the spot page's own stale notice

export const SHAPES = {
  go: <circle r="5.5" />,
  caution: <path d="M0-6.8 6.6 5.2H-6.6Z" />,
  nogo: <rect x="-5.2" y="-5.2" width="10.4" height="10.4" rx="1" />,
  unknown: <circle r="4" />,
};
const Key = ({ k }) => <svg className={`lm-dot ${k}`} width="16" height="16" viewBox="-9 -9 18 18" aria-hidden="true">{SHAPES[k]}</svg>;

export const WHOLE = [30, 12, 880, 541]; // the land, without the projection's empty margins

// Launches as map points, worst call last so it draws on top.
export const plot = (summary, lakes) => (summary || [])
  .filter((s) => s.lat != null && s.lon != null && (!lakes || lakes.includes(s.lake || "Lake Erie")))
  .map((s) => { const [x, y] = project(s.lon, s.lat); return { s, x, y, k: levelClass(s.level) }; })
  .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y))
  .sort((a, b) => ORDER.indexOf(a.k) - ORDER.indexOf(b.k));

// Region pages zoom to their launches; the homepage shows the whole country.
export function viewFor(points, zoom) {
  if (!zoom || !points.length) return WHOLE;
  const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
  let w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
  const cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2;
  w = Math.max(w * 1.3, 70); h = Math.max(h * 1.3, 43);
  // Launches in separate insets (Hawaii + Puerto Rico) have nothing but other
  // states between them: show the whole map instead.
  if (w > MAP_W / 2) return WHOLE;
  const r = MAP_W / MAP_H;
  if (w / h < r) w = h * r; else h = w / r;
  return [cx - w / 2, cy - h / 2, w, h];
}

export default function LaunchMap({ summary, lakes, label = "the US", onSelect }) {
  const [land, setLand] = useState("");
  const [width, setWidth] = useState(0);
  const [hit, setHit] = useState(null);
  const [now, setNow] = useState(() => Date.now());
  const box = useRef(null);
  const press = useRef("mouse"); // what made the last press: a laptop can have both
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 60000); return () => clearInterval(t); }, []);
  useEffect(() => {
    let alive = true;
    import("./us-outline.js").then((m) => { if (alive) setLand(m.LAND); }).catch(() => { /* dots still draw */ });
    return () => { alive = false; };
  }, []);
  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const size = () => setWidth(el.clientWidth);
    size();
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(size);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const lakeKey = (lakes || []).join("|");
  const points = useMemo(() => plot(summary, lakeKey ? lakeKey.split("|") : null), [summary, lakeKey]);
  const [vx, vy, vw, vh] = useMemo(() => viewFor(points, !!lakeKey), [points, lakeKey]);
  useEffect(() => setHit(null), [lakeKey, summary]); // new calls: never leave an old one in the tip
  // Escape or a press anywhere else closes the tip.
  useEffect(() => {
    if (!hit) return undefined;
    const away = (e) => { if (e.type === "keydown" ? e.key === "Escape" : !box.current?.contains(e.target)) setHit(null); };
    document.addEventListener("keydown", away);
    document.addEventListener("pointerdown", away);
    return () => { document.removeEventListener("keydown", away); document.removeEventListener("pointerdown", away); };
  }, [!!hit]);

  const unit = width ? vw / width : 1; // SVG units per CSS pixel: markers stay one size at every zoom
  const mark = unit * (width && width < 480 && !lakeKey ? 0.72 : 1);
  const nearest = (e) => {
    const r = box.current.getBoundingClientRect();
    const px = vx + ((e.clientX - r.left) / r.width) * vw, py = vy + ((e.clientY - r.top) / r.height) * vh;
    let best = null, d = HIT_PX * unit;
    for (const p of points) { const q = Math.hypot(p.x - px, p.y - py); if (q <= d) { best = p; d = q; } }
    return best;
  };
  const tally = { go: 0, caution: 0, nogo: 0, unknown: 0 };
  points.forEach((p) => { tally[p.k] += 1; });
  const words = { go: "GO", caution: "CAUTION", nogo: "NO-GO", unknown: "No data" };
  const failed = !!summary && !summary.length;
  const at = (summary && summary.madeAt) || null;
  const old = at && now - at > STALE_MS;
  const time = at && new Date(at).toLocaleString([], { ...(now - at > 12 * 3600e3 ? { month: "short", day: "numeric" } : {}), hour: "numeric", minute: "2-digit" });
  const shown = ["go", "caution", "nogo", "unknown"].filter((k) => k !== "unknown" || tally.unknown);

  return (
    <figure className="lm">
      <div className="lm-box" ref={box}>
        <svg viewBox={`${vx} ${vy} ${vw} ${vh}`} role="img"
          aria-label={points.length ? `Map of ${points.length} launches in ${label}: ${shown.map((k) => `${tally[k]} ${words[k]}`).join(", ")}. Each launch is listed below.` : `Map of launches in ${label}, ${failed ? "calls unavailable" : "loading"}`}
          onPointerDown={(e) => { press.current = e.pointerType; }}
          onPointerMove={(e) => { if (e.pointerType === "mouse") { press.current = "mouse"; setHit(nearest(e)); } }}
          onPointerLeave={(e) => { if (e.pointerType === "mouse") setHit(null); }}
          onClick={(e) => {
            const p = nearest(e);
            // Mouse: the tip already names it, so a click opens it. Touch: the
            // first tap names it and the tip itself is the open button.
            if (p && press.current === "mouse") onSelect(p.s.id); else setHit(p);
          }}
          style={{ cursor: hit ? "pointer" : "default" }}>
          <path className="lm-land" d={land} strokeWidth={unit} />
          {points.map((p) => (
            <g key={p.s.id} className={`lm-dot ${p.k}${hit && hit.s.id === p.s.id ? " on" : ""}`}
              transform={`translate(${p.x.toFixed(2)} ${p.y.toFixed(2)}) scale(${(mark * (hit && hit.s.id === p.s.id ? 1.5 : 1)).toFixed(4)})`}>{SHAPES[p.k]}</g>
          ))}
        </svg>
        {hit && (
          <button type="button" className={`lm-tip${press.current === "mouse" ? "" : " tap"}`} onClick={() => onSelect(hit.s.id)}
            style={{ left: `${Math.min(80, Math.max(20, ((hit.x - vx) / vw) * 100))}%`, top: `${((hit.y - vy) / vh) * 100}%` }}
            data-below={(hit.y - vy) / vh < 0.3 || undefined}>
            <span className={`loc-status ${hit.k}`}><VerdictMark level={hit.s.level} /></span>
            <b>{hit.s.name}</b>
            <small>{[hit.s.windKt != null ? `${hit.s.windKt} kt${hit.s.dir ? ` ${hit.s.dir}` : ""}` : null, hit.s.waveFt != null ? fmtWaves(hit.s.waveFt, hit.s.periodSec) : null].filter(Boolean).join(" · ") || "No reading"}</small>
          </button>
        )}
      </div>
      <figcaption className="lm-key">
        {failed || (points.length && !at) ? <span>Couldn't load the current calls. Open a launch to check it.</span> : shown.map((k) => <span key={k}><Key k={k} /><b>{points.length ? tally[k] : "–"}</b> {words[k]}</span>)}
        {time && !failed && <span className={`lm-at${old ? " old" : ""}`}>{old ? `Calls from ${time}, out of date. Open a launch for its current call.` : `Updated ${time}`}</span>}
      </figcaption>
    </figure>
  );
}
