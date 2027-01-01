import assert from 'node:assert/strict';
import {handlePayments,quote} from '../server/payments.js';
const origin='https://dart.example',token='a'.repeat(64);
const env={Secert_key:'sk_test_fake',DARTRUN_PAYMENT_ADMIN_TOKEN:'a'.repeat(40)};
const order={type:0,load:{count:2,weightLb:10,handling:'standard'},shop:true,asap:false,parts:[{sku:'196197',qty:2,cost:1}],fee:1};
const q=quote(order);
assert.deepEqual(q,{service:2500,materials:2748,limit:3161,total:5661,tier:0,load:{count:2,weightLb:10,handling:'standard'}});
assert.throws(()=>quote({...order,parts:[{sku:'unknown',qty:1}]}));
assert.throws(()=>quote({...order,parts:[{sku:'196197',qty:-1}]}));
let form,meta,intentStatus='requires_capture',mode='order',calls=0;
const id='cs_test_123456789012345',pi='pi_1234567890';
const fake=async(url,opts)=>{
 calls++;assert.equal(opts.headers.Authorization,'Bearer sk_test_fake');
 const result=data=>Response.json({livemode:false,...data});
 if(url.endsWith('/checkout/sessions')){
  form=opts.body;meta=Object.fromEntries([...form].filter(([k])=>k.startsWith('metadata[')).map(([k,v])=>[k.slice(9,-1),v]));
  return result({id,url:'https://checkout.stripe.com/c/pay/demo'});
 }
 if(url.includes('/checkout/sessions/'))return result({metadata:meta,status:'complete',payment_status:'paid',subscription:{status:'active'},payment_intent:{status:intentStatus,amount_capturable:q.total,amount_received:0}});
 if(url.endsWith('/capture')){assert.equal(opts.body.get('amount_to_capture'),'4500');intentStatus='succeeded';return result({status:intentStatus,amount_received:4500})}
 if(url.endsWith('/cancel'))return result({status:'canceled'});
 if(url.endsWith('/'+pi))return result({metadata:meta,amount:q.total,amount_capturable:q.total,currency:'usd',status:intentStatus});
 throw Error('unexpected');
};
async function call(b,status=200,options={}){
 const req=new Request(origin+'/api/payments',{method:'POST',headers:{origin,'content-type':'application/json',...options.headers},body:JSON.stringify(b)});
 const r=await handlePayments(req,options.env||env,fake);const d=await r.json();assert.equal(r.status,status,JSON.stringify(d));return d
}
await call({act:'quote',order},200);assert.equal(calls,0);
await call({act:'create',kind:'order',token,order,confirmedTotal:1},400);
await call({act:'create',kind:'order',token,order,confirmedTotal:q.total},503,{env:{Secert_key:'sk_live_fake'}});
await call({act:'create',kind:'order',token,order,confirmedTotal:q.total},403,{headers:{origin:'https://evil.example'}});
assert.equal(calls,0);
await call({act:'create',kind:'order',token,order,confirmedTotal:q.total});
assert.equal(form.get('payment_intent_data[capture_method]'),'manual');
assert.equal(form.get('line_items[0][price_data][unit_amount]'),'2500');
assert.equal(form.get('line_items[1][price_data][unit_amount]'),'3161');
await call({act:'status',id,token:'b'.repeat(64)},404);
assert.equal((await call({act:'status',id,token})).status,'requires_capture');
await call({act:'capture',id:pi,receiptCents:2000},403);
const admin={headers:{authorization:'Bearer '+env.DARTRUN_PAYMENT_ADMIN_TOKEN}};
await call({act:'capture',id:pi,receiptCents:3162},400,admin);
assert.equal((await call({act:'capture',id:pi,receiptCents:2000},200,admin)).captured,4500);
await call({act:'capture',id:pi,receiptCents:2000},409,admin);
await call({act:'create',kind:'pro',token:'c'.repeat(64)});
assert.equal(form.get('mode'),'subscription');assert.equal(form.get('line_items[0][price_data][unit_amount]'),'4999');
assert.equal(form.get('line_items[0][price_data][recurring][interval]'),'month');
assert.equal((await call({act:'status',id,token:'c'.repeat(64)})).status,'active');
console.log('Stripe mock tests passed: pricing, hold, capture, ownership, test-only guard, Pro.');

