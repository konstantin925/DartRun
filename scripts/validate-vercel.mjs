import fs from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const products=vm.runInNewContext(fs.readFileSync('public/products.js','utf8')+'\nproducts');
assert.deepEqual(JSON.parse(fs.readFileSync('server/catalog.json')),Object.fromEntries(products.map(p=>[p.sku,p.cost])));
for(const f of ['public/index.html','public/stores.js','public/stores.css','api/stores.js','server/stores.js','public/tiers.js','public/media/dart-motion-tiers.webp','public/driver.html','api/payments.js','public/payments.js','api/dispatch.js','api/stripe-webhook.js','public/dispatch.html','public/dispatch.js','public/dispatch.css','api/accounts.js','public/account.html','public/owner.html','public/account.js','public/owner.js','public/accounts.css'])assert(fs.existsSync(f),f);
const tiers=vm.runInNewContext(fs.readFileSync('public/tiers.js','utf8')+'\nJSON.stringify(deliveryTiers.map(({name,base})=>({name,base})))');
assert.deepEqual(JSON.parse(tiers),[{name:'Dart',base:25},{name:'Darts',base:45},{name:'Bucket of Darts',base:65}]);
console.log('Static assets, branded delivery tiers and server price snapshot validated.');


if(process.env.VERCEL==='1')await import('./locate-stores.mjs');
