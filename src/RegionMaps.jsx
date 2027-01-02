import React, { useEffect, useMemo, useRef, useState } from "react";
import { seasonalRegions } from "./regions.js";
import { SHAPES, STALE_MS, WHOLE, plot, viewFor } from "./LaunchMap.jsx";

// Homepage showcase: every region as a small live map that opens its page.
// Presentation only, from the same directory summary as the big map. A launch
// without a call is a hollow ring and is counted out loud, never as GO.
const FIRST = 6;
// About how wide a card's map draws (two across on phones), so markers stay readable.
const drawn = () => {
  const w = typeof window === "undefined" ? 1280 : window.innerWidth;
  return w <= 360 ? 160 : w <= 720 ? 215 : w <= 1000 ? 230 : 330;
};
let opened = false; // "Show all" survives a trip to a region page and back

function Mini({ points, view, share }) {
  const [x, y, w, h] = view;
  return (
    <svg viewBox={`${x} ${y} ${w} ${h}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      {points.length > 0 && <use href="#us-land" className="lm-land" />}
      {points.map((p) => (
        <g key={p.s.id} className={`lm-dot ${p.k}`} transform={`translate(${p.x.toFixed(2)} ${p.y.toFixed(2)}) scale(${((w * share) / drawn()).toFixed(4)})`}>{SHAPES[p.k]}</g>
      ))}
    </svg>
  );
}

function Card({ region, summary, old, onRegion, innerRef }) {
  const points = useMemo(() => plot(summary, region.lakes), [summary, region]);
  const whole = viewFor(points, true);
  // Waters in separate map insets (Hawaii and Puerto Rico) get a map each.
  const maps = whole === WHOLE && points.length
    ? region.lakes.map((l) => points.filter((p) => (p.s.lake || "Lake Erie") === l)).filter((g) => g.length).map((g) => ({ points: g, view: viewFor(g, true) }))
    : [{ points, view: whole }];
  const n = (lv) => points.filter((p) => p.s.level === lv).length;
  const go = n("GO"), caution = n("CAUTION"), nogo = n("NO-GO"), known = points.filter((p) => p.s.level).length, none = points.length - known;
  const line = !summary ? "Checking the calls…"
    : !known ? (points.length ? `${points.length} ${points.length === 1 ? "launch" : "launches"}, no current calls` : "Open for current calls")
    : <><b className={go && !old ? "go" : ""}>{go} of {points.length} GO</b>{caution ? <> · <span>{caution} CAUTION</span></> : null}{nogo ? <> · <b className="nogo">{nogo} NO-GO</b></> : null}{none ? <> · <span>{none} no data</span></> : null}{old ? <> · <b className="nogo">out of date</b></> : null}</>;
  return (
    <a className="rmap" ref={innerRef} href={`/${region.slug}`}
      onClick={(e) => { if (!onRegion || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return; e.preventDefault(); onRegion(region.slug); }}>
      {/* Blank while loading; a failed load drops the box and keeps the link. */}
      {(!summary || points.length > 0) && <span className="rmap-maps">{maps.map((m, i) => <Mini key={i} {...m} share={maps.length} />)}</span>}
      <span className="rmap-name">{region.title}</span>
      <span className="rmap-line">{line}</span>
    </a>
  );
}

export default function RegionMaps({ summary, onRegion }) {
  const [land, setLand] = useState("");
  const [all, setAll] = useState(opened);
  const clicked = useRef(false);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 60000); return () => clearInterval(t); }, []);
  useEffect(() => {
    let alive = true;
    import("./us-outline.js").then((m) => { if (alive) setLand(m.LAND); }).catch(() => { /* dots still draw */ });
    return () => { alive = false; };
  }, []);
  // Opening the rest removes the button: keep the keyboard's place.
  const next = useRef(null);
  useEffect(() => { if (all && clicked.current) next.current?.focus({ preventScroll: true }); }, [all]);
  const regions = seasonalRegions();
  const old = !!(summary && summary.madeAt && now - summary.madeAt > STALE_MS);
  return (
    <section className="rmaps" aria-labelledby="rmaps-h">
      <h2 id="rmaps-h" className="directory-title">Explore by region</h2>
      {/* The outline once; every card draws it from here. */}
      <svg width="0" height="0" className="rmap-defs" aria-hidden="true"><defs><path id="us-land" d={land} vectorEffect="non-scaling-stroke" /></defs></svg>
      <div className="rmap-grid">
        {(all ? regions : regions.slice(0, FIRST)).map((r, i) => <Card key={r.slug} innerRef={i === FIRST ? next : undefined} region={r} summary={summary} old={old} onRegion={onRegion} />)}
      </div>
      {!all && regions.length > FIRST && <button type="button" className="cbtn ghost rmap-all" onClick={() => { opened = true; clicked.current = true; setAll(true); }}>Show all {regions.length} regions</button>}
    </section>
  );
}
