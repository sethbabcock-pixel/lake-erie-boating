import React, { useEffect, useRef, useState } from "react";
import Cams from "./Cams.jsx";
import WxIcon from "./WxIcon.jsx";
import { IconStar, IconCheck, IconClock, IconNoGo, IconAlert, IconSunrise, IconSunset, IconDoc, IconRefresh, IconWave } from "./icons.jsx";
import { useAdsense, useAnalytics, getConsent, updateConsentMode, AdSlot, GearBlock, ConsentBanner, StickyFooterAd, track } from "./monetize.jsx";
import { useAuth, Account, AuthModal } from "./auth.jsx";
import { UpgradeModal } from "./Pro.jsx";
import VerdictMark, { VerdictIcon } from "./VerdictMark.jsx";
import { scrollBehavior } from "./motion.js";
import Takeover, { SpotPhoto } from "./Takeover.jsx";
import Landing from "./Landing.jsx";
import { watchSummary, milesBetween } from "./summary.js";
import { checkComfort } from "./comfort.js";
import { fmtWaves, waveFeel, compassToDeg } from "./units.js";
import { regionBySlug, regionFromPath, regionForLake, nearMetroBySlug, nearMetroFromPath, LAKE_GUIDES } from "./regions.js";

const fmt = (v, unit) => (v == null ? "—" : `${v}${unit || ""}`);
// Whole knots for display (buoy wind arrives to 0.1 kt; verdicts use the raw value).
const kt = (v) => (v == null ? null : Math.round(v));
// No level = no call (missing data): neutral, never painted as GO.
const verdictClass = (lvl) => (lvl === "NO-GO" ? "nogo" : lvl === "CAUTION" ? "caution" : lvl === "GO" ? "go" : "unknown");
// The headline call as shown. A CAUTION that exists only because no wind or
// wave data arrived (rec.noData from the server) is shown as a neutral
// "NO DATA" state, so "we can't see conditions" never looks like "conditions
// are marginal" and never like GO. The level itself is unchanged (CAUTION in
// the API, emails and tiles).
const NO_DATA_LABEL = "NO DATA";
const recClass = (rec) => (rec && rec.noData ? "unknown" : verdictClass(rec && rec.level));
const recLabel = (rec) => (rec && rec.noData ? NO_DATA_LABEL : rec ? rec.level : null);
const fmtHour = (t, withMin) =>
  new Date(t).toLocaleTimeString([], withMin ? { hour: "numeric", minute: "2-digit" } : { hour: "numeric" });

// Compare live conditions against a signed-in boater's comfort limits.
function comfortCheck(prefs, windKt, waveFt) {
  if (!prefs) return null;
  const maxW = prefs.maxWaveFt, maxK = prefs.maxWindKt;
  if (maxW == null && maxK == null) return null;
  const c = checkComfort(prefs, windKt, waveFt);
  const over = [];
  if (c.over.includes("waves")) over.push(`waves ${waveFt} ft over your ${maxW} ft`);
  // Whole knots, but keep the decimal if rounding would hide the overage (20.4 over 20).
  if (c.over.includes("wind")) over.push(`wind ${kt(windKt) > maxK ? kt(windKt) : windKt} kt over your ${maxK} kt`);
  const limits = [maxW != null ? `≤${maxW} ft` : null, maxK != null ? `≤${maxK} kt` : null].filter(Boolean).join(" · ");
  return { state: c.state, over, missing: c.missing, limits };
}

function windyUrl(lat, lon, overlay = "wind") {
  return (
    `https://embed.windy.com/embed2.html?lat=${lat}&lon=${lon}` +
    `&detailLat=${lat}&detailLon=${lon}&zoom=9&level=surface&overlay=${overlay}&product=ecmwf` +
    `&menu=&message=true&marker=true&calendar=now&pressure=&type=map&location=coordinates` +
    `&detail=&metricWind=kt&metricTemp=%C2%B0F&radarRange=-1`
  );
}

function dayLabel(d) {
  const now = new Date();
  const t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const d0 = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diff = Math.round((d0 - t0) / 86400000);
  if (diff <= 0) return "Today";
  if (diff === 1) return "Tomorrow";
  return d.toLocaleDateString([], { weekday: "short" });
}

function groupByDay(hours) {
  const out = [];
  let cur = null;
  for (const h of hours) {
    const d = new Date(h.time);
    const key = d.toDateString();
    if (!cur || cur.key !== key) { cur = { key, label: dayLabel(d), hours: [] }; out.push(cur); }
    cur.hours.push(h);
  }
  return out;
}

// Split a nearshore-forecast period into Wind / Waves / Weather facts. NSH
// periods read like: "NW winds 10 to 15 kt. Waves 2 to 4 ft. A chance of
// showers." Sentence-splitting keeps each fact clean instead of one blob.
function parseMarine(text) {
  const t = (text || "").replace(/\s+/g, " ").trim();
  if (!t) return { wind: null, waves: null, weather: null };
  const sentences = t.split(/\.(?:\s+|$)/).map((s) => s.trim()).filter(Boolean);
  let wind = null, waves = null;
  const weather = [];
  for (const s of sentences) {
    const isWave = /\b(waves?|seas)\b/i.test(s);
    const isWind = /\b(winds?|gust|variable)\b/i.test(s);
    if (isWave && !waves) waves = s.replace(/^(combined\s+)?(seas|waves?)\s+/i, "").replace(/\s+/g, " ").trim();
    else if (isWind && !wind) wind = s.replace(/\s+/g, " ").trim();
    else weather.push(s);
  }
  return { wind, waves, weather: weather.join(". ") || null };
}

// Small inline icons for the wind / waves chips.
const WindGlyph = () => (
  <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M2 8h12a2.5 2.5 0 1 0-2.5-2.5M2 12h17a2.5 2.5 0 1 1-2.5 2.5M2 16h10a2.5 2.5 0 1 1-2.5 2.5" />
  </svg>
);
const WaveGlyph = () => (
  <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M2 7c2 0 2 2 4 2s2-2 4-2 2 2 4 2 2-2 4-2 2 2 4 2M2 13c2 0 2 2 4 2s2-2 4-2 2 2 4 2 2-2 4-2 2 2 4 2M2 19c2 0 2 2 4 2s2-2 4-2 2 2 4 2 2-2 4-2 2 2 4 2" />
  </svg>
);

// One NWS nearshore period as icon + wind/wave chips + weather sentence.
// Shared by the full forecast card and the week-ahead day panel.
function MarinePeriodRow({ p }) {
  // Belt and braces: strip an NWS "$$" product terminator from any source.
  const m = parseMarine(String(p.forecast || "").split("$$")[0].trim());
  return (
    <div className="mrow">
      <div className="mrow-head"><WxIcon short={p.forecast} size={24} /><span className="mrow-name">{p.name}</span></div>
      <div className="mchips">
        {m.wind && <span className="mchip wind"><WindGlyph /><span>{m.wind}</span></span>}
        {m.waves && <span className="mchip wave"><WaveGlyph /><span>{m.waves}</span></span>}
      </div>
      {m.weather && <div className="mweather">{m.weather}.</div>}
    </div>
  );
}

function MarineForecast({ periods, zone }) {
  if (!periods || !periods.length) return null;
  return (
    <section className="card">
      <h2>Nearshore marine forecast{zone ? ` · ${zone}` : ""}</h2>
      <div className="mlist">
        {periods.map((p, i) => <MarinePeriodRow p={p} key={i} />)}
      </div>
    </section>
  );
}

// Format the raw NSH product into readable blocks: each ".PERIOD...text"
// becomes a titled paragraph (wrapped continuation lines rejoined); the WMO
// header / zone codes / boilerplate are dimmed as metadata.
function formatNSH(text) {
  const lines = (text || "").replace(/\r/g, "").split("\n");
  const blocks = [];
  let cur = null;
  const push = () => { if (cur) { blocks.push(cur); cur = null; } };
  for (const ln of lines) {
    const t = ln.trimEnd();
    if (/^\.[A-Z]/.test(t)) {
      push();
      const idx = t.indexOf("...");
      cur = { type: "period", name: (idx >= 0 ? t.slice(1, idx) : t.slice(1)).trim(), body: (idx >= 0 ? t.slice(idx + 3) : "").trim() };
    } else if (cur) {
      if (!t.trim() || t.startsWith("$$")) push();
      else cur.body += " " + t.trim();
    } else if (t.trim() && !t.startsWith("$$")) {
      blocks.push({ type: "meta", text: t.trim() });
    }
  }
  push();
  return blocks;
}

function RawNSH({ text }) {
  const blocks = formatNSH(text);
  if (!blocks.length) return <pre className="nsh">{text}</pre>;
  return (
    <div className="nshfmt">
      {blocks.map((b, i) => b.type === "period"
        ? <p className="nsh-period" key={i}><b>{b.name}</b>{b.body ? `: ${b.body}` : ""}</p>
        : <div className="nsh-meta" key={i}>{b.text}</div>)}
    </div>
  );
}

