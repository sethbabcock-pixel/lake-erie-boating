import React, { useEffect, useRef, useState } from "react";
import { Badge, Icon } from "./ui.jsx";
import { TRACKS, STAGES, MILESTONES, FEATURES, CAPABILITIES, OUTCOMES, METRICS, AREAS, STATUSES, REPO_URL, featureOf } from "../ontology.js";

// The swim-lane roadmap. Lanes are tracks, columns are stages in time, cards are
// features from src/product-map.js, and progress comes from the tickets passed in.
// Time runs right to left by default; the reader can flip it.

const PRIO_TONE = { P0: "bad", P1: "warn", P2: "info", P3: "neutral" };
const STATUS_TONE = { blocked: "bad", in_progress: "info", review: "info", done: "ok" };
const DIR_KEY = "sib-roadmap-dir";
const byId = (all, id) => all.find((x) => x.id === id);
const readDir = () => { try { return localStorage.getItem(DIR_KEY) === "ltr" ? "ltr" : "rtl"; } catch { return "rtl"; } };

function progressOf(f, tickets) {
  const mine = (tickets || []).filter((t) => featureOf(t) === f);
  const done = mine.filter((t) => t.status === "done").length;
  return { mine, done, unknown: !tickets, total: mine.length, blocked: mine.filter((t) => t.status === "blocked").length, moving: mine.filter((t) => ["in_progress", "review"].includes(t.status)).length };
}

// Everything a feature waits for, and everything that waits for it: id -> what to say on the card.
function chainOf(id) {
  const out = new Map([[id, ""]]);
  const back = (x) => byId(FEATURES, x).after.forEach((a) => { if (!out.has(a)) { out.set(a, "Needed first"); back(a); } });
  const fwd = (x) => FEATURES.filter((f) => f.after.includes(x)).forEach((f) => { if (!out.has(f.id)) { out.set(f.id, "Waits on this"); fwd(f.id); } });
  back(id); fwd(id);
  return out;
}

function Progress({ p }) {
  if (p.unknown) return <span className="rm-prog-text">Progress didn't load</span>;
  if (!p.total) return <span className="rm-prog-text">No tickets yet</span>;
  return (
    <>
      <span className="rm-prog" aria-hidden="true"><i style={{ width: `${(p.done / p.total) * 100}%` }} /></span>
      <span className="rm-prog-text">{p.done} of {p.total} done{p.moving ? `, ${p.moving} moving` : ""}{p.blocked ? `, ${p.blocked} blocked` : ""}</span>
    </>
  );
}

function FeatureCard({ f, p, state, note, onOpen, onHover }) {
  return (
    <button type="button" dir="ltr" className={`rm-card s-${f.stage} ${state}`} onClick={() => onOpen(f)}
      onMouseEnter={() => onHover(f.id)} onMouseLeave={() => onHover(null)} onFocus={() => onHover(f.id)} onBlur={() => onHover(null)}>
      {note && <span className="rm-card-note">{note}</span>}
      <span className="rm-card-title">{f.label}</span>
      <span className="rm-card-change">{f.change}</span>
      <span className="rm-card-foot"><Badge tone={PRIO_TONE[f.priority]}>{f.priority}</Badge><Progress p={p} /></span>
    </button>
  );
}

