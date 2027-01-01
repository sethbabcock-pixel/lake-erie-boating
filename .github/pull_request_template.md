## What and why
<!-- Ticket(s): SIB-n. One or two sentences on the change. -->

## What it touches
<!-- Paste the output of: node scripts/ontology.mjs --impact -->

## How it was verified
<!-- npm test / npm run build results, manual checks. -->

## Release gate (`/release-review <PR>`)
Merging to `main` deploys to production. Every box that applies must be ticked for the latest commit before the owner merges. Untick a box if code changes after its sign-off.

- [ ] **QA** (qa-engineer): SHIP
- [ ] **DevOps** (devops-sre): SHIP, rollback note recorded
- [ ] **Code review** (`/code-review`): important findings fixed
- [ ] **Security** (security-engineer): APPROVE, or N/A (no auth, payments, admin, user data, email, public endpoints, third-party scripts or workflow permissions)
- [ ] **Forecast & Safety** (marine-data-scientist): APPROVE, or N/A (nothing can move a verdict)
- [ ] **Design** (ux-designer): reviewed, or N/A (no user-facing UI)
- [ ] **Legal** (legal-compliance): reviewed, or N/A (no claims, disclaimers, privacy or ad/sponsor changes)
- [ ] **Owner go-ahead**: the owner merges
