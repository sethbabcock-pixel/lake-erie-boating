// watchSummary (src/summary.js): the homepage map, chips, picker and nearby
// launches all show what this hands them, so an old GO must not survive here.
import assert from "node:assert/strict";
let now = 1e12, vis = "visible", timer = null, listener = null, passed = 0;
const q = [], MIN = 60000;
Date.now = () => now;
globalThis.document = { get visibilityState() { return vis; }, addEventListener: (_, f) => { listener = f; }, removeEventListener: () => { listener = null; } };
globalThis.setInterval = (f) => { timer = f; return 1; };
globalThis.clearInterval = () => { timer = null; };
const asked = [];
globalThis.fetch = (url, opts) => (asked.push(opts), 0) || new Promise((res, rej) => q.push({ res, rej }));
const ok = (r, level, at, skew = 0) => r.res({ ok: true, headers: new Headers({ date: new Date(now - skew).toUTCString() }), json: async () => ({ spots: [{ id: "a", level, windKt: 7, waveFt: 1 }], updatedAt: at && new Date(at).toISOString() }) });
const tick = () => new Promise((r) => setImmediate(r));
const t = (name, fn) => { fn(); passed += 1; console.log(`  ✓ ${name}`); };

const { watchSummary } = await import("../src/summary.js");
let state = null;
const stop = watchSummary((f) => { state = f(state); });
q.shift().rej(new Error("down")); await tick();
t("first load fails: empty, not loading forever", () => assert.deepEqual([...state], []));
now += 10 * MIN; timer(); ok(q.shift(), "GO", now); await tick();
const first = now;
t("recovers on the next refresh", () => assert.equal(state[0].level, "GO"));
now += 10 * MIN; timer(); q.shift().res({ ok: false }); await tick();
t("a failed refresh keeps the calls and their own date", () => { assert.equal(state[0].level, "GO"); assert.equal(state.madeAt, first); });
vis = "hidden"; timer();
t("a hidden tab doesn't fetch", () => assert.equal(q.length, 0));
vis = "visible"; listener(); const slow = q.shift(), slowAt = now;
now += 3 * MIN; listener(); ok(q.shift(), "NO-GO", now); await tick(); ok(slow, "GO", slowAt); await tick();
t("an older answer arriving late never replaces a newer NO-GO", () => assert.equal(state[0].level, "NO-GO"));
now += 10 * MIN; timer(); ok(q.shift(), "GO", now); await tick();
now += 121 * MIN; listener();
t("calls over 2 hours old lose their level and numbers at once", () => { assert.equal(state[0].level, null); assert.equal(state[0].windKt, null); });
q.shift().res({ ok: false }); await tick();
t("and stay that way while refreshes fail", () => assert.equal(state[0].level, null));
now += 10 * MIN; timer(); ok(q.shift(), "GO", 0); await tick();
t("calls with no date are treated as expired", () => assert.equal(state[0].level, null));
now += 10 * MIN; timer(); ok(q.shift(), "CAUTION", now); await tick();
t("a good refresh brings the calls back", () => assert.equal(state[0].level, "CAUTION"));
// The device's clock is wrong: the server's headers say how old the calls are.
for (const [name, skew] of [["3 hours fast", 180 * MIN], ["3 hours slow", -180 * MIN]]) {
  state = null; // a new visit
  now += 10 * MIN; timer(); ok(q.shift(), "GO", now - skew, skew); await tick();
  t(`clock ${name}: fresh calls show`, () => assert.equal(state[0].level, "GO"));
  now += 121 * MIN; listener();
  t(`clock ${name}: they still expire at 2 hours`, () => assert.equal(state[0].level, null));
  q.shift().res({ ok: false }); await tick();
  state = null;
  now += 10 * MIN; timer(); ok(q.shift(), "GO", now - skew - 125 * MIN, skew); await tick();
  t(`clock ${name}: calls already old on arrival don't show`, () => assert.equal(state[0].level, null));
}
t("never takes calls from the browser cache", () => assert.ok(asked.length && asked.every((o) => o?.cache === "no-store")));
stop();
t("cleans up", () => { assert.equal(timer, null); assert.equal(listener, null); });

const { checkComfort } = await import("../src/comfort.js");
const L = { maxWaveFt: 2, maxWindKt: 15 }, state2 = (...a) => checkComfort(...a)?.state ?? null;
t("comfort: no readings is unknown, never within", () => assert.equal(state2(L, null, null), "unknown"));
t("comfort: one limit unread is unknown", () => { assert.equal(state2(L, null, 1), "unknown"); assert.equal(state2(L, 5, null), "unknown"); });
t("comfort: over still shows when the other is missing", () => { assert.equal(state2(L, null, 5), "over"); assert.equal(state2(L, 25, null), "over"); });
t("comfort: within needs every limit read", () => { assert.equal(state2(L, 15, 2), "within"); assert.equal(state2({ maxWaveFt: 2 }, null, 1), "within"); });
t("comfort: no limits, no flag", () => { assert.equal(state2({}, 5, 1), null); assert.equal(state2(null, 5, 1), null); });
console.log(`${passed} passed, 0 failed`);
