// Offline tests for the admin ticketing API (functions/tickets.js) and the
// ontology (src/ontology.js). In-memory KV, no network.
//
//   node scripts/test-tickets.mjs
//
import { handleAuth } from "../functions/auth.js";
import { syncSeed, ontologyCatalog, MAX_TICKETS } from "../functions/tickets.js";
import { isValidRef, parseRef, buildCatalog } from "../src/ontology.js";
import SEED from "../docs/product/backlog-seed.json" with { type: "json" };

let passed = 0, failed = 0;
const check = (name, cond, detail = "") => {
  if (cond) { passed++; console.log(`  ✓ ${name}`); } else { failed++; console.log(`  ✗ ${name}${detail ? ` — ${detail}` : ""}`); }
};
const eq = (name, got, want) => check(name, got === want, `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

function makeKV() {
  const m = new Map();
  return {
    async get(k, type) { const v = m.get(k); if (v === undefined) return null; return type === "json" ? JSON.parse(v) : v; },
    async put(k, v) { m.set(k, v); },
    async delete(k) { m.delete(k); },
    async list({ prefix = "" } = {}) { return { keys: [...m.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }; },
    _map: m,
  };
}
const ORIGIN = "https://shouldiboat.com";
const call = (method, path, env, cookie, body) => {
  const url = new URL(ORIGIN + path);
  const headers = { "Content-Type": "application/json" };
  if (cookie) headers.Cookie = cookie;
  return handleAuth(new Request(url, { method, headers, body: body ? JSON.stringify(body) : undefined }), env, url);
};
async function seedUser(env, email) {
  await env.USERS.put(`user:${email}`, JSON.stringify({ id: "u", email, created: "2026-01-01T00:00:00Z", via: "google", prefs: {}, favorites: [] }));
  const token = "tok_" + email.replace(/\W/g, "");
  await env.USERS.put(`sess:${token}`, email);
  return `sib_session=${token}`;
}

// ── ontology ──
{
  const { entities, refs } = ontologyCatalog();
  check("catalog has regions", refs.has("region:greatlakes"));
  check("catalog has water bodies", refs.has("water:lake-erie"));
  check("catalog has spots from SPOTS", refs.has("spot:toledo"));
  check("catalog has buoys", refs.has("buoy:45005"));
  check("catalog has guides", refs.has("guide:cold-water-safety"));
  check("catalog has agents", refs.has("agent:marine-data-scientist"));
  check("refs are unique", new Set(entities.map((e) => e.ref)).size === entities.length);
  check("pr ref by pattern", isValidRef("pr:69", refs));
  check("page ref by pattern", isValidRef("page:/admin", refs));
  check("unknown region rejected", !isValidRef("region:lake-huron", refs));
  check("unknown type rejected", !isValidRef("evil:x", refs));
  check("pr:0 rejected", !isValidRef("pr:0", refs));
  check("javascript page rejected", !isValidRef("page:javascript:alert(1)", refs));
  eq("parseRef", parseRef("area:verdicts")?.id, "verdicts");
  check("buildCatalog ignores bad extra types", !buildCatalog([{ type: "nope", id: "x" }]).some((e) => e.ref === "nope:x"));
  // Every seeded ticket's links should resolve, or they'd be silently dropped.
  const bad = SEED.flatMap((t) => (t.links || []).filter((l) => !isValidRef(l, refs)).map((l) => `${t.key}:${l}`));
  check("seed links all valid", bad.length === 0, bad.join(", "));
  check("seed keys unique", new Set(SEED.map((t) => t.key)).size === SEED.length);
}

// ── gating ──
{
  const env = { USERS: makeKV(), ADMIN_EMAIL: "admin@example.com" };
  eq("signed out → 401", (await call("GET", "/api/admin/tickets", env)).status, 401);
  const rando = await seedUser(env, "rando@example.com");
  eq("non-admin GET → 403", (await call("GET", "/api/admin/tickets", env, rando)).status, 403);
  eq("non-admin POST → 403", (await call("POST", "/api/admin/tickets", env, rando, { title: "x" })).status, 403);
  eq("non-admin PATCH → 403", (await call("PATCH", "/api/admin/tickets/SIB-1", env, rando, { status: "done" })).status, 403);
  eq("non-admin DELETE → 403", (await call("DELETE", "/api/admin/tickets/SIB-1", env, rando)).status, 403);
  eq("non-admin ontology → 403", (await call("GET", "/api/admin/ontology", env, rando)).status, 403);
  check("nothing written by non-admin", !env.USERS._map.has("tickets:v1"));
}

// ── CRUD + seed sync ──
{
  const env = { USERS: makeKV(), ADMIN_EMAIL: "admin@example.com" };
  const admin = await seedUser(env, "admin@example.com");
  let r = await call("GET", "/api/admin/tickets", env, admin);
  let d = await r.json();
  eq("GET → 200", r.status, 200);
  eq("first load imports repo backlog", d.tickets.length, SEED.length);
  eq("seeded ids start at SIB-1", d.tickets[0].id, "SIB-1");
  eq("seeded createdBy", d.tickets[0].createdBy, "repo backlog");
  d = await (await call("GET", "/api/admin/tickets", env, admin)).json();
  eq("second load does not re-import", d.tickets.length, SEED.length);

  r = await call("POST", "/api/admin/tickets", env, admin, {
    title: "  New <b>thing</b>  ", type: "bug", priority: "P0", status: "nonsense", owner: "hacker", track: "debt",
    links: ["area:verdicts", "pr:12", "region:nowhere", "spot:toledo", "area:verdicts"], summary: "x".repeat(9000),
  });
  const created = (await r.json()).ticket;
  eq("POST → 201", r.status, 201);
  eq("new id continues sequence", created.id, `SIB-${SEED.length + 1}`);
  eq("title trimmed (stored as text)", created.title, "New <b>thing</b>");
  eq("bad status falls back", created.status, "todo");
  eq("bad owner falls back", created.owner, "product-manager");
  eq("valid type kept", created.type, "bug");
  eq("links validated + deduped", created.links.join(" "), "area:verdicts pr:12 spot:toledo");
  eq("summary capped", created.summary.length, 8000);
  eq("empty title → 400", (await call("POST", "/api/admin/tickets", env, admin, { title: "  " })).status, 400);

  r = await call("PATCH", `/api/admin/tickets/${created.id}`, env, admin, { status: "in_progress", links: ["area:verdicts", "guide:man-overboard"], id: "SIB-999", createdBy: "forged" });
  const upd = (await r.json()).ticket;
  eq("PATCH → 200", r.status, 200);
  eq("status updated", upd.status, "in_progress");
  eq("id not overwritable", upd.id, created.id);
  eq("createdBy not overwritable", upd.createdBy, "admin@example.com");
  check("activity logged", /status todo → in_progress/.test(upd.activity.at(-1).text) && /linked guide:man-overboard/.test(upd.activity.at(-1).text), upd.activity.at(-1).text);
  eq("PATCH empty title → 400", (await call("PATCH", `/api/admin/tickets/${created.id}`, env, admin, { title: "" })).status, 400);

  r = await call("POST", `/api/admin/tickets/${created.id}/comments`, env, admin, { text: "On it." });
  eq("comment added", (await r.json()).ticket.comments.at(-1).text, "On it.");
  eq("empty comment → 400", (await call("POST", `/api/admin/tickets/${created.id}/comments`, env, admin, { text: "" })).status, 400);
  eq("unknown ticket → 404", (await call("PATCH", "/api/admin/tickets/SIB-9999", env, admin, { status: "done" })).status, 404);
  eq("malformed id → 404", (await call("PATCH", "/api/admin/tickets/../config", env, admin, {})).status, 404);
  eq("GET on ticket id → 405", (await call("GET", `/api/admin/tickets/${created.id}`, env, admin)).status, 405);

  eq("DELETE → 200", (await call("DELETE", "/api/admin/tickets/SIB-1", env, admin)).status, 200);
  d = await (await call("GET", "/api/admin/tickets", env, admin)).json();
  check("deleted seed ticket is not re-imported", !d.tickets.some((t) => t.key === SEED[0].key) && d.tickets.length === SEED.length);

  r = await call("GET", "/api/admin/ontology", env, admin);
  check("ontology endpoint", r.status === 200 && (await r.json()).entities.length > 100);
}

// ── syncSeed unit ──
{
  const d = { seq: 0, tickets: [], imported: [] };
  check("sync imports new key", syncSeed(d, [{ key: "a", title: "A" }]) && d.tickets.length === 1);
  check("sync skips seen key", !syncSeed(d, [{ key: "a", title: "A again" }]));
  check("sync derives key from title", syncSeed(d, [{ title: "Hello World" }]) && d.imported.includes("hello-world"));
  check("sync ignores junk", !syncSeed(d, [null, {}, { key: "z" }]) && !syncSeed(d, "nope"));
  const full = { seq: MAX_TICKETS, tickets: Array.from({ length: MAX_TICKETS }, (_, i) => ({ id: `SIB-${i}` })), imported: [] };
  check("sync respects cap", !syncSeed(full, [{ key: "b", title: "B" }]));
}

// ── hardening (security review) ──
{
  check("protocol-relative page ref rejected", !isValidRef("page://evil.test", ontologyCatalog().refs));
  const env = { USERS: makeKV(), ADMIN_EMAIL: "admin@example.com" };
  const admin = await seedUser(env, "admin@example.com");
  const raw = (method, path, headers, body) => {
    const url = new URL(ORIGIN + path);
    return handleAuth(new Request(url, { method, headers: { Cookie: admin, ...headers }, body }), env, url);
  };
  eq("text/plain POST → 415", (await raw("POST", "/api/admin/tickets", { "Content-Type": "text/plain" }, JSON.stringify({ title: "x" }))).status, 415);
  eq("cross-origin POST → 403", (await raw("POST", "/api/admin/tickets", { "Content-Type": "application/json", Origin: "https://evil.test" }, JSON.stringify({ title: "x" }))).status, 403);
  eq("same-origin POST → 201", (await raw("POST", "/api/admin/tickets", { "Content-Type": "application/json", Origin: ORIGIN }, JSON.stringify({ title: "x" }))).status, 201);
  const id = (await (await call("GET", "/api/admin/tickets", env, admin)).json()).tickets.at(-1).id;
  eq("null comment body → 400", (await raw("POST", `/api/admin/tickets/${id}/comments`, { "Content-Type": "application/json" }, "null")).status, 400);
  eq("string POST body → 400", (await raw("POST", "/api/admin/tickets", { "Content-Type": "application/json" }, '"hi"')).status, 400);
  eq("array PATCH body → 400", (await raw("PATCH", `/api/admin/tickets/${id}`, { "Content-Type": "application/json" }, "[]")).status, 400);
  // Fill the board past the byte cap: the write is refused, not stored.
  let last;
  for (let i = 0; i < 700; i++) { last = await call("POST", "/api/admin/tickets", env, admin, { title: `big ${i}`, summary: "y".repeat(8000) }); if (last.status !== 201) break; }
  eq("oversized board → 413", last.status, 413);
  check("stored board stays under cap", env.USERS._map.get("tickets:v1").length <= 5_000_000);
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