// Theme choice: "dark" | "light" | "system" (default SYSTEM; explicit choice is remembered).
function useTheme() {
  const [choice, setChoice] = useState(() => {
    try { return localStorage.getItem("theme") || "system"; } catch (e) { return "system"; }
  });
  const [effective, setEffective] = useState(
    () => document.documentElement.getAttribute("data-theme") || "dark"
  );
  useEffect(() => {
    const apply = () => {
      const eff = choice === "system"
        ? (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark")
        : choice;
      document.documentElement.setAttribute("data-theme", eff);
      setEffective(eff);
    };
    apply();
    try { localStorage.setItem("theme", choice); } catch (e) { /* ignore */ }
    if (choice === "system") {
      const mq = matchMedia("(prefers-color-scheme: light)");
      mq.addEventListener("change", apply);
      return () => mq.removeEventListener("change", apply);
    }
  }, [choice]);
  return { choice, setChoice, effective };
}

// Slick sun/moon theme toggle.
function ThemeToggle({ effective, onToggle }) {
  const dark = effective === "dark";
  return (
    <button className="theme-toggle" onClick={onToggle} aria-label={dark ? "Switch to light mode" : "Switch to dark mode"} title="Toggle theme">
      {dark ? (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="4.2" />
          <path d="M12 2.5V4M12 20v1.5M2.5 12H4M20 12h1.5M5.1 5.1l1 1M17.9 17.9l1 1M18.9 5.1l-1 1M6.1 17.9l-1 1" />
        </svg>
      ) : (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" stroke="none">
          <path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a7 7 0 1 0 11 11z" />
        </svg>
      )}
    </button>
  );
}

// Custom, searchable, lake-grouped location picker (replaces the bland select).
function LocationPicker({ byLake, active, activeName, onSelect, favorites = [], onToggleFav, onBuild, live, from }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const ref = useRef(null);
  const listRef = useRef(null);
  const favSet = new Set(favorites);
  const allSpots = Object.values(byLake).flat();
  const favSpots = favorites.map((id) => allSpots.find((s) => s.id === id)).filter(Boolean);
  // `live` = directory summary (verdict per spot) when already loaded; `from` =
  // reference point for distance (the spot being viewed). Both optional.
  const Row = (s) => {
    const l = live && live.get(s.id);
    const mi = from && s.id !== active ? milesBetween(from, l || s) : null;
    return (
    <div key={s.id} className={`locpick-item ${s.id === active ? "active" : ""}`}>
      <button className="locpick-pick" onClick={() => { onSelect(s.id); setOpen(false); setQ(""); }}>
        <span className="lp-name">{s.name}</span>
        {mi != null && <span className="lp-mi">{Math.round(mi)} mi</span>}
        {l && <span className={`loc-status ${verdictClass(l.level)}`}><VerdictMark level={l.level} /></span>}
        {s.id === active && <span className="check"><IconCheck /></span>}
      </button>
      {onToggleFav && (
        <button className={`favstar ${favSet.has(s.id) ? "on" : ""}`} title="Favorite"
          onClick={(e) => { e.stopPropagation(); onToggleFav(s.id); }}><IconStar filled={favSet.has(s.id)} /></button>
      )}
    </div>
    );
  };
  useEffect(() => {
    if (!open) return;
    const onDoc = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDoc); document.removeEventListener("keydown", onKey); };
  }, [open]);
  // Keep the list above the on-screen keyboard: mobile browsers overlay the
  // keyboard without resizing the layout viewport, so a CSS max-height can't
  // know where the keyboard starts — the visual viewport does. Cap the list to
  // the space between its top edge and the keyboard, live as it opens/closes.
  useEffect(() => {
    if (!open) return;
    const vv = window.visualViewport;
    if (!vv) return;
    const apply = () => {
      const el = listRef.current;
      if (!el) return;
      const top = el.getBoundingClientRect().top;
      el.style.maxHeight = `${Math.max(140, vv.height + vv.offsetTop - top - 12)}px`;
    };
    apply();
    vv.addEventListener("resize", apply);
    vv.addEventListener("scroll", apply);
    return () => { vv.removeEventListener("resize", apply); vv.removeEventListener("scroll", apply); };
  }, [open]);
  // "Build a page" from the same search box: geocode the query and open the
  // /preview flow — so any spot page can reach any water, not just the homepage.
  const buildFromSearch = async () => {
    const term = q.trim();
    if (term.length < 2 || !onBuild) return;
    setBusy(true); setErr("");
    try {
      const param = /^\d{5}$/.test(term) ? `zip=${term}` : `q=${encodeURIComponent(term)}`;
      const r = await fetch(`/api/geocode?${param}`);
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Couldn't find that place.");
      setOpen(false); setQ("");
      onBuild({ lat: d.lat, lon: d.lon, name: d.place || term });
    } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  };
  const ql = q.trim().toLowerCase();
  const anyMatch = !ql || Object.entries(byLake).some(([lake, list]) =>
    list.some((s) => s.name.toLowerCase().includes(ql) || lake.toLowerCase().includes(ql)));
  return (
    <div className="locpick" ref={ref}>
      <button className="locpick-btn" onClick={() => setOpen((o) => !o)} aria-haspopup="listbox" aria-expanded={open}>
        <svg className="pin" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 21s7-5.7 7-11a7 7 0 1 0-14 0c0 5.3 7 11 7 11z" /><circle cx="12" cy="10" r="2.4" />
        </svg>
        <span className="locpick-cur">{activeName || "Find a spot"}</span>
        <svg className="chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 12 15 18 9" /></svg>
      </button>
      {open && (
        <div className="locpick-panel" role="listbox">
          <input className="locpick-search" placeholder="Search spots, or any town / ZIP…" value={q} onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && ql && !anyMatch) buildFromSearch(); }} autoFocus />
          <div className="locpick-list" ref={listRef}>
            {onToggleFav && favSpots.length > 0 && !ql && (
              <div className="locpick-group">
                <div className="locpick-lake"><IconStar filled /> Favorites</div>
                {favSpots.map((s) => Row(s))}
              </div>
            )}
            {Object.entries(byLake).map(([lake, list]) => {
              const items = ql ? list.filter((s) => s.name.toLowerCase().includes(ql) || lake.toLowerCase().includes(ql)) : list;
              if (!items.length) return null;
              return (
                <div className="locpick-group" key={lake}>
                  <div className="locpick-lake">{lake}</div>
                  {items.map((s) => Row(s))}
                </div>
              );
            })}
            {ql && !anyMatch && <div className="locpick-none">No covered spots match “{q.trim()}”.</div>}
          </div>
          {onBuild && ql.length >= 2 && (
            <div className="locpick-build">
              <button className="locpick-buildbtn" onClick={buildFromSearch} disabled={busy}>
                {busy ? "Looking up…" : <><IconWave /> Build a live page for “{q.trim()}” →</>}
              </button>
              {err && <div className="locpick-err">{err}</div>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// "Today at a glance" — the next 18 hours as one color band, with the best
// contiguous GO window called out. The answer to "when do I go?" in one look.
function GlanceBand({ hours }) {
  if (!hours || hours.length < 6) return null;
  const win = hours.slice(0, 18);
  const runs = [];
  let start = 0;
  for (let i = 1; i <= win.length; i++) {
    if (i === win.length || win[i].level !== win[start].level) { runs.push({ level: win[start].level, from: start, to: i - 1 }); start = i; }
  }
  const best = runs.filter((r) => r.level === "GO").sort((a, b) => (b.to - b.from) - (a.to - a.from))[0] || null;
  const label = best
    ? <>Longest GO stretch in the next 18 hours: <b>{best.from === 0 ? "now" : fmtHour(win[best.from].time)} – {fmtHour(win[Math.min(best.to + 1, win.length - 1)].time)}</b> ({best.to - best.from + 1}h)</>
    : <>No clean GO window in the next 18h. Check the week ahead</>;
  // Tap an hour → jump the hour-by-hour strip to it (and pulse the tile).
  const jumpTo = (time) => {
    const tile = document.querySelector(`[data-t="${time}"]`);
    if (!tile) return;
    tile.scrollIntoView({ behavior: scrollBehavior(), inline: "center", block: "center" });
    tile.classList.add("pulse");
    setTimeout(() => tile.classList.remove("pulse"), 1600);
  };
  // Bars show the hour's sustained wind, the cap its gust, on one knots scale
  // that never zooms in past 20 kt, so a calm day looks calm.
  const top = Math.max(20, ...win.map((h) => Math.max(h.windKt ?? 0, h.gustKt ?? 0)));
  const pct = (v) => `${Math.max(3, (v / top) * 100)}%`;
  return (
    <section className="card glance">
      <div className="card-head"><h2>Wind and call by hour</h2><span className="glance-label">{label}</span></div>
      <div className="wt" role="group" aria-label={`Wind for the next ${win.length} hours`}>
        {win.map((h, i) => (
          <button key={h.time} onClick={() => jumpTo(h.time)}
            className={`wt-h ${verdictClass(h.level)} ${best && i >= best.from && i <= best.to ? "best" : ""}`}
            title={`${fmtHour(h.time)} · ${h.level ?? "no data"}${h.windKt != null ? ` · wind ${h.windKt} kt` : ""}${h.gustKt != null ? `, gusts ${h.gustKt}` : ""}`}
            aria-label={`${fmtHour(h.time)}: ${h.level ?? "no data"}${h.windKt != null ? `, wind ${h.windKt} knots` : ""}${h.gustKt != null ? `, gusts ${h.gustKt}` : ""}. Jump to hour detail.`}>
            <span className="wt-plot" aria-hidden="true">
              {h.gustKt != null && h.gustKt > (h.windKt ?? 0) && <i className="wt-gust" style={{ height: pct(h.gustKt) }} />}
              <i className={`wt-bar${h.windKt / top < 0.17 ? " low" : ""}`} style={{ height: h.windKt != null ? pct(h.windKt) : "3%" }}>{h.windKt != null && <b>{h.windKt}</b>}</i>
            </span>
            <span className="wt-v"><VerdictIcon level={h.level} size="14px" /></span>
            <span className="wt-t">{fmtHour(h.time).replace(" ", "").toLowerCase()}</span>
          </button>
        ))}
      </div>
      <div className="hint">Solid bar: sustained wind in knots. Outline: gusts. Colour and icon: the call for that hour. Tap an hour for its detail.</div>
    </section>
  );
}

// Rising / steady / easing over the next ~3 hours, from the hourly forecast.
function trendOf(nowV, laterV) {
  if (nowV == null || laterV == null) return null;
  const d = laterV - nowV;
  if (Math.abs(d) < Math.max(1, Math.abs(nowV) * 0.15)) return null; // steady → say nothing
  return d > 0 ? { glyph: "↗", cls: "up", word: "building" } : { glyph: "↘", cls: "down", word: "easing" };
}
const Trend = ({ t }) => (t ? <span className={`trend ${t.cls}`}>{t.glyph} {t.word}</span> : null);

// Same-lake pivot: every other port on this lake with its live verdict.
// "This launch is rough — where's it calmer?" answered without leaving the page.
function NearbyPorts({ lake, current, from, onSelect, sum, level, promoted }) {
  const order = { GO: 0, CAUTION: 1, "NO-GO": 2 };
  const milesTo = (a, b) => {
    const m = milesBetween(a, b);
    return m == null ? "" : ` · ${Math.round(m)} mi`;
  };
  const dist = (s) => milesBetween(from, s) ?? 1e9;
  const ranked = (sum || [])
    .filter((s) => (s.lake || "Lake Erie") === lake && s.id !== current)
    .sort((a, b) => (order[a.level] ?? 3) - (order[b.level] ?? 3) || dist(a) - dist(b));
  const near = promoted ? ranked.slice(0, 8) : ranked;
  if (!near.length) return null;
  // Only suggest a switch when something is actually better than here.
  const better = order[level] != null && near.some((s) => (order[s.level] ?? 3) < order[level]);
  return (
    <section className={`card nearby${promoted ? " nearby-promoted" : ""}`}>
      <div className="card-head"><h2>Nearby on {lake}</h2><span className="legend">{promoted && order[level] != null && !better ? (ranked.every((s) => s.level) ? "no better call right now" : ranked.some((s) => s.level) ? "no better call; not every launch has one" : "no current calls nearby") : "calmer launch? tap to switch"}</span></div>
      <div className="nearby-row">
        {near.map((s) => (
          <button key={s.id} className="nearby-chip" onClick={() => onSelect(s.id)}>
            <span className={`loc-status ${verdictClass(s.level)}`}><VerdictMark level={s.level} /></span>
            <span className="nname">{s.name}</span>
            <small>{s.windKt != null ? `${s.windKt} kt` : "—"}{s.waveFt != null ? ` · ${fmtWaves(s.waveFt, s.periodSec)}` : ""}{milesTo(from, s)}</small>
          </button>
        ))}
      </div>
    </section>
  );
}

// Which NDBC station (if any) is live in THIS response. A configured station
// is only called live when it returned a fresh observation (facts.liveData,
// from spotFacts); offshore Great Lakes buoys are pulled for winter, so the
// card must not advertise one that isn't there. Mirrors functions/seo.js.
const ndbcLink = (b) => <a href={`https://www.ndbc.noaa.gov/station_page.php?station=${b.toLowerCase()}`} target="_blank" rel="noopener">NDBC {b}</a>;
// Great Lakes moored buoys are pulled over winter: label them next to the
// station (facts.seasonal, from spotFacts) so a configured buoy never reads
// as year-round. A response cached from before the field just omits the label.
const stationList = (ids, facts) => ids.map((b, i) => (
  <React.Fragment key={b}>{i ? ", " : ""}{ndbcLink(b)}{facts?.seasonal?.includes(b) && <> (seasonal, {facts.seasonMonths || "roughly spring–fall"})</>}</React.Fragment>
));
// "buoy" → live, "forecast" → NWS forecast, null → no data at all: missing
// data is shown as missing, never credited to a source we don't have.
const fromText = (k, from) => (from === "buoy" ? null : from === "forecast" ? `${k} from the NWS forecast` : `${k} unavailable right now`);
// Age from the observation time so a cached response / open tab doesn't
// freeze it; clamp clock skew to 0; 60+ min as "2 h 10 min".
function obsAge(ld) {
  const t = ld.observedAt ? Date.parse(ld.observedAt) : NaN;
  const m = Number.isFinite(t) ? Math.max(0, Math.round((Date.now() - t) / 60000)) : ld.ageMinutes;
  if (m == null) return null;
  return m < 60 ? `${m} min ago` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""} ago`;
}
// ── Freshness (N2) ──────────────────────────────────────────────────────────
// Stale limits come from the server (functions/marine/conditions.js
// STALE_LIMITS, documented in docs/forecast/freshness-and-wind-labels.md); these
// are the fallback for a response cached from before the field existed.
const STALE_FALLBACK = { buoyMin: 120, forecastMin: 18 * 60, pageMin: 30 };
const minsSince = (iso, now) => { const t = Date.parse(iso); return Number.isFinite(t) ? Math.max(0, Math.round((now - t) / 60000)) : null; };
const fmtMins = (m) => (m < 60 ? `${m} min` : m < 48 * 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}` : `${Math.round(m / 1440)} days`);
function fmtIssued(iso, now) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const t = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return new Date(now).toDateString() === d.toDateString() ? t : `${d.toLocaleDateString([], { month: "short", day: "numeric" })}, ${t}`;
}
// Ages are recomputed from timestamps against `now` (ticks each minute), so a
// tab left open keeps counting instead of freezing at load time. The browser
// never changes the level; it only labels and warns.
function freshnessOf(data, now) {
  const f = data.freshness || {};
  const lim = { ...STALE_FALLBACK, ...(f.limits || {}) };
  const wind = data.wind || {}, wv = data.waves || {};
  // Older responses have no `freshness`: fall back to the buoy object.
  const b = f.buoy || (data.buoy && (wind.source === "buoy" || wind.gustSrc === "buoy" || wv.source === "buoy")
    ? { station: data.buoy.station, observedAt: data.buoy.observedAt, ageMinutes: data.buoy.ageMinutes } : null);
  const buoyAge = b ? (minsSince(b.observedAt, now) ?? b.ageMinutes ?? null) : null;
  const fcAge = f.forecastIssuedAt ? minsSince(f.forecastIssuedAt, now) : null;
  const pageAge = minsSince(data.updatedAt, now);
  const stale = [];
  if (buoyAge != null && buoyAge >= lim.buoyMin) stale.push({ kind: "buoy", age: buoyAge, what: `buoy ${b.station} reading` });
  if (fcAge != null && fcAge >= lim.forecastMin) stale.push({ kind: "forecast", age: fcAge, what: "NWS forecast" });
  if (pageAge != null && pageAge >= lim.pageMin) stale.push({ kind: "page", age: pageAge, what: "this page" });
  stale.sort((x, y) => y.age - x.age);
  return { buoy: b, buoyAge, fcIssued: f.forecastIssuedAt || null, fcAge, pageAge, stale };
}
// One line under the verdict summary: what the call is built on and how old.
// "Buoy 45005 · 12 min ago · NWS forecast issued 4:10 AM"
function FreshLine({ data, rec, fr, now }) {
  const wind = data.wind || {}, wv = data.waves || {};
  const parts = [];
  if (fr.buoy) {
    const feeds = [wind.source === "buoy" || wind.gustSrc === "buoy" ? "wind" : null, wv.source === "buoy" ? "waves" : null].filter(Boolean);
    parts.push(`Buoy ${fr.buoy.station}${feeds.length === 1 ? ` (${feeds[0]})` : ""} · ${fr.buoyAge != null ? `${fmtMins(fr.buoyAge)} ago` : "time unknown"}`);
  } else if (!rec.noData) parts.push("No live buoy: forecast only");
  const iss = fr.fcIssued ? fmtIssued(fr.fcIssued, now) : null;
  if (rec.noData) parts.push("No wind or wave data received");
  else parts.push(iss ? `NWS forecast issued ${iss}` : "NWS forecast (issue time not given)");
  parts.push(`checked ${new Date(data.updatedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`);
  return <div className="freshline">{parts.join(" · ")}</div>;
}
// Amber notice when any input is over its stale limit. Never changes the level.
function StaleNotice({ fr, onRefresh }) {
  if (!fr.stale.length) return null;
  const worst = fr.stale[0];
  const lead = worst.kind === "page"
    ? `This page loaded ${fmtMins(worst.age)} ago`
    : `Data is ${fmtMins(worst.age)} old (${worst.what})`;
  return (
    <div className="stale-note" role="status">
      <IconAlert /> <span><b>{lead}.</b> Check before you go.</span>
      {onRefresh && <button className="linklike" onClick={onRefresh}><IconRefresh /> Refresh</button>}
    </div>
  );
}
// What the WIND tile's big number is, in plain words.
function windBasisText(wind, fr) {
  if (wind.source === "buoy") {
    const st = fr.buoy && fr.buoy.station;
    return [`buoy${st ? ` ${st}` : ""}`, fr.buoyAge != null ? `${fmtMins(fr.buoyAge)} ago` : null].filter(Boolean).join(", ");
  }
  if (wind.basis === "period") return `NWS forecast${wind.periodName ? `, ${wind.periodName.toLowerCase()}` : ""} (top of range)`;
  if (wind.source === "forecast") return "NWS forecast, this hour";
  return null;
}

const notReported = (ids, facts) => <>{stationList(ids, facts)} {ids.length > 1 ? "haven't" : "hasn't"} reported wind or waves in the last 3 hours</>;
function BuoyFact({ facts }) {
  const buoys = facts.buoys || [];
  const ld = facts.liveData;
  if (!buoys.length) return <span>No buoy close by: wind and waves come from the NWS forecast</span>;
  if (!ld || !ld.checked) return <span>Buoy stations: {stationList(buoys, facts)}</span>; // no live check: make no claim
  if (!ld.live) {
    const both = ld.windFrom === "forecast" && ld.wavesFrom === "forecast";
    return (
      <span>
        No live buoy right now: {notReported(ld.offline, facts)} (it may be offline{facts.coastal ? "" : ", out for the season"}, or NOAA's feed may be down).{" "}
        {both ? "Wind and waves come from the NWS forecast"
          : `${[fromText("Wind", ld.windFrom), fromText("waves", ld.wavesFrom)].join("; ")}. Check the NWS marine forecast before you launch`}
      </span>
    );
  }
  const notes = [fromText("wind", ld.windFrom), fromText("waves", ld.wavesFrom)].filter(Boolean);
  const age = obsAge(ld);
  return (
    <span>
      Live data: {ndbcLink(ld.live)}{age && <> ({age})</>}
      {notes.length > 0 && <>; {notes.join("; ")}</>}
      {ld.offline.length > 0 && <> · {notReported(ld.offline, facts)}</>}
    </span>
  );
}

// Launch facts: which NWS zone and NDBC stations feed this page and how each
// wind direction plays at this shore. The server renders the same facts into
// the page HTML (functions/seo.js), so visitors and crawlers see one page.
function LaunchNotes({ spot, facts, photo }) {
  if (!facts) return null;
  const e = facts.exposure || {};
  const row = (label, sub, dirs, cls) => (dirs && dirs.length ? (
    <div className={`ln-row ${cls}`}>
      <div className="ln-k"><b>{label}</b><small>{sub}</small></div>
      <div className="ln-dirs">{dirs.map((d) => <span key={d}>{d}</span>)}</div>
    </div>
  ) : null);
  return (
    <section className="card launchnotes">
      <div className="card-head"><h2>About {spot.name}</h2><span className="legend">{facts.lake}</span></div>
      {photo}
      <div className="ln-facts">
        {facts.zone && <span>NWS marine zone <b>{facts.zone}</b></span>}
        <BuoyFact facts={facts} />
        <span>{facts.lat.toFixed(3)}, {facts.lon.toFixed(3)}</span>
      </div>
      <div className="ln-exposure">
        {row("Onshore", "waves pile up at the launch", e.onshore, "on")}
        {row("Offshore", "calm at the ramp, rougher out, pushes you off", e.offshore, "off")}
        {row("Cross-shore", "moderate; watch the trend", e.cross, "cross")}
        {row("Roughest here", "the directions that build the worst chop at this shore", e.roughest, "rough")}
      </div>
      <div className="hint">
        How each wind direction plays at this shore. <a href="/guides/wind-direction-and-fetch" target="_blank" rel="noopener">Why direction matters →</a>
        {LAKE_GUIDES[facts.lake] && <> · <a href={LAKE_GUIDES[facts.lake].href} target="_blank" rel="noopener">{LAKE_GUIDES[facts.lake].text} →</a></>}
        {facts.coastal && <> · <a href="/guides/boating-the-coast" target="_blank" rel="noopener">Boating the coast guide →</a></>}
      </div>
    </section>
  );
}

// Share today's verdict — native share sheet on mobile, clipboard elsewhere.
function ShareButton({ spot, rec, wind, wv }) {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    track("event", "share_verdict", { spot: spot.id, level: rec.level });
    const text = rec.noData
      ? `${spot.name}: no live wind or wave data right now. Check the NWS marine forecast.`
      : `${spot.name}: ${rec.level} right now. Wind ${kt(wind.speedKt) ?? "–"} kt${wind.gustKt != null && kt(wind.gustKt) > (kt(wind.speedKt) ?? -1) ? `, gusts ${kt(wind.gustKt)}` : ""}, waves ${wv.ft ?? "–"} ft.`;
    const url = spot.adHoc
      ? `https://shouldiboat.com/preview?lat=${spot.lat}&lon=${spot.lon}&name=${encodeURIComponent(spot.name)}`
      : `https://shouldiboat.com/spot/${encodeURIComponent(spot.id)}`;
    if (navigator.share) { try { await navigator.share({ title: "shouldiboat.com", text, url }); } catch (e) { /* dismissed */ } return; }
    try { await navigator.clipboard.writeText(`${text} ${url}`); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch (e) { /* ignore */ }
  };
  return (
    <button className="share-btn" onClick={share} title="Share today's verdict">
      {copied ? <><IconCheck /> Copied</> : (
        <>
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" />
            <path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" />
          </svg>
          Share
        </>
      )}
    </button>
  );
}

// "Wrong call?" — the one path for a boater to tell us a verdict didn't match
// the water. A mailto (no form, no new endpoint) pre-filled with the spot,
// the call, the readings, and the time, so a report can be checked against
// the data that produced it.
const FEEDBACK_EMAIL = "hello@shouldiboat.com";
function WrongCallLink({ spot, rec, wind, wv, updatedAt }) {
  const url = spot.adHoc
    ? `https://shouldiboat.com/preview?lat=${spot.lat}&lon=${spot.lon}&name=${encodeURIComponent(spot.name)}`
    : `https://shouldiboat.com/spot/${encodeURIComponent(spot.id)}`;
  const subject = `Wrong call? ${spot.name}: ${recLabel(rec)}`;
  const body = [
    `Spot: ${spot.name} (${spot.id})`,
    `Our call: ${rec.noData ? `${NO_DATA_LABEL} (level ${rec.level})` : rec.level}`,
    `Wind ${kt(wind?.speedKt) ?? "–"} kt${wind?.gustKt != null ? `, gusts ${kt(wind.gustKt)} kt` : ""}; waves ${wv?.ft ?? "–"} ft`,
    `Data updated: ${updatedAt ? new Date(updatedAt).toLocaleString() : "unknown"}`,
    `Page: ${url}`,
    "",
    "What did you see on the water (and when)?",
    "",
  ].join("\n");
  const href = `mailto:${FEEDBACK_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  return (
    <div className="call-feedback">
      <a href={href} onClick={() => track("event", "wrong_call_click", { spot: spot.id, level: rec.level })}>
        Wrong call? Tell us what you saw →
      </a>
    </div>
  );
}

// Which NWS nearshore periods belong to a given date. Period names read like
// "TODAY", "TONIGHT", "THURSDAY", "THURSDAY NIGHT" — the zone forecast only
// reaches ~2–3 days, so weekday names can't collide with next week.
function periodsForDate(periods, dateISO, isToday) {
  const wd = new Date(`${dateISO}T12:00:00`).toLocaleDateString("en-US", { weekday: "long" }).toUpperCase();
  return (periods || []).filter((p) => {
    const n = (p.name || "").toUpperCase();
    if (n.startsWith(wd)) return true;
    if (isToday) return /^(TODAY|THIS\b|TONIGHT|OVERNIGHT|REST OF)/.test(n);
    return false;
  });
}

// 7-day planning strip — per-day verdict, weekend highlighted. Tap a day to
// read that day's official nearshore forecast. "Pick Saturday on Wednesday."
function WeekStrip({ week, marineForecast }) {
  const [sel, setSel] = useState(null);
  if (!week || week.length < 2) return null;
  const fmtDay = (iso) => {
    const d = new Date(`${iso}T12:00:00`);
    return { wd: d.toLocaleDateString([], { weekday: "short" }), md: d.toLocaleDateString([], { month: "numeric", day: "numeric" }), long: d.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" }), weekend: d.getDay() === 0 || d.getDay() === 6 };
  };
  const selDay = sel != null ? week[sel] : null;
  const selPeriods = selDay ? periodsForDate(marineForecast, selDay.date, sel === 0) : [];
  return (
    <section className="card">
      <div className="card-head">
        <h2>Week ahead</h2>
        <span className="legend">tap a day for its nearshore forecast</span>
      </div>
      <div className="week">
        {week.map((d, i) => {
          const f = fmtDay(d.date);
          return (
            <button key={d.date} onClick={() => setSel(sel === i ? null : i)} aria-expanded={sel === i}
              className={`wday ${verdictClass(d.level)} ${f.weekend ? "weekend" : ""} ${sel === i ? "sel" : ""}`} title={`${f.wd} ${f.md}, tap for the day's forecast`}>
              <div className="wd-name">{i === 0 ? "Today" : f.wd}{f.weekend && <span className="wd-star">•</span>}</div>
              <div className={`wd-level ${verdictClass(d.level)}`} title={d.thunder ? "Thunderstorms forecast" : undefined}><VerdictMark level={d.level} /></div>
              <div className="wd-m"><b>{d.windKt ?? "—"}</b><small>kt</small></div>
              <div className="wd-m wave"><b>{d.waveFt ?? "—"}</b><small>ft{d.periodSec ? ` @${d.periodSec}s` : ""}</small></div>
              <div className="wd-p">
                {d.thunder && <b className="wd-storm">storms</b>}{d.precipPct != null && d.precipPct >= 30
                  ? `${d.precipPct}% rain`
                  : (d.gustKt != null && d.windKt != null && d.gustKt - d.windKt >= 5 ? `gusts ${d.gustKt}` : "")}
              </div>
            </button>
          );
        })}
      </div>
      {selDay && (
        <div className="wpanel">
          <div className="wpanel-head">
            <b>{fmtDay(selDay.date).long}</b>
            <span className="wpanel-stats">
              wind to <b>{selDay.windKt ?? "—"} kt</b>{selDay.gustKt && selDay.gustKt - (selDay.windKt || 0) >= 3 ? ` (gusts ${selDay.gustKt})` : ""} · waves to <b>{fmtWaves(selDay.waveFt, selDay.periodSec)}</b>{selDay.precipPct != null && selDay.precipPct >= 20 ? ` · ${selDay.precipPct}% rain` : ""}
            </span>
            <button className="linklike wpanel-close" onClick={() => setSel(null)}>close ×</button>
          </div>
          {selPeriods.length > 0 ? (
            <div className="mlist">{selPeriods.map((p, i) => <MarinePeriodRow p={p} key={i} />)}</div>
          ) : (
            <p className="acct-note wpanel-note">The official NWS nearshore text only reaches about 2 to 3 days out, so there's no written forecast for this day yet. The numbers above are the model outlook. Check back as it gets closer.</p>
          )}
        </div>
      )}
      <div className="hint">Daily max wind &amp; waves (height @ seconds between waves). Underlined = weekend. Confidence drops past ~3 days.</div>
    </section>
  );
}

