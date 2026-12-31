import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Badge, Icon } from "./ui.jsx";
import { TYPES, GRAMMAR, OUTCOMES, CAPABILITIES, AREAS, FEEDS, AGENTS, STATUSES, buildCatalog, relations, parseRef, refHref, featureOf } from "../ontology.js";

// The product map: pick anything and follow it up to why it exists and down to
// what it runs on and who owns it. Drawn from relations() in src/ontology.js.

const COLUMNS = [
  ["outcome", "Why", OUTCOMES],
  ["capability", "What it does", CAPABILITIES],
  ["area", "Product area", AREAS],
  ["feed", "Outside data", FEEDS],
  ["agent", "Who owns it", AGENTS],
];
// Steps toward "why" and toward "how", as [from type, relation, to type, follow it backwards?].
const UP = [["feature", "improves", "capability"], ["capability", "serves", "outcome"], ["area", "runs on", "capability", true], ["feed", "uses", "capability", true],
  ["file", "implements", "area"], ["route", "belongs to", "area"], ["store", "belongs to", "area"], ["surface", "appears on", "capability", true],
  ["metric", "is measured by", "outcome", true], ["source", "comes from", "feed", true], ["agent", "owns", "area"], ["agent", "owns", "feed"], ["loop", "watches", "area"], ["loop", "watches", "feed"], ["loop", "watches", "source"]];
const DOWN = [["outcome", "serves", "capability", true], ["feature", "improves", "capability"], ["capability", "runs on", "area"], ["capability", "uses", "feed"], ["file", "implements", "area"], ["route", "belongs to", "area"], ["store", "belongs to", "area"],
  ["metric", "is measured by", "outcome", true], ["surface", "appears on", "capability", true], ["source", "comes from", "feed", true], ["area", "owns", "agent", true], ["feed", "owns", "agent", true], ["loop", "owns", "agent", true]];
const typeOf = (r) => r.slice(0, r.indexOf(":"));
// How a relationship reads from the other end.
const INVERSE = { "is measured by": "measures", serves: "is served by", "appears on": "shows", "runs on": "supports", uses: "is used by", improves: "is improved by", "comes after": "comes before", "is on track": "holds", "is built in": "builds", implements: "is implemented by", "belongs to": "has", "is handled by": "handles", "comes from": "provides", drives: "is driven by", watches: "is watched by", owns: "is owned by", reviews: "is reviewed by", "is backed up by": "backs up", "escalates to": "settles disputes for" };

function walk(start, rules, rels) {
  const seen = new Set([start]), edges = [];
  const queue = [start];
  while (queue.length) {
    const at = queue.shift();
    for (const [a, rel, b] of rels) {
      if (a !== at && b !== at) continue;
      const other = a === at ? b : a;
      if (!rules.some(([f, r, t, back]) => r === rel && f === typeOf(at) && t === typeOf(other) && (back ? b === at : a === at))) continue;
      edges.push([at, other]);
      if (!seen.has(other)) { seen.add(other); queue.push(other); }
    }
  }
  return { seen, edges };
}

