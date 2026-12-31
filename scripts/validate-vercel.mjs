import fs from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const products=vm.runInNewContext(fs.readFileSync('public/products.js','utf8')+'\nproducts');
assert.deepEqual(JSON.parse(fs.readFileSync('server/catalog.json')),Object.fromEntries(products.map(p=>[p.sku,p.cost])));
for(const f of ['public/index.html','public/driver.html','api/payments.js','public/payments.js','api/dispatch.js','api/stripe-webhook.js','public/dispatch.html','public/dispatch.js','public/dispatch.css','api/accounts.js','public/account.html','public/owner.html','public/account.js','public/owner.js','public/accounts.css'])assert(fs.existsSync(f),f);
console.log('Static assets and server price snapshot validated.');