// One-time nudge for signed-in boaters who haven't chosen email delivery yet.
function EmailNudge({ auth }) {
  const [gone, setGone] = useState(false);
  const u = auth.user;
  if (gone || !u || !(u.favorites || []).length) return null;
  if (u.prefs?.dailyEmail !== undefined || u.emailOptOut) return null;
  const choose = (on) => { auth.savePrefs({ dailyEmail: on, alertEmails: on }); setGone(true); };
  return (
    <div className="joinstrip email-nudge">
      <span><b>Want your ports' verdict with your coffee?</b> A daily 6am email + a heads-up when a starred port turns NO-GO.</span>
      <span className="nudge-btns">
        <button className="cbtn" onClick={() => choose(true)}>Yes, email me</button>
        <button className="cbtn ghost" onClick={() => choose(false)}>No thanks</button>
      </span>
    </div>
  );
}

// The gold "yellow time" — when to head back in.
function OutlookPill({ outlook, level }) {
  if (!outlook) return null;
  // A known storm/NO-GO cutoff always shows, even alongside missing wind data.
  const cutoff = outlook.headInBy ? <> · be in by <b>{fmtHour(outlook.headInBy, true)}</b> · {outlook.headInReason || "weather turns"}</> : null;
  if (outlook.noData) return <span className={`opill${cutoff ? " warn" : ""}`}><IconClock /> no wind data this hour{cutoff}</span>;
  // Zero good hours means this hour's forecast is NO-GO. The server
  // makes the headline NO-GO too; if they ever disagree, say so in full.
  if (outlook.goodHours === 0) return <span className="opill bad"><IconNoGo /> {level === "NO-GO" ? "not right now" : "this hour is forecast NO-GO"}</span>;
  if (outlook.dataEndsAt)
    return <span className="opill warn"><IconClock /> wind data runs out at <b>{fmtHour(outlook.dataEndsAt, true)}</b>{cutoff || " · check back"}</span>;
  if (outlook.headInBy)
    return <span className="opill warn"><IconClock /> be in by <b>{fmtHour(outlook.headInBy, true)}</b> · {outlook.headInReason || "weather turns"}</span>;
  // The hourly outlook ignores marine advisories; never show a green "good for"
  // pill beside an advisory-driven CAUTION / NO-GO headline.
  if (level === "NO-GO") return <span className="opill bad"><IconNoGo /> not right now</span>;
  if (level === "CAUTION") return <span className="opill warn"><IconClock /> use caution · see the call above</span>;
  return <span className="opill good"><IconClock /> good for {outlook.goodHours}h+</span>;
}

