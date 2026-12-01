# Runbook

Operational procedures. Items marked **Owner to confirm** depend on setup that is not recorded in the repo. Do each step on the **dev** project first, then production.

## First deploy on the Firebase project

The app runs on the Firebase project `misericordiahairdesign` (`.firebaserc` and `apphosting.yaml` agree; a test checks it). `misericordiahairdesign.com` is not registered yet, so the app is served from the address App Hosting gives the backend (`https://<backend>--misericordiahairdesign.<region>.hosted.app`). Do these once:

1. **Billing**: App Hosting needs the Blaze (pay-as-you-go) plan on the project.
2. **Secrets**: create all eight in this project, each starts at version 1 and `apphosting.yaml` pins `@1`. Use the test keys first:
   `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `FIREBASE_SERVICE_ACCOUNT_KEY` (a service account key for this project), `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (the OAuth client used by "Connect Gmail", created in this project), `CRON_SECRET`.
   ```
   npx firebase-tools apphosting:secrets:set NAME --project misericordiahairdesign
   ```
   A rollout fails if a pinned secret or version does not exist.
3. **Backend**: Firebase console > App Hosting > create a backend, connect the GitHub repository, set the root directory to `web` and the live branch, then note its address.
4. **Address**: put that address in `apphosting.yaml` as `NEXT_PUBLIC_APP_URL`, change `GOOGLE_REDIRECT_URI` to `<address>/api/admin/email/callback`, and update `DEFAULT_APP_URL` in `src/lib/config/appUrl.ts` and the tests that name it. Register the same callback address on the Google OAuth client.
5. **Sign-in**: Authentication > Settings > Authorized domains: add the App Hosting address's host.
6. **Rules**: deploy `firestore.rules` and `storage.rules` (see "Restore Firestore or Storage rules").

When the real domain is bought, repeat steps 4 and 5 with it, and connect it to the backend in App Hosting.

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
3. If the first attempt failed, check the app logs for `[Stripe Webhook]`, fix the cause, then resend.
4. Locally: `stripe listen --forward-to localhost:3000/api/stripe/webhook`, and put the printed signing secret in `STRIPE_WEBHOOK_SECRET`.

## Restore Firestore or Storage rules

The rules are in git (`firestore.rules`, `storage.rules`).

1. `git log -- firestore.rules` and pick the last known-good commit.
2. Check it out on a branch, run `npm run test:rules` from `web/`, and deploy to dev: `npm run firebase:deploy:dev`.
3. Smoke-test sign-in, a booking draft, and an owner-dashboard save on dev, then `npm run firebase:deploy:prod`.

`.firebaserc` is empty in the repo, so the `default` and `prod` aliases must exist on the machine running the deploy. **Owner to confirm** which Firebase project is dev and which is prod.

## Schedule appointment reminders

`POST /api/admin/reminders` emails clients with a confirmed booking tomorrow and marks it `reminderSent`.

1. Generate a long random value and store it as the secret `CRON_SECRET`. This must happen **before** the rollout that binds it in `apphosting.yaml`, or the rollout fails because the secret does not exist:

   ```powershell
   npx firebase-tools apphosting:secrets:set CRON_SECRET --project misericordiahairdesign
   ```

   Paste the value when asked, and allow the App Hosting backend to read it if it offers.
2. Create a scheduler (Cloud Scheduler or any cron) that sends `POST https://<site>/api/admin/reminders` with the header `Authorization: Bearer <CRON_SECRET>` once a day.
3. Without `CRON_SECRET`, only a super admin can trigger it (from the dashboard).

**Owner to confirm** which scheduler is used today. "Tomorrow" is the salon's calendar day in `America/Chicago` (`src/lib/reminders/targetDate.ts`), whatever the server's time zone is.

## Go live with payments

`apphosting.yaml` is set to test money: `PAYPAL_MODE: "sandbox"`, and the Stripe and PayPal secrets are whatever versions are bound. Do this on the production backend only when you are ready to take real payments, and test each step with a small real payment you then refund.

1. **Stripe**: in the Stripe dashboard switch to live mode and copy the live secret key (`sk_live_...`) and publishable key (`pk_live_...`). Create a **live** webhook endpoint for `https://<site>/api/stripe/webhook` and copy its signing secret.
2. **PayPal**: in the PayPal developer dashboard create or open the **Live** app and copy its client ID and secret.
3. Add new versions of the secrets `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `PAYPAL_CLIENT_ID` and `PAYPAL_CLIENT_SECRET` (`npx firebase-tools apphosting:secrets:set NAME --project misericordiahairdesign`).
4. In `apphosting.yaml` bump those four `@version` numbers, set `PAYPAL_MODE` to `"live"` and `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` to the `pk_live_` key. A test fails if PayPal's mode and the Stripe key disagree.
5. Roll out, then make one real booking with each provider and confirm the booking, the emails and the payment in each dashboard.

To go back to test money, restore the previous versions and `"sandbox"`.

## Clean up legacy draft passwords

Older booking drafts may contain a `password` field. The rules now reject it for new drafts.

```bash
npx tsx scripts/scrub-draft-passwords.ts           # dry run: lists what would change
npx tsx scripts/scrub-draft-passwords.ts --apply   # removes the fields
```

## Presets not showing owner edits

Presets live in the `presets` collection. If `braidPresets` has documents, they were saved by an older version and are not used: copy any you still want into `presets` by hand, then ignore the old collection.
