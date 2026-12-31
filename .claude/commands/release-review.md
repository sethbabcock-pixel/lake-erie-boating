---
description: Release gate — the dev team reviews a PR and signs off before anything reaches production
argument-hint: <PR number>
---

Run the release gate on pull request #$ARGUMENTS. Merging to `main` deploys to production (Cloudflare Workers Builds), so nothing merges without this gate recorded on the PR. You coordinate the gate. The owner gives the final go and does the merge. You never merge.

1. **Scope.** Get the diff with `gh api repos/{owner}/{repo}/pulls/$ARGUMENTS -H 'Accept: application/vnd.github.diff'`. On the PR branch, run `node scripts/ontology.mjs --impact`: it lists the promises at stake and the sign-offs the changed files need. Add anyone the table in `docs/product/HOW-WE-WORK.md` → "Release gate" requires for this change. Skip a listed reviewer only with a reason in the gate comment, and never skip Forecast & Safety when the "Never told GO when we don't know" promise is at stake and code changed.
2. **Reviews, in parallel.** Give each reviewer the PR number and the diff. Each one returns findings and exactly one verdict line.
   - Always: **qa-engineer** (runs `npm test` and `npm run build`, checks coverage of the risky paths: SHIP or BLOCK), **devops-sre** (deploy risk, Cloudflare/KV quota, rollback plan: SHIP or BLOCK), and an independent code review (`/code-review` at medium on the PR).
   - When it applies: **security-engineer** (auth, payments, admin routes, user data, email, new public endpoints, third-party scripts, workflows with write permissions: APPROVE or CHANGES REQUESTED), **marine-data-scientist** (anything that can move a verdict, thresholds, data sources, forecast copy: APPROVE or CHANGES REQUESTED, with veto), **ux-designer** (user-facing UI: an accessibility and UX pass), **legal-compliance** (safety, privacy or marketing claims, disclaimers, ads/affiliate/sponsor rendering).
3. **Fix and re-review.** Fix every BLOCK, CHANGES REQUESTED and important code-review finding on the PR branch, then re-run the reviewer that raised it on the new commit. A sign-off counts only for the commit it reviewed. If code changes after a sign-off, re-run that reviewer, or record why the change doesn't touch their area.
4. **Record it.** Post one PR comment headed `Release gate`: a table of reviewer → verdict → reviewed commit, the fixes made, open non-blocking items (as tickets in `docs/product/backlog-seed.json`), and the rollback note from devops-sre. End it with the standard Claude Code footer. Tick the matching boxes in the PR description's sign-off checklist.
5. **Hand off.** Tell the owner in chat whether the gate is green or blocked, in one short paragraph with the PR link, and ask for the go-ahead to merge. Don't merge, enable auto-merge, or push to `main` yourself.
