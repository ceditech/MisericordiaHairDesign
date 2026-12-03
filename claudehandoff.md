# Claude handoff — Misericordia Hair Design

Last updated: 3 December 2026 (second session: domain and `www` connected, all eight secrets created, Stripe moved to the sandbox account, release plan).
**This repository is public. Never put secrets, keys, PINs, customer data or personal details in this file or anywhere in git.**

## 1. How to resume (read in this order)

1. This file.
2. `CLAUDE.md` (project rules).
3. `AUDIT-NOV-16-2026.md`: the audit, the phased plan, and at the end the **Progress tracker** (every merged PR, phase status).
4. `web/docs/runbook.md` (deploy, secrets, domain, rules, go-live) and `web/README.md`.
5. `git log --oneline -20` on `feature/misericordia-hd`.

First commands in a new session (from the repo root):

```
git status -sb
git branch --show-current            # expect feature/misericordia-hd
git pull --ff-only
gh pr list --repo ceditech/MisericordiaHairDesign --state open
git ls-remote --heads origin deploy/first-rollout
```

## 2. The project in one paragraph

A booking and shop site for **Misericordia Hair Designs**, a hair-braiding business in Dallas, TX. App code is in `web/` (Next.js 16, React 19, TypeScript, Tailwind v4, Firebase client + admin, Stripe, PayPal, Vitest). Integration branch: `feature/misericordia-hd` (GitHub repo `ceditech/MisericordiaHairDesign`, **public**). `main` is behind it and is the intended production branch. Work follows the STABLE framework in `CLAUDE.md`.

## 3. How the owner wants to work (workflow contract)

