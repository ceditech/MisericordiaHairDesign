# Runbook

Operational procedures. Items marked **Owner to confirm** depend on setup that is not recorded in the repo. There is one Firebase project (`misericordiahairdesign`), so try risky steps in the emulators and CI first.

## First deploy on the Firebase project

The app runs on the Firebase project `misericordiahairdesign` (`.firebaserc` and `apphosting.yaml` agree; a test checks it). `misericordiahairdesign.com` is registered and connected to the backend as a custom domain; the app is also reachable at the address App Hosting gives the backend (`https://<backend>--misericordiahairdesign.<region>.hosted.app`). Do these once:

1. **Billing**: App Hosting needs the Blaze (pay-as-you-go) plan on the project.
2. **Secrets**: create all eight in this project, each starts at version 1 and `apphosting.yaml` pins `@1`. Use the test keys first:
   `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `FIREBASE_SERVICE_ACCOUNT_KEY` (a service account key for this project), `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (the OAuth client used by "Connect Gmail", created in this project), `CRON_SECRET`.
   ```
   npx firebase-tools apphosting:secrets:set NAME --project misericordiahairdesign
   ```
   A rollout fails if a pinned secret or version does not exist.
3. **Backend**: Firebase console > App Hosting > create a backend, connect the GitHub repository, set the root directory to `web` and the live branch, then note its address.
4. **Address**: nothing to change in the code. `DEFAULT_APP_URL` and `GOOGLE_REDIRECT_URI` already use `https://misericordiahairdesign.com`. Register the callback `https://misericordiahairdesign.com/api/admin/email/callback` as an authorized redirect URI on the Google OAuth client.
   **Google OAuth for "Connect Gmail"**: enable the Gmail API; on the consent screen (Google Auth Platform) use External and set the publishing status to **In production** (in Testing, refresh tokens expire after 7 days and email silently stops); add the scopes `gmail.send` and `userinfo.email`; create a separate **Web application** client (do not reuse Firebase's auto-created one). Verification is not needed for the owner's single account; the owner sees an "unverified app" notice once.
5. **Sign-in**: Authentication > Settings > Authorized domains: add the App Hosting address's host.
6. **Rules**: deploy `firestore.rules` and `storage.rules` (see "Restore Firestore or Storage rules").

## Connect the custom domain, and what happened on the first rollout

1. **Rollout without secrets.** The eight secrets did not exist, and a rollout fails if a bound secret is missing, so the first rollout used the throwaway branch `deploy/first-rollout` (same code, secret bindings commented out). Never merge that branch. When the secrets exist, release to `main` and switch the backend's live branch to `main` (Settings > Deployment); then delete the throwaway branch. (Done 3 Dec 2026: released to `main`, live branch `main` with automatic rollouts off, `deploy/first-rollout` deleted. Deploy from now on: merge a release PR into `main`, then `npx firebase-tools apphosting:rollouts:create misericordia-web --git-branch main --force --project misericordiahairdesign`.)
2. **Build failure 1:** a test imported `next.config`, which App Hosting replaces during its build (type check fails with "has no default export"). Fixed in #67; a test keeps it fixed.
3. **Resizing off:** App Hosting's build sets `images.unoptimized = true` unless the config says otherwise, so `/_next/image` returned 404. `next.config.ts` now sets `unoptimized: false` (#68). Check after a rollout: `/_next/image?url=<one of our bucket images>&w=640&q=75` returns a small WebP.
4. **Custom domain** (App Hosting > Settings > Domains > Add custom domain): add the records Firebase shows (an A record, a TXT `fah-claim=...` record and an `_acme-challenge_...` CNAME) in the DNS panel, and delete any A record pointing at `127.0.0.1` (a registrar placeholder).
5. **The records only work if the domain's name servers point at the DNS that holds them.** Here the zone lives in the reseller's DNS panel, but a new domain starts on the registrar's parking name servers (they answer `127.0.0.1`). Copy the names from the panel's NS Records tab into the registrar's Manage Name Servers. Check from outside with DNS over HTTPS (for example `https://dns.google/resolve?name=<domain>&type=A`) and the registry record (`https://rdap.verisign.com/com/v1/domain/<domain>`); a local PC may need `ipconfig /flushdns`.
6. After Firebase verifies the records the status shows "Minting certificate" (minutes to a few hours), then "Connected". Add `www.<domain>` as a second custom domain with "Redirect to an existing website" pointing at the main domain. Add both domains and the `hosted.app` address to Authentication > Settings > Authorized domains.

## Rotate a secret

Secrets (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `PAYPAL_CLIENT_SECRET`, `GOOGLE_CLIENT_SECRET`, `FIREBASE_SERVICE_ACCOUNT_KEY`, `CRON_SECRET`) live in Google Secret Manager and are bound in `apphosting.yaml` as `NAME@version`.

1. Create the new value at the provider (Stripe, PayPal, Google Cloud, Firebase).
2. Add a new version in Secret Manager (`firebase apphosting:secrets:set NAME`, or the console).
3. Point `apphosting.yaml` at the new version number (`NAME@2`, ...) and roll out the app.
4. Confirm a payment or login works, then revoke the old value at the provider.

A leaked service-account key: delete the key in Google Cloud IAM first, then do the steps above. Never keep key files in the repo; `node scripts/gen-env-key.js <path-to-key.json>` reads one from outside it and prints the `.env.local` line.

## Replay a Stripe webhook

The webhook (`/api/stripe/webhook`) verifies the signature and records each handled event id in `paymentEvents`, so a repeated event is ignored.

1. Stripe dashboard > Developers > Webhooks > the endpoint > the event > **Resend**.
2. If the booking or order already exists, the resend is ignored by design.
3. If the first attempt failed, check the app logs for `[Stripe Webhook]` (or the delivery's response in the Stripe dashboard), fix the cause, then resend.
   - **400 "Webhook signature error" on every delivery** means `STRIPE_WEBHOOK_SECRET` does not match the endpoint's signing secret (often a value stored before the secret was rolled). Copy the endpoint's current signing secret, add a new secret version (`apphosting:secrets:set STRIPE_WEBHOOK_SECRET`), bump the `@version` in `apphosting.yaml`, roll out, then Resend. The code trims surrounding whitespace, so a trailing newline is not the cause.
   - Logs: `gcloud logging read 'resource.type="cloud_run_revision" AND textPayload:"Stripe Webhook"' --project misericordiahairdesign --freshness=2h` (needs `gcloud auth login`).
4. Locally: `stripe listen --forward-to localhost:3000/api/stripe/webhook`, and put the printed signing secret in `STRIPE_WEBHOOK_SECRET`.

## Restore Firestore or Storage rules

The rules are in git (`firestore.rules`, `storage.rules`).

1. `git log -- firestore.rules` and pick the last known-good commit.
2. Check it out on a branch, run `npm run test:rules` from `web/`, and deploy to dev: `npm run firebase:deploy:dev`.
3. Smoke-test sign-in, a booking draft, and an owner-dashboard save on dev, then `npm run firebase:deploy:prod`.

`.firebaserc` maps `default` and `prod` to the one project `misericordiahairdesign`, so `firebase:deploy:dev` and `firebase:deploy:prod` hit the same project. There is no separate dev project.

## Back up or restore Firestore

The `(default)` database (location `nam5`) has had these since 17 Dec 2026:

| Protection | Setting | Covers |
|---|---|---|
| Delete protection | enabled | The database cannot be deleted until it is switched off |
| Point-in-time recovery | enabled, 7 days, one version per minute | A bad edit or delete noticed within a week (history starts 17 Dec 2026 18:28 UTC) |
| Daily backup | kept 14 days | Problems noticed after the 7-day window |
| Weekly backup (Sunday) | kept 14 weeks | Older problems |

Check them (read-only):

```bash
npx firebase-tools firestore:databases:get "(default)" --project misericordiahairdesign
npx firebase-tools firestore:backups:schedules:list --database "(default)" --project misericordiahairdesign
npx firebase-tools firestore:backups:list --project misericordiahairdesign
```

**Not covered:** Authentication accounts and uploaded files in Firebase Storage (see "Back up or restore accounts and uploaded files"), secrets and security rules (rules are in git). TTL policies are not part of a backup.

### Recover lost or damaged records

Never import over live data without first checking what the export contains. A restore cannot overwrite `(default)`: it always creates a new database. Recovery therefore means "export the good records, import them into `(default)`". These need `gcloud` signed in (`gcloud auth login`; the sign-in expires, so renew it first).

**Tested:** restore (19 Dec 2026), then export and import (22 Dec 2026). The rehearsal exported `products` from `(default)` at a chosen minute and imported it into a throwaway copy where one product had been deleted, one price changed and one record added. Afterwards all 9 products matched the export field for field and the added record was still there. **The import has never been run against `(default)` itself.**

Before importing:

- **Always name the target with `--database`.** Without it the import goes to `(default)`.
- **Export with `--collection-ids`** if you want to import only some collections. An export of everything can only be imported whole.
- Records with the same id are overwritten; records the export does not hold stay. A recreated record keeps its fields but gets a new system creation time.
- Cancelling an import does not undo what it has already written.
- `--collection-ids` does not include subcollections. The app uses none today.
- To rehearse again, restore a backup into a new database and use that as the target.

Within 7 days, export straight from point-in-time recovery (the time must be a whole minute, UTC):

```bash
gcloud firestore export gs://misericordiahairdesign-backups/YYYY-MM-DD-recovery --snapshot-time=YYYY-MM-DDTHH:MM:00Z --collection-ids=bookings --project misericordiahairdesign
```

Older than 7 days, restore a backup into a temporary database, export from it, then delete it:

```bash
npx firebase-tools firestore:databases:restore --backup BACKUP_NAME --database restore-temp --project misericordiahairdesign
gcloud firestore export gs://misericordiahairdesign-backups/YYYY-MM-DD-recovery --database=restore-temp --collection-ids=bookings --project misericordiahairdesign
npx firebase-tools firestore:databases:update restore-temp --delete-protection DISABLED --project misericordiahairdesign
npx firebase-tools firestore:databases:delete restore-temp --project misericordiahairdesign
```

Then import the folder with the `gcloud firestore import` command below, naming the same collections.

To switch a protection off: `firestore:databases:update "(default)" --delete-protection DISABLED` or `--point-in-time-recovery DISABLED`, and `firestore:backups:schedules:delete SCHEDULE_NAME`.

### Manual export before a bulk change

Before any bulk change to live data, also export the affected collections to the private bucket `gs://misericordiahairdesign-backups` (US multi-region, public access prevention enforced, uniform bucket-level access; only the project's owners, editors and viewers can read it). It is a Google Cloud bucket: find it in the Google Cloud console under Cloud Storage → Buckets, not on the Firebase Storage page. Do not add it to Firebase Storage, which would put it under the app's Storage rules.

Export, naming the folder by date and reason, then wait for `operationState: SUCCESSFUL` and check `progressDocuments.completedWork` is the number you expect:

```bash
gcloud firestore export gs://misericordiahairdesign-backups/YYYY-MM-DD-reason --collection-ids=bookings,shopOrders,customers --project misericordiahairdesign
gcloud firestore operations describe OPERATION_NAME --project misericordiahairdesign
```

Leave out `--collection-ids` to export every collection. Such an export can only be imported whole, so then leave it out of the import too.

Restore. The import writes every exported document back, overwriting live documents with the same id; documents created after the export are left as they are:

```bash
gcloud firestore import gs://misericordiahairdesign-backups/YYYY-MM-DD-reason --database="(default)" --collection-ids=bookings,shopOrders,customers --project misericordiahairdesign
```

Exports so far:

- `2026-12-05-pre-demo-cleanup`: `bookings`, `shopOrders`, `customers` (1,885 documents) just before the 1,864 demo records were deleted. Importing it brings the demo records back.

For a bulk delete: export first, then a read-only dry run that lists the exact ids, then delete only those ids (each with an `exists` precondition), then recount.

## Back up or restore accounts and uploaded files

Firestore backups hold neither of these. Since 22 Dec 2026 (all commands need `gcloud` signed in):

| What | Protection |
|---|---|
| Uploaded files (`gs://misericordiahairdesign.firebasestorage.app`) | deleted or overwritten files are kept 30 days (soft delete); dated copies under `gs://misericordiahairdesign-backups/storage/` |
| Sign-in accounts | dated exports under `gs://misericordiahairdesign-backups/auth/` |

**Neither copy is automatic.** Make new ones before bulk changes and about once a month:

```bash
gcloud storage rsync -r gs://misericordiahairdesign.firebasestorage.app gs://misericordiahairdesign-backups/storage/YYYY-MM-DD
npx firebase-tools auth:export accounts.json --format=json --project misericordiahairdesign
gcloud storage cp accounts.json gs://misericordiahairdesign-backups/auth/YYYY-MM-DD/accounts.json
rm accounts.json
```

Run the export outside the repository: the file holds email addresses and password hashes, and this repository is public. The export command can keep running after it has written the file; check the account count in the file before uploading.

**Recover a file deleted or overwritten in the last 30 days:**

```bash
gcloud storage ls --soft-deleted "gs://misericordiahairdesign.firebasestorage.app/styles/**"
gcloud storage restore "gs://misericordiahairdesign.firebasestorage.app/styles/NAME#GENERATION"
```

**Recover an older file from a dated copy:**

```bash
gcloud storage cp gs://misericordiahairdesign-backups/storage/YYYY-MM-DD/styles/NAME gs://misericordiahairdesign.firebasestorage.app/styles/NAME
```

Both ways keep the download token that saved photo links use. **Neither restores public read** (tested 22 Dec 2026 with a dummy file). The style pictures are linked through `storage.googleapis.com`, so after recovering one, grant it again:

```bash
gcloud storage objects update gs://misericordiahairdesign.firebasestorage.app/styles/NAME --add-acl-grant=entity=allUsers,role=READER
```

Never make a `bookingDrafts/` photo public: those are customers' pictures.

**Restore accounts** (not rehearsed: an import overwrites any account with the same id, so trying it safely needs a second Firebase project):

```bash
npx firebase-tools auth:import accounts.json --hash-algo=SCRYPT --hash-key=KEY --salt-separator=SEPARATOR --rounds=ROUNDS --mem-cost=COST --project misericordiahairdesign
```

The four values are in Firebase Console → Authentication → Users → ⋮ → Password hash parameters. Keep them in a password manager, never in this repository or a chat. Without them restored passwords do not work. An account exported without a password hash and without a Google link needs a password reset after a restore. Roles stay attached because the export keeps each account's id.

Customers' photos and account details also live in these copies: delete old copies, and include them when someone asks for their data to be removed.

## Refund a shop order

Owner → Shop Sales → open the order → **Refund order** → confirm. The whole payment goes back through Stripe or PayPal and the order is marked refunded. There are no partial refunds here; make those in the provider's dashboard.

- The button shows only for orders the server marked as paid. A refund already made in Stripe or PayPal is detected: pressing the button just records it.
- **Put items back in stock** is off by default and resets for every order. Leave it off for orders placed before 4 Dec 2026, which never lowered stock. After the refund the order panel says what happened to stock: "2 items put back in stock", "Stock not changed" (box not ticked), or "Stock not changed (no stock number kept)" (the product has no Stock Quantity, so it is not tracked). Check the product's count in Inventory too.
- "Refund pending" means the provider has accepted but not finished. Use **Check refund status** later.
- If it says the refund did not go through, the order is unchanged; the message gives the provider's reason.
- If it says it could not record the refund, check the payment in Stripe or PayPal **before** trying again.

First check after releasing it: place one sandbox order with each provider, refund both from the dashboard, and confirm the refunds in the Stripe and PayPal sandboxes.

## Schedule appointment reminders

`POST /api/admin/reminders` emails clients with a confirmed booking tomorrow and marks it `reminderSent`.

1. Generate a long random value and store it as the secret `CRON_SECRET`. This must happen **before** the rollout that binds it in `apphosting.yaml`, or the rollout fails because the secret does not exist:

   ```powershell
   npx firebase-tools apphosting:secrets:set CRON_SECRET --project misericordiahairdesign
   ```

   Paste the value when asked, and allow the App Hosting backend to read it if it offers.
2. Create the Cloud Scheduler job (the Cloud Scheduler API is enabled in `misericordiahairdesign` since 3 Dec 2026). The owner runs this; the secret is read into a variable and never printed:

   ```powershell
   $s = gcloud secrets versions access 1 --secret=CRON_SECRET --project misericordiahairdesign; gcloud scheduler jobs create http misericordia-reminders --location us-central1 --schedule "0 9 * * *" --time-zone "America/Chicago" --uri "https://misericordiahairdesign.com/api/admin/reminders" --http-method POST --headers "Authorization=Bearer $s,Content-Type=application/json" --message-body "{}" --attempt-deadline 120s --project misericordiahairdesign; Remove-Variable s
   ```

   The `{}` body matters: Google's front end answers a POST with no body with **411 Length Required** before it reaches the app.

   Created and proven 3 Dec 2026 (job `misericordia-reminders`, us-central1, 09:00 America/Chicago). Run once by hand: `gcloud scheduler jobs run misericordia-reminders --location us-central1 --project misericordiahairdesign`, then check the logs for `[Reminders API] Triggered by scheduler` and `Sent N reminders`. Running it sends real reminders to clients with a confirmed booking tomorrow (each booking only once, `reminderSent`). Pause: `gcloud scheduler jobs pause misericordia-reminders --location us-central1 --project misericordiahairdesign`. If `CRON_SECRET` gets a new version, update the job's header too.
3. Without `CRON_SECRET`, only a super admin can trigger it (from the dashboard).

"Tomorrow" is the salon's calendar day in `America/Chicago` (`src/lib/reminders/targetDate.ts`), whatever the server's time zone is. Bookings are matched on both date forms: `"December 4, 2026"` (what the booking page saves) and `"2026-12-04"` (bookings imported from the old site). Only status `confirmed` gets a reminder.

## Go live with payments

`apphosting.yaml` is set to test money: `PAYPAL_MODE: "sandbox"`, and the Stripe and PayPal secrets are whatever versions are bound. Do this on the production backend only when you are ready to take real payments, and test each step with a small real payment you then refund.

1. **Stripe**: in the Stripe dashboard switch to live mode and copy the live secret key (`sk_live_...`) and publishable key (`pk_live_...`). Create a **live** webhook endpoint for `https://<site>/api/stripe/webhook` and copy its signing secret.
2. **PayPal**: in the PayPal developer dashboard create or open the **Live** app and copy its client ID and secret.
3. Add new versions of the secrets `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `PAYPAL_CLIENT_ID` and `PAYPAL_CLIENT_SECRET` (`npx firebase-tools apphosting:secrets:set NAME --project misericordiahairdesign`).
4. In `apphosting.yaml` bump those four `@version` numbers, set `PAYPAL_MODE` to `"live"` and `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` to the `pk_live_` key. A test fails if PayPal's mode and the Stripe key disagree.
5. Check stock in Owner → Inventory. A product with a **Stock Quantity** number is tracked: each paid order lowers it, and at 0 the shop refuses it as out of stock (an order for more than what is left is refused too). A product with no number saved is not tracked and never runs out (the dashboard shows it as "Not tracked"). Set a real number on every product you want counted: open the product with Edit, type a Stock Quantity and Save (Category is a pick from a fixed list; a new category has to be added to `PRODUCT_CATEGORIES` in `src/data/products.ts`). Leave the box blank to keep a product untracked; a product that already has a number must keep one.
6. Roll out, then make one real booking with each provider and confirm the booking, the emails and the payment in each dashboard.

To go back to test money, restore the previous versions and `"sandbox"`.

## Clean up legacy draft passwords

Older booking drafts may contain a `password` field. The rules now reject it for new drafts. Done on the live project on 3 Dec 2026 (23 drafts cleaned); repeat only if a count below is not 0.

With `.env.local` pointing at the project and a service account key:

```bash
npx tsx scripts/scrub-draft-passwords.ts           # dry run: lists what would change
npx tsx scripts/scrub-draft-passwords.ts --apply   # removes the fields
```

Without a key on the machine, use your `gcloud` login and the Firestore REST API. Count first (no values are read):

```bash
T=$(gcloud auth print-access-token)
curl -s -X POST -H "Authorization: Bearer $T" -H "Content-Type: application/json" \
  "https://firestore.googleapis.com/v1/projects/misericordiahairdesign/databases/(default)/documents:runAggregationQuery" \
  -d '{"structuredAggregationQuery":{"structuredQuery":{"from":[{"collectionId":"bookingDrafts"}],"where":{"unaryFilter":{"op":"IS_NOT_NULL","field":{"fieldPath":"password"}}}},"aggregations":[{"alias":"n","count":{}}]}}'
```

Then, for each affected document id, remove only the two fields (the update mask names them; an empty body deletes them):

```bash
curl -s -X PATCH -H "Authorization: Bearer $T" -H "Content-Type: application/json" -d '{"fields":{}}' \
  "https://firestore.googleapis.com/v1/projects/misericordiahairdesign/databases/(default)/documents/bookingDrafts/DOC_ID?updateMask.fieldPaths=password&updateMask.fieldPaths=createAccount&currentDocument.exists=true"
```

## Presets not showing owner edits

Presets live in the `presets` collection. If `braidPresets` has documents, they were saved by an older version and are not used: copy any you still want into `presets` by hand, then ignore the old collection.