// Today's daylight window — boaters plan around first light and dusk.
function SunTimes({ sun }) {
  if (!sun || !sun.sunrise) return null;
  const f = (t) => new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }).toLowerCase().replace(" ", "");
  return <span className="suntimes" title="Sunrise · sunset today"><IconSunrise /> {f(sun.sunrise)} → <IconSunset /> {f(sun.sunset)}</span>;
}

// Windy-style hourly table: labeled metric rows × hour columns, color-coded
// cells, wind-direction arrows, day bands — with our verdict strip on top.
const windTint = (kt) => (kt == null ? "" : kt >= 22 ? "bad" : kt >= 15 ? "warn" : kt >= 12 ? "mild" : "ok");
const waveTint = (ft) => (ft == null ? "" : ft >= 4 ? "bad" : ft >= 2.5 ? "warn" : ft >= 2 ? "mild" : "ok");
const rainTint = (p) => (p == null || p < 30 ? "" : p >= 55 ? "wet" : "damp");

// Temperature heat-strip: a diverging tint around a ~60°F comfortable midpoint —
// cool blue below, warm orange above, near-neutral in between. Deliberately blue/
// orange (not the green/amber/red risk hues) so it reads as "temperature," not a
// verdict, and never passes through green (no rainbow). Semi-transparent so it
// works over either theme's surface.
function tempTint(f) {
  if (f == null) return undefined;
  const d = Math.max(-35, Math.min(35, f - 60)) / 35; // -1 cold … +1 hot
  const hue = d < 0 ? 208 : 24;
  const sat = Math.round(Math.abs(d) * 58 + 6);
  const alpha = (Math.abs(d) * 0.2 + 0.03).toFixed(3);
  return `hsl(${hue} ${sat}% 52% / ${alpha})`;
}

