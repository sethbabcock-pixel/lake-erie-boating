// Temporary: confirm issue #39's dead cams and look at candidate frames. Removed before the PR.
const UA = { headers: { "User-Agent": "Mozilla/5.0 (compatible; CamCheck/1.0)", "Accept-Language": "en-US,en" } };
const get = async (u) => { try { return await fetch(u, { ...UA, signal: AbortSignal.timeout(15000) }); } catch (e) { return { ok: false, status: e.name, text: async () => "", headers: new Headers() }; } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ids = [["DEAD? Traverse", null], ["DEAD? Sonesta", "taI7GiyvDxE"], ["DEAD? Valdez", "JsgsCLKnwB8"], ["DEAD? Marriott", "4CK0CsimBHs"], ["DEAD? Kahala", "TZAvviB_o-4"], ["DEAD? Packery", "5s6X2045OTs"],
  ["Packery A", "77Br5xmzRBY"], ["Packery B", "81CHMT174Vk"], ["Valdez A", "Ty1xRLvaftM"], ["Valdez B", "_T8Exi5fgIM"], ["Traverse A", "EtzcGicoy4I"], ["Traverse B", "8-V9uEqFLwE"], ["TomsWestBay", "hpTe1TLVc4I"], ["Marriott A", "YN_hKunSIg0"], ["Kahala A", "pbtR-UH7eP8"], ["Kahala B", "2HuG_3YF2fQ"]].filter((x) => x[1]);
const { CAMS } = await import("../src/cams.js"); const tc = CAMS.find((c) => /^Traverse City · W/.test(c.name)); if (tc?.yt) ids.unshift(["DEAD? Traverse", tc.yt]);
async function video(label, id) {
  const o = await get(`https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=${id}`); const j = o.ok ? await o.json().catch(() => ({})) : {};
  const w = await (await get(`https://www.youtube.com/watch?v=${id}`)).text();
  const live = /"isLiveNow":true/.test(w) ? "LIVE" : /"isLiveNow":false/.test(w) ? "ended" : "unknown";
  console.log(`VID|${label}|${id}|oembed ${o.status}|${live}|${j.author_name || ""}|${j.title || ""}`);
  if (o.ok) { const t = await get(`https://i.ytimg.com/vi/${id}/mqdefault_live.jpg`); const u = t.ok ? t : await get(`https://i.ytimg.com/vi/${id}/mqdefault.jpg`); if (u.ok) console.log(`IMG|${id}|${t.ok ? "live" : "static"}|${Buffer.from(await u.arrayBuffer()).toString("base64")}`); }
  await wait(1200);
}
const seen = new Set(ids.map((x) => x[1]));
for (const [l, id] of ids) await video(l, id);
for (const [l, c] of [["Packery channel", "UCrxFWEsUjk4f5YPfmahOs8Q"], ["Valdez channel", "UCDdKMhG5rebdT_PmpTdAm2w"], ["Radio Centre", "UCYWJbeYvOMDm6avN5GaRa3Q"]]) {
  const b = await (await get(`https://www.youtube.com/channel/${c}/streams`)).text(); const v = [...new Set([...b.matchAll(/"videoId":"([\w-]{11})"/g)].map((m) => m[1]))].slice(0, 5);
  console.log(`CHAN|${l}|${v.join(",")}`); for (const id of v) if (!seen.has(id)) { seen.add(id); await video(l + " stream", id); }
}
for (const p of ["https://cmgds.marine.usgs.gov/data/islaverde/", "https://www.portaransas.org/plan/webcam/", "https://portaransasmuseum.org/view-the-channel-with-the-preserves-new-webcam/", "https://packerysurfcam.com/"]) {
  const r = await get(p), b = await r.text(); console.log(`PAGE|${p}|${r.status}`);
  const u = new Set([...b.matchAll(/(?:src|href|data-src)=["']([^"']+)["']/gi)].map((m) => m[1]).filter((x) => /cam|youtu|embed|player|stream|snap|latest|\.jpe?g/i.test(x) && !/logo|\.css|\.js(\?|$)|facebook/i.test(x))); for (const x of [...u].slice(0, 40)) console.log("  " + x);
}
