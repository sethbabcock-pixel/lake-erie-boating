# How we work

The operating model for shouldiboat.com: one roadmap, one ticket board, short chats.

## The three artifacts
| What | Where | Owner |
|---|---|---|
| Roadmap (Now / Next / Later / Not doing) | `docs/product/ROADMAP.md` | product-manager, approved by the owner |
| Tickets (SIB-n) | `/admin#tickets`, seeded from `docs/product/backlog-seed.json` | whoever is named as owner on the ticket |
| Ontology (what a ticket can link to, who owns it, who reviews it) | `src/ontology.js` and `src/feeds.js`, readable in `docs/ONTOLOGY.md`; spots, buoys and guides added by `functions/tickets.js` | product-manager; feeds: marine-data-scientist |

## Tickets
- Every piece of work gets a ticket. It has a **track**, a **priority**, an **owner agent**, and **links** to the ontology entities it touches: area, region, water, spot, buoy, guide, source, feed, loop, agent, pr:N, issue:N, page:/path.
- Priorities:
  - **P0**: safety, money or security is broken now. Fix it this week.
  - **P1**: in the current roadmap window.
  - **P2**: in the next window.
  - **P3**: someday.
- Status flow: Backlog → To do → In progress → In review → Done. Use **Blocked** when the ticket is waiting on the owner or something outside the team, and say what it's waiting on in a comment.
- The **Ontology** tab in admin shows the open tickets against each region, spot, data source, team or page. Click an entity to filter the board to it.

## Opening a ticket from a chat
Claude sessions can't sign in to admin, so they open tickets through the repo:
1. Append an entry to `docs/product/backlog-seed.json` with a unique `key`, a `title`, and the `type`, `priority`, `status`, `track`, `owner`, `summary` and `links` fields.
2. Merge it to `main`. On the next board load it appears as a new SIB-n ticket.
3. Each key is imported once. After that, the admin copy is the source of truth: editing or deleting the ticket in admin is never overwritten by the file.

`npm test` (scripts/test-tickets.mjs) fails if a seed entry links to an entity that doesn't exist or reuses a key.

## Release gate: who signs off before production
Merging to `main` deploys to production, so every PR runs `/release-review <PR>` before the owner merges. Reviewers sign off on a specific commit. If the code changes afterwards, the affected reviewers look again.

| Reviewer | Required when | Verdict |
|---|---|---|
| qa-engineer | always | SHIP / BLOCK |
| devops-sre | always (deploy risk, quotas, rollback note) | SHIP / BLOCK |
| `/code-review` | always | important findings fixed |
| security-engineer | auth, payments, admin routes, user data, email, new public endpoints, third-party scripts, workflows with write permissions | APPROVE / CHANGES REQUESTED |
| marine-data-scientist | anything that can move a verdict, thresholds, data sources, forecast copy | APPROVE / CHANGES REQUESTED (veto) |
| ux-designer | user-facing UI | reviewed |
| legal-compliance | safety, privacy or marketing claims, disclaimers, ads/affiliate/sponsor rendering | reviewed |
| **owner** | always: the final go, and the merge | merges |

Any BLOCK or CHANGES REQUESTED stops the merge until it's fixed and re-reviewed. Non-blocking items become tickets. The gate's result is posted on the PR as a `Release gate` comment, and the PR template's checklist is ticked.

## Leftovers from a PR
Put small follow-ups in `docs/product/FOLLOW-UPS.md`, not in the roadmap. Anything that could make a verdict too permissive becomes a ticket straight away.

## Changing a data feed
Add or change the feed in `src/feeds.js` in the same PR as the code, then run `node scripts/ontology.mjs --write`. `npm test` fails if the Worker calls a host that isn't listed, a verdict feed has no probe or safety review, or a fail-safe gap has no ticket. To see who to involve: `node scripts/ontology.mjs --feed <id>` or `--area <id>`.

## Keeping chats tight
- One chat, one ticket (or one small batch). Start with the ticket id, e.g. "Work SIB-8".
- If something new comes up mid-chat, open a ticket for it rather than expanding scope.
- End every chat with: what shipped, the PR link, and the tickets opened or closed.

## Cadence
- **Daily** (`/ops-watch`): reliability check, triage of open alerts.
- **Tuesday and Thursday** (`/build-next`): the top unblocked item, from spec to reviewed PR.
- **Monthly** (`/discovery`): feedback, competitors and UX, at most three roadmap changes.
- **Weekly** (`/weekly-review`): re-rank Now, close Done, move Blocked items to the owner.
- **Each window boundary**: product-manager rewrites ROADMAP.md and seeds the tickets for the next window.
