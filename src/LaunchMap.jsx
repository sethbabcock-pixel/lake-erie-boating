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

const SHAPES = {
  go: <circle r="5.5" />,
  caution: <path d="M0-6.8 6.6 5.2H-6.6Z" />,
  nogo: <rect x="-5.2" y="-5.2" width="10.4" height="10.4" rx="1" />,
  unknown: <circle r="4" />,
};
const Key = ({ k }) => <svg className={`lm-dot ${k}`} width="16" height="16" viewBox="-9 -9 18 18" aria-hidden="true">{SHAPES[k]}</svg>;

// Region pages zoom to their launches; the homepage shows the whole country.
function viewFor(points, zoom) {
  if (!zoom || !points.length) return [30, 12, 880, 541]; // the land, without the projection's empty margins
  const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
  let w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
  const cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2;
  w = Math.max(w * 1.3, 70); h = Math.max(h * 1.3, 43);
  const r = MAP_W / MAP_H;
  if (w / h < r) w = h * r; else h = w / r;
  return [cx - w / 2, cy - h / 2, w, h];
}

export default function LaunchMap({ summary, lakes, label = "the US", onSelect }) {
  const [land, setLand] = useState("");
  const [width, setWidth] = useState(0);
  const [hit, setHit] = useState(null);
  const box = useRef(null);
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
  const points = useMemo(() => (summary || [])
    .filter((s) => s.lat != null && s.lon != null && (!lakeKey || lakeKey.split("|").includes(s.lake || "Lake Erie")))
    .map((s) => { const [x, y] = project(s.lon, s.lat); return { s, x, y, k: levelClass(s.level) }; })
    .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y))
    .sort((a, b) => ORDER.indexOf(a.k) - ORDER.indexOf(b.k)), [summary, lakeKey]);
  const [vx, vy, vw, vh] = useMemo(() => viewFor(points, !!lakeKey), [points, lakeKey]);
  useEffect(() => setHit(null), [lakeKey]);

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
  const shown = ["go", "caution", "nogo", "unknown"].filter((k) => k !== "unknown" || tally.unknown);

  return (
    <figure className="lm">
      <div className="lm-box" ref={box}>
        <svg viewBox={`${vx} ${vy} ${vw} ${vh}`} role="img"
          aria-label={points.length ? `Map of ${points.length} launches in ${label}: ${shown.map((k) => `${tally[k]} ${words[k]}`).join(", ")}. Each launch is listed below.` : `Map of launches in ${label}, loading`}
          onPointerMove={(e) => { if (e.pointerType === "mouse") setHit(nearest(e)); }}
          onPointerLeave={(e) => { if (e.pointerType === "mouse") setHit(null); }}
          onClick={(e) => {
            const p = nearest(e);
            // Mouse: the tip already names it, so a click opens it. Touch: the
            // first tap names it and the tip itself is the open button.
            const mouse = window.matchMedia && window.matchMedia("(hover: hover)").matches;
            if (p && mouse) onSelect(p.s.id); else setHit(p);
          }}
          style={{ cursor: hit ? "pointer" : "default" }}>
          <path className="lm-land" d={land} strokeWidth={unit} />
          {points.map((p) => (
            <g key={p.s.id} className={`lm-dot ${p.k}${hit && hit.s.id === p.s.id ? " on" : ""}`}
              transform={`translate(${p.x.toFixed(2)} ${p.y.toFixed(2)}) scale(${(mark * (hit && hit.s.id === p.s.id ? 1.5 : 1)).toFixed(4)})`}>{SHAPES[p.k]}</g>
          ))}
        </svg>
        {hit && (
          <button type="button" className="lm-tip" onClick={() => onSelect(hit.s.id)}
            style={{ left: `${Math.min(80, Math.max(20, ((hit.x - vx) / vw) * 100))}%`, top: `${((hit.y - vy) / vh) * 100}%` }}
            data-below={(hit.y - vy) / vh < 0.3 || undefined}>
            <span className={`loc-status ${hit.k}`}><VerdictMark level={hit.s.level} /></span>
            <b>{hit.s.name}</b>
            <small>{[hit.s.windKt != null ? `${hit.s.windKt} kt${hit.s.dir ? ` ${hit.s.dir}` : ""}` : null, hit.s.waveFt != null ? fmtWaves(hit.s.waveFt, hit.s.periodSec) : null].filter(Boolean).join(" · ") || "No reading"}</small>
          </button>
        )}
      </div>
      <figcaption className="lm-key">
        {shown.map((k) => <span key={k}><Key k={k} /><b>{points.length ? tally[k] : "–"}</b> {words[k]}</span>)}
      </figcaption>
    </figure>
  );
}