// Group consecutive equal-height hours into Windy-style bands: the wave row then
// reads as continuous blocks with one centered number each, instead of the same
// digit repeated across a calm stretch. Runs break at day boundaries so a band
// never crosses midnight. Returns per-hour { start, end, mid }.
function waveBands(hours, dayStarts) {
  const key = (h) => (h.waveFt == null ? "∅" : h.waveFt < 1 ? "<1" : String(h.waveFt));
  const meta = new Array(hours.length);
  let i = 0;
  while (i < hours.length) {
    const k = key(hours[i]);
    let j = i;
    while (j + 1 < hours.length && key(hours[j + 1]) === k && !dayStarts.has(hours[j + 1].time)) j++;
    const mid = Math.floor((i + j) / 2);
    for (let x = i; x <= j; x++) meta[x] = { start: x === i, end: x === j, mid: x === mid };
    i = j + 1;
  }
  return meta;
}

function WindArrow({ dir }) {
  const deg = compassToDeg(dir);
  if (deg == null) return null;
  // "↓" points where a north wind blows (south); rotate by the FROM bearing.
  return (
    <svg className="hx-arrow" width="11" height="11" viewBox="0 0 24 24" style={{ transform: `rotate(${deg}deg)` }}
      fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3v18M6 15l6 6 6-6" />
    </svg>
  );
}

function HourStrip({ hours, headInBy }) {
  if (!hours || !hours.length) return null;
  const days = groupByDay(hours);
  const dayStarts = new Set(days.map((d) => d.hours[0].time));
  const waveBand = waveBands(hours, dayStarts);
  const cls = (h, extra = "") => `hx-c ${dayStarts.has(h.time) ? "hx-ds" : ""} ${extra}`;
  const cols = { gridTemplateColumns: `minmax(96px, auto) repeat(${hours.length}, minmax(52px, 1fr))` };
  const Label = ({ children, unit }) => <div className="hx-l">{children}{unit && <small> {unit}</small>}</div>;
  return (
    <section className="card hourcard">
      <div className="card-head">
        <h2>Hour-by-hour · next {hours.length} hours</h2>
        <span className="legend"><i className="lg go" />go <i className="lg caution" />caution <i className="lg nogo" />no-go</span>
      </div>
      <div className="hx-scroll">
        <div className="hx" style={cols}>
          {/* day bands */}
          <div className="hx-l hx-dayl" />
          {days.map((d) => (
            <div className="hx-day" key={d.key} style={{ gridColumn: `span ${d.hours.length}` }}>
              {d.label} <small>{new Date(d.hours[0].time).toLocaleDateString([], { month: "short", day: "numeric" })}</small>
            </div>
          ))}
          {/* hours */}
          <Label>&nbsp;</Label>
          {hours.map((h) => (
            <div key={h.time} data-t={h.time} className={cls(h, `hx-hour ${headInBy === h.time ? "cutoff" : ""}`)}>
              {fmtHour(h.time).replace(" ", "").toLowerCase()}
            </div>
          ))}
          {/* sky */}
          <Label>&nbsp;</Label>
          {hours.map((h) => <div key={h.time} className={cls(h, "hx-ico")} title={h.short}><WxIcon short={h.short} size={18} /></div>)}
          {/* verdict strip */}
          <Label>Verdict</Label>
          {hours.map((h) => <div key={h.time} className={cls(h, "hx-vwrap")} title={`${fmtHour(h.time)} · ${h.level ?? "no data"}`}><span className={`hx-vi ${verdictClass(h.level)}`}><VerdictIcon level={h.level} size="12px" /></span><i className={`hx-v ${verdictClass(h.level)}`} /></div>)}
          {/* temp — diverging heat-strip behind the numbers */}
          <Label unit="°F">Temp</Label>
          {hours.map((h) => <div key={h.time} className={cls(h)} style={{ background: tempTint(h.tempF) }}>{h.tempF ?? "—"}</div>)}
          {/* wind */}
          <Label unit="kt">Wind</Label>
          {hours.map((h) => (
            <div key={h.time} className={cls(h, `hx-tint-${windTint(h.windKt)}`)} title={h.windDir ? `out of the ${h.windDir}` : undefined}>
              <WindArrow dir={h.windDir} /><b>{h.windKt ?? "—"}</b>
            </div>
          ))}
          {/* gusts (from the NWS grid; the strongest hour is what bites) */}
          <Label unit="kt">Gusts</Label>
          {hours.map((h) => (
            <div key={h.time} className={cls(h, h.gustKt != null && h.windKt != null && h.gustKt - h.windKt >= 5 ? `hx-tint-${windTint(h.gustKt)}` : "hx-dim")}>
              {h.gustKt ?? "—"}
            </div>
          ))}
          {/* waves — Windy-style bands for equal-height runs, labeled at each
              band's start and every 4 hours along it, so a long steady stretch
              never scrolls by as a bare colored bar (waves are the number
              boaters look for). "<1" reads as the calm it is, not missing data. */}
          <Label unit="ft">Waves</Label>
          {(() => {
            let runStart = 0;
            return hours.map((h, idx) => {
              const b = waveBand[idx];
              if (b.start) runStart = idx;
              const show = (idx - runStart) % 4 === 0;
              return (
                <div key={h.time} className={cls(h, `hx-tint-${waveTint(h.waveFt)} hx-wb ${b.start ? "wb-s" : ""} ${b.end ? "wb-e" : ""}`)}
                  title={`${fmtHour(h.time)} · ${h.waveFt == null ? "no data" : fmtWaves(h.waveFt, h.periodSec)}`}>
                  {show ? <b>{h.waveFt == null ? "—" : h.waveFt < 1 ? "<1" : h.waveFt}</b> : null}
                </div>
              );
            });
          })()}
          {/* period — some waters' NWS grids carry no wavePeriod layer at all
              (e.g. Chesapeake); a permanently blank row reads as broken, so
              only render it when at least one hour has data. Values stay
              visible (dimmed) even on flat water. */}
          {hours.some((h) => h.periodSec != null) && (
            <>
              <Label unit="s">Between waves</Label>
              {hours.map((h) => (
                <div key={h.time} className={cls(h, "hx-dim")}>
                  {h.periodSec == null ? "·" : h.periodSec}
                </div>
              ))}
            </>
          )}
          {/* rain */}
          <Label unit="%">Rain</Label>
          {hours.map((h) => <div key={h.time} className={cls(h, `hx-rain-${rainTint(h.precipPct)}`)}>{h.precipPct ? h.precipPct : "·"}</div>)}
        </div>
      </div>
      <div className="hint">Arrows show where the wind is blowing to. Red-ringed hour = be back in by then. Scroll for up to 3 days.</div>
    </section>
  );
}

function MapCard({ spot }) {
  const [layer, setLayer] = useState("waves");
  // The Windy embed is heavy, so the browser loads it only as the card nears
  // the viewport (loading="lazy"); no tap-to-load poster, which read as a
  // blank, broken map.
  const layers = [["waves", "Waves"], ["wind", "Wind"], ["gust", "Gusts"], ["radar", "Radar"], ["temp", "Temp"]];
  return (
    <section className="card">
      <div className="card-head">
        <h2>Weather map</h2>
        <div className="maptabs">
          {layers.map(([k, label]) => (
            <button key={k} className={layer === k ? "active" : ""} aria-pressed={layer === k} onClick={() => setLayer(k)}>{label}</button>
          ))}
        </div>
      </div>
      <div className="mapwrap">
        <iframe key={layer} title={`Windy ${layer} map around ${spot.name}`} src={windyUrl(spot.lat, spot.lon, layer)} loading="lazy" allow="fullscreen" />
      </div>
      <div className="hint">{spot.name} · switch layers above; pan &amp; zoom inside the map.</div>
    </section>
  );
}

// Line icons for the signup nudge. (The whole toolkit is free; a free account
// adds saved ports + the morning verdict and alert emails.)
const GateIcon = ({ children }) => (
  <svg className="gate-ico" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);
const IcoClock = () => <GateIcon><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.5 2" /></GateIcon>;
const IcoBack = () => <GateIcon><path d="M3 12a9 9 0 1 0 3-6.7" /><path d="M3 4v4h4" /><path d="M12 8v4l2.5 1.5" /></GateIcon>;
const IcoCam = () => <GateIcon><rect x="3" y="7" width="13" height="11" rx="2" /><path d="M16 11l5-3v9l-5-3" /></GateIcon>;
const IcoDoc = () => <GateIcon><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M9 8h6M9 12h6M9 16h4" /></GateIcon>;
const IcoBoat = () => <GateIcon><path d="M4 17h16l-2 4H6l-2-4z" /><path d="M12 3v14M12 4l7 9H12" /></GateIcon>;
const IcoCal = () => <GateIcon><rect x="4" y="5" width="16" height="16" rx="2" /><path d="M4 10h16M9 3v4M15 3v4" /><path d="M15 15l2 2 3-4" /></GateIcon>;

