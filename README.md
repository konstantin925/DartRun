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
