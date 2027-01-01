import React, { useEffect, useMemo, useState } from "react";
import { PageHead, Panel, Badge, Empty, ErrorLine, Field, Icon, RefreshButton, postJSON, fmtDate } from "./ui.jsx";
import {
  TYPES, TRACKS, AGENTS, PRIORITIES, STATUSES, TICKET_TYPES, parseRef, refHref, featureOf,
} from "../ontology.js";

// Tickets: a small Jira for the owner and the agent org, where every ticket
// links to ontology entities (regions, spots, data sources, teams, PRs…).
// Server: functions/tickets.js. Repo backlog (docs/product/backlog-seed.json)
// is imported automatically on load.

const PRIO_TONE = { P0: "bad", P1: "warn", P2: "info", P3: "neutral" };
const STATUS_TONE = { blocked: "bad", in_progress: "info", review: "info", done: "ok" };
const statusLabel = (id) => STATUSES.find((s) => s.id === id)?.label || id;
const trackLabel = (id) => TRACKS.find((t) => t.id === id)?.label || id;
const OPEN = (t) => t.status !== "done";
// What a ticket touches: its links, plus the roadmap feature it delivers (which may only know its key).
const refsOf = (t) => { const f = featureOf(t); return f ? [...new Set([...t.links, `feature:${f.id}`])] : t.links; };
const byPriority = (a, b) => a.priority.localeCompare(b.priority) || (b.updated || "").localeCompare(a.updated || "");

async function send(url, method, body) {
  const r = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || "Request failed.");
  return d;
}

function RefChip({ r, ents, onPick, onRemove }) {
  const e = ents.get(r);
  const p = parseRef(r);
  const href = refHref(r, e);
  const label = e?.label || p?.id || r;
  return (
    <span className="tk-chip" title={`${TYPES[p?.type]?.label || "?"}: ${label}`}>
      <em>{p?.type}</em>
      {onPick ? <button type="button" onClick={() => onPick(r)}>{label}</button> : <span>{label}</span>}
      {href && <a href={href} target="_blank" rel="noopener noreferrer" aria-label={`Open ${label}`}><Icon name="external" size={11} /></a>}
      {onRemove && <button type="button" className="tk-chip-x" onClick={() => onRemove(r)} aria-label={`Unlink ${label}`}>×</button>}
    </span>
  );
}

function LinkPicker({ entities, value, onAdd }) {
  const [q, setQ] = useState("");
  const ql = q.trim().toLowerCase();
  const matches = useMemo(() => {
    if (!ql) return [];
    return entities.filter((e) => !value.includes(e.ref) && (e.ref.includes(ql) || e.label.toLowerCase().includes(ql))).slice(0, 8);
  }, [ql, entities, value]);
  // pr:12, issue:4 and page:/path are typed directly.
  const typed = /^(pr|issue):[1-9]\d*$|^page:\/\S*$/.test(ql) && !value.includes(ql) ? ql : null;
  const add = (r) => { onAdd(r); setQ(""); };
  return (
    <div className="tk-picker">
      <input className="adm-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Link a roadmap feature, area, spot, feed, file… or pr:69 / page:/admin"
        aria-label="Link an entity" onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (typed) add(typed); else if (matches[0]) add(matches[0].ref); } }} />
      {(matches.length > 0 || typed) && (
        <div className="tk-picker-list" role="listbox">
          {typed && <button type="button" onClick={() => add(typed)}><em>{typed.split(":")[0]}</em> {typed}</button>}
          {matches.map((e) => <button type="button" key={e.ref} onClick={() => add(e.ref)}><em>{e.type}</em> {e.label} <small>{e.ref}</small></button>)}
        </div>
      )}
    </div>
  );
}

