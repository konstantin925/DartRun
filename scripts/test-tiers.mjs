import assert from 'node:assert/strict';
import {quote,handlePayments} from '../server/payments.js';
import {dispatchDetails} from '../server/dispatch.js';
import '../public/tiers.js';
const policy=globalThis.DartRunTierPolicy;
const load=(count,weightLb,handling='standard')=>({count,weightLb,handling});
const pickup=(count,weightLb,handling='standard',type=1)=>({type,shop:false,asap:false,parts:[],load:load(count,weightLb,handling),details:{pickup:'Store',site:'Site',ticket:'Ticket',items:'Parts',when:'ASAP'}});
for(const [count,weight,handling,tier] of [
 [1,.1,'standard',0],[4,20,'standard',0],[5,1,'standard',1],[8,50,'standard',1],[9,1,'standard',2],
 [2,20.01,'standard',1],[2,50,'standard',1],[2,50.01,'standard',2],[2,100,'standard',2],[2,5,'bulky',2]
]){
 const l=load(count,weight,handling);
 const a=policy.assess(l);assert.equal(a.valid,true);assert.equal(a.type,tier);
 const q=quote(pickup(count,weight,handling));assert.equal(q.tier,tier);assert.equal(q.service,[2500,4500,6500][tier]);assert.deepEqual(q.load,l);
 assert.equal(dispatchDetails(pickup(count,weight,handling),q).type,tier);
}
assert.equal(policy.assess(load(2,null)).type,0);assert.equal(policy.assess(load(2,null)).valid,false);
assert.equal(policy.assess(load(2,101)).capacity,true);
for(const l of [load(0,1),load(2.5,10),load(1,0),load(1,null),load(1,'10'),load(2,100.1),load(1,50.01),load(3,20,'special'),load(1,1,'invalid'),null])assert.throws(()=>quote({...pickup(2,10),load:l}));
const shop={...pickup(2,10),shop:true,parts:[{sku:'196197',qty:2},{sku:'196197',qty:3}]};
const q=quote(shop);assert.equal(q.load.count,5);assert.equal(q.tier,1);assert.equal(q.service,4500);
const tampered={...shop,type:0,load:load(1,10),parts:[{sku:'196197',qty:9}]};
assert.equal(quote(tampered).tier,2);assert.equal(quote(tampered).load.count,9);
assert.equal(quote({...pickup(2,30),asap:true}).service,5500);
assert.throws(()=>quote({...shop,parts:[{sku:'196197',qty:1000}]}));
const origin='https://dart.example';
const request=new Request(origin+'/api/payments',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({act:'create',kind:'order',token:'a'.repeat(64),order:pickup(9,5,'standard',0),confirmedTotal:2500})});
const reply=await handlePayments(request,{STRIPE_SECRET_KEY:'sk_test_fake'},()=>{throw Error('Must not reach Stripe with incorrect total')});
assert.equal(reply.status,400);assert.match((await reply.json()).error,/estimate changed/i);
console.log('Tier tests passed: quantity and weight boundaries, oversize, capacity, incomplete and invalid loads, shop unit sums, server repricing, tampered totals and canonical dispatch.');
