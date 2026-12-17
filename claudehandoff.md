# Claude handoff — Misericordia Hair Design

Last updated: 5 December 2026 (section 6D done: Gmail reconnected, staff roles audited, reminders fixed and scheduled, dashboard upload proven, legacy draft passwords scrubbed; test orders refunded; stock-field fix released as #84; demo data removed from the live database, #86/#87). Next: the owner decisions in section 6F, then 6E (go live with payments) once the live keys are ready.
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
git log --oneline -1 origin/main      # what is live (rollouts are started by hand)
```

## 2. The project in one paragraph

A booking and shop site for **Misericordia Hair Designs**, a hair-braiding business in Dallas, TX. App code is in `web/` (Next.js 16, React 19, TypeScript, Tailwind v4, Firebase client + admin, Stripe, PayPal, Vitest). Integration branch: `feature/misericordia-hd` (GitHub repo `ceditech/MisericordiaHairDesign`, **public**). `main` is the **production branch**: App Hosting deploys it (automatic rollouts off). Work goes into `feature/misericordia-hd` first, then a release PR into `main`. Work follows the STABLE framework in `CLAUDE.md`.

## 3. How the owner wants to work (workflow contract)

- **Risky items** (auth, payments, rules, deploys): plan read-only first, wait for approval ("Yes, do it", "Yes, plan it", "Yes, fix it").
- **One plan item per branch and PR**, branched from `feature/misericordia-hd`. **Tests first**: write the test, run it against the old code to see it fail, then fix. Never claim a check passed unless it was run; say plainly what was not verified.
- **Push and open the PR only when the owner says "Push and open PR".** After opening: bind the PR (`mcp__ccd_pr__bind_pr`), ask whether to turn on Auto-fix, then `mcp__ccd_pr__set_monitor` with `auto_fix: true`. PR bodies end with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`. Commit messages end with the `Co-Authored-By: Claude ...` line given by the session.
- **When the owner says "PR merged": verify with `gh pr view N --json state,mergedAt` first** (they said it prematurely three times, and once a follow-up commit was pushed after the merge). If MERGED: `git checkout feature/misericordia-hd`, `git pull --ff-only`, `git branch -D <branch>`. If still open: report state and CI, touch nothing.
- **Deploys, rules deploys and other outward actions only on an explicit go-ahead.** Do not read `.env.local`. Never enter or ask for secret values in chat; the owner types them into `firebase apphosting:secrets:set`.
- Desktop app: start work turns with `update_plan`, end them with `wrap_up`, then write the closing message.
- **Checks to run from `web/`** before any commit: `rm -rf .next/types`, `npm run typecheck`, `npm run lint:gate`, `npm test`, `npm run build`. `npm run test:rules` runs only in CI (see gotchas).

## 4. Where things stand (5 Dec 2026)

**Repo.** All work through PR #88 is merged. `main` was released six times on 3-5 Dec 2026 (#72 audit remediation, #74 webhook fix, #77 Gmail callback, #79 reminders date, #84 stock field and docs #80-#82, #87 demo-data injection removed and docs #85) and equals `feature/misericordia-hd` apart from docs #88 and the "Show Seed Data" switch removal (both go with the next release). `deploy/first-rollout` was deleted (its build fixes were already on `main` as #67 and #68).

**Firebase project: `misericordiahairdesign`** (the old `dedesbraids-site` project is retired and must not reappear; a test enforces it). Web config, `.firebaserc` (`default` and `prod` both point at it) and `apphosting.yaml` agree (tests enforce it). Blaze billing is on.

| Area | State |
|---|---|
| Firestore + Storage rules and indexes | **Deployed and verified** to match the repo on 2 Dec 2026 (the old unsafe rules are gone) |
| Firestore data | The project already holds data (affiliates, blogPosts, bookingDrafts, bookings, braidAddons, codes, commissions, contactMessages, customers, emailSenders, mail, paymentEvents, presets, products, promoUsages, reviews, shopOrders, styles, users). Only the two test orders below and one `products` document were read. |
| Authentication | Google and Email/Password enabled. Authorized domains: the default Firebase ones, the `hosted.app` address, `misericordiahairdesign.com`, `www.misericordiahairdesign.com` |
| App Hosting backend | `misericordia-web`, region `us-central1`, root directory `web`, **live branch `main`, automatic rollouts OFF**. Deploy after a release PR: `npx firebase-tools apphosting:rollouts:create misericordia-web --git-branch main --force --project misericordiahairdesign` (only on the owner's go-ahead). Rollback: App Hosting → Rollouts → roll back. |
| Live site | `https://misericordiahairdesign.com` (also the `hosted.app` address), serving `main` at `bf27850` (revision `misericordia-web-build-2026-12-05-001`, 100% of traffic; earlier revisions kept for rollback). Verified 3-5 Dec 2026: pages 200, availability API 200 (service account works), image resizing, `www` redirect, Stripe webhook signature check, Gmail sending, reminders scheduler run, dashboard image upload, stock limit enforced at checkout, demo-data route gone (404). |
| Secrets | **All eight created** (3 Dec 2026). `STRIPE_WEBHOOK_SECRET` is pinned at **version 2** (version 1 did not match the endpoint: every delivery got 400 "Webhook signature error"); the other seven at version 1, ENABLED, backend access granted. Values were typed by the owner. **All eight proven in production on 3 Dec 2026:** service account (availability API), Stripe secret key and webhook secret v2 (test payment), PayPal client id and secret (test payment), `GOOGLE_CLIENT_*` (Gmail reconnect and a sent email), `CRON_SECRET` (scheduler run accepted). |
| Google OAuth (Connect Gmail) | Gmail API enabled. Consent screen: External, **In production** (Testing would expire refresh tokens after 7 days), not verified (the owner sees the "unverified app" notice once; no review needed for one user). Scopes `gmail.send`, `userinfo.email`. Web client "Misericordia web" with redirect `https://misericordiahairdesign.com/api/admin/email/callback`. Do not reuse Firebase's auto-created web client. |
| Domain `misericordiahairdesign.com` | Bought through the owner's reseller (CediTech panel, OrderBox platform). Name servers set to `webtechnopro.{earth,mars,mercury,venus}.orderbox-dns.com`. DNS records (A, TXT, certificate CNAME) are published and Google DNS returns them. Both `misericordiahairdesign.com` and `www.misericordiahairdesign.com` are Connected (3 Dec 2026). HTTPS and image resizing verified; `www` redirects (302) to the main domain and keeps path and query. Some local PCs resolve the domain to 127.0.0.1 from a stale cache; test with `curl --resolve` if so. |
| Payments | Test mode: `PAYPAL_MODE: "sandbox"`, Stripe publishable key is `pk_test_...` (a test enforces they agree). **Stripe account: the `MHDESIGNS sandbox` (`acct_1Ui1x1...`)**; the old `TCwm...` account is retired and a test rejects its key. Test webhook endpoint `we_1UiOMUHVqOovNgvXD9ebXPeZ` points at `https://misericordiahairdesign.com/api/stripe/webhook` (3 events). **Both providers verified end to end in test mode on 3 Dec 2026:** Stripe order `#0FD4B5` ($38.82, webhook 200 after the v2 fix) and PayPal order `#7229CC` ($21.65, captured on return) are `paid`. Emails for those two test orders failed with Gmail `unauthorized_client` (the stored token belonged to the old OAuth client) and are not re-sent. **Gmail was reconnected on 3 Dec 2026 at 07:26 UTC** (new token saved for `sales@edxstore.com`); a real send is still to be proven (Contact form test). |

**Logs:** `gcloud logging read 'resource.type="cloud_run_revision" AND textPayload:"Stripe Webhook"' --project misericordiahairdesign --freshness=2h` (the owner signed in to `gcloud` on 3 Dec 2026; if it asks to reauthenticate, the owner runs `gcloud auth login`).

## 5. What is done

Everything in the audit's Phases 0-10 that could be done in code is merged; see the **Progress tracker** in `AUDIT-NOV-16-2026.md` for the full PR ledger (#1-#74). Highlights since the last summary:

- Phase 9 refactors (booking page, checkout page, `ownerService` split) with characterization tests.
- Phase 10: `getAppUrl()`, contact details only in `src/content/legal.ts`, super admin and owner notification emails from `src/lib/config/adminEmails.ts`, Gmail redirect, PayPal mode and `CRON_SECRET` binding, project switch.
- `AppImage` (lazy, resized, short fade) now used for every picture; no lint rule disabled; a test forbids raw `<img>`.
- Security fixes found on the way: owner allowlist in `firestore.rules` now needs a **verified** email (old and test addresses removed); dashboard page gate accepts verified super admins and the `admin` role; `?demo=true` bypass removed; owner receipt email linked to a 404 page.
- Lint: CI gate has 0 errors; full `npm run lint` has 6 errors, all `any` in the legacy owner tabs (`components/Owner/*`).
- Tests: 605 unit tests; CI has a `quality` job and a `rules` job.
- 3 Dec 2026: domain and `www` connected, all secrets created, Stripe moved to the MHDESIGNS sandbox (#70), released to `main` (#72), webhook secret fixed (#73, #74), both payment providers tested.
- 3 Dec 2026 (third session): Gmail reconnected and its callback fixed (#76, #77), reminders date bug fixed (#78, #79) and the daily scheduler created, dashboard upload proven, 23 legacy draft passwords removed (section 6D). Both test orders refunded and marked `refunded`.
- 4 Dec 2026: stock-field fix (#83) released with docs #80-#82 as #84 (merge commit `5aed6fa`); rollout succeeded (`build-2026-12-04-001`). Smoke test: pages 200 (`/`, `/products`, `/our-styles`, `/book`, `/contact`, `/login`, `/shop/checkout`), `/api/bookings/availability?date=December 15, 2026` 200, `/_next/image` of a bucket image 200 (2.6 MB to 235 KB). Live stock check: an order for 40 of the bonnet (stock 34) was refused with "Only 34 of Extra Large Satin-Lined Bonnet available." (400) and nothing was saved (the order id does not exist in `shopOrders`).
- 5 Dec 2026: demo-data injection removed (#86) and released with docs #85 as #87 (merge commit `bf27850`); rollout succeeded (`build-2026-12-05-001`). Smoke test: `POST /api/admin/seed` 404 (control: `/api/admin/reminders` 401), pages 200, availability API 200, image resizing 200. Then the live demo data was removed: Firestore export of `bookings`, `shopOrders` and `customers` (1,885 documents) to the private bucket `gs://misericordiahairdesign-backups/2026-12-05-pre-demo-cleanup`; dry run matched the plan; 1,864 records deleted (1,032 bookings, 782 shop orders, 50 customers), each both flagged `isSeedData: true` and with a `seed_` id. Left: the same 15 bookings and 6 shop orders, 0 customers, 7 blog posts. No other collection holds flagged records. The dashboard's own queries return the same records as before (checked against the data; not viewed on screen).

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

**C. Release to `main`: done 3 Dec 2026.** #72 and #74 merged as merge commits; live branch `main`, automatic rollouts off; rollouts of `351203f` and `2c8ebf7` succeeded; smoke tests and both test payments passed (section 4); `deploy/first-rollout` deleted. **Release routine from now on:** PR `feature/misericordia-hd` → `main`, wait for `quality` and `rules` (`main` has no branch protection), merge with a merge commit, then a rollout on the owner's go-ahead, then a quick smoke test (pages, availability API with a date like `December 15, 2026`, image resizing). Lesson: the first real Stripe delivery exposed a wrong webhook secret; after any payment secret change, run one test payment and check the delivery in Stripe.

**D. Owner setup on the live site: done 3 Dec 2026.** both super-admin accounts are verified and already have `role: "owner"`; Gmail reconnected (Owner → Settings → Primary Sender → Reconnect, consent with the `sales@edxstore.com` Google account). The callback then redirected to `http://0.0.0.0:8080/...` (App Hosting's internal address); fixed in #76 and live since #77 (verified: the callback now redirects to `https://misericordiahairdesign.com/owner/settings`). Email sending proven: a Contact form message at 07:32 UTC was sent through the reconnected sender and arrived. Staff-role audit (email and role fields only): exactly 2 staff records, both `owner` (the owner's Gmail and `sales@edxstore.com`), no `admin`/`assistant`, no other role values, 5 `users` documents in total. Cloud Scheduler API enabled (no job yet). **Reminders bug found and fixed in the reminder-date PR:** the job looked for `date == "2026-12-04"`, but the booking page saves `"December 4, 2026"` (`formatBookingDate`), so no booking made on the site would ever get a reminder; it now looks up both forms. Fix released (#78, #79; revision `build-2026-12-03-004`). **Reminders scheduler live:** Cloud Scheduler job `misericordia-reminders` (us-central1, daily 09:00 America/Chicago, POST with Bearer `CRON_SECRET` and a `{}` body; a bodiless POST gets 411). Manual run at 23:35 UTC: 200, `Triggered by scheduler`, `Checking for bookings on December 4, 2026`, no Firestore index error; no confirmed bookings that day, so no email was sent (that path logs nothing). **Dashboard upload proven:** the owner uploaded photos for four products in Owner → Inventory (00:02-00:12 UTC). They landed in `products/` in the Storage bucket, the product documents' `imageUrl` points at them, and the live resizer serves them (200; 751 KB original, 194 KB resized). So the Storage rules' Firestore role lookup works; no extra Google permission was needed. Those four were exactly the products whose original Unsplash links return 404. **Legacy draft passwords removed:** all 23 `bookingDrafts` had a `password` field (7 non-empty, 16 empty) and a `createAccount` field. Both fields were removed from all 23 through the Firestore REST API with an update mask naming only those two fields (counts only; no values were read or printed). Recount: 0 and 0; all 23 drafts remain with their dates. Current code never writes them (`buildBookingDraftDocument`, covered by a test). The 7 stored passwords must be treated as exposed (section 6F). **`upcoming` bookings (checked 4 Dec 2026, no change needed):** all 99 are demo records (`isSeedData: true`) dated Dec 2025 to June 2026; nothing in the app writes `upcoming` except the old demo seeder, and real bookings are saved as `confirmed`, which reminders cover. **Still open on the owner's PC:** update the local `.env.local` to the new project's values (only needed for local development and the scripts).

**E. Go live with payments.** Follow "Go live with payments" in the runbook. Blocked on the owner providing the `pk_live_...` publishable key (public) and creating new secret versions; then prepare `PAYPAL_MODE: "live"`, the key and the version pins (a test checks PayPal mode and Stripe key agree), and test with one small real payment per provider, refunded.

**F. Backlog / needs an owner decision.**
- Phase 7.4: remove the legacy owner dashboard (also clears the 6 lint errors).
- App Check or reCAPTCHA; password kept in the `dedes_booking_draft` session storage (design decision; the key name is intentionally unchanged).
- Shrink owner-uploaded photos at upload time (originals are about 2.4 MB).
- Product photos: the 4 live products whose Unsplash links returned 404 now have uploaded photos (3 Dec 2026). The seed data in `src/data/products.ts` still has those dead links (matters only if the seed is run again). Five products still use Unsplash stock photos that load; replace them with real photos when available.
- Legacy draft passwords (removed 3 Dec 2026): 7 drafts held a typed password in plain text. If any belong to real customers rather than tests, tell them to change that password wherever they reuse it.
- `lint` leftovers: shop checkout `useEffect` dependency warning; icon fonts via `next/font`.
- Remove `sales@edxstore.com` from the super admin defaults (`src/lib/config/adminEmails.ts`) and from `isOwnerEmail()` in `firestore.rules` once the Gmail account is proven; the Gmail **sender** identity stays on `sales@edxstore.com` on purpose (stored OAuth tokens are keyed by it).
- A separate staging project (none exists; `main` = production).
- Shop success page always says "A confirmation receipt has been sent to your email", even when the email failed (`emails.customerSent: false`); make the wording conditional or neutral.
- Disable `STRIPE_WEBHOOK_SECRET` version 1 (unused, wrong value) once v2 has run for a while.
- Test orders: done 3 Dec 2026. `#0FD4B5` refunded in the Stripe sandbox through the connector ($38.82, `re_3UiSyyHVqOovNgvX1FkHc8bj`, succeeded); `#7229CC` refunded by the owner in the PayPal sandbox ($21.65, shown as Refunded in the sandbox Activity list; the sandbox site kept redirecting to paypal.com until the address was typed directly in a fresh private window). Both orders set to `status` and `fulfillmentStatus` `refunded` (the fields the dashboard's refund button sets), so they show under Refunded in Shop Sales. No restock: no product has an `inventory` field, so the payment never decremented anything. Four other recent orders are unpaid checkout attempts (`pending_payment`) and were left alone.
- The dashboard's **Initiate Refund** button (Shop Sales) only marks the order `refunded`; it does not refund the money or restock. Either rename it (for example "Mark as refunded") or wire it to a real refund. Until then, refund in Stripe or PayPal first, then press it.
- **Stock never goes down on a sale: fixed (#83) and live since 4 Dec 2026 (#84, `build-2026-12-04-001`).** The dashboard saves stock as `stock` (`StitchInventory`, `ProductWrite`), but a paid order decremented `inventory` (`finalizeShopOrder.ts`) and the out-of-stock checks read `inventory`, which no product has. Now one field, `stock`, everywhere: the decrement (Stripe webhook and PayPal capture), `CatalogProduct` and the `/api/shop/orders` catalog loader. Products without a numeric `stock` stay untracked. Already-paid and held-for-review orders still change no stock. A test types its product with `satisfies ProductWrite`, so renaming the dashboard field breaks the typecheck. Do not add `inventory` to products by hand. **Once released, stock is enforced:** the 4 products with `stock` (88, 743, 200, 34) are counted, and a product at 0 cannot be bought; the 5 without a number are untracked (the dashboard shows them as "0 in stock"), so the owner should set their Stock Quantity (runbook "Go live with payments", step 5). New products default to 10. Not handled (older issue): two orders paid at the same moment can take stock below 0, because the stock check happens when the order is created, not when it is paid.
- Confirm the Central time zone, owner/assistant staff list, and `braidPresets` orphan documents.
- **Demo data removed (done 5 Dec 2026; see section 5).** Backup and restore: runbook "Back up or restore Firestore". **"Show Seed Data" switch removed** (the seed-switch PR; not yet released): the Overview gear menu (its only item) and the `includeSeedData` parameter and filters in `subscribeToBookings`, `subscribeToBookingDrafts`, `subscribeToShopOrders` and the analytics hooks are gone, so the owner views now show every document in those collections. That is safe because the cleanup left no flagged records there (recount below); a guard test forbids the switch coming back. The `isSeedData` type fields, the seed-booking amount fallback in `ownerStats.ts` and the "Yes (Seed)" label in `StitchAppointments` were left alone (reads only, harmless) and can go in a later tidy-up. The 7 `blogPosts` keep their flag, and the Blog tab does not filter on it. The plan as carried out: the live database held demo records flagged `isSeedData: true`: 1,032 `bookings`, 782 `shopOrders`, 50 `customers` (counts 4 Dec 2026; no other collection except `blogPosts`). Keep the 7 `blogPosts`: they are flagged but are the real articles the owner's Blog tab shows (the public blog reads `data/blogPosts.ts`). Keep the 15 real-flow bookings and 6 real-flow shop orders. Steps, one approval each: (1) remove the dashboard's "Inject Seed Samples" button, `POST /api/admin/seed`, `src/lib/db/seed-dashboard.ts` and `scripts/run-seed.ts` (the seeder also rewrote the 9 product documents from built-in data, undoing owner edits); a guard test forbids them coming back (#86); (2) create a private bucket and `gcloud firestore export` the three collections; (3) dry run: count records that are both flagged and have a `seed_` id; (4) delete on the owner's explicit yes, recount (expect 15 bookings, 6 shop orders, 0 customers); (5) check the dashboard; (6) docs. The dashboard's "Show Seed Data" toggle and `includeSeedData` filters stayed until the data was gone; they have now been removed (see above).
- **No Firestore backups.** Point-in-time recovery is off, no backup schedule exists, and version retention is 1 hour (checked 4 Dec 2026). Turn on scheduled backups before real customers arrive. A one-off manual export exists (5 Dec 2026, `gs://misericordiahairdesign-backups`, three collections only); it is not a schedule.

## 7. Gotchas (tools and environment)

- Windows + Git Bash. Many files are CRLF: edit through Python that normalizes `\r\n` and restores it, or the Edit tool. New LF files only produce harmless warnings.
- **In Bash tool commands, double backslashes collapse to one.** Python escapes like `\b` then become control characters. Put regexes in files with the Write tool, or build them with `chr(92)`.
- `rm -rf .next/types` before `npm run typecheck`.
- **The Firestore emulator does not start on the owner's machine** (Java networking error), so `npm run test:rules` only runs in CI. The CI `rules` job installs Java 25 because `firebase-tools` (unpinned in `test:rules`) refuses older Java; on 17 Dec 2026 the job failed on every run ("no longer supports Java version before 25") until `ci.yml` was bumped from 21 to 25. If it breaks again, read the job log first: the cause is usually a new `firebase-tools` release, not the code. Wait for the `rules` job to be green before deploying rules.
- **App Hosting replaces `next.config.ts` during its build.** Nothing may import `next.config` (a guard test fails if so), and `images.unoptimized: false` must stay (a test enforces it) or the resizer returns 404.
- A bound secret (or pinned version) that does not exist fails the whole rollout: create the secret version before merging a pin bump into `main`.
- This PC resolves `misericordiahairdesign.com` to `127.0.0.1` (stale resolver cache; no hosts entry). Test with `curl --resolve misericordiahairdesign.com:443:35.219.200.8 ...`; Chrome with secure DNS works.
- Stripe connector (MCP) is connected to the `MHDESIGNS sandbox` (test mode only). Creating a webhook endpoint through the API returns its signing secret in the response: prefer the owner creating or rolling secrets in the dashboard.
- Route names: shop pages are `/products`, `/cart`, `/shop/checkout`, `/shop/success`; styles are `/our-styles` (`/shop` and `/styles` are 404 by design).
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