function Editor({ ticket, entities, ents, onSaved, onDeleted, onClose, onPickRef }) {
  const isNew = !ticket.id;
  const [t, setT] = useState(ticket);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [comment, setComment] = useState("");
  useEffect(() => { setT(ticket); setErr(""); }, [ticket]);
  const set = (k) => (e) => setT((x) => ({ ...x, [k]: e?.target ? e.target.value : e }));
  const fields = ({ title, summary, type, priority, status, track, owner, due, links }) => ({ title, summary, type, priority, status, track, owner, due: due || null, links });

  const save = async () => {
    setBusy(true); setErr("");
    try {
      const d = isNew ? await postJSON("/api/admin/tickets", fields(t)) : await send(`/api/admin/tickets/${t.id}`, "PATCH", fields(t));
      onSaved(d.ticket, isNew);
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const addComment = async () => {
    if (!comment.trim()) return;
    setBusy(true); setErr("");
    try { const d = await postJSON(`/api/admin/tickets/${t.id}/comments`, { text: comment }); setComment(""); setT((x) => ({ ...x, comments: d.ticket.comments })); onSaved(d.ticket, false, true); }
    catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const del = async () => {
    if (!window.confirm(`Delete ${t.id}? This can't be undone.`)) return;
    setBusy(true);
    try { await send(`/api/admin/tickets/${t.id}`, "DELETE"); onDeleted(t.id); } catch (e) { setErr(e.message); setBusy(false); }
  };

  const feed = [...(t.comments || []).map((c) => ({ ...c, kind: "comment" })), ...(t.activity || []).map((a) => ({ ...a, kind: "activity" }))]
    .sort((a, b) => (a.at || "").localeCompare(b.at || ""));

  return (
    <Panel title={isNew ? "New ticket" : `${t.id}`} sub={isNew ? "Link it to what it touches so it shows up on those entities." : `Created ${fmtDate(t.created)} by ${t.createdBy || "—"} · updated ${fmtDate(t.updated)}`}
      actions={<button className="adm-btn ghost sm" onClick={onClose} aria-label="Close"><Icon name="x" size={14} /></button>} className="tk-editor">
      <div className="adm-form">
        <Field label="Title" wide><input className="adm-input" value={t.title} onChange={set("title")} maxLength={160} autoFocus={isNew} /></Field>
        <div className="tk-grid">
          <Field label="Status"><select className="adm-input" value={t.status} onChange={set("status")}>{STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></Field>
          <Field label="Priority"><select className="adm-input" value={t.priority} onChange={set("priority")}>{PRIORITIES.map((p) => <option key={p}>{p}</option>)}</select></Field>
          <Field label="Type"><select className="adm-input" value={t.type} onChange={set("type")}>{TICKET_TYPES.map((p) => <option key={p}>{p}</option>)}</select></Field>
          <Field label="Track"><select className="adm-input" value={t.track} onChange={set("track")}>{TRACKS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select></Field>
          <Field label="Owner"><select className="adm-input" value={t.owner} onChange={set("owner")}>{AGENTS.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select></Field>
          <Field label="Due"><input className="adm-input" type="date" value={t.due || ""} onChange={set("due")} /></Field>
        </div>
        <Field label="Description" wide><textarea className="adm-input tk-text" value={t.summary} onChange={set("summary")} rows={6} maxLength={8000} placeholder="Problem, acceptance criteria, notes." /></Field>
        <Field label="Linked entities" hint="ontology" wide>
          <div className="tk-chips">
            {t.links.map((r) => <RefChip key={r} r={r} ents={ents} onPick={onPickRef} onRemove={(x) => setT((y) => ({ ...y, links: y.links.filter((l) => l !== x) }))} />)}
            {!t.links.length && <span className="adm-muted">Nothing linked yet.</span>}
          </div>
          <LinkPicker entities={entities} value={t.links} onAdd={(r) => setT((y) => ({ ...y, links: [...y.links, r] }))} />
        </Field>
        <ErrorLine err={err} />
        <div className="adm-actions">
          <button className="adm-btn" onClick={save} disabled={busy || !t.title.trim()}>{busy ? "Saving…" : isNew ? "Create ticket" : "Save"}</button>
          {!isNew && <button className="adm-btn ghost danger sm" onClick={del} disabled={busy}><Icon name="trash" size={13} /> Delete</button>}
        </div>
      </div>
      {!isNew && (
        <div className="tk-feed">
          <h3>Activity</h3>
          {feed.map((f, i) => (
            <div key={i} className={`tk-feed-item ${f.kind}`}>
              <small>{fmtDate(f.at)} · {f.by}</small>
              <p>{f.text}</p>
            </div>
          ))}
          <textarea className="adm-input tk-text" rows={2} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Add a comment" maxLength={4000} />
          <button className="adm-btn ghost sm" onClick={addComment} disabled={busy || !comment.trim()}>Comment</button>
        </div>
      )}
    </Panel>
  );
}

function Card({ t, ents, onOpen }) {
  return (
    <button type="button" className="tk-card" onClick={() => onOpen(t)}>
      <span className="tk-card-top"><b>{t.id}</b><Badge tone={PRIO_TONE[t.priority]}>{t.priority}</Badge><span className="adm-muted">{t.type}</span></span>
      <span className="tk-card-title">{t.title}</span>
      <span className="tk-card-meta">{t.owner} · {trackLabel(t.track)}{t.due ? ` · due ${t.due}` : ""}</span>
      {t.links.length > 0 && <span className="tk-card-links">{t.links.slice(0, 4).map((r) => ents.get(r)?.label || r).join(" · ")}{t.links.length > 4 ? ` +${t.links.length - 4}` : ""}</span>}
    </button>
  );
}

function OntologyView({ entities, tickets, onPickRef }) {
  const [q, setQ] = useState("");
  const [onlyLinked, setOnlyLinked] = useState(true);
  const counts = useMemo(() => {
    const m = new Map();
    for (const t of tickets) for (const r of refsOf(t)) { const c = m.get(r) || { open: 0, all: 0 }; c.all++; if (OPEN(t)) c.open++; m.set(r, c); }
    // Tracks and owners are ticket fields, not links: count them too.
    for (const t of tickets) for (const r of [`track:${t.track}`, `agent:${t.owner}`]) { const c = m.get(r) || { open: 0, all: 0 }; c.all++; if (OPEN(t)) c.open++; m.set(r, c); }
    return m;
  }, [tickets]);
  // Pattern refs (pr:69, page:/admin) only exist through tickets.
  const all = useMemo(() => {
    const listed = new Set(entities.map((e) => e.ref));
    const extra = [...counts.keys()].filter((r) => !listed.has(r)).map((r) => { const p = parseRef(r); return p && { ref: r, type: p.type, id: p.id, label: r }; }).filter(Boolean);
    return [...entities, ...extra];
  }, [entities, counts]);
  const ql = q.trim().toLowerCase();
  const shown = all.filter((e) => (!onlyLinked || counts.has(e.ref)) && (!ql || e.label.toLowerCase().includes(ql) || e.ref.includes(ql)));
  const groups = Object.keys(TYPES).map((type) => [type, shown.filter((e) => e.type === type)]).filter(([, l]) => l.length);
  return (
    <>
      <div className="tk-filters">
        <input className="adm-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search entities" aria-label="Search entities" />
        <div className="adm-seg">
          <button className={onlyLinked ? "on" : ""} onClick={() => setOnlyLinked(true)}>With tickets</button>
          <button className={!onlyLinked ? "on" : ""} onClick={() => setOnlyLinked(false)}>Everything ({all.length})</button>
        </div>
      </div>
      {!groups.length && <Empty>No entities match.</Empty>}
      {groups.map(([type, list]) => (
        <Panel key={type} title={TYPES[type].plural} sub={`${list.length} shown`}>
          <div className="tk-ents">
            {list.map((e) => {
              const c = counts.get(e.ref);
              return (
                <button type="button" key={e.ref} className="tk-ent" onClick={() => onPickRef(e.ref)} title={e.desc || e.ref}>
                  <span>{e.label}{e.owner && <small className="adm-muted tk-ent-owner">{e.gap ? "Fail-safe gap · " : ""}{e.owner}</small>}</span>
                  {c ? <Badge tone={c.open ? "info" : "neutral"}>{c.open} open{c.all > c.open ? ` / ${c.all}` : ""}</Badge> : <small className="adm-muted">—</small>}
                </button>
              );
            })}
          </div>
        </Panel>
      ))}
    </>
  );
}

export default function TicketsPage({ startRef = "", onStarted }) {
  const [tickets, setTickets] = useState(null);
  const [entities, setEntities] = useState([]);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState("board"); // board | list | ontology
  const [open, setOpen] = useState(null);
  const [f, setF] = useState({ q: "", track: "", owner: "", priority: "", ref: startRef, done: !!startRef });

  const load = async () => {
    setLoading(true); setErr("");
    try {
      const [a, b] = await Promise.all([send("/api/admin/tickets", "GET"), entities.length ? null : send("/api/admin/ontology", "GET")]);
      setTickets(a.tickets);
      if (b) setEntities(b.entities);
    } catch (e) { setErr(e.message); } finally { setLoading(false); }
  };
  useEffect(() => { load(); if (startRef) onStarted?.(); }, []);
  const ents = useMemo(() => new Map(entities.map((e) => [e.ref, e])), [entities]);

  const pickRef = (r) => {
    const p = parseRef(r);
    if (p?.type === "track") setF((x) => ({ ...x, track: p.id, ref: "" }));
    else if (p?.type === "agent") setF((x) => ({ ...x, owner: p.id, ref: "" }));
    else setF((x) => ({ ...x, ref: r }));
    setView("board"); setOpen(null);
  };

  const list = useMemo(() => {
    if (!tickets) return [];
    const q = f.q.trim().toLowerCase();
    return tickets.filter((t) => (!f.track || t.track === f.track) && (!f.owner || t.owner === f.owner) && (!f.priority || t.priority === f.priority)
      && (!f.ref || refsOf(t).includes(f.ref)) && (!q || `${t.id} ${t.title} ${t.summary}`.toLowerCase().includes(q))).sort(byPriority);
  }, [tickets, f]);

  const onSaved = (t, isNew, keepOpen) => {
    setTickets((all) => (isNew ? [...all, t] : all.map((x) => (x.id === t.id ? t : x))));
    if (!keepOpen) setOpen(isNew ? t : null);
  };
  const blank = { title: "", summary: "", type: "feature", priority: "P2", status: "todo", track: f.track || "product", owner: f.owner || "product-manager", due: null, links: f.ref ? [f.ref] : [] };

  const openCount = tickets ? tickets.filter(OPEN).length : 0;
  const p0 = tickets ? tickets.filter((t) => OPEN(t) && t.priority === "P0").length : 0;
  const blocked = tickets ? tickets.filter((t) => t.status === "blocked").length : 0;
  const columns = STATUSES.filter((s) => f.done || s.id !== "done");
  const filtered = f.track || f.owner || f.priority || f.ref || f.q;

  return (
    <>
      <PageHead title="Tickets" sub={tickets ? `${openCount} open · ${p0} P0 · ${blocked} blocked` : "Roadmap work, linked to the product ontology."}>
        <RefreshButton onClick={load} busy={loading} />
        <button className="adm-btn sm" onClick={() => setOpen(blank)}><Icon name="plus" size={14} /> New ticket</button>
      </PageHead>
      <ErrorLine err={err} />

      <div className="adm-tabs" role="tablist">
        {[["board", "Board"], ["list", "List"], ["ontology", "Ontology"]].map(([k, l]) => (
          <button key={k} role="tab" aria-selected={view === k} className={view === k ? "on" : ""} onClick={() => setView(k)}>{l}</button>
        ))}
      </div>

      {open && <Editor ticket={open} entities={entities} ents={ents} onSaved={onSaved} onClose={() => setOpen(null)} onPickRef={pickRef}
        onDeleted={(id) => { setTickets((all) => all.filter((x) => x.id !== id)); setOpen(null); }} />}

      {!tickets && loading && <div className="adm-skeleton" style={{ height: 240 }} />}

      {tickets && view === "ontology" && <OntologyView entities={entities} tickets={tickets} onPickRef={pickRef} />}

      {tickets && view !== "ontology" && (
        <>
          <div className="tk-filters">
            <input className="adm-input" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} placeholder="Search tickets" aria-label="Search tickets" />
            <select className="adm-input" value={f.track} onChange={(e) => setF({ ...f, track: e.target.value })} aria-label="Track"><option value="">All tracks</option>{TRACKS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select>
            <select className="adm-input" value={f.owner} onChange={(e) => setF({ ...f, owner: e.target.value })} aria-label="Owner"><option value="">All owners</option>{AGENTS.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select>
            <select className="adm-input" value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value })} aria-label="Priority"><option value="">Any priority</option>{PRIORITIES.map((p) => <option key={p}>{p}</option>)}</select>
            {view === "board" && <label className="tk-check"><input type="checkbox" checked={f.done} onChange={(e) => setF({ ...f, done: e.target.checked })} /> Show done</label>}
          </div>
          {filtered && (
            <div className="tk-chips tk-active">
              {f.ref && <RefChip r={f.ref} ents={ents} onRemove={() => setF({ ...f, ref: "" })} />}
              <button className="adm-btn ghost sm" onClick={() => setF({ q: "", track: "", owner: "", priority: "", ref: "", done: f.done })}>Clear filters</button>
            </div>
          )}

          {view === "board" && (
            <div className="tk-board">
              {columns.map((s) => {
                const col = list.filter((t) => t.status === s.id);
                return (
                  <section key={s.id} className="tk-col" aria-label={s.label}>
                    <header><span>{s.label}</span><em>{col.length}</em></header>
                    {col.map((t) => <Card key={t.id} t={t} ents={ents} onOpen={setOpen} />)}
                  </section>
                );
              })}
            </div>
          )}

          {view === "list" && (
            <Panel>
              {!list.length ? <Empty>No tickets match.</Empty> : (
                <div className="adm-table">
                  {list.map((t) => (
                    <button type="button" key={t.id} className="adm-row tk-row" onClick={() => setOpen(t)}>
                      <b>{t.id}</b>
                      <Badge tone={PRIO_TONE[t.priority]}>{t.priority}</Badge>
                      <span className="tk-row-title">{t.title}</span>
                      <Badge tone={STATUS_TONE[t.status] || "neutral"}>{statusLabel(t.status)}</Badge>
                      <span className="adm-muted">{t.owner}</span>
                    </button>
                  ))}
                </div>
              )}
            </Panel>
          )}
        </>
      )}
    </>
  );
}
