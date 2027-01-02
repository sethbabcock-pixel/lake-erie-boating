import React, { useEffect, useState, useRef } from "react";
import Takeover from "./Takeover.jsx";
import RegionMaps from "./RegionMaps.jsx";
import LaunchMap from "./LaunchMap.jsx";
import { IconStar, IconPin, IconWave, IconCheck, IconAlert } from "./icons.jsx";
import VerdictMark from "./VerdictMark.jsx";
import { scrollBehavior } from "./motion.js";
import { fmtWaves } from "./units.js";
import { AdSlot } from "./monetize.jsx";
import { watchSummary } from "./summary.js";
import { checkComfort } from "./comfort.js";
import { REGION_INTROS } from "./region-intros.js";
import { LAKE_ORDER, NEAR_METROS, seasonalRegions, seasonalLakeOrder, regionBySlug, regionGuides } from "./regions.js";

const vclass = (v) => (v === "NO-GO" ? "nogo" : v === "CAUTION" ? "caution" : v === "GO" ? "go" : "unknown");

// Great-circle miles between two {lat, lon} points (nearest-launch ranking).
const haversineMi = (a, b) => {
  const R = 3958.8, toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat), dLon = toRad(b.lon - a.lon);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
};
const COVERAGE_MI = 90;  // beyond this we treat the area as "not covered yet"
// City pages reach further: people in Columbus or Pittsburgh do drive ~2 hours
// to Lake Erie, and the card's drive time keeps it honest.
const METRO_MI = 160;
const NEAR_SHOW = 5;     // how many ranked launches to surface

// Straight-line miles undersell a drive: roads wander (~1.2x). The first ~20
// road miles are town driving (~42 mph), the rest highway (~62 mph), so a
// 105-mile Columbus → Sandusky run reads ~2 hr 15, not ~3 hr. Deliberately
// fuzzy — this sets expectations ("~40 min"), it doesn't route.
const driveMin = (mi) => {
  const road = mi * 1.2;
  const town = Math.min(road, 20);
  return Math.max(5, Math.round((town / 42 + (road - town) / 62) * 60));
};
const fmtDrive = (mi) => {
  const m = driveMin(mi);
  if (m < 60) return `~${Math.round(m / 5) * 5} min`;
  const h = Math.floor(m / 60), r = Math.round((m % 60) / 15) * 15;
  return r === 60 ? `~${h + 1} hr` : r ? `~${h} hr ${r} min` : `~${h} hr`;
};
const fmtDist = (mi) => `${Math.round(mi)} mi · ${fmtDrive(mi)} drive`;

// Rank covered launches from a point, nearest first (used by the search panel,
// the "best bets near you" section, and the /near/<metro> pages).
const rankSpots = (summary, pt, limit = NEAR_SHOW, radius = COVERAGE_MI) =>
  (summary || [])
    .filter((s) => s.lat != null && s.lon != null)
    .map((s) => ({ s, mi: haversineMi(pt, s) }))
    .sort((a, b) => a.mi - b.mi)
    .filter((r) => r.mi <= radius)
    .slice(0, limit);

// GO first, then CAUTION, then NO-GO, then unknown — for "best bets".
const LEVEL_RANK = { GO: 0, CAUTION: 1, "NO-GO": 2 };
const byVerdictThenDistance = (a, b) =>
  (LEVEL_RANK[a.s.level] ?? 3) - (LEVEL_RANK[b.s.level] ?? 3) || a.mi - b.mi;

// Counts are out of every launch, and always own up to the ones with no call.
const noCall = (n) => (n ? `, ${n} ${n === 1 ? "has" : "have"} no current call` : "");

// Compare a spot's live numbers against a signed-in boater's comfort limits.
const comfortFlag = (prefs, s) => {
  const c = checkComfort(prefs, s.windKt, s.waveFt);
  if (!c) return null;
  if (c.state === "unknown") return { state: "unknown", text: `Can't check your limits: no ${c.missing.join(" or ")} reading` };
  return c.state === "over" ? { state: "over", text: `Over your ${c.over.join(" & ")} limit` } : { state: "ok", text: "Within your limits" };
};

// The boater's "home" port: first starred port, else the last spot they opened.
const homeIdFor = (favorites) => (favorites || [])[0] || (() => { try { return localStorage.getItem("boating.spot"); } catch (e) { return null; } })();

function StatusChip({ level }) {
  return <span className={`loc-status ${level ? vclass(level) : "unknown"}`}><VerdictMark level={level} /></span>;
}

function LocCard({ s, onSelect }) {
  return (
    <button className="loc-card" onClick={() => onSelect(s.id)}>
      <div className="loc-card-top">
        <StatusChip level={s.level} />
        <span className="loc-name">{s.name}</span>
      </div>
      <div className="loc-card-meta">
        {s.windKt != null ? <>{s.windKt} kt{s.dir ? ` ${s.dir}` : ""}</> : "—"} · {fmtWaves(s.waveFt, s.periodSec)}
      </div>
    </button>
  );
}