- **Risky items** (auth, payments, rules, deploys): plan read-only first, wait for approval ("Yes, do it", "Yes, plan it", "Yes, fix it").
- **One plan item per branch and PR**, branched from `feature/misericordia-hd`. **Tests first**: write the test, run it against the old code to see it fail, then fix. Never claim a check passed unless it was run; say plainly what was not verified.
- **Push and open the PR only when the owner says "Push and open PR".** After opening: bind the PR (`mcp__ccd_pr__bind_pr`), ask whether to turn on Auto-fix, then `mcp__ccd_pr__set_monitor` with `auto_fix: true`. PR bodies end with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`. Commit messages end with the `Co-Authored-By: Claude ...` line given by the session.
- **When the owner says "PR merged": verify with `gh pr view N --json state,mergedAt` first** (they said it prematurely three times, and once a follow-up commit was pushed after the merge). If MERGED: `git checkout feature/misericordia-hd`, `git pull --ff-only`, `git branch -D <branch>`. If still open: report state and CI, touch nothing.
- **Deploys, rules deploys and other outward actions only on an explicit go-ahead.** Do not read `.env.local`. Never enter or ask for secret values in chat; the owner types them into `firebase apphosting:secrets:set`.
- Desktop app: start work turns with `update_plan`, end them with `wrap_up`, then write the closing message.
- **Checks to run from `web/`** before any commit: `rm -rf .next/types`, `npm run typecheck`, `npm run lint:gate`, `npm test`, `npm run build`. `npm run test:rules` runs only in CI (see gotchas).

## 4. Where things stand (2 Dec 2026)

**Repo.** All work through PR #70 (plus this docs PR) is merged into `feature/misericordia-hd`. `feature/misericordia-hd` is about 146 commits ahead of `main` and merges cleanly. The release PR into `main` has **not** been opened.

**Firebase project: `misericordiahairdesign`** (the old `dedesbraids-site` project is retired and must not reappear; a test enforces it). Web config, `.firebaserc` (`default` and `prod` both point at it) and `apphosting.yaml` agree (tests enforce it). Blaze billing is on.

| Area | State |
|---|---|
| Firestore + Storage rules and indexes | **Deployed and verified** to match the repo on 2 Dec 2026 (the old unsafe rules are gone) |
| Firestore data | The project already holds data (affiliates, blogPosts, bookingDrafts, bookings, braidAddons, codes, commissions, contactMessages, customers, emailSenders, mail, paymentEvents, presets, products, promoUsages, reviews, shopOrders, styles, users). No records were read. |
| Authentication | Google and Email/Password enabled. Authorized domains: the default Firebase ones, the `hosted.app` address, `misericordiahairdesign.com`, `www.misericordiahairdesign.com` |
| App Hosting backend | `misericordia-web`, region `us-central1`, root directory `web`, **live branch `deploy/first-rollout`** with automatic rollouts ON |
| Live site | `https://misericordia-web--misericordiahairdesign.us-central1.hosted.app`. First rollout succeeded; pages return 200; image resizing verified (a 2.4 MB PNG comes back as a 22-78 KB WebP; other buckets refused). Server features that need secrets return 500 (expected). |
| Secrets | **All eight created** (3 Dec 2026). `STRIPE_WEBHOOK_SECRET` is pinned at **version 2** (version 1 did not match the endpoint: every delivery got 400 "Webhook signature error"); the other seven at version 1, ENABLED, backend access granted. Values were typed by the owner; whether each value is right is only proven by the smoke tests after the release. `deploy/first-rollout` still has the bindings commented out. |
| Google OAuth (Connect Gmail) | Gmail API enabled. Consent screen: External, **In production** (Testing would expire refresh tokens after 7 days), not verified (the owner sees the "unverified app" notice once; no review needed for one user). Scopes `gmail.send`, `userinfo.email`. Web client "Misericordia web" with redirect `https://misericordiahairdesign.com/api/admin/email/callback`. Do not reuse Firebase's auto-created web client. |
| Domain `misericordiahairdesign.com` | Bought through the owner's reseller (CediTech panel, OrderBox platform). Name servers set to `webtechnopro.{earth,mars,mercury,venus}.orderbox-dns.com`. DNS records (A, TXT, certificate CNAME) are published and Google DNS returns them. Both `misericordiahairdesign.com` and `www.misericordiahairdesign.com` are Connected (3 Dec 2026). HTTPS and image resizing verified; `www` redirects (302) to the main domain and keeps path and query. Some local PCs resolve the domain to 127.0.0.1 from a stale cache; test with `curl --resolve` if so. |
| Payments | Test mode: `PAYPAL_MODE: "sandbox"`, Stripe publishable key is `pk_test_...` (a test enforces they agree). **Stripe account: the `MHDESIGNS sandbox` (`acct_1Ui1x1...`)**; the old `TCwm...` account is retired and a test rejects its key. Test webhook endpoint `we_1UiOMUHVqOovNgvXD9ebXPeZ` points at `https://misericordiahairdesign.com/api/stripe/webhook` (3 events); it only works after the release to `main`. |

