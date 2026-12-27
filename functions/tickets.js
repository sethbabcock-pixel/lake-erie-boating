// Admin ticketing (a small Jira for the owner + Claude agents), linked to the
// product ontology in src/ontology.js.
//
// Routes (admin-only; auth.js checks the session and admin list before
// calling handleTickets):
//   GET    /api/admin/ontology              -> full entity catalog
//   GET    /api/admin/tickets               -> all tickets (syncs repo backlog first)
//   POST   /api/admin/tickets               -> create { title, ... }
//   PATCH  /api/admin/tickets/SIB-12        -> update fields
//   POST   /api/admin/tickets/SIB-12/comments -> add { text }
//   DELETE /api/admin/tickets/SIB-12        -> delete
//
// Storage: one KV key (`tickets:v1`) holding { seq, tickets, imported }.
// One read per board load, and the board stays small (capped at MAX_TICKETS).
// Last write wins, which is fine for a handful of admins.
//
// Repo backlog: docs/product/backlog-seed.json is bundled into the Worker.
// Any entry whose `key` hasn't been imported yet becomes a ticket on the next
// board load, so a Claude session can "open a ticket" by adding an entry to
// that file and merging. Imported keys are remembered, so editing or deleting
// the ticket in the admin is never undone by the file.
import SEED from "../docs/product/backlog-seed.json" with { type: "json" };
import { SPOTS } from "./marine/conditions.js";
import { GUIDES } from "./seo.js";
import {
  buildCatalog, isValidRef, slugify, TICKET_TYPES, PRIORITIES, STATUS_IDS, TRACKS, AGENTS,
} from "../src/ontology.js";

const KEY = "tickets:v1";
export const MAX_TICKETS = 1500;
const MAX_COMMENTS = 100;
const MAX_BYTES = 5_000_000; // well under the 25 MiB KV value limit
const MAX_LINKS = 24;
const TRACK_IDS = TRACKS.map((t) => t.id);
const AGENT_IDS = AGENTS.map((a) => a.id);

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

const titleCase = (slug) => slug.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());

let catalogCache = null;
export function ontologyCatalog() {
  if (catalogCache) return catalogCache;
  const extra = [];
  const buoys = new Map();
  for (const [id, s] of Object.entries(SPOTS)) {
    extra.push({ type: "spot", id, label: s.name, href: `/spot/${id}`, desc: [s.zone, ...(s.buoys || [])].filter(Boolean).join(" · ") });
    for (const b of s.buoys || []) {
      const bid = String(b).toLowerCase();
      if (!buoys.has(bid)) buoys.set(bid, { type: "buoy", id: bid, label: String(b), href: `https://www.ndbc.noaa.gov/station_page.php?station=${bid}`, desc: "" });
      const e = buoys.get(bid);
      e.desc = e.desc ? `${e.desc}, ${s.name}` : `Used by ${s.name}`;
    }
  }
  extra.push(...buoys.values());
  for (const g of GUIDES) extra.push({ type: "guide", id: g, label: titleCase(g), href: `/guides/${g}` });
  const entities = buildCatalog(extra);
  catalogCache = { entities, refs: new Set(entities.map((e) => e.ref)) };
  return catalogCache;
}

const str = (v, max) => String(v ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, max);
const pick = (v, allowed, dflt) => (allowed.includes(v) ? v : dflt);

// Validate the editable fields of a ticket. `base` supplies defaults (the
// stored ticket on update, the template on create). Unknown refs are dropped.
function cleanFields(input, base) {
  const { refs } = ontologyCatalog();
  const out = { ...base };
  if ("title" in input) out.title = str(input.title, 160);
  if ("summary" in input) out.summary = str(input.summary, 8000);
  if ("type" in input) out.type = pick(input.type, TICKET_TYPES, base.type);
  if ("priority" in input) out.priority = pick(input.priority, PRIORITIES, base.priority);
  if ("status" in input) out.status = pick(input.status, STATUS_IDS, base.status);
  if ("track" in input) out.track = pick(input.track, TRACK_IDS, base.track);
  if ("owner" in input) out.owner = pick(input.owner, AGENT_IDS, base.owner);
  if ("due" in input) out.due = /^\d{4}-\d{2}-\d{2}$/.test(input.due || "") ? input.due : null;
  if ("links" in input && Array.isArray(input.links)) {
    out.links = [...new Set(input.links.map((l) => str(l, 90)).filter((l) => isValidRef(l, refs)))].slice(0, MAX_LINKS);
  }
  return out;
}

const TEMPLATE = { title: "", summary: "", type: "feature", priority: "P2", status: "todo", track: "product", owner: "product-manager", due: null, links: [] };

async function load(env) {
  const d = (await env.USERS.get(KEY, "json")) || {};
  return { seq: d.seq || 0, tickets: Array.isArray(d.tickets) ? d.tickets : [], imported: Array.isArray(d.imported) ? d.imported : [] };
}
// Throws TooBig past MAX_BYTES so one board can never outgrow KV.
class TooBig extends Error {}
async function save(env, d) {
  const s = JSON.stringify(d);
  if (s.length > MAX_BYTES) throw new TooBig();
  await env.USERS.put(KEY, s);
}
const readBody = async (request) => {
  const b = await request.json().catch(() => null);
  return b && typeof b === "object" && !Array.isArray(b) ? b : null;
};

