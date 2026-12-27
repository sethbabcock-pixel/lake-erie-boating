---
description: Take the top unblocked roadmap item from spec to a release-gated PR
argument-hint: [ticket key or SIB id, optional]
---

Move one piece of the roadmap forward. Requested item (may be empty): $ARGUMENTS

1. **Respect the WIP limit.** List open PRs. If **two or more** agent PRs are waiting, build nothing new: finish those instead (failing CI, merge conflicts, release-gate findings), then report which ones only need the owner. A pile of unmerged PRs is worse than a slow week.
2. **Check the error budget.** If `docs/ops/reliability-plan.md` says the budget is spent, or an `uptime` or `feed-health` issue is open, the only allowed work is reliability or safety.
3. **Pick.** Use the requested item, or the highest item in `docs/product/ROADMAP.md` → Now that isn't blocked on the owner. Skip anything with an open or merged PR that names its key. Every fourth item built should be from the debt or design burn-down, so it never starves.
4. **Staff it from the ontology.** `node scripts/ontology.mjs --area <id>` prints the owner and the required reviewers for the area or feed being touched. Use those, not a guess.
5. **Build** with `/ship-feature` on a fresh `claude/<key>` branch: spec with acceptance criteria → build → tests. Keep to one ticket. Things found along the way become seed tickets.
6. **Gate.** Open the PR, name the ticket key in the title, run `/release-review <PR>`, and fix what it finds.
7. **Report** in under 10 lines: the ticket, what changed for boaters, the PR link, the gate result, and the single decision needed from the owner.

Never merge, push to `main`, enable auto-merge, send email, spend money or change prices.