**Branch `deploy/first-rollout` is a deploy vehicle only. Never merge it.** It equals `feature/misericordia-hd` plus a commit that comments out the secret bindings. Its history also holds cherry-picks of the two build fixes (already merged normally as #67 and #68).

## 5. What is done

Everything in the audit's Phases 0-10 that could be done in code is merged; see the **Progress tracker** in `AUDIT-NOV-16-2026.md` for the full PR ledger (#1-#68). Highlights since the last summary:

- Phase 9 refactors (booking page, checkout page, `ownerService` split) with characterization tests.
- Phase 10: `getAppUrl()`, contact details only in `src/content/legal.ts`, super admin and owner notification emails from `src/lib/config/adminEmails.ts`, Gmail redirect, PayPal mode and `CRON_SECRET` binding, project switch.
- `AppImage` (lazy, resized, short fade) now used for every picture; no lint rule disabled; a test forbids raw `<img>`.
- Security fixes found on the way: owner allowlist in `firestore.rules` now needs a **verified** email (old and test addresses removed); dashboard page gate accepts verified super admins and the `admin` role; `?demo=true` bypass removed; owner receipt email linked to a 404 page.
- Lint: CI gate has 0 errors; full `npm run lint` has 6 errors, all `any` in the legacy owner tabs (`components/Owner/*`).
- Tests: about 591 unit tests; CI has a `quality` job and a `rules` job.

## 6. What is left, in order

**A. Domain: done** (3 Dec 2026), see section 4.

**B. Secrets: done** (3 Dec 2026). For reference, where each value comes from (owner types each value; `npx firebase-tools apphosting:secrets:set NAME --project misericordiahairdesign`, answer Production and Yes to backend access, No to editing `apphosting.yaml`):

| Secret | Where the value comes from |
|---|---|
| `CRON_SECRET` | a long random value the owner generates |
| `FIREBASE_SERVICE_ACCOUNT_KEY` | a service account key for this project (Firebase console → Project settings → Service accounts); keep the file outside the repo; `node scripts/gen-env-key.js <path>` prints the `.env.local` line |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | OAuth client in this Google Cloud project, used by "Connect Gmail"; register `https://misericordiahairdesign.com/api/admin/email/callback` as an authorized redirect URI |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Stripe **test** mode first; webhook endpoint `https://misericordiahairdesign.com/api/stripe/webhook`, events `checkout.session.completed`, `payment_intent.succeeded`, `payment_intent.payment_failed` |
| `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET` | PayPal **sandbox** app first |

Check all eight: `npx firebase-tools apphosting:secrets:describe NAME --project misericordiahairdesign` for each name pinned in `apphosting.yaml`.

**C. Release to `main`: done 3 Dec 2026** (#72 merged as a merge commit, live branch switched to `main` with automatic rollouts off, rollout of `351203f` succeeded; pages, availability API (200), images and `www` verified). The first Stripe test payment (shop order `#0FD4B5`, $38.82) was paid in Stripe but stuck at `pending_payment` because of the webhook secret; fixed by the `@2` pin and trimming the secret. **After that fix reaches `main` and is rolled out: Resend the `checkout.session.completed` delivery in Stripe and check the order turns paid; then the PayPal sandbox test; then delete `deploy/first-rollout`.** Original plan, for reference: Checked 3 Dec 2026: the feature branch merges cleanly into `main` (the 2 `main`-only commits are old merges of #3 and #4, already contained); CI runs on the PR; `main` has no branch protection, so wait for green CI by hand.
1. Open a PR `feature/misericordia-hd` → `main` ("Release: audit remediation"), wait for `quality` and `rules`, merge with a **merge commit** (not squash).
2. Owner, console: App Hosting → `misericordia-web` → Settings → Deployment → live branch `main`, automatic rollouts **OFF** at first. If no rollout starts, on the owner's go-ahead: `npx firebase-tools apphosting:rollouts:create misericordia-web --git-branch main --project misericordiahairdesign`.
3. Smoke test: rollout succeeds; pages 200 on the domain; the availability API returns 200 (was 500 without the service account); image resizing and the `www` redirect still work; one Stripe test checkout (card 4242...) and one PayPal sandbox payment, and the Stripe webhook is received (a wrong `STRIPE_WEBHOOK_SECRET` shows as signature errors in the logs).
4. Rollback: App Hosting → Rollouts → roll back to the last `deploy/first-rollout` rollout, or switch the live branch back. Only after a good rollout, delete `deploy/first-rollout`.

**D. After the first full rollout:** sign in at `/login` with the owner's Gmail, then in Firestore set `role: "owner"` on that user's `users` document (the Storage rules check only the stored role, not the email list, so dashboard image uploads need it). Check the first dashboard upload (Storage rules read Firestore; if refused, a Google permission for the Firebase Rules service may be needed). Check which `users` records have `owner`/`admin`/`assistant` (old rules let anyone set their own role). Confirm `sales@edxstore.com` is verified in Authentication, or it loses data access through the rules allowlist. Create the reminders scheduler (runbook). Run `npx tsx scripts/scrub-draft-passwords.ts` (dry run first; needs `.env.local` pointing at the new project and a service account key). Update the local `.env.local` to the new project's values.

**E. Go live with payments.** Follow "Go live with payments" in the runbook. Blocked on the owner providing the `pk_live_...` publishable key (public) and creating new secret versions; then prepare `PAYPAL_MODE: "live"`, the key and the version pins (a test checks PayPal mode and Stripe key agree), and test with one small real payment per provider, refunded.

**F. Backlog / needs an owner decision.**
- Phase 7.4: remove the legacy owner dashboard (also clears the 6 lint errors).
- App Check or reCAPTCHA; password kept in the `dedes_booking_draft` session storage (design decision; the key name is intentionally unchanged).
- Shrink owner-uploaded photos at upload time (originals are about 2.4 MB).
- At least 4 built-in product photo links in `src/data/products.ts` return 404 (check the live Products page; upload real photos or send replacements).
- `lint` leftovers: shop checkout `useEffect` dependency warning; icon fonts via `next/font`.
- Remove `sales@edxstore.com` from the super admin defaults (`src/lib/config/adminEmails.ts`) and from `isOwnerEmail()` in `firestore.rules` once the Gmail account is proven; the Gmail **sender** identity stays on `sales@edxstore.com` on purpose (stored OAuth tokens are keyed by it).
- A separate staging project (none exists; `main` = production).
- Confirm the Central time zone, owner/assistant staff list, and `braidPresets` orphan documents.

## 7. Gotchas (tools and environment)

- Windows + Git Bash. Many files are CRLF: edit through Python that normalizes `\r\n` and restores it, or the Edit tool. New LF files only produce harmless warnings.
- **In Bash tool commands, double backslashes collapse to one.** Python escapes like `\b` then become control characters. Put regexes in files with the Write tool, or build them with `chr(92)`.
- `rm -rf .next/types` before `npm run typecheck`.
- **The Firestore emulator does not start on the owner's machine** (Java networking error), so `npm run test:rules` only runs in CI. Wait for the `rules` job to be green before deploying rules.
- **App Hosting replaces `next.config.ts` during its build.** Nothing may import `next.config` (a guard test fails if so), and `images.unoptimized: false` must stay (a test enforces it) or the resizer returns 404.
- A bound secret that does not exist fails the whole rollout. Do not merge `deploy/first-rollout`.
- Firebase MCP: needs `npx firebase-tools login --reauth`; its project dir and active project were set to this repo and `default` (from `.firebaserc`). It showed a different folder and the old project until that was done.
- A dev server may already be running on port 3000 ("Another next dev server is already running"): reuse it. `.claude/launch.json` is not tracked; create it temporarily if a preview is needed and delete it afterwards.
- Vitest runs in node by default; `.tsx` tests opt in to jsdom with `// @vitest-environment jsdom`.
- `gh`: PR checks are `quality` and `rules`.

## 8. Decisions on record (owner)

Shop tax 8.25% + flat $15 shipping; bookings are not taxed (Texas); `AFFILIATE10` retired, affiliate codes live in Firestore `codes`; Firestore `products` is the source of truth; booking deposit rule ($50 + add-on deposits) unchanged; customer email is the owner's Gmail address (`CONTACT_EMAIL` in `src/content/legal.ts`); super admins are the owner's Gmail and `sales@edxstore.com` (for now); owner notification emails go to the Gmail address unless `OWNER_NOTIFICATION_EMAIL` is set; production domain is `misericordiahairdesign.com`; the app runs on the `misericordiahairdesign` Firebase project only.

## 9. Verification evidence

- Every PR was checked with typecheck, `lint:gate`, tests and build before it was pushed, and CI (`quality`, `rules`) was green on each merge.
- Image box sizes were compared before and after in a local browser for the style, shop, home, blog and preview pages.
- Live checks on 2 Dec 2026: pages 200; `/_next/image` returns WebP with a year-long cache and refuses other buckets (400); availability API returns 500 without the service account secret (expected); DNS answers from Google and Cloudflare and from the DNS host's own servers matched the records Firebase asked for.
- **Not verified:** the owner dashboard screens (need a sign-in), Google sign-in on the new project, phone widths and light mode for the preview pages, real Stripe/PayPal payments, the reminders scheduler.