function newTicket(d, fields, by, now) {
  d.seq += 1;
  const t = { id: `SIB-${d.seq}`, ...cleanFields(fields, TEMPLATE), created: now, updated: now, createdBy: by, comments: [], activity: [{ at: now, by, text: "created" }] };
  d.tickets.push(t);
  return t;
}

// Import repo backlog entries not seen before. Returns true if anything changed.
export function syncSeed(d, seed = SEED, now = new Date().toISOString()) {
  if (!Array.isArray(seed)) return false;
  const seen = new Set(d.imported);
  let changed = false;
  for (const s of seed) {
    if (!s || !s.title) continue;
    const key = str(s.key || slugify(s.title), 80);
    if (seen.has(key) || d.tickets.length >= MAX_TICKETS) continue;
    const t = newTicket(d, s, "repo backlog", now);
    t.key = key;
    seen.add(key);
    d.imported.push(key);
    changed = true;
  }
  return changed;
}

function diffText(before, after) {
  const parts = [];
  for (const f of ["status", "priority", "owner", "track", "type"]) if (before[f] !== after[f]) parts.push(`${f} ${before[f]} → ${after[f]}`);
  if (before.title !== after.title) parts.push("renamed");
  if (before.summary !== after.summary) parts.push("edited description");
  if (before.due !== after.due) parts.push(after.due ? `due ${after.due}` : "cleared due date");
  const added = after.links.filter((l) => !before.links.includes(l));
  const removed = before.links.filter((l) => !after.links.includes(l));
  if (added.length) parts.push(`linked ${added.join(", ")}`);
  if (removed.length) parts.push(`unlinked ${removed.join(", ")}`);
  return parts.join("; ");
}

export async function handleTickets(request, env, url, user) {
  const path = url.pathname;
  const m = request.method;
  const by = user.email;
  // CSRF belt-and-braces on top of SameSite=Lax: writes must be same-origin JSON.
  if (m !== "GET") {
    const origin = request.headers.get("Origin");
    if (!(request.headers.get("Content-Type") || "").startsWith("application/json") && m !== "DELETE") return json({ error: "Expected JSON." }, 415);
    if (origin && origin !== url.origin) return json({ error: "Cross-origin request refused." }, 403);
  }
  try { return await route(request, env, url, user, path, m, by); }
  catch (e) { if (e instanceof TooBig) return json({ error: "The ticket board is full. Delete old done tickets or long comments first." }, 413); throw e; }
}

async function route(request, env, url, user, path, m, by) {

  if (path === "/api/admin/ontology" && m === "GET") {
    return json({ entities: ontologyCatalog().entities });
  }

  if (path === "/api/admin/tickets") {
    if (m === "GET") {
      const d = await load(env);
      if (syncSeed(d)) await save(env, d);
      return json({ tickets: d.tickets, total: d.tickets.length, max: MAX_TICKETS });
    }
    if (m === "POST") {
      const body = await readBody(request);
      if (!body || !str(body.title, 160)) return json({ error: "A title is required." }, 400);
      const d = await load(env);
      if (d.tickets.length >= MAX_TICKETS) return json({ error: `Ticket limit (${MAX_TICKETS}) reached. Delete done tickets first.` }, 409);
      const t = newTicket(d, body, by, new Date().toISOString());
      await save(env, d);
      return json({ ticket: t }, 201);
    }
    return json({ error: "Method not allowed." }, 405);
  }

  const tm = /^\/api\/admin\/tickets\/(SIB-\d{1,6})(\/comments)?$/.exec(path);
  if (!tm) return json({ error: "Not found." }, 404);
  const d = await load(env);
  const i = d.tickets.findIndex((t) => t.id === tm[1]);
  if (i < 0) return json({ error: "No such ticket." }, 404);
  const now = new Date().toISOString();

  if (tm[2]) {
    if (m !== "POST") return json({ error: "Method not allowed." }, 405);
    const body = await readBody(request);
    if (!body) return json({ error: "Bad request." }, 400);
    const text = str(body.text, 4000);
    if (!text) return json({ error: "Comment is empty." }, 400);
    const t = d.tickets[i];
    t.comments = [...(t.comments || []), { at: now, by, text }].slice(-MAX_COMMENTS);
    t.updated = now;
    await save(env, d);
    return json({ ticket: t });
  }

  if (m === "PATCH") {
    const body = await readBody(request);
    if (!body || typeof body !== "object") return json({ error: "Bad request." }, 400);
    const before = d.tickets[i];
    const after = cleanFields(body, before);
    if (!after.title) return json({ error: "A title is required." }, 400);
    const change = diffText(before, after);
    if (change) {
      after.updated = now;
      after.activity = [...(before.activity || []), { at: now, by, text: change }].slice(-MAX_COMMENTS);
      d.tickets[i] = after;
      await save(env, d);
    }
    return json({ ticket: d.tickets[i] });
  }

  if (m === "DELETE") {
    d.tickets.splice(i, 1);
    await save(env, d);
    return json({ ok: true });
  }
  return json({ error: "Method not allowed." }, 405);
}
