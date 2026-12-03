# Project guidance — Misericordia Hair Design

Apply the **STABLE** framework to all code work (see the `stable-app-development` skill):
Surgical & SOLID · Testable & Traceable · Architecture-Aligned & Available ·
Balanced for Bottlenecks · Low-Regression & Loosely Coupled · Expandable & Elastic.

- The audit and phased implementation plan live in `AUDIT-NOV-16-2026.md`.
  Future audits follow `AUDIT-MONTH-DATE-YEAR.md`.
- Work one plan item per commit/PR; write acceptance criteria first; tests ship with the fix.
- App code is in `web/` (Next.js 16, Firebase, Stripe, PayPal). Run from `web/`:
  `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:rules`, `npm run build`.
- Never claim a check passed unless it was run. Record baseline-red checks honestly.
- Do not change payment, auth, or Firestore/Storage rules without tests and a rollback note.
- **Start every session by reading `claudehandoff.md`** (state, workflow, what is left, gotchas), then the progress tracker at the end of `AUDIT-NOV-16-2026.md`. Update both, and `web/docs/runbook.md` when procedures change, in the same PR as the work.
- This repository is **public**: never commit secrets, keys, personal data or customer data.
- Push, open PRs and deploy (including rules) only when the owner asks. After "PR merged", verify with `gh pr view` before cleaning up branches.