export default function ProductMap({ tickets, focus, setFocus, arrive }) {
  const [q, setQ] = useState("");
  const [lines, setLines] = useState([]);
  const board = useRef(null), heading = useRef(null);
  // Coming from the roadmap, carry on from the thing being traced.
  useEffect(() => { if (arrive) heading.current.focus(); }, []);
  const rels = useMemo(relations, []);
  const catalog = useMemo(() => new Map(buildCatalog().map((e) => [e.ref, e])), []);
  const { lit, edges } = useMemo(() => {
    const up = walk(focus, UP, rels), down = walk(focus, DOWN, rels);
    return { lit: new Set([...up.seen, ...down.seen]), edges: [...up.edges, ...down.edges] };
  }, [focus, rels]);

  // Join the lit boxes. Measured after layout, and again when the board resizes.
  useLayoutEffect(() => {
    const el = board.current;
    const draw = () => {
      const box = el.getBoundingClientRect();
      const at = (r) => { const n = el.querySelector(`[data-ref="${r}"]`); return n && n.getBoundingClientRect(); };
      const seen = new Set();
      setLines(edges.flatMap(([a, b]) => {
        const key = [a, b].sort().join();
        let p = at(a), n = at(b);
        if (!p || !n || seen.has(key)) return [];
        seen.add(key);
        if (p.left > n.left) [p, n] = [n, p];
        const x1 = p.right - box.left, y1 = p.top + p.height / 2 - box.top, x2 = n.left - box.left, y2 = n.top + n.height / 2 - box.top, m = Math.min(60, (x2 - x1) / 2);
        return [`M${x1} ${y1}C${x1 + m} ${y1} ${x2 - m} ${y2} ${x2} ${y2}`];
      }));
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(el);
    return () => ro.disconnect();
  }, [edges]);

  const ql = q.trim().toLowerCase();
  const matches = ql ? [...catalog.values()].filter((e) => e.ref.toLowerCase().includes(ql) || e.label.toLowerCase().includes(ql)).slice(0, 10) : [];
  const pick = (r) => { setFocus(r); setQ(""); };

  const me = catalog.get(focus) || { label: parseRef(focus)?.id || focus, type: typeOf(focus) };
  const groups = new Map();
  for (const [a, rel, b] of rels) {
    if (a !== focus && b !== focus) continue;
    const name = a === focus ? rel : INVERSE[rel] || rel;
    const other = a === focus ? b : a;
    const key = `${name}|${typeOf(other)}`;
    groups.set(key, [...(groups.get(key) || []), other]);
  }
  // Linked directly, or delivering this feature, or delivering a feature that improves this capability.
  const touches = (t) => { const f = featureOf(t); return t.links.includes(focus) || focus === `agent:${t.owner}` || focus === `track:${t.track}` || (f && (focus === `feature:${f.id}` || f.improves.some((c) => focus === `capability:${c}`))); };
  const mine = (tickets || []).filter((t) => t.status !== "done" && touches(t));
  const href = refHref(focus, me);

  return (
    <>
      <div className="pm-find">
        <input className="adm-input" id="pm-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a file, route, feature, feed, screen or team" aria-label="Find anything on the map"
          onKeyDown={(e) => { if (e.key === "Enter" && matches[0]) pick(matches[0].ref); if (e.key === "Escape") setQ(""); }} />
        {ql && (
          <div className="pm-results">
            {matches.map((e) => <button type="button" key={e.ref} onClick={() => pick(e.ref)}><b>{e.label}</b> <span>{TYPES[e.type].label}</span></button>)}
            {!matches.length && <p>Nothing on the map matches “{q}”.</p>}
          </div>
        )}
      </div>
      <div className="pm-now" aria-live="polite">
        <h2 ref={heading} tabIndex={-1}>{me.label}</h2>
        <p>{TYPES[typeOf(focus)]?.label}. {me.desc}</p>
      </div>
      <div className="pm-scroll" tabIndex={0} role="region" aria-label="Product map">
        <div className="pm-board" ref={board}>
          <svg aria-hidden="true">{lines.map((d) => <path key={d} d={d} />)}</svg>
          {COLUMNS.map(([type, title, all]) => (
            <section key={type} className={`pm-col ${type}`}>
              <h3>{title}</h3>
              {all.map((e) => {
                const r = `${type}:${e.id}`;
                return <button type="button" key={r} data-ref={r} className={`pm-node${r === focus ? " on" : lit.has(r) ? " lit" : ""}${e.status === "planned" ? " planned" : ""}`} aria-pressed={r === focus} onClick={() => setFocus(r)}>{e.label}</button>;
              })}
            </section>
          ))}
        </div>
      </div>
      <section className="pm-detail">
        <h2>Everything connected to {me.label} {href && <a href={href} target="_blank" rel="noopener noreferrer" aria-label={`Open ${me.label}`}><Icon name="external" size={15} /></a>}</h2>
        <dl>
          {[...groups].sort(([a], [b]) => Object.keys(TYPES).indexOf(a.split("|")[1]) - Object.keys(TYPES).indexOf(b.split("|")[1])).map(([key, refs]) => {
            const [name, type] = key.split("|");
            return (
              <div key={key}>
                <dt>{name[0].toUpperCase() + name.slice(1)} <span>{(refs.length > 1 ? TYPES[type].plural : TYPES[type].label).replace(/^[A-Z](?![A-Z])/, (c) => c.toLowerCase())}</span></dt>
                <dd>{refs.map((r) => <button type="button" key={r} title={catalog.get(r)?.desc} onClick={() => setFocus(r)}>{catalog.get(r)?.label || r}</button>)}</dd>
              </div>
            );
          })}
          <div>
            <dt>Open tickets</dt>
            <dd className="pm-tickets">{mine.map((t) => <span key={t.id || t.key}><Badge tone={t.status === "blocked" ? "bad" : "neutral"}>{t.priority}</Badge> {t.id ? `${t.id} ` : ""}{t.title} <small>{STATUSES.find((s) => s.id === t.status)?.label}</small></span>)}{!mine.length && (tickets ? "None linked" : "Tickets didn't load")}</dd>
          </div>
        </dl>
        <details>
          <summary>How things are allowed to connect</summary>
          <ul className="pm-grammar">{GRAMMAR.map(([a, r, b]) => <li key={a + r + b}><b>{TYPES[a].label}</b> {r} <b>{b === "*" ? "anything" : TYPES[b].label.toLowerCase()}</b></li>)}</ul>
        </details>
      </section>
    </>
  );
}