function FeatureDialog({ f, tickets, onClose, onOpen, onTrace, onTickets }) {
  const ref = useRef(null);
  const title = useRef(null);
  // Also runs when a link inside opens another feature: start at its top.
  useEffect(() => { if (!f) return; if (!ref.current.open) ref.current.showModal(); ref.current.scrollTop = 0; title.current.focus(); }, [f]);
  if (!f) return null;
  const p = progressOf(f, tickets);
  const caps = f.improves.map((c) => byId(CAPABILITIES, c));
  const outcomes = OUTCOMES.filter((o) => caps.some((c) => c.outcomes.includes(o.id)));
  const areas = AREAS.filter((a) => caps.some((c) => c.areas.includes(a.id)));
  const before = f.after.map((a) => byId(FEATURES, a)), next = FEATURES.filter((x) => x.after.includes(f.id));
  const stage = byId(STAGES, f.stage);
  const Links = ({ list }) => <div className="rm-links">{list.map((x) => <button type="button" key={x.id} onClick={() => onOpen(x)}>{x.label}</button>)}</div>;
  return (
    <dialog ref={ref} className="rm-dialog" onClose={onClose} onClick={(e) => { if (e.target === ref.current) ref.current.close(); }} aria-labelledby="rm-dialog-title">
      <div className="rm-dialog-in">
        <header>
          <div>
            <h2 id="rm-dialog-title" ref={title} tabIndex={-1}>{f.label}</h2>
            <p>{f.change}</p>
          </div>
          <button type="button" className="adm-btn ghost sm" onClick={() => ref.current.close()} aria-label="Close"><Icon name="x" size={14} /></button>
        </header>
        <p className="rm-facts"><Badge tone={PRIO_TONE[f.priority]}>{f.priority}</Badge> {stage.label}, {stage.when}. {byId(TRACKS, f.lane).label} lane. Led by {f.owner}.</p>
        {f.gate && <p className="rm-gate"><b>Waiting on:</b> {f.gate}</p>}
        <h3>Why it matters</h3>
        <ul>
          {outcomes.map((o) => (
            <li key={o.id}><b>{o.label}</b>
              {o.metrics.map((m) => byId(METRICS, m)).map((m) => <small key={m.id}>{m.label}: {m.now ?? "not measured yet"}, target {m.target}</small>)}
            </li>
          ))}
        </ul>
        <h3>What it improves</h3>
        <div className="rm-links">{caps.map((c) => <button type="button" key={c.id} onClick={() => onTrace(`capability:${c.id}`)}>{c.label}</button>)}</div>
        {before.length > 0 && <><h3>Comes after</h3><Links list={before} /></>}
        {next.length > 0 && <><h3>Has to finish before</h3><Links list={next} /></>}
        <h3>Tickets</h3>
        {p.unknown && <p className="adm-muted">Tickets didn't load.</p>}
        {!p.unknown && !p.total && <p className="adm-muted">None yet. This is an idea on the roadmap, not planned work.</p>}
        <ul className="rm-tickets">
          {p.mine.map((t) => <li key={t.id || t.key}><Badge tone={STATUS_TONE[t.status] || "neutral"}>{byId(STATUSES, t.status)?.label || t.status}</Badge> <span>{t.id ? `${t.id} ` : ""}{t.title}</span></li>)}
        </ul>
        {f.prs?.length > 0 && <p>Pull requests: {f.prs.map((n) => <a key={n} href={`${REPO_URL}/pull/${n}`} target="_blank" rel="noopener noreferrer">#{n}</a>)}</p>}
        <h3>Areas it can touch</h3>
        <p>{areas.map((a) => a.label).join(", ")}</p>
        <footer>
          <button type="button" className="adm-btn sm" onClick={() => onTrace(`feature:${f.id}`)}>Trace on the map</button>
          {onTickets && p.total > 0 && <button type="button" className="adm-btn ghost sm" onClick={() => onTickets(`feature:${f.id}`)}>Open its tickets</button>}
        </footer>
      </div>
    </dialog>
  );
}

export default function RoadmapBoard({ tickets, onTrace, onTickets }) {
  const [dir, setDir] = useState(readDir);
  const [hover, setHover] = useState(null);
  const [open, setOpen] = useState(null);
  const scroller = useRef(null);
  const flip = () => { const d = dir === "rtl" ? "ltr" : "rtl"; setDir(d); try { localStorage.setItem(DIR_KEY, d); } catch { /* private mode */ } };
  // Always open on today's end of the board.
  useEffect(() => { if (scroller.current) scroller.current.scrollLeft = 0; }, [dir]);
  const chain = hover ? chainOf(hover) : null;
  const linked = chain && chain.size > 1;
  const trace = (ref) => { setOpen(null); onTrace(ref); };

  return (
    <>
      <div className="rm-bar">
        <p>Work starts at <b>Live today</b> on the {dir === "rtl" ? "right and moves left" : "left and moves right"}. Select a feature for the full story. With a mouse or keyboard, moving onto one marks what it needs first and what waits on it.</p>
        <button type="button" className="adm-btn ghost sm" onClick={flip}>{dir === "rtl" ? "Run left to right" : "Run right to left"}</button>
      </div>
      <div className="rm-scroll" ref={scroller} dir={dir} tabIndex={0} role="region" aria-label="Roadmap by lane and stage">
        <div className="rm-grid">
          <div className="rm-corner" />
          {STAGES.map((s) => (
            <div key={s.id} className={`rm-stage s-${s.id}`}>
              <div className="rm-stage-in" dir="ltr">
                <span className="rm-when">{s.when}</span>
                <h2>{s.label}{s.id !== "live" && `: ${s.theme.toLowerCase()}`}</h2>
                <p>“{s.says}”</p>
                {MILESTONES.filter((m) => m.stage === s.id).map((m) => <span key={m.id} className="rm-flag"><b>{m.when}</b> {m.label}</span>)}
              </div>
            </div>
          ))}
          {TRACKS.map((lane) => (
            <React.Fragment key={lane.id}>
              <div className="rm-lane"><div dir="ltr"><h2>{lane.label}</h2><p>{lane.desc}</p></div></div>
              {STAGES.map((s) => {
                const cards = FEATURES.filter((f) => f.lane === lane.id && f.stage === s.id);
                const caps = s.id === "live" ? CAPABILITIES.filter((c) => c.lane === lane.id && c.status === "live") : [];
                return (
                  <div key={s.id} className={`rm-cell s-${s.id}`} role="group" aria-label={`${lane.label}, ${s.label}`}>
                    {caps.map((c) => <button type="button" dir="ltr" key={c.id} className="rm-cap" title={c.desc} onClick={() => onTrace(`capability:${c.id}`)}>{c.label}{c.caveat && <small>{c.caveat}</small>}</button>)}
                    {cards.map((f) => <FeatureCard key={f.id} f={f} p={progressOf(f, tickets)} onOpen={setOpen} onHover={setHover} note={linked ? chain.get(f.id) : ""} state={!linked ? "" : chain.has(f.id) ? "lit" : "dim"} />)}
                    {!caps.length && !cards.length && <span className="rm-none" dir="ltr">Nothing planned</span>}
                  </div>
                );
              })}
            </React.Fragment>
          ))}
        </div>
      </div>
      <FeatureDialog f={open} tickets={tickets} onOpen={setOpen} onClose={() => setOpen(null)} onTrace={trace} onTickets={onTickets && ((r) => { setOpen(null); onTickets(r); })} />
    </>
  );
}
