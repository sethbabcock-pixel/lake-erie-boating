// Ask the ontology (src/ontology.js, src/feeds.js) who does what, or write the
// readable version. Agents use this to staff work instead of guessing.
//
//   node scripts/ontology.mjs --feed nws-grid     owner, reviewers, failure, fix
//   node scripts/ontology.mjs --area billing      owner, reviewers, feeds behind it
//   node scripts/ontology.mjs --agent devops-sre  everything an agent is assigned to
//   node scripts/ontology.mjs --write             regenerate docs/ONTOLOGY.md
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { AREAS, SOURCES, FEEDS, AGENTS, LOOPS, relations } from "../src/ontology.js";

export const DOC = new URL("../docs/ONTOLOGY.md", import.meta.url);
const ROLE = { input: "Verdict input", floor: "Can only add caution", display: "Display only", business: "Business" };
const list = (a) => (a && a.length ? a.join(", ") : "none");
const table = (head, rows) => [`| ${head.join(" | ")} |`, `|${head.map(() => "---").join("|")}|`, ...rows.map((r) => `| ${r.map((c) => String(c ?? "").replace(/\|/g, "\\|")).join(" | ")} |`)].join("\n");
const age = (m) => (m == null ? "not checked" : m >= 180 ? `${m / 60} h` : `${m} min`);

export function describeAgent(id) {
  const ref = `agent:${id}`;
  const by = {};
  for (const [from, rel, to] of relations()) {
    if (from === ref) (by[rel] ||= []).push(to);
    else if (to === ref) (by[rel === "is backed up by" ? "backs up" : rel === "escalates to" ? "settles disputes for" : rel] ||= []).push(from);
  }
  return by;
}

export function renderDoc() {
  const gaps = FEEDS.filter((f) => f.failsafe === "gap");
  const verdictFeeds = FEEDS.filter((f) => f.role !== "business"), business = FEEDS.filter((f) => f.role === "business");
  return `# Ontology: feeds, areas, teams and jobs

Generated from \`src/ontology.js\` and \`src/feeds.js\` by \`node scripts/ontology.mjs --write\`. Edit those, not this file: \`npm test\` fails if they disagree.

Every ticket links to these entities, and \`/admin#tickets\` → Ontology shows the open work on each one.

\`\`\`mermaid
flowchart LR
  source[Data source] --> feed[Data feed]
  feed -->|drives| area[Product area]
  agent[Agent] -->|owns / reviews| feed
  agent -->|owns / reviews| area
  loop[Recurring job] -->|watches| feed
  loop -->|watches| area
  agent -->|runs| loop
  ticket[Ticket] -->|links to| feed
  ticket -->|links to| area
\`\`\`

## Fail-safe gaps

**${gaps.length} of ${FEEDS.length} feeds** can leave a boater with a more permissive answer, or without a warning, when they fail. Evidence: \`docs/forecast/fail-safe-audit-2026-12.md\`.

${table(["Feed", "When it fails", "Ticket that fixes it"], gaps.map((f) => [f.label, f.onFailure, `\`${f.ticket}\``]))}

## Conditions and cam feeds

${table(["Feed", "Provides", "Role", "Trusted for", "Owner", "Reviewed by", "Watched by"], verdictFeeds.map((f) => [`**${f.label}**<br>\`${f.id}\``, f.provides + (f.seasonal ? " (many lake buoys are out November to April)" : ""), ROLE[f.role], f.role === "display" && f.limitMin == null ? "n/a" : age(f.limitMin), f.owner, list(f.reviewers), f.probe ? `Feed health: \`${f.probe}\`` : f.watch]))}

## Business feeds

${table(["Feed", "Provides", "If it fails", "Owner", "Reviewed by", "Watched by"], business.map((f) => [`**${f.label}**<br>\`${f.id}\``, f.provides, f.onFailure, f.owner, list(f.reviewers), f.watch]))}

Planned, not connected: ${list(SOURCES.filter((s) => s.planned).map((s) => s.label))}.

## Product areas

${table(["Area", "Covers", "Owner", "Must review changes", "Feeds behind it"], AREAS.map((a) => [`**${a.label}**<br>\`${a.id}\``, a.desc, a.owner, list(a.reviewers), list(FEEDS.filter((f) => f.areas.includes(a.id)).map((f) => f.label))]))}

QA, DevOps and code review sign off on every PR in addition to these.

## How the agents are assigned to each other

${table(["Agent", "Team", "Owns", "Reviews", "Backup", "Escalates to"], AGENTS.filter((a) => a.id !== "owner").map((a) => {
    const d = describeAgent(a.id);
    const areas = (rel) => list((d[rel] || []).filter((r) => r.startsWith("area:") || r.startsWith("loop:")).map((r) => r.slice(5)));
    const feeds = (d.owns || []).filter((r) => r.startsWith("feed:")).length;
    return [`**${a.id}**`, a.team, areas("owns") + (feeds ? ` + ${feeds} feed${feeds > 1 ? "s" : ""}` : ""), areas("reviews"), a.backup || "none: work waits", a.escalatesTo];
  }))}

Three agents have no backup on purpose. Safety, security and legal sign-off waits for that reviewer or goes to the owner.

## Recurring jobs

${table(["Job", "Runs", "On", "Status", "Owner", "Watches", "Broken if silent for"], LOOPS.map((l) => [`**${l.label}**<br>\`${l.file}\``, l.cadence, { "cloudflare-cron": "Cloudflare", "github-actions": "GitHub Actions", claude: "Claude schedule" }[l.runner], l.status === "live" ? "live" : "ready, owner switches on", l.owner, l.watches.map((w) => w.split(":")[1]).join(", "), `${l.maxGapHours} h`]))}
`;
}

function main([flag, id]) {
  if (flag === "--write") { writeFileSync(DOC, renderDoc()); console.log("Wrote docs/ONTOLOGY.md"); return; }
  if (flag === "--agent" && AGENTS.some((a) => a.id === id)) {
    for (const [rel, refs] of Object.entries(describeAgent(id))) console.log(`${rel}: ${refs.join(", ")}`);
    return;
  }
  const e = flag === "--feed" ? FEEDS.find((f) => f.id === id) : flag === "--area" ? AREAS.find((a) => a.id === id) : null;
  if (!e) { console.error("Usage: node scripts/ontology.mjs --feed <id> | --area <id> | --agent <id> | --write"); process.exitCode = 1; return; }
  const watchers = LOOPS.filter((l) => l.watches.some((w) => w === `${flag.slice(2)}:${id}` || w === `source:${e.source}`)).map((l) => l.id);
  console.log(JSON.stringify({ ...e, ...(flag === "--area" ? { feeds: FEEDS.filter((f) => f.areas.includes(id)).map((f) => f.id) } : {}), watchedBy: watchers, ownerBackup: AGENTS.find((a) => a.id === e.owner)?.backup }, null, 1));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2));
