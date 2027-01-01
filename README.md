# DartRun • Denver delivery pilot

This export contains the 45 tracked files from version 14 of the private site, plus this guide. Source revision `899181fe1f482cd0d15b24156451c523526d3d69`.

## Run DartRun on your computer

1. Extract the ZIP and open the DartRun folder in a terminal. You should see `package.json` there.
2. Install Node.js 24 with npm if you do not already have it. This version uses built-in Node modules, so you can skip installing packages.
3. Run `npm run dev`.
4. Open [Customer view](http://localhost:4173/) or [Driver view](http://localhost:4173/driver) in a browser. Press Ctrl+C in the terminal to stop the server.

Try **Shop for me → Try a sample run → Time → Tomorrow → Set delivery time → Checkout**. Switch to ASAP to see the $10 fee. The payment screen simulates a payment. It does not collect card details, buy materials, or book a real courier.

## Where to edit

| Area | Files |
| --- | --- |
| Customer layout and design | `public/index.html`, `public/style.css`, `public/art.js` |
| Delivery choices, fees, checkout and run history | `public/app.js`, `public/timing.js`, `public/shopping.js` |
| Item details and trade prompts | `public/part-guide.js`, `public/trade-guide.js` |
| Reference prices and estimate math | `public/products.js`, `public/pricing.js` |
| Driver view and assignment | `public/driver.html`, `public/driver.js`, `public/driver.css`, `public/assign.js` |
| Tracking and GPS | `public/tracking.js`, `public/gps.js`, `public/gps.css` |
| Logo, illustrations, fonts and map library | `public/media/`, `public/vendor/` |
| Server and SQL migrations | `worker/index.js`, `worker/driver.js`, `drizzle/` |
| Local preview and in-memory database | `scripts/preview.mjs`, `scripts/local-db.mjs` |

## Local and hosted behavior

- Use sample information on a trusted network. The development server listens on all interfaces and uses a shared test identity. Keep it private. Driver and GPS server records reset on restart. Customer run history also uses browser storage.
- Prices come from a saved catalog. The Denver scheduling window sets a requested deadline. Map tiles require internet access and location sharing needs browser permission.
- This archive contains code and assets. It excludes private run data, live GPS locations, credentials, Git history and generated build files.
- The hosted Worker uses the D1 binding named `DB` and a trusted sign-in layer. The included `.openai/hosting.json` identifies the original site. To deploy elsewhere, configure your own hosting identity, database migrations and trusted authentication. Keep the development server for local tests only.

## Build and verify

Use Bash for the build (Git Bash or WSL on Windows). The build recreates the generated `dist/` directory. It is optional for the local preview.

```sh
npm run build
npm run validate
node scripts/test-estimates.mjs
node scripts/test-market.mjs
node scripts/test-time.mjs
node scripts/test-driver.mjs
node scripts/test-gps.mjs
```

## Vercel / Stripe test checkout

The Vercel config serves the existing public files and adds a Node function at
`/api/payments`. It does not require npm packages. The original Cloudflare
Worker and private driver/GPS code remain unchanged; they are **not** a
Vercel-compatible authenticated database backend yet.

1. Merge/upload the changes, keeping the original directory layout. Vercel:
   Framework Other, repository root containing package.json, build command
   `npm run build:vercel`, output directory `public`. The included vercel.json
   sets these defaults.
2. On the Vercel project set `Secert_key` (existing spelling is supported)
   or `STRIPE_SECRET_KEY` to the **test** secret key starting with sk_test_.
   Do not add credentials to GitHub. The payment page is hosted by Stripe so
   the existing publishable_key is not needed. A live key is rejected.
3. Set `DARTRUN_SITE_URL` to the exact HTTPS Vercel deployment origin you
   intend to test, without a path. If absent the request URL supplies the
   origin. Do not set a production custom-domain value for a preview deployment.
4. Redeploy; review a pickup or a shopping list with a known catalog estimate
   for each item. Click Authorize (test). On the Stripe-hosted page use
   test card 4242 4242 4242 4242, a future expiry and any three-digit CVC.
   Return to the site: the Stripe test payment modal should show Authorized.
5. In the **test** Stripe dashboard inspect the PaymentIntent and receipt.
   Capture the delivery fee plus verified receipt (including supplier tax),
   never the maximum by default. For pickup, capture delivery only. Cancel
   if the order is canceled. Refresh status in DartRun. Stripe releases the
   unused hold; timing depends on the card provider. Authorizations expire;
   confirm capture-by date before purchase. If receipt exceeds limit, do not
   purchase or capture; obtain a new authorization.
6. Click Pro / Test payments, then Try Pro. Stripe creates a recurring
   $49.99/month test subscription. Check status in Stripe and the test panel.
   Cancel test subscriptions in the test dashboard when finished.

The pilot uses the v14 delivery fees ($25/$45/$65 plus $10 ASAP), not the
later proposed Economy/Standard/Express plans. Materials use the same averaged
catalog as the review. A 15% authorization allowance covers estimated tax and
price variation; cap is $1,000 of material allowance. Unknown material estimates
must be confirmed in the catalog before Stripe test checkout. Demo mode remains
available. Test checkout does not create a real delivery or activate membership
benefits. Project-manager approval remains demo-only.

An optional owner-only server capture/cancel API exists for future integration.
Set `DARTRUN_PAYMENT_ADMIN_TOKEN` to a unique random secret of 32+ characters;
never expose it in browser code. POST JSON to /api/payments with Content-Type
application/json, Origin set to the configured site URL, Authorization Bearer
<admin token>, and body {act:"capture",id:"pi_...",receiptCents:2000} (or
act:"cancel" without receiptCents). The dashboard remains the simplest option.
No card data or Stripe secret is stored in local browser records. The random
checkout verification token is stored locally for the browser that initiated
checkout; clearing browser storage loses that status view, not the Stripe
record. Stripe's own objects are the test source of truth.

### Not ready for live operation

- No real Stripe calls were made by the automated mock tests.
- No webhook/order database or durable customer account/membership provisioning
  is implemented. Test state is verified by retrieving the Stripe session;
  browser-local records cannot authorize real fulfillment. Add signed webhook
  processing with durable idempotency, authenticated server order records and
  membership lifecycle before launch.
- Vercel driver and GPS endpoints need a durable database and trusted
  authentication; never accept the original OpenAI identity header directly
  from the public internet. The original private Worker can still be built and
  tested as before. The local dev server is not a production backend.
- Tax, cancellations, refunds, payment/receipt reconciliation and subscription
  terms must be finalized. Do not remove the enforced test key guard.

Verification: npm run build:vercel; npm run test:payments; npm run build;
npm run validate; node scripts/test-{estimates,market,time,driver,gps}.mjs
(run each individually). The Stripe tests mock Stripe HTTP responses.


## Driver dispatch: Vercel test pilot

The driver's private inbox is `/dispatch.html`. Stripe-authorized test deliveries appear there even if the customer closes the browser. The existing sample driver and Pro subscription remain separate. There is no real dispatch, automatic capture, or new GPS integration in this pilot.

The feature is **off by default**. Keep it off while configuring the services:

1. Create a dedicated Supabase project, open its SQL Editor, and run `supabase/dispatch.sql`. The table has RLS enabled and no public read/write access.
2. In the DartRun Vercel project's Settings → Environment Variables, enter the following values privately. Do not place them in GitHub or client JavaScript. Use the same environment (Production or a dedicated preview) for all configuration.

| Variable | Value |
|---|---|
| `SUPABASE_URL` | Dedicated project HTTPS API URL |
| `SUPABASE_SECRET_KEY` | Supabase backend secret key; legacy service role key supported through `SUPABASE_SERVICE_ROLE_KEY` |
| `DARTRUN_SITE_URL` | Exact deployed HTTPS origin with no path |
| `DARTRUN_DRIVER_PASSWORD` | Unique random password of at least 20 characters; enter it privately on the driver's iPhone |
| `STRIPE_SECRET_KEY` | Existing Stripe sandbox secret (never live) |
| `STRIPE_WEBHOOK_SECRET` | Signing secret from the Stripe test event destination |
| `RESEND_API_KEY` | Resend server-side sending key (if email enabled) |
| `DARTRUN_FROM_EMAIL` | Allowed sender; for personal testing, see Resend's test-sender restrictions |
| `DARTRUN_DRIVER_EMAIL` | Owner's confirmed email |
| `TWILIO_ACCOUNT_SID` | Twilio account SID (if SMS enabled) |
| `TWILIO_AUTH_TOKEN` | Twilio account auth token |
| `TWILIO_FROM_NUMBER` | Approved SMS-capable sender in international format |
| `DARTRUN_DRIVER_PHONE` | Owner's verified phone in international format |
| `DARTRUN_DISPATCH` | Set to `1` only after all required settings are ready |

At least one notification provider must be configured. Start with email or enable both. Twilio trial and US sender registration restrictions may prevent custom SMS until an eligible sender/account is configured. Test authorization uses no money, but sending actual SMS/email can incur provider fees.

3. In the Stripe **test** dashboard, add an HTTPS webhook event destination at `https://YOUR-DEPLOYMENT/api/stripe-webhook`. Subscribe to snapshot events `payment_intent.amount_capturable_updated`, `payment_intent.canceled` and `payment_intent.succeeded`. Copy the test destination's signing secret into Vercel, never into code.
4. Set `DARTRUN_DISPATCH=1` and redeploy. On an iPhone open the inbox and enter the private driver password. Complete a new Stripe test order with test card 4242 4242 4242 4242, future expiry and any three-digit CVC. Check the inbox and receipt of the configured email/SMS. Existing orders created before configuration will not send alerts.

Only a verified sandbox PaymentIntent with a complete manual-capture authorization becomes a dispatch. Real Stripe keys and live events are rejected. Pro subscriptions and unpaid demo orders do not trigger alerts. Provider states indicate submission/queueing, not delivery; check your provider dashboard for delivery results. Failed or uncertain messages are not blindly retried to avoid duplicate SMS; the order remains in the inbox. If an alert is unconfirmed, check provider logs and the inbox. Order details (pickup, job site, notes) remain behind the driver password; the email contains a material summary and link. Keep the password private and use only dummy order details during the pilot.

`npm run test:dispatch` exercises the server logic with mocked Stripe, Supabase, Resend and Twilio services. Actual provider connectivity requires credentials and an end-to-end test. The existing demo driver GPS and sample order flow are not linked to this test inbox yet.


## Customer accounts (Supabase Auth)

Customer account page: `/account.html`. Owner-only customer list: `/owner.html`.
Passwords are stored exclusively by Supabase Auth; DartRun profiles store normalized unique usernames, email, verification status, customer ID and one saved delivery address. Signed-in orders link to the customer ID verified by Supabase, not a client-supplied ID. Existing orders without a customer ID remain guest/test orders. Order history contains the last 100 authorized, captured or canceled test orders; no unpaid/pending orders appear. This does not activate paid Pro benefits or migrate older browser-only demo runs.

### Activate (one-time setup)

Leave the feature off during setup; guest checkout and driver dispatch remain unchanged.

1. In the **existing DartRun Supabase project**, run the entire `supabase/accounts.sql` migration in SQL Editor. It is additive and transactional, and relies on the existing `dartrun_test_orders` table. Profiles use RLS; customers can only see their own profile/orders and change their own saved address. All owner reads go through the authenticated server endpoint. Supabase Auth's trigger enforces unique case-insensitive usernames (normalized lowercase).
2. In Supabase Authentication → URL Configuration, set the Site URL to the deployed site origin and allow the exact redirect `https://dartrun.vercel.app/account.html`. Keep email/password signups and **Confirm email** enabled. Sign-up sends Supabase's confirmation email; this pilot's authentication mail is separate from dispatch emails. Supabase's default email service has rate/recipient restrictions: configure authorized custom SMTP for production customer signups (the existing order alerts remain on Resend).
3. In Vercel, confirm one of the **publishable** or legacy anonymous variables is present: `SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_ANON_KEY` or `NEXT_PUBLIC_SUPABASE_ANON_KEY`. The Supabase integration commonly creates one of these. Existing URL and server key remain server-side. Never use the secret/service-role key as the publishable key.
4. Set a new Vercel production variable `DARTRUN_OWNER_PASSWORD` to a long random password (at least 16 characters, preferably 20+, and **different** from the driver password). This owner-only password unlocks customer management; it is never stored in the browser or database.
5. Set `DARTRUN_ACCOUNTS=1` and redeploy. Keep `DARTRUN_DISPATCH=1` and Stripe in sandbox mode.

Test: create a customer, confirm email, sign in using the username, save an address, and place a new Stripe test order. Check the existing driver inbox/email and customer order history. Create a separate account and verify neither can see the other's order. Use the owner page with the distinct owner password to view customers. The pilot does not yet implement password recovery, active Pro subscription entitlements, account deletion or multiple saved addresses. Review production auth delivery and abuse controls before opening customer registration publicly.


### Automatic delivery tiers
The selection cards show relative cost ($, $$, $$$); checkout uses the exact delivery fee.
The driver handles units (one box, pack, roll or individual loose item). For Shop for me the app sums quantities; prepaid pickups require the customer to enter the count. Customers estimate total packed weight in lb and choose standard, bulky, or special handling. The highest matching tier wins:
- Dart: 1–4 units, up to 20 lb, standard size ($25).
- Darts: 5–8 units or over 20 lb up to 50 lb when neither count nor handling requires Bucket ($45).
- Bucket of Darts: 9+ units, over 50 lb, or bulky/long (up to 6 ft) ($65).
- Initial self-service capacity cutoff: over 100 lb total, any one package over 50 lb, longer than 6 ft, or two-person handling requires manual capacity confirmation before ordering. One unit over 50 lb is automatically blocked. These are pilot limits, not a guarantee of vehicle suitability.
- The same policy runs in the browser and the payment API. The backend recomputes shopping quantity and service price, stores the calculated tier and declared load details with dispatch, and rejects missing/invalid load measurements or a stale authorization amount. There is no database migration: new details live in the existing JSON order field. Weight/size are customer estimates and should be confirmed against the actual load.
- Run `npm run test:tiers` for quantity and weight boundary, oversized load, capacity, tampering and dispatch tests.

### Nearby store finder
Set `GEOAPIFY_API_KEY` as a sensitive server-only Vercel environment variable (Production and Preview as needed), then redeploy. Create a key at https://myprojects.geoapify.com/; Geoapify's free plan currently permits commercial use with attribution and a daily quota. The finder searches its hardware / houseware / building-materials category, not a guarantee of every supplier or current inventory. The customer can explicitly share their current location or enter a US job-site ZIP; choose 3, 5, 10, 15, 25 or 50 straight-line miles. ZIP searches use the ZIP center; these are not driving distances. Geoapify and OpenStreetMap attribution is included. Only the selected store name and address are carried into the existing order payload; the search coordinate is not persisted by the app.
Without a key, searches use a limited Denver metro directory. The Vercel build supplements bundled coordinates using the Census batch address geocoder. ZIP centers use local data or Zippopotam.us. Manual entry remains available. No fake nearby stores are returned. Requests are bounded and locally rate-limited per IP; for higher-traffic production use configure shared/distributed rate limiting and monitor API quota. Test with `npm run test:stores`, and with a real key verify a GPS or ZIP search and both order modes on the deployed site.