// One search to rule the homepage: type-ahead over covered spots, "use my
// location" to rank the nearest launches, and — when nothing's covered — build
// a live NOAA page for that exact place (routing through the account gate).
// Absorbs what used to be a second "find or build" card lower on the page.
function SplashSearch({ summary, favorites, onSelect, onPreview, onRequest, onLocate, refPt }) {
  const [q, setQ] = useState("");
  const [focused, setFocused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [found, setNear] = useState(null); // { label, pt, list:[{s,mi}], covered, nearest } from geolocation
  // Results keep their order but always show the current call, never the one from
  // when the search ran.
  const fresh = (r) => r && { ...r, s: (summary || []).find((x) => x.id === r.s.id) || { ...r.s, level: null, windKt: null, waveFt: null } };
  const near = found && { ...found, list: found.list.map(fresh), nearest: fresh(found.nearest) };
  const ref = useRef(null);
  const ql = q.trim().toLowerCase();
  const loaded = summary != null;
  const withCoords = (summary || []).filter((s) => s.lat != null && s.lon != null);
  const matches = ql
    ? (summary || []).filter((s) => s.name.toLowerCase().includes(ql) || (s.lake || "").toLowerCase().includes(ql)).slice(0, 6)
    : [];
  const favCards = (favorites || []).map((id) => (summary || []).find((x) => x.id === id)).filter(Boolean).slice(0, 4);
  const canBuild = ql.length >= 2;
  // Returning visitor: their home port (first star) or the last spot they
  // opened, with its live verdict, one tap from the fold.
  const homeId = homeIdFor(favorites);
  const home = homeId ? (summary || []).find((s) => s.id === homeId) : null;

  useEffect(() => {
    if (!focused) return;
    const onDoc = (e) => { if (ref.current && !ref.current.contains(e.target)) setFocused(false); };
    const onKey = (e) => { if (e.key === "Escape") setFocused(false); };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDoc); document.removeEventListener("keydown", onKey); };
  }, [focused]);
  // Typing again clears a stale "use my location" result set.
  useEffect(() => { if (ql) setNear(null); }, [ql]);

  const rankFrom = (lat, lon, label) => {
    const pt = { lat, lon };
    const ranked = withCoords.map((s) => ({ s, mi: haversineMi(pt, s) })).sort((a, b) => a.mi - b.mi);
    const list = ranked.filter((r) => r.mi <= COVERAGE_MI).slice(0, NEAR_SHOW);
    setErr("");
    setNear({ label, pt, list, covered: list.length > 0, nearest: ranked[0] || null });
    // Remember where the boater is so the homepage can lead with it next time.
    if (onLocate) onLocate({ lat, lon, label });
  };
  const useMyLocation = () => {
    setNear(null); setFocused(true);
    if (!navigator.geolocation) { setErr("Your browser can't share location. Type a place or ZIP instead."); return; }
    setBusy(true); setErr("");
    navigator.geolocation.getCurrentPosition(
      (pos) => { setBusy(false); rankFrom(pos.coords.latitude, pos.coords.longitude, "your location"); },
      (e) => { setBusy(false); setErr(e.code === 1 ? "Location permission denied. Type a place or ZIP instead." : "Couldn't get your location. Type a place or ZIP."); },
      { timeout: 8000, maximumAge: 300000 },
    );
  };
  // Geocode a typed place / ZIP, then rank the nearest covered launches by
  // distance — the "radius" search. Most people search where they *live*
  // (inland), so the useful answer is "here are the closest launches", not
  // "that spot isn't on the water". Build-a-page stays available underneath.
  const geocodeSearch = async (term) => {
    if (term.length < 2) return;
    setBusy(true); setErr(""); setNear(null);
    try {
      const param = /^\d{5}$/.test(term) ? `zip=${term}` : `q=${encodeURIComponent(term)}`;
      const r = await fetch(`/api/geocode?${param}`);
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Couldn't find that place.");
      rankFrom(d.lat, d.lon, d.place || term);
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  // Build straight from coordinates we already have (geolocation / geocoded pt) —
  // no need to round-trip the geocoder again.
  const buildPoint = () => onPreview && near?.pt && onPreview({ ...near.pt, name: near.label === "your location" ? "" : near.label });
  const submit = (e) => {
    e.preventDefault();
    // Enter: jump to an exact-ish covered match if we have one, else run the
    // radius search on whatever was typed (town or ZIP).
    if (matches.length) { onSelect(matches[0].id); return; }
    if (canBuild) geocodeSearch(q.trim());
  };
  // A complete 5-digit ZIP rarely matches a spot name, so people expect it to
  // "just work" — auto-run the radius search (debounced) the moment it's whole.
  useEffect(() => {
    if (!/^\d{5}$/.test(ql)) return;
    const t = setTimeout(() => geocodeSearch(ql), 450);
    return () => clearTimeout(t);
  }, [ql]);
  const openPanel = focused && loaded;
  const label = near ? (near.label === "your location" ? "you" : near.label) : "";

  return (
    <div className="splash-pick" ref={ref}>
      <form className="splash-bar" onSubmit={submit} role="search">
        <input className="splash-search" value={q} onFocus={() => setFocused(true)}
          onChange={(e) => setQ(e.target.value)} aria-label="Search a lake, town, marina, or ZIP"
          placeholder="Search a lake, town, marina, or ZIP…" />
        <button className="splash-go" type="submit" disabled={busy}>{busy ? "…" : "Search"}</button>
      </form>
      <div className="splash-quick">
        <button type="button" className="splash-near" onClick={useMyLocation} disabled={busy}><IconPin /> Near me</button>
        <a className="splash-near" href="#all-locations">Browse all launches</a>
        {home && (
          <button type="button" className="splash-home" onClick={() => onSelect(home.id)} title={`Open ${home.name}`}>
            <StatusChip level={home.level} />
            <span className="splash-home-name">{home.name}</span>
            <span className="splash-home-nums">{[home.windKt != null ? `${home.windKt} kt` : null, home.waveFt != null ? fmtWaves(home.waveFt) : null].filter(Boolean).join(" · ")}</span>
            <span aria-hidden="true">→</span>
          </button>
        )}
      </div>

      {openPanel && (
        <div className="splash-panel">
          {near ? (
            // "Use my location" / geocoded result set: nearest covered launches,
            // plus the option to build a page for that exact point.
            near.covered ? (
              <>
                <div className="splash-phead">Closest covered launches to {label}</div>
                {near.list.map(({ s, mi }) => (
                  <button key={s.id} className="splash-opt" onClick={() => onSelect(s.id)}>
                    <span className="splash-opt-main">{s.name} <em className="splash-mi">{fmtDist(mi)}</em></span>
                    <StatusChip level={s.level} />
                  </button>
                ))}
                {onPreview && (
                  <button className="splash-opt splash-build" onClick={buildPoint}>
                    <IconWave /> Or build a live page for this exact spot →
                  </button>
                )}
              </>
            ) : (
              <>
                <div className="splash-note">No covered launch within {COVERAGE_MI} miles of {label}.</div>
                {near.nearest && (
                  <button className="splash-opt" onClick={() => onSelect(near.nearest.s.id)}>
                    <span className="splash-opt-main">{near.nearest.s.name} <em className="splash-mi">{fmtDist(near.nearest.mi)} — nearest we cover</em></span>
                    <StatusChip level={near.nearest.s.level} />
                  </button>
                )}
                {onPreview && (
                  <button className="splash-opt splash-build" onClick={buildPoint}>
                    <IconWave /> Or build a live page for {label} straight from NOAA →
                  </button>
                )}
              </>
            )
          ) : ql ? (
            <>
              {matches.map((s) => (
                <button key={s.id} className="splash-opt" onClick={() => onSelect(s.id)}>
                  <span className="splash-opt-main">{s.name} <em className="splash-lake">{s.lake}{refPt && s.lat != null ? ` · ${Math.round(haversineMi(refPt, s))} mi` : ""}</em></span>
                  <StatusChip level={s.level} />
                </button>
              ))}
              {canBuild && (
                <button className="splash-opt splash-build" onClick={() => geocodeSearch(q.trim())} disabled={busy}>
                  {busy ? "Searching…" : <><IconPin /> Find the closest launches to “{q.trim()}” →</>}
                </button>
              )}
              {matches.length === 0 && !busy && (
                <div className="splash-note">
                  No spot named “{q.trim()}” yet — search it and we'll rank the nearest launches by distance.
                </div>
              )}
            </>
          ) : (
            <>
              <button className="splash-opt splash-loc" onClick={useMyLocation} disabled={busy}><IconPin /> Use my location</button>
              {favCards.length > 0 ? (
                <>
                  <div className="splash-phead"><IconStar filled /> Your ports</div>
                  {favCards.map((s) => (
                    <button key={s.id} className="splash-opt" onClick={() => onSelect(s.id)}>
                      <span className="splash-opt-main">{s.name} <em className="splash-lake">{s.lake}</em></span>
                      <StatusChip level={s.level} />
                    </button>
                  ))}
                </>
              ) : (
                <div className="splash-note">Try “Erie”, “Sandusky”, “Chesapeake Bay”, or a 5-digit ZIP. Anywhere on the water, we can build a live NOAA page.</div>
              )}
            </>
          )}

          {err && <div className="splash-err">{err}</div>}
          {onRequest && (
            <button className="splash-req" onClick={() => onRequest(near && near.label !== "your location" ? near.label : (ql ? q.trim() : ""))}>
              Don't see your water? Request a location →
            </button>
          )}
        </div>
      )}

    </div>
  );
}

// Deep link (?lake=erie or ?lake=Lake%20Erie): which region to open + scroll to.
function lakeParam() {
  try {
    const v = (new URLSearchParams(window.location.search).get("lake") || "").trim().toLowerCase();
    if (!v) return null;
    return LAKE_ORDER.find((l) => l.toLowerCase() === v || l.toLowerCase().replace(/^lake\s+/, "") === v) || null;
  } catch (e) { return null; }
}

// Crawlable chips linking to each region page. Real <a href="/slug"> so search
// engines follow them, with an onClick for in-app navigation (no reload).
function RegionNav({ region, onRegion }) {
  return (
    <nav className="region-nav" aria-label="Regions">
      <a href="/" className={`region-chip ${!region ? "on" : ""}`}
        onClick={(e) => { if (onRegion) { e.preventDefault(); onRegion(null); } }}>All waters</a>
      {seasonalRegions().map((r) => (
        <a key={r.slug} href={`/${r.slug}`} className={`region-chip ${region?.slug === r.slug ? "on" : ""}`}
          onClick={(e) => { if (onRegion) { e.preventDefault(); onRegion(r.slug); } }}>{r.title}</a>
      ))}
    </nav>
  );
}

// Editorial intro for a region page — the local knowledge behind the verdicts.
// Sits after the live directory and before any ad slot.
function RegionIntro({ region }) {
  const intro = REGION_INTROS[region.slug];
  if (!intro) return null;
  return (
    <section className="region-intro" aria-labelledby="region-intro-h">
      <h2 id="region-intro-h" className="directory-title">{intro.heading}</h2>
      {intro.paragraphs.map((t, i) => <p key={i}>{t}</p>)}
    </section>
  );
}

function RegionDirectory({ summary, q, onSelect, deepLake, region, onRegion }) {
  const ql = q.trim().toLowerCase();
  const inRegion = (lake) => !region || (region.lakes || []).includes(lake || "Lake Erie");
  const byLake = {};
  (summary || []).forEach((s) => {
    if (!inRegion(s.lake)) return;
    if (ql && !s.name.toLowerCase().includes(ql) && !(s.lake || "").toLowerCase().includes(ql)) return;
    (byLake[s.lake || "Lake Erie"] ||= []).push(s);
  });
  const lakes = Object.keys(byLake).sort((a, b) => {
    const order = seasonalLakeOrder();
    const ia = order.indexOf(a), ib = order.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });
  // Deep-linked lake: scroll its section into view once conditions render.
  useEffect(() => {
    if (!deepLake || summary == null) return;
    const el = document.getElementById(`lake-${deepLake.toLowerCase().replace(/\s+/g, "-")}`);
    if (el) setTimeout(() => el.scrollIntoView({ behavior: scrollBehavior(), block: "start" }), 150);
  }, [deepLake, summary == null]);
  const tally = (list) => {
    const c = { GO: 0, CAUTION: 0, "NO-GO": 0 };
    list.forEach((s) => { if (s.level) c[s.level] = (c[s.level] || 0) + 1; });
    return c;
  };
  return (
    <section className="directory" id="all-locations">
      <RegionNav region={region} onRegion={onRegion} />
      <h2 className="directory-title">{region ? region.title : "All locations"}</h2>
      {region && <p className="directory-blurb">{region.blurb}</p>}
      {region && (
        <p className="directory-blurb">
          Read before you go:{" "}
          {regionGuides(region).map((g, i) => <span key={g.href}>{i ? " · " : ""}<a href={g.href}>{g.text}</a></span>)}
        </p>
      )}
      {summary == null && (
        // Reserve the directory's height with skeleton cards so the footer
        // doesn't jump when live conditions load (kills the homepage CLS).
        <div className="region-skeletons region-list" aria-hidden="true">
          {["Erie", "Ontario", "Huron", "Michigan", "Superior", "Chesapeake"].map((k) => <div className="region region-skel" key={k} />)}
        </div>
      )}
      {summary != null && lakes.length === 0 && <p className="acct-note">{ql ? <>No spots match “{q}”.</> : "No spots here yet."}</p>}
      <div className="region-list">
      {lakes.map((lake) => {
        const list = byLake[lake];
        const c = tally(list);
        return (
          <details className="region" key={lake} id={`lake-${lake.toLowerCase().replace(/\s+/g, "-")}`}
            open={deepLake ? lake === deepLake : (!!ql || !!region)}>
            <summary className="region-head">
              <span className="region-title">
                <span className="region-name">{lake}</span>
                <span className="region-sub">{list.length} port{list.length === 1 ? "" : "s"}</span>
              </span>
              <span className="region-side">
                <span className="region-tally">
                  {c.GO ? <em className="go">{c.GO} GO</em> : null}
                  {c.CAUTION ? <em className="caution">{c.CAUTION} caution</em> : null}
                  {c["NO-GO"] ? <em className="nogo">{c["NO-GO"]} no-go</em> : null}
                </span>
                {(c.GO + c.CAUTION + c["NO-GO"]) > 0 && (
                  <span className="region-bar" aria-hidden="true">
                    {c.GO ? <i className="go" style={{ flexGrow: c.GO }} /> : null}
                    {c.CAUTION ? <i className="caution" style={{ flexGrow: c.CAUTION }} /> : null}
                    {c["NO-GO"] ? <i className="nogo" style={{ flexGrow: c["NO-GO"] }} /> : null}
                  </span>
                )}
              </span>
            </summary>
            <div className="loc-grid">
              {list.map((s) => <LocCard key={s.id} s={s} onSelect={onSelect} />)}
            </div>
          </details>
        );
      })}
      </div>
    </section>
  );
}

// Request a water body we don't cover yet. Doubles as our expansion demand
// signal, and collects the one thing we can't automate: the local webcam URL.
// openToken bumps to force-open + prefill from the "near me" no-coverage funnel.
function RequestLocation({ userEmail, openToken, prefill }) {
  const [open, setOpen] = useState(false);
  const [location, setLocation] = useState("");
  const [email, setEmail] = useState(userEmail || "");
  const [webcam, setWebcam] = useState("");
  const [note, setNote] = useState("");
  const [state, setState] = useState("idle"); // idle | sending | done
  const [err, setErr] = useState("");
  useEffect(() => { if (openToken) { setOpen(true); if (prefill) setLocation(prefill); } }, [openToken]);
  useEffect(() => { if (userEmail && !email) setEmail(userEmail); }, [userEmail]);
  const submit = async (e) => {
    e.preventDefault();
    if (location.trim().length < 2) { setErr("Please enter a location."); return; }
    setState("sending"); setErr("");
    try {
      const r = await fetch("/api/request-location", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ location, email, webcam, note }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "Something went wrong. Try again.");
      setState("done");
    } catch (e2) { setState("idle"); setErr(e2.message); }
  };
  // Collapsed by default: a one-line invitation, not a second feature card —
  // the finder above is the primary path and its no-coverage flow force-opens
  // this form via openToken.
  if (state !== "done" && !open) {
    return (
      <section className="reqloc reqloc-slim" id="request-location">
        <p className="reqloc-line">Don't see your water? <button className="linklike" onClick={() => setOpen(true)}>Request a location →</button></p>
      </section>
    );
  }
  return (
    <section className="reqloc" id="request-location">
      {state === "done" ? (
        <div className="reqloc-done"><b>Request received.</b> Thanks. We log every request and use them to decide where to add water, and cameras, next.</div>
      ) : (
        <>
          <div className="reqloc-head">
            <div>
              <h2 className="directory-title" style={{ marginBottom: 4 }}>Don't see your water?</h2>
              <p className="directory-blurb" style={{ margin: 0 }}>Tell us where you boat. Requests drive where we expand next, and if you know the local harbor webcam, that's the piece we can't automate.</p>
            </div>
          </div>
          {open && (
            <form className="reqloc-form" onSubmit={submit}>
              <label className="acct-field"><span>Location <em className="req-star">*</em></span>
                <input className="field" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="City, lake, bay, or river (e.g. Middle River, MD)" maxLength={120} required /></label>
              <label className="acct-field"><span>Your email <span className="opt">(optional, so we can tell you when it's live)</span></span>
                <input className="field" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" maxLength={254} /></label>
              <label className="acct-field"><span>Local webcam URL <span className="opt">(optional)</span></span>
                <input className="field" value={webcam} onChange={(e) => setWebcam(e.target.value)} placeholder="Link to a public harbor or marina cam" maxLength={300} /></label>
              <label className="acct-field"><span>Anything else <span className="opt">(optional)</span></span>
                <textarea className="field" value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={500} placeholder="Launch ramp, nearest buoy, whatever helps" /></label>
              {err && <div className="modal-err" role="alert">{err}</div>}
              <div className="reqloc-actions">
                <button className="cbtn" type="submit" disabled={state === "sending"}>{state === "sending" ? "Sending…" : "Send request"}</button>
              </div>
            </form>
          )}
        </>
      )}
    </section>
  );
}

// Signed-in boaters with starred ports get their shoreline first, side-by-side.
function MyPorts({ summary, favorites, onSelect }) {
  const mine = (favorites || []).map((id) => (summary || []).find((s) => s.id === id)).filter(Boolean);
  if (!mine.length) return null;
  return (
    <section className="directory myports">
      <h2 className="directory-title"><IconStar filled /> My ports</h2>
      <div className="loc-grid">
        {mine.map((s) => <LocCard key={s.id} s={s} onSelect={onSelect} />)}
      </div>
    </section>
  );
}

// A launch card with distance + drive time, and (signed in) a comfort flag.
function NearCard({ s, mi, prefs, onSelect }) {
  const fit = comfortFlag(prefs, s);
  const flag = s.level || fit?.state === "over" ? fit : null; // no "within your limits" on a withheld call
  return (
    <button className="loc-card" onClick={() => onSelect(s.id)}>
      <div className="loc-card-top"><StatusChip level={s.level} /><span className="loc-name">{s.name}</span></div>
      <div className="near-dist">{fmtDist(mi)}</div>
      <div className="loc-card-meta">
        {s.windKt != null ? <>{s.windKt} kt{s.dir ? ` ${s.dir}` : ""}</> : "—"}
        {s.waveFt != null ? <> · {fmtWaves(s.waveFt, s.periodSec)}</> : null}
      </div>
      {flag && <div className={`nearflag ${flag.state}`}>{flag.state === "ok" ? <IconCheck /> : flag.state === "over" ? <IconAlert /> : null} {flag.text}</div>}
    </button>
  );
}

// "Best bets near you" — reachable launches ranked by verdict (GO first), then
// distance. Fed by the remembered search / geolocation point (persisted across
// visits) or a /near/<metro> page. Signed-in boaters also see each launch
// flagged against their comfort limits. Only renders when there's a point and
// something reachable, so it never adds clutter to a cold homepage.
function NearYou({ summary, pt, prefs, onSelect, heading, limit = 6, radius = COVERAGE_MI }) {
  if (!pt || summary == null) return null;
  const reachable = rankSpots(summary, pt, limit, radius);
  if (!reachable.length) return null;
  const best = [...reachable].sort(byVerdictThenDistance);
  const label = pt.label && pt.label !== "your location" ? pt.label : "you";
  const go = reachable.filter((r) => r.s.level === "GO").length;
  const top = best[0];
  // One-line answer before the cards: how many are GO, and the best bet.
  const n = reachable.length;
  const nogo = reachable.filter((r) => r.s.level === "NO-GO").length;
  const unknown = reachable.filter((r) => !r.s.level).length; // never claim a best over these
  const answer = !top.s.level ? <>No current calls for {n === 1 ? "the launch" : "launches"} near {label}. Open {n === 1 ? "it" : "one"} for details.</>
    : go ? <><b>{go} of {n}</b> {n === 1 ? "launch" : "launches"} near {label} {go === 1 ? "is" : "are"} GO right now{noCall(unknown)}. Best bet: <b>{top.s.name}</b>, {fmtDrive(top.mi)} away.</>
    : top.s.level === "CAUTION" ? <>No GO calls near {label} right now{unknown ? `, and ${unknown} ${unknown === 1 ? "launch has" : "launches have"} no current call` : ""}. The closest CAUTION launch is <b>{top.s.name}</b>, {fmtDrive(top.mi)} away.</>
    : nogo === n ? <><b>Stay in today:</b> {n === 1 ? "the launch" : `all ${n} launches`} near {label} {n === 1 ? "is" : "are"} NO-GO right now. Check the week ahead on each launch for a better day.</>
    : <><b>No GO or CAUTION calls</b> near {label} right now. {nogo} of {n} launches {nogo === 1 ? "is" : "are"} NO-GO and {unknown} {unknown === 1 ? "has" : "have"} no current call. Check the week ahead on each launch for a better day.</>;
  return (
    <section className="directory nearyou">
      <h2 className="directory-title"><IconPin /> {heading || <>{top.s.level ? "Best bets" : "Launches"} near {label}</>}</h2>
      {answer && <p className="near-answer">{answer}</p>}
      <p className="directory-blurb" style={{ margin: "0 0 var(--s3)" }}>
        {top.s.level ? "Best conditions first" : "Nearest first"}{prefs && (prefs.maxWaveFt != null || prefs.maxWindKt != null) ? ", flagged against your comfort limits" : ""}. Drive times are rough estimates.
      </p>
      <div className="loc-grid">
        {best.map(({ s, mi }) => <NearCard key={s.id} s={s} mi={mi} prefs={prefs} onSelect={onSelect} />)}
      </div>
    </section>
  );
}

// Crawlable internal links to the /near/<metro> pages, so people (and Google)
// can reach the city landing pages. Real <a href> for SEO; the SPA intercepts
// the click for a no-reload nav.
// Cities grouped by region (warm regions first in the off-season), each with a
// live snapshot from the directory summary: GO launches within an easy drive
// and the closest launch's distance.
function NearbyCities({ onCity, summary, current }) {
  const snap = (m) => {
    if (!summary || !summary.length) return null;
    const near = rankSpots(summary, m, 8, METRO_MI); // exactly the city page's list
    if (!near.length) return null;
    return { go: near.filter((r) => r.s.level === "GO").length, n: near.length, known: near.filter((r) => r.s.level).length, closest: near[0].mi };
  };
  const groups = seasonalRegions().map((r) => ({ r, cities: NEAR_METROS.filter((m) => m.region === r.slug) })).filter((g) => g.cities.length);
  return (
    <section className="directory nearcities" aria-label="Boating near a city">
      <h2 className="directory-title">Boating near a city</h2>
      <p className="directory-blurb">Don't live on the water? Pick your city for the closest launches, best conditions first.</p>
      {groups.map(({ r, cities }) => (
        <div className="nearcities-group" key={r.slug}>
          <h3>{r.title}</h3>
          <div className="nearcities-grid">
            {cities.map((m) => {
              const sn = snap(m);
              return (
                <a key={m.slug} href={`/near/${m.slug}`} className={`nearcity${current === m.slug ? " on" : ""}`}
                  aria-current={current === m.slug ? "page" : undefined}
                  onClick={(e) => { if (onCity) { e.preventDefault(); onCity(m.slug); } }}>
                  <span className="nearcity-name">{m.name}</span>
                  <span className="nearcity-meta">
                    {sn ? <>{sn.known ? <><b className={sn.go ? "go" : ""}>{sn.go} of {sn.n} GO</b>{sn.known < sn.n ? `, ${sn.n - sn.known} no data` : ""}</> : "no current calls"} · closest {Math.round(sn.closest)} mi</> : summary == null ? "\u00a0" : "no launch within 160 mi"}
                  </span>
                </a>
              );
            })}
          </div>
        </div>
      ))}
    </section>
  );
}

// Editorial hub teaser — genuine written content on the homepage, and the entry
// point to the /guides library (static, indexable articles). A few featured
// guides plus a link to the full set.
const FEATURED_GUIDES = [
  { href: "/guides/boating-the-coast", title: "Boating the coast", blurb: "Swell vs. chop, inlets on an outgoing tide, the afternoon sea breeze and storm season." },
  { href: "/guides/reading-a-marine-forecast", title: "How to read a marine forecast", blurb: "Wind, gusts, wave height and the wave-period number most boaters miss." },
  { href: "/guides/cold-water-safety", title: "Cold-water safety", blurb: "Cold shock, the 1-10-1 rule, and why the water can be the real danger." },
];
function GuidesTeaser() {
  return (
    <section className="directory guides-teaser">
      <h2 className="directory-title">Learn the water</h2>
      <p className="guides-teaser-lede">
        Every water makes its own trouble: short steep chop and cold water on the Great Lakes, swell,
        inlets and afternoon storms on the coast, and a wind that's harmless off one shore and dangerous
        off another. Our plain-English
        {" "}<a href="/guides/" target="_blank" rel="noopener">boating guides</a> explain how to read the
        conditions — and every number on a spot page — so you can make a good call before you tow the boat.
      </p>
      <div className="loc-grid">
        {FEATURED_GUIDES.map((g) => (
          <a className="loc-card guide-teaser-card" key={g.href} href={g.href} target="_blank" rel="noopener">
            <div className="loc-card-top"><span className="loc-name">{g.title}</span></div>
            <div className="loc-card-meta">{g.blurb}</div>
          </a>
        ))}
      </div>
      <a className="guides-all-link" href="/guides/" target="_blank" rel="noopener">Browse all boating guides →</a>
    </section>
  );
}

// "Right now" strip: live verdict chips for the boater's starred ports,
// topped up with a few popular launches. Reads only the directory summary the
// page already loads; a spot without a live level shows "No data", never a default.
const POPULAR_IDS = ["cleveland", "chicago", "tampa-bay", "san-diego", "galveston", "middle-river"];
function RightNow({ summary, favorites, skipId, onSelect }) {
  if (!summary || !summary.length) return null;
  const byId = new Map(summary.map((s) => [s.id, s]));
  const ids = [];
  const add = (id) => { if (id && id !== skipId && byId.has(id) && !ids.includes(id)) ids.push(id); };
  (favorites || []).forEach(add);
  const mine = Math.min(ids.length, 3);
  POPULAR_IDS.forEach((id) => { if (ids.length < Math.max(6, mine + 3)) add(id); });
  const chips = ids.slice(0, 6).map((id) => byId.get(id));
  if (!chips.length) return null;
  return (
    <section className="rightnow" aria-label="Right now">
      <h2 className="rightnow-title">Right now <span>{mine ? "your ports + popular launches" : "popular launches"}</span></h2>
      <div className="rightnow-row">
        {chips.map((s) => (
          <button key={s.id} type="button" className="rightnow-chip" onClick={() => onSelect(s.id)}>
            <StatusChip level={s.level} />
            <span className="rightnow-name">{s.name}</span>
            <span className="rightnow-nums">
              <b>{s.windKt ?? "—"}</b> kt{s.dir && s.windKt != null ? ` ${s.dir}` : ""}
              <b>{fmtWaves(s.waveFt, s.periodSec)}</b>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

// Remembered "near me" point — the last place the boater searched or located
// from, so a returning inland visitor gets their launches without re-typing.
const NEARPT_KEY = "boating.nearpt";
const loadNearPt = () => { try { return JSON.parse(localStorage.getItem(NEARPT_KEY) || "null"); } catch (e) { return null; } };

// "on the Great Lakes", "in Florida": reads naturally after "Should I boat".
const ON_REGIONS = { greatlakes: "on the Great Lakes", chesapeake: "on the Chesapeake", carolina: "on the Carolina sounds", "gulf-coast": "on the Gulf Coast", pnw: "in the Pacific Northwest", oregon: "on the Oregon coast", northeast: "in the Northeast" };
const regionPhrase = (r) => ON_REGIONS[r.slug] || `in ${r.title}`;

export default function Landing({ adFree, showAds, onSelect, favorites, onCookieSettings, onJoin, onSignIn, signedIn, nudge, region, onRegion, userEmail, onPreview, prefs, metro, onCity }) {
  const [summary, setSummary] = useState(null);
  const [reqToken, setReqToken] = useState(0);
  const [reqPrefill, setReqPrefill] = useState("");
  // A /near/<metro> page pins the reference point; otherwise use the remembered
  // one. Searching/locating updates and persists it (see rememberPt).
  const [nearPt, setNearPt] = useState(() => (metro ? { lat: metro.lat, lon: metro.lon, label: metro.name } : loadNearPt()));
  useEffect(() => { if (metro) setNearPt({ lat: metro.lat, lon: metro.lon, label: metro.name }); }, [metro && metro.slug]);
  const rememberPt = (g) => {
    if (metro) return; // don't overwrite the pinned metro point from a search
    setNearPt(g);
    try { localStorage.setItem(NEARPT_KEY, JSON.stringify(g)); } catch (e) { /* ignore */ }
  };
  const openRequest = (name = "") => {
    setReqPrefill(name);
    setReqToken((n) => n + 1);
    setTimeout(() => document.getElementById("request-location")?.scrollIntoView({ behavior: scrollBehavior(), block: "center" }), 60);
  };
  const deepLake = lakeParam();
  // A city page focuses the directory (and any regional sponsor) on its region.
  const dirRegion = region || (metro ? regionBySlug(metro.region) : null);
  useEffect(() => watchSummary(setSummary), []);
  // A region page (/greatlakes, /florida…) leads with its own subject and live
  // tally, then its ports directly under the hero: that's what a search for
  // "Great Lakes boating conditions" came for, and what a regional sponsor buys.
  const regionPage = region && !metro ? region : null;
  const regionTally = regionPage && summary ? (() => {
    const mine = summary.filter((s) => (regionPage.lakes || []).includes(s.lake || "Lake Erie"));
    const go = mine.filter((s) => s.level === "GO").length;
    const known = mine.filter((s) => s.level).length;
    if (mine.length && !known) return "No current calls for these launches. Open one to check it.";
    return mine.length ? `${go} of ${mine.length} ${mine.length === 1 ? "launch is" : "launches are"} GO right now${noCall(mine.length - known)}. Live GO / CAUTION / NO-GO calls from NOAA wind, waves and weather.` : null;
  })() : null;
  const directory = <RegionDirectory summary={summary} q="" onSelect={onSelect} deepLake={dirRegion ? null : deepLake} region={dirRegion} onRegion={onRegion} />;
  return (
    <>
      <Takeover splash adFree={adFree} signedIn={signedIn} onJoin={onJoin} region={dirRegion ? dirRegion.slug : null}
        title={metro ? `Boating near ${metro.name}` : regionPage ? `Should I boat ${regionPhrase(regionPage)} today?` : null}
        subtitle={metro ? "The closest launches, best conditions first, with a live GO / CAUTION / NO-GO call from NOAA for each."
          : regionPage ? (regionTally || regionPage.blurb) : null}
        aside={<LaunchMap summary={summary} lakes={dirRegion ? dirRegion.lakes : null} label={dirRegion ? dirRegion.title : "the US"} onSelect={onSelect} />}>
        <SplashSearch summary={summary} favorites={favorites}
          onSelect={onSelect} onPreview={onPreview} onRequest={openRequest} onLocate={rememberPt}
          refPt={nearPt && nearPt.lat != null && nearPt.lon != null ? nearPt : null} />
      </Takeover>
      <main className="app">
        {/* City pages lead with the answer: the closest launches. */}
        {metro && (
          <NearYou summary={summary} pt={nearPt} prefs={prefs} onSelect={onSelect} limit={8} radius={METRO_MI}
            heading={<>Closest launches to {metro.name}</>} />
        )}
        {regionPage && directory}
        {regionPage && <RegionIntro region={regionPage} />}
        {!metro && !regionPage && <RightNow summary={summary} favorites={favorites} skipId={homeIdFor(favorites)} onSelect={onSelect} />}
        {!metro && !regionPage && <RegionMaps summary={summary} onRegion={onRegion} />}
        {signedIn && (favorites || []).length === 0 && (
          <div className="joinstrip fav-nudge">
            <span><b><IconStar filled /> Star your home port</b> and it'll be front and center here, and in your morning verdict email. Tap any port below, then hit the star.</span>
          </div>
        )}
        {nudge}
        {!metro && <NearYou summary={summary} pt={nearPt} prefs={prefs} onSelect={onSelect} />}
        {signedIn && <MyPorts summary={summary} favorites={favorites} onSelect={onSelect} />}
        {!regionPage && directory}
        {onJoin && (
          <div className="joinstrip">
            <span><b>Every verdict, forecast and cam here is free.</b> A free account adds <IconStar filled /> saved ports, your ports' verdict by email at 6am, and NO-GO alerts.</span>
            <div className="joinstrip-actions">
              <button className="cbtn" onClick={onJoin}>Create free account</button>
              {onSignIn && <button className="linklike joinstrip-signin" onClick={onSignIn}>Already have an account? Sign in</button>}
            </div>
          </div>
        )}
        {/* Ads sit after real content (the directory, then the guides), never
            above it — AdSense's "ads on screens without publisher content". */}
        {showAds && <AdSlot name="landingTop" />}
        <GuidesTeaser />
        {showAds && <AdSlot name="landing" />}
        <RequestLocation userEmail={userEmail} openToken={reqToken} prefill={reqPrefill} />
        <NearbyCities onCity={onCity} summary={summary} current={metro ? metro.slug : null} />
        <footer className="meta">
          Live data from NOAA/NWS &amp; NDBC buoys, maps by Windy. A planning aid, not an official forecast or a navigation tool. GO / CAUTION / NO-GO is not a guarantee of safety; the decision to go is yours.
          <div className="footlinks">
            <a href="/guides/" target="_blank" rel="noopener">Guides</a>
            <a href="/about" target="_blank" rel="noopener">About</a>
            <a href="/advertise" target="_blank" rel="noopener">Advertise</a>
            <a href="/legal#terms" target="_blank" rel="noopener">Terms</a>
            <a href="/legal#privacy" target="_blank" rel="noopener">Privacy</a>
            {onCookieSettings && <button className="linklike" onClick={onCookieSettings}>Cookie settings</button>}
          </div>
        </footer>
      </main>
    </>
  );
}