// Soft, non-blocking signup nudge. The whole toolkit is now free for everyone
// (more traffic, ad impressions & SEO); a free account only adds saved ports +
// alert/digest emails, so this invites rather than walls.
function SignupNudge({ spotName, onSignup, onSignin }) {
  useEffect(() => { track("event", "signup_gate_view", { spot: spotName }); }, [spotName]);
  return (
    <section className="card signup-nudge">
      <div className="nudge-main">
        <IcoBoat />
        <div className="nudge-copy">
          <b>Boating {spotName || "these waters"} often?</b>
          <span> Create a free account to <IconStar filled /> save your launch spots and get a morning verdict + NO-GO alerts by email.</span>
        </div>
      </div>
      <div className="nudge-actions">
        <button className="cbtn" onClick={() => { track("event", "signup_gate_click", { spot: spotName, action: "register" }); onSignup(); }}>Create free account</button>
        <button className="linklike" onClick={() => { track("event", "signup_gate_click", { spot: spotName, action: "login" }); onSignin(); }}>Sign in</button>
      </div>
    </section>
  );
}

export default function App() {
  const { choice, setChoice, effective } = useTheme();
  const auth = useAuth();
  const [consent, setConsent] = useState(getConsent());
  const chooseConsent = (c) => { try { if (c) localStorage.setItem("sib.consent", c); else localStorage.removeItem("sib.consent"); } catch (e) {} updateConsentMode(c); setConsent(c); };
  const adFree = !!(auth.user && auth.user.adFree);
  // Hold ad units until we know who's here (auth.user undefined = loading), so a
  // paying ad-free subscriber never gets an ad pushed during the first paint.
  const showAds = auth.user !== undefined && !adFree;
  // Ads load for free visitors even before cookie Accept: Consent Mode defaults to
  // denied and Google serves limited non-personalized ads (see privacy policy).
  // Analytics still waits for Accept. Ad-free subscribers never get either.
  useAdsense(!adFree);
  useAnalytics(consent === "all");

  const [proPrompt, setProPrompt] = useState(null); // reason the Pro upgrade modal is open
  const toggleFav = async (id) => {
    if (!auth.user) return;
    const f = auth.user.favorites || [];
    if (f.includes(id)) { auth.saveFavorites(f.filter((x) => x !== id)); return; }
    // Free plan: check the limit up front so the star doesn't flicker on and off.
    const limit = auth.user.limits && auth.user.limits.favorites;
    if (limit && f.length >= limit) { setProPrompt("favorites"); return; }
    const r = await auth.saveFavorites([...f, id]);
    if (r && r.upgrade) setProPrompt("favorites");
  };
  // Sync prefs: apply the account's saved spot/theme once on sign-in; save on change.
  const appliedRef = useRef(false);
  const authRef = useRef(auth); authRef.current = auth;
  useEffect(() => {
    if (auth.user && !appliedRef.current) {
      appliedRef.current = true;
      const p = auth.user.prefs || {};
      if (p.spot) setActive(p.spot);
      if (p.theme) setChoice(p.theme);
    } else if (!auth.user) {
      appliedRef.current = false;
    }
  }, [auth.user]);
  const [spots, setSpots] = useState([]);
  const [summary, setSummary] = useState(null); // per-spot verdicts (shared fetch) for the picker + nearby launches
  // Prefer the clean SEO path /spot/<id>; fall back to the legacy ?spot=<id>.
  const urlSpot = () => {
    const m = window.location.pathname.match(/^\/spot\/([a-z0-9-]{1,40})\/?$/);
    return (m && m[1]) || new URLSearchParams(window.location.search).get("spot");
  };
  // Preview mode: /preview?lat=&lon=&name= builds a page for any point (the
  // coordinate-driven engine), not a curated spot.
  const urlPreview = () => {
    if (!/^\/preview\/?$/.test(window.location.pathname)) return null;
    const q = new URLSearchParams(window.location.search);
    const lat = parseFloat(q.get("lat")), lon = parseFloat(q.get("lon"));
    return Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon, name: q.get("name") || "" } : null;
  };
  const [active, setActive] = useState(() => urlSpot() || localStorage.getItem("boating.spot") || "sandusky");
  const [preview, setPreview] = useState(() => urlPreview());
  const [landing, setLanding] = useState(() => !urlSpot() && !urlPreview()); // bare "/" = splash; ?spot / /preview = detail
  const [region, setRegion] = useState(() => regionFromPath(window.location.pathname)); // /greatlakes etc.
  const [nearMetro, setNearMetro] = useState(() => nearMetroFromPath(window.location.pathname)); // /near/cleveland etc.
  const [resetToken, setResetToken] = useState(() => new URLSearchParams(window.location.search).get("reset") || ""); // password-reset email link
  const [verifyToken, setVerifyToken] = useState(() => new URLSearchParams(window.location.search).get("verify") || ""); // email-confirmation link
  const [gateAuth, setGateAuth] = useState(null); // signup-gate modal: "register" | "login" | null
  // Gate the deep detail for signed-out visitors (only when accounts are live).
  // auth.user === undefined means still checking — render neither, no flash.
  const gated = auth.available && auth.user === null;
  const authPending = auth.available && auth.user === undefined;
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [building, setBuilding] = useState(false);
  const [buildErr, setBuildErr] = useState("");

  // Pick a location → navigate to its clean detail URL (/spot/X), without a reload.
  const selectLocation = (id) => {
    window.history.pushState({}, "", `/spot/${id}`);
    setActive(id);
    setLanding(false);
    setRegion(null);
    setNearMetro(null);
    setPreview(null);
    window.scrollTo(0, 0);
  };
  const goLanding = () => {
    window.history.pushState({}, "", "/");
    setLanding(true);
    setRegion(null);
    setNearMetro(null);
    setPreview(null);
    window.scrollTo(0, 0);
  };
  // "Boating near <city>" landing page (/near/<slug>) — crawlable, no reload.
  const goCity = (slug) => {
    const m = nearMetroBySlug(slug);
    if (!m) return goLanding();
    window.history.pushState({}, "", `/near/${m.slug}`);
    setNearMetro(m);
    setLanding(true);
    setRegion(null);
    setPreview(null);
    window.scrollTo(0, 0);
  };
  // Build a page for any point (from location search) → /preview, no reload.
  const goPreview = (pt) => {
    const qs = new URLSearchParams({ lat: (+pt.lat).toFixed(4), lon: (+pt.lon).toFixed(4) });
    if (pt.name) qs.set("name", pt.name);
    window.history.pushState({}, "", `/preview?${qs}`);
    setPreview({ lat: +pt.lat, lon: +pt.lon, name: pt.name || "" });
    setLanding(false);
    setRegion(null);
    setNearMetro(null);
    window.scrollTo(0, 0);
  };
  // Region subpage nav (slug or null for "all waters"); keeps the URL crawlable.
  const goRegion = (slug) => {
    const r = slug ? regionBySlug(slug) : null;
    window.history.pushState({}, "", r ? `/${r.slug}` : "/");
    setRegion(r);
    setNearMetro(null);
    setLanding(true);
    setPreview(null);
    window.scrollTo(0, 0);
  };
  useEffect(() => {
    const onPop = () => {
      const sp = urlSpot();
      const pv = urlPreview();
      setPreview(pv);
      setLanding(!sp && !pv);
      if (sp) setActive(sp);
      setRegion(sp || pv ? null : regionFromPath(window.location.pathname));
      setNearMetro(sp || pv ? null : nearMetroFromPath(window.location.pathname));
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => watchSummary(setSummary), []);

  useEffect(() => {
    fetch("/marine/conditions?spots")
      .then((r) => r.json())
      .then((d) => setSpots(d.spots || []))
      .catch(() => {});
  }, []);

  // One launch's call must never sit under another launch's name: a new launch
  // clears the old data first (a refresh of the same one keeps it), and an
  // answer that arrives after the visitor has moved on is dropped.
  const loadSeq = useRef(0);
  const shownFor = useRef(null);
  const loadSpot = (id) => {
    const seq = ++loadSeq.current;
    setLoading(true);
    setError(null);
    if (shownFor.current !== id) { setData(null); shownFor.current = null; }
    fetch(`/marine/conditions?spot=${encodeURIComponent(id)}`)
      .then((r) => { if (!r.ok) throw new Error(`Server returned ${r.status}`); return r.json(); })
      .then((d) => { if (seq !== loadSeq.current) return; shownFor.current = id; setData(d); setLoading(false); track("event", "spot_view", { spot: id, level: d?.recommendation?.level }); })
      .catch((e) => { if (seq !== loadSeq.current) return; setError(e.message); setLoading(false); });
  };
  // Ad-hoc point: build a page from lat/lon. A 422 means it isn't marine water.
  const loadPoint = (pt) => {
    const seq = ++loadSeq.current;
    shownFor.current = null;
    setLoading(true);
    setError(null);
    setData(null);
    const qs = new URLSearchParams({ lat: pt.lat, lon: pt.lon });
    if (pt.name) qs.set("name", pt.name);
    fetch(`/marine/conditions?${qs}`)
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (seq !== loadSeq.current) return null;
        if (r.status === 422) { setData({ notMarine: true, name: pt.name }); setLoading(false); return null; }
        if (!r.ok) throw new Error(d.error || `Server returned ${r.status}`);
        return d;
      })
      .then((d) => { if (!d) return; setData(d); setLoading(false); track("event", "preview_view", { level: d?.recommendation?.level }); })
      .catch((e) => { if (seq !== loadSeq.current) return; setError(e.message); setLoading(false); });
  };

  useEffect(() => {
    if (preview) { loadPoint(preview); return; }
    if (!landing) { loadSpot(active); localStorage.setItem("boating.spot", active); }
  }, [active, landing, preview]);
  // Per-view titles → share cards, tabs, and search results name the port.
  useEffect(() => {
    const name = preview ? (preview.name || data?.spot?.name) : (spots.find((s) => s.id === active) || {}).name;
    document.title = landing
      ? (region ? `${region.title} boating conditions · shouldiboat.com` : "shouldiboat.com · Live boating conditions")
      : (name ? `${name} boating conditions · shouldiboat.com` : "shouldiboat.com · Live boating conditions");
  }, [landing, active, spots, region, preview, data]);
  // Save spot/theme to the account (debounced) once the signed-in prefs are applied.
  useEffect(() => {
    if (!appliedRef.current || !authRef.current.user) return;
    const t = setTimeout(() => authRef.current.savePrefs({ spot: active, theme: choice }), 800);
    return () => clearTimeout(t);
  }, [active, choice]);

  // Publish an ad-hoc preview as a permanent /spot page, then open it.
  const buildThisPage = async () => {
    const s = data?.spot;
    if (!s?.adHoc || building) return;
    if (!auth.user) { // building requires an account
      setBuildErr("");
      track("event", "signup_gate_click", { spot: "preview", action: "register" });
      setGateAuth("register");
      return;
    }
    setBuilding(true); setBuildErr("");
    try {
      const r = await fetch("/api/build-page", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lat: s.lat, lon: s.lon, name: s.name }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.slug) throw new Error(d.error || "Couldn't build the page.");
      track("event", "page_built", { slug: d.slug });
      selectLocation(d.slug); // now a real /spot/<slug> page
    } catch (e) { setBuildErr(e.message); } finally { setBuilding(false); }
  };

  const spot = data?.spot;
  const rec = data?.recommendation;
  // Compact verdict bar: once the call card scrolls out of view, a thin bar
  // under the sticky header keeps the verdict and key numbers in sight.
  const callRef = useRef(null);
  const [callHidden, setCallHidden] = useState(false);
  useEffect(() => {
    const el = callRef.current;
    if (!el || typeof IntersectionObserver === "undefined") { setCallHidden(false); return; }
    const io = new IntersectionObserver(([e]) => setCallHidden(!e.isIntersecting && e.boundingClientRect.top < 0), { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, [data && data.spot && data.spot.id, !!rec]);
  const promoteNearby = !!rec && rec.level !== "GO" && !(spot && spot.adHoc && !spot.built);
  const wind = data?.wind || {};
  const wv = data?.waves || {};
  const buoy = data?.buoy;
  // Credit the buoy only when it actually supplied wind, gusts or waves; a station
  // that reported just temperatures leaves the verdict on the forecast.
  const buoyLive = !!buoy && (wind.source === "buoy" || wind.gustSrc === "buoy" || wv.source === "buoy");
  const wr = data?.windRead;
  const comfort = data ? comfortCheck(auth.user?.prefs, wind.speedKt, wv.ft) : null;
  // Clock for data ages: ticks each minute while a spot page is open, so the
  // freshness line and the stale notice keep counting in a tab left open.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!data || data.notMarine) return undefined;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(t);
  }, [data]);
  const fr = data && !data.notMarine && rec ? freshnessOf(data, now) : null;
  // Which wind figure the verdict rates on (lakes: the stronger of sustained
  // and gust), so the gust can be marked when it is the one that counts.
  const gustDrives = wind.gustKt != null && kt(wind.gustKt) > (kt(wind.speedKt) ?? -1);

  // Location options grouped by lake (scales to all five lakes).
  const liveById = summary && summary.length ? new Map(summary.map((s) => [s.id, s])) : null;
  // Distance reference: the launch on screen (landing: the remembered "near me" point, if any).
  const pickerFrom = landing
    ? (() => { try { const p = JSON.parse(localStorage.getItem("boating.nearpt") || "null"); return p && p.lat != null && p.lon != null ? p : null; } catch (e) { return null; } })()
    : (spot && spot.lat != null ? spot : null);
  const spotOptions = spots.length ? spots : (spot ? [{ ...spot, lake: "Lake Erie" }] : [{ id: active, name: "Loading…", lake: "Lake Erie" }]);
  const byLake = {};
  spotOptions.forEach((s) => { (byLake[s.lake || "Lake Erie"] ||= []).push(s); });
  // On the homepage the header picker is a generic "find a spot" affordance —
  // don't surface whatever port was last visited as if it's selected.
  // The launch's region for sponsor targeting; undefined until we know the
  // launch's water (spot list or conditions loaded) so the hero doesn't flash
  // a site-wide sponsor and then swap to the region's.
  const activeLake = (spot && spot.lake) || ((spots || []).find((s) => s.id === active) || {}).lake;
  const sponsorRegion = activeLake ? ((regionForLake(activeLake) || {}).slug || null) : undefined;
  const activeName = landing
    ? ""
    : preview
      ? (data?.spot?.name || preview.name || "Preview")
      : (spots.find((s) => s.id === active) || data?.spot || {}).name;

  // The page's one <h1>. It sits inside the verdict panel, so the question and
  // the answer read as one thing, and it's there before the data is.
  // With data on screen it names the launch the data is for, not the one just picked.
  const askName = (data && !data.notMarine && data.spot?.name) || activeName;
  const PageTitle = <h1 className="vp-q">Should I boat{askName && askName !== "Loading…" ? <> at <b>{askName}</b></> : ""} today?</h1>;

  return (
    <>
      <header className="appheader">
        <div className="appheader-inner">
          <a className="brand" href="/" aria-label="shouldiboat.com home" onClick={(e) => { e.preventDefault(); goLanding(); }}>
            <img className="logo" width="248" height="82" src={effective === "dark" ? "/boat-mark-white.png" : "/boat-mark.png"} alt="" />
            <span className="wordmark">Should I Boat</span>
          </a>
          <nav className="hdr-nav" aria-label="Site"><a href="/guides/">Guides</a></nav>
          <div className="controls">
            <LocationPicker byLake={byLake} active={active} activeName={activeName} onSelect={selectLocation}
              favorites={auth.user ? (auth.user.favorites || []) : []} onToggleFav={auth.user ? toggleFav : undefined} onBuild={goPreview}
              live={liveById} from={pickerFrom} />
            <ThemeToggle effective={effective} onToggle={() => setChoice(effective === "dark" ? "light" : "dark")} />
            <Account auth={auth} />
          </div>
        </div>
        {!landing && callHidden && rec && data && !data.notMarine && (
          <button className={`hdr-verdict ${recClass(rec)}`} onClick={() => window.scrollTo({ top: 0, behavior: scrollBehavior() })}
            aria-label={`${rec.noData ? "No data" : rec.level} at ${spot?.name || "this launch"}. Back to the top`}>
            <span className="hdr-verdict-badge"><VerdictMark level={rec.noData ? null : rec.level} label={recLabel(rec)} /></span>
            <span className="hdr-verdict-name">{spot?.name}</span>
            <span className="hdr-verdict-nums">
              {/* Same figures as the WIND tile: sustained, then gust when higher. */}
              {wind.speedKt != null ? `${kt(wind.speedKt)} kt${wind.dir ? ` ${wind.dir}` : ""}` : ""}
              {gustDrives ? `${wind.speedKt != null ? "," : ""} gusts ${kt(wind.gustKt)}` : ""}
              {wv.ft != null ? ` · ${fmtWaves(wv.ft, wv.periodSec)}` : ""}
            </span>
            <span className="hdr-verdict-up" aria-hidden="true">↑</span>
          </button>
        )}
      </header>

      {landing ? (
        <Landing adFree={adFree} showAds={showAds} onSelect={selectLocation} favorites={auth.user ? (auth.user.favorites || []) : []}
          onCookieSettings={() => chooseConsent(null)}
          signedIn={!!auth.user}
          region={region} onRegion={goRegion} onPreview={goPreview}
          metro={nearMetro} onCity={goCity} prefs={auth.user?.prefs}
          userEmail={auth.user ? auth.user.email : ""}
          nudge={auth.user ? <EmailNudge auth={auth} /> : null}
          onJoin={gated ? () => { track("event", "signup_gate_click", { spot: "landing", action: "register" }); setGateAuth("register"); } : null}
          onSignIn={gated ? () => { track("event", "signup_gate_click", { spot: "landing", action: "login" }); setGateAuth("login"); } : null} />
      ) : (
      <>
      {/* Sponsor takeover when sold; otherwise nothing sits above the verdict. */}
      <Takeover adFree={adFree} callShown={!!data} spot={spot && spot.adHoc && !spot.built ? null : active} region={sponsorRegion} />

      <main className="app">
        {auth.user && <EmailNudge auth={auth} />}
        {/* One live region that stays mounted from loading to loaded, so a screen
            reader hears the call when the launch changes. */}
        <div className="sr-only" role="status" aria-atomic="true">
          {data && !data.notMarine ? `Verdict for ${spot.name}: ${recLabel(rec)}. ${rec.summary || ""}` : loading ? "Checking the latest wind, waves and warnings" : ""}
        </div>
        {!data && (loading || error) && (
          <section className="vp loading-vp" aria-busy={loading || undefined}>
            <div className="vp-main"><div className="vp-head">{PageTitle}</div><p className="vp-sum">{loading ? "Checking the latest wind, waves and warnings…" : "No call right now. Check the NWS marine forecast before you go."}</p></div>
          </section>
        )}
        {error && <div className="err" role="alert">Couldn't load conditions: {error}. <button onClick={() => (preview ? loadPoint(preview) : loadSpot(active))}>Retry</button></div>}

        {data?.notMarine && (
          <section className="notmarine">
            <h2>Not boatable water</h2>
            <p>NOAA doesn't issue a marine forecast for {data.name ? <b>{data.name}</b> : "that spot"} — it doesn't sit on a lake, bay, sound, or coast we can forecast. Try a launch on open water.</p>
            <button className="cbtn" onClick={goLanding}>← Back to all locations</button>
          </section>
        )}

        {spot?.adHoc && !spot.built && !data?.notMarine && (
          <div className="preview-banner">
            <div>
              <b>Preview</b> · live conditions for {spot.name}{spot.zoneName ? ` (${spot.zoneName})` : ""}. This page isn't saved yet.
              {buildErr && <div className="modal-err" style={{ marginTop: 6 }}>{buildErr}</div>}
            </div>
            <button className="cbtn" onClick={buildThisPage} disabled={building}>{building ? "Building…" : auth.user ? "Build this page" : "Sign in to build this page"}</button>
          </div>
        )}

        {data && !data.notMarine && (
          <>
            {/* ── The call: one solid signal panel, instruments attached ── */}
            <section className={`vp ${recClass(rec)}`} ref={callRef}>
              <div className="vp-main">
                <div className="vp-head">
                  {PageTitle}
                  <div className="vp-tools">
                    {auth.user && !(spot.adHoc && !spot.built) && (
                      <button
                        className={`favstar ${(auth.user.favorites || []).includes(active) ? "on" : ""}`}
                        aria-label={(auth.user.favorites || []).includes(active) ? "Remove from my ports" : "Add to my ports"}
                        title={(auth.user.favorites || []).includes(active) ? "Remove from my ports" : "Add to my ports: front and center on the homepage + morning email"}
                        onClick={() => toggleFav(active)}><IconStar filled={(auth.user.favorites || []).includes(active)} /></button>
                    )}
                    <ShareButton spot={spot} rec={rec} wind={wind} wv={wv} />
                  </div>
                </div>
                <div>
                  <h2 className="vp-word"><span className="sr-only">Verdict for {spot.name}: </span><VerdictMark level={rec.noData ? null : rec.level} label={recLabel(rec)} /></h2>
                </div>
                <p className="vp-sum">{rec.summary}</p>
                {fr && <StaleNotice fr={fr} onRefresh={() => (preview ? loadPoint(preview) : loadSpot(active))} />}
                <div className="vp-when">
                  <OutlookPill outlook={data.outlook} level={rec?.level} />
                  <SunTimes sun={data.sun} />
                </div>
                {fr && <FreshLine data={data} rec={rec} fr={fr} now={now} />}
              </div>
              <div className="vp-read">
                <div className="vr">
                  <div className="vr-k">Wind <span>sustained</span></div>
                  <div className="vr-v">{fmt(kt(wind.speedKt), "")}<small>kt</small></div>
                  {/* Labelled so this, the header strip and the reasons read as one
                      story: sustained here, the gust (which the verdict rates on when
                      higher) next to it, and where/when the number came from. */}
                  <div className="vr-s">
                    {[wind.dir,
                      wind.gustKt != null ? `gusts ${kt(wind.gustKt)}${wind.gustSrc === "forecast" && wind.source !== "forecast" ? " (forecast)" : ""}` : null,
                      fr ? windBasisText(wind, fr) : wind.source].filter(Boolean).join(" · ") || "No reading"}
                    <Trend t={trendOf(data.hourly?.[0]?.windKt, data.hourly?.[3]?.windKt)} />
                  </div>
                </div>
                <div className="vr">
                  <div className="vr-k">Waves</div>
                  <div className="vr-v">{fmt(wv.ft, "")}<small>ft</small></div>
                  <div className="vr-s">
                    {(() => {
                      const sec = wv.periodSec ?? data.hourly?.[0]?.periodSec ?? null;
                      const feel = waveFeel(wv.ft, sec, data.facts && data.facts.water);
                      return (
                        <>
                          {sec ? `${sec}s between waves` : (wv.source || "No reading")}
                          {feel && <> · {feel.word}</>}
                        </>
                      );
                    })()}
                    <Trend t={trendOf(data.hourly?.[0]?.waveFt, data.hourly?.[3]?.waveFt)} />
                  </div>
                </div>
                <div className="vr">
                  <div className="vr-k">Water</div>
                  <div className="vr-v">{fmt(data.temps?.waterF, "")}<small>°F</small></div>
                  <div className="vr-s">{data.temps?.waterSource || "No reading"}</div>
                </div>
                <div className="vr">
                  <div className="vr-k">Air</div>
                  <div className="vr-v">{fmt(data.temps?.airF, "")}<small>°F</small></div>
                  <div className="vr-s">{data.temps?.airSource || "No reading"}</div>
                </div>
              </div>
            </section>

            {(data.alerts || []).map((a, i) => (
              <div className="alert" key={i}>
                <div className="ev"><IconAlert /> {a.event || "Marine alert"}</div>
                <div className="hl">{a.headline || ""}</div>
              </div>
            ))}

            <section className={`why ${recClass(rec)}`}>
              <div>
                <h2>Why this call</h2>
                <ul className="reasons">{rec.reasons.map((x, i) => <li key={i}>{x}</li>)}</ul>
                {comfort && (
                  <div className={`comfort ${comfort.state}`}>
                    <b>Your comfort ({comfort.limits}):</b>{" "}
                    {comfort.state === "within" ? "today's conditions are within your limits." : comfort.state === "unknown" ? `can't check, no ${comfort.missing.join(" or ")} reading right now.` : `above your limit: ${comfort.over.join("; ")}.`}
                  </div>
                )}
              </div>
              <div className="why-side">
                <p className="call-disclaimer">An automated summary of NOAA data, not a guarantee of safety. Check the latest NWS marine forecast and warnings; the decision to go is yours.</p>
                <p className="learn-line">
                  New to the numbers? <a href="/guides/reading-a-marine-forecast" target="_blank" rel="noopener">How to read a marine forecast</a> or{" "}
                  <a href="/guides/go-caution-nogo-explained" target="_blank" rel="noopener">what GO / CAUTION / NO-GO means</a>.
                </p>
                <WrongCallLink spot={spot} rec={rec} wind={wind} wv={wv} updatedAt={data.updatedAt} />
              </div>
            </section>

            {/* Not a GO day: the most useful next step is a calmer launch, so it
                sits right under the call + numbers (on GO it stays further down). */}
            {promoteNearby && (
              <NearbyPorts lake={spot.lake || "Lake Erie"} current={active} from={spot} onSelect={selectLocation} sum={summary} level={rec.noData ? null : rec.level} promoted />
            )}

            {/* Top ad — under the public verdict + conditions, so every visitor
                to a /spot page (incl. signed-out SEO traffic) sees one. */}
            {showAds && <AdSlot name="detailTop" />}
            {auth.user && !adFree && <p className="pro-line"><a href="/account#pro">Go Pro: no Google ads, plus GO alerts →</a></p>}

            {/* ── Full toolkit — free for everyone. A free account only adds
                   saved ports + alert emails, nudged softly below, not walled. ── */}
            {!authPending && (
              <>
                {/* ── When do I go? — one-look answer ── */}
                <GlanceBand hours={data.hourly} />

                {gated && (
                  <SignupNudge spotName={spot.name} onSignup={() => setGateAuth("register")} onSignin={() => setGateAuth("login")} />
                )}

                {wr && (
                  <section className={`card wr-${wr.tone} windread`}>
                    <div className="card-head"><h2>Wind read</h2><span className="wr-dir">out of the {wr.dir}</span></div>
                    <div className="advice">{wr.advice}</div>
                  </section>
                )}

                {/* ── Timeline ── */}
                <HourStrip hours={data.hourly} headInBy={data.outlook?.headInBy} />

                {/* ── Week ahead / weekend planning ── */}
                <WeekStrip week={data.week} marineForecast={data.marineForecast} />

                {/* ── Cams, then the (tap-to-load) map ── */}
                <div className="dash2 camsmap">
                  <Cams lat={spot.lat} lon={spot.lon} spotName={spot.name} lake={spot.lake} />
                  <MapCard spot={spot} />
                </div>

                {/* ── Same-lake pivot (promoted under the verdict when not GO) ── */}
                {!promoteNearby && <NearbyPorts lake={spot.lake || "Lake Erie"} current={active} from={spot} onSelect={selectLocation} sum={summary} level={rec.noData ? null : rec.level} />}

                <LaunchNotes spot={spot} facts={data.facts} photo={spot.adHoc && !spot.built ? null : <SpotPhoto spot={active} region={sponsorRegion} name={spot.name} />} />

                {/* ── Details ── */}
                <div className="dash2">
                  {(data.pointForecast || []).length > 0 && (
                    <section className="card">
                      <h2>Local weather · {spot.name}</h2>
                      {data.pointForecast.map((p, i) => (
                        <div className="wxrow" key={i}>
                          <div className="wxicon"><WxIcon short={p.shortForecast} /></div>
                          <div className="wxmid">
                            <div className="wxname">{p.name}</div>
                            <div className="wxshort">{p.shortForecast}</div>
                            <div className="wxmeta">Wind {p.wind || "—"}{p.precipPct ? ` · ${p.precipPct}% rain` : ""}</div>
                          </div>
                          <div className="wxtemp">{fmt(p.tempF, "°")}</div>
                        </div>
                      ))}
                    </section>
                  )}
                  <MarineForecast periods={data.marineForecast} zone={spot.zone} />
                </div>

                {data.noaaReport?.text && (
                  <details className="card">
                    <summary><IconDoc /> Full NWS nearshore report (NSH · {data.noaaReport.office})</summary>
                    <RawNSH text={data.noaaReport.text} />
                  </details>
                )}
              </>
            )}

            {/* GearBlock folds itself on NO-GO (safety-prep items only, collapsed). */}
            <GearBlock waterTempF={data.temps?.waterF ?? null} airTempF={data.temps?.airF ?? null} windKt={wind ? wind.speedKt : null} level={rec ? rec.level : null} />
            {showAds && <AdSlot name="detailMid" />}

            <footer className="meta">
              <p className="meta-disclaimer">shouldiboat.com is a planning aid, not an official forecast or a navigation tool. Conditions can change quickly and local conditions can differ from the data. GO / CAUTION / NO-GO is an automated summary, not a guarantee of safety. You are responsible for the decision to boat. Check the latest NWS marine forecast and warnings before you launch.</p>
              Source: {buoyLive ? `Buoy ${buoy.station} · ${buoy.ageMinutes != null ? `${buoy.ageMinutes} min ago` : "latest"}` : "forecast only"}
              {" · NWS & NDBC (NOAA), Windy. Updated "}{new Date(data.updatedAt).toLocaleTimeString()}
              <span className="buildtag" title="Deployed version">{typeof __BUILD__ !== "undefined" ? ` · v ${__BUILD__}` : ""}</span>
              <button onClick={() => (preview ? loadPoint(preview) : loadSpot(active))}><IconRefresh /> Refresh</button>
              <div className="footlinks">
                <a href="/guides/" target="_blank" rel="noopener">Guides</a>
                <a href="/about" target="_blank" rel="noopener">About</a>
                <a href={`mailto:${FEEDBACK_EMAIL}?subject=${encodeURIComponent("shouldiboat.com feedback")}`}>Feedback</a>
                <a href="/advertise" target="_blank" rel="noopener">Advertise</a>
                <a href="/legal#terms" target="_blank" rel="noopener">Terms</a>
                <a href="/legal#privacy" target="_blank" rel="noopener">Privacy</a>
                <button className="linklike" onClick={() => chooseConsent(null)}>Cookie settings</button>
              </div>
            </footer>
          </>
        )}
      </main>
      </>
      )}
      <ConsentBanner consent={consent} onChoose={chooseConsent} />
      <StickyFooterAd enabled={showAds} />
      {resetToken && <AuthModal auth={auth} initialMode="reset" resetToken={resetToken} onClose={() => setResetToken("")} />}
      {!resetToken && verifyToken && <AuthModal auth={auth} initialMode="verify" verifyToken={verifyToken} onClose={() => setVerifyToken("")} />}
      {!resetToken && !verifyToken && gateAuth && <AuthModal auth={auth} initialMode={gateAuth} spotId={!landing ? active : ""} onClose={() => setGateAuth(null)} />}
      {proPrompt && auth.user && <UpgradeModal auth={auth} reason={proPrompt} onClose={() => setProPrompt(null)} />}
    </>
  );
}
