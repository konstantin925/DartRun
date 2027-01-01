import assert from 'node:assert/strict';
import {createHash,createHmac} from 'node:crypto';
import {handlePayments,quote} from '../server/payments.js';
import {dispatchDetails,handleDispatch,handleStripeWebhook,verifyStripeSignature} from '../server/dispatch.js';
const origin='https://dart.example',token='a'.repeat(64),id=createHash('sha256').update(token).digest('hex'),pi='pi_1234567890';
const env={DARTRUN_DISPATCH:'1',DARTRUN_SITE_URL:origin,STRIPE_SECRET_KEY:'sk_test_mock',STRIPE_WEBHOOK_SECRET:'whsec_mock',SUPABASE_URL:'https://example.supabase.co',SUPABASE_SECRET_KEY:'sb_secret_mock',DARTRUN_DRIVER_PASSWORD:'example-password-never-use',RESEND_API_KEY:'mock',DARTRUN_DRIVER_EMAIL:'driver@example.invalid',DARTRUN_FROM_EMAIL:'DartRun <test@example.invalid>',TWILIO_ACCOUNT_SID:'ACmock',TWILIO_AUTH_TOKEN:'mock',TWILIO_FROM_NUMBER:'+15555550100',DARTRUN_DRIVER_PHONE:'+15555550101'};
const order={type:0,load:{count:2,weightLb:10,handling:'standard'},shop:true,asap:true,parts:[{sku:'196197',qty:2}],details:{contactName:'Test Customer',contactPhone:'+15555550123',contactEmail:'customer@example.invalid',pickup:'Any hardware store nearby',site:'Sample site',notes:'Test only',when:'ASAP',parts:[{name:'Sample part'}]}};
const q=quote(order);
const pickupOrder={...order,shop:false,parts:[],details:{...order.details,pickup:'Rexel Denver',ticket:'WC-1048',items:'Three packs of EMT connectors',parts:[]}};
const pickupDetails=dispatchDetails(pickupOrder,quote(pickupOrder));
assert.equal(pickupDetails.shop,false);assert.equal(pickupDetails.ticket,'WC-1048');assert.equal(pickupDetails.contactPhone,'+15555550123');
let row,meta,mail=0,sms=0,piState='requires_capture',checkout=0,failSms=false;
const fake=async(url,opts={})=>{
 const u=new URL(url),method=opts.method||'GET';
 if(u.host==='example.supabase.co'){
  assert.equal(opts.headers.apikey,env.SUPABASE_SECRET_KEY);assert.equal(opts.headers.Authorization,undefined);
  const p=u.searchParams;
  if(method==='POST'){if(!row)row={...JSON.parse(opts.body),payment_intent:null,payment_state:'pending',email_state:'pending',sms_state:'pending',accepted_at:null,created_at:new Date().toISOString()};return new Response(null,{status:204})}
  if(method==='PATCH'){
   if(!row||p.get('id')!=='eq.'+row.id)return Response.json([]);
   for(const k of ['payment_state','email_state','sms_state','accepted_at'])if(p.has(k)&&p.get(k)!==(row[k]===null?'is.null':'eq.'+row[k]))return Response.json([]);
   Object.assign(row,JSON.parse(opts.body));return Response.json([row]);
  }
  if(!row||p.get('payment_state')==='neq.pending'&&row.payment_state==='pending')return Response.json([]);
  return Response.json([row]);
 }
 if(u.host==='api.stripe.com'){
  assert.equal(opts.headers.Authorization,'Bearer sk_test_mock');
  if(u.pathname==='/v1/checkout/sessions'){
   checkout++;meta=Object.fromEntries([...opts.body].filter(([k])=>k.startsWith('metadata[')).map(([k,v])=>[k.slice(9,-1),v]));
   assert.equal(meta.dispatch,'1');assert.equal(opts.body.get('payment_intent_data[metadata][dispatch]'),'1');assert(!String(opts.body).includes('Sample+site'));
   return Response.json({id:'cs_test_123456789012345',livemode:false,url:'https://checkout.stripe.com/c/pay/demo'});
  }
  assert.equal(u.pathname,'/v1/payment_intents/'+pi);
  return Response.json(intent());
 }
 if(u.host==='api.resend.com'){mail++;assert.equal(JSON.parse(opts.body).to[0],env.DARTRUN_DRIVER_EMAIL);assert(opts.headers['Idempotency-Key'].includes(id));const text=JSON.parse(opts.body).text;assert(!text.includes('Sample site'));assert(text.includes('SHOP FOR ME — driver shops for listed items'));assert(text.includes('Customer: Test Customer'));assert(text.includes('Customer phone: +15555550123'));return Response.json({id:'queued'})}
 if(u.host==='api.twilio.com'){sms++;assert.equal(opts.body.get('To'),env.DARTRUN_DRIVER_PHONE);const text=opts.body.get('Body');assert(text.includes('TEST'));assert(text.includes('SHOP FOR ME'));assert(text.includes('Test Customer +15555550123'));return Response.json({}, {status:failSms?400:201})}
 throw Error('Unexpected endpoint');
};
function intent(){return {id:pi,livemode:false,metadata:meta,capture_method:'manual',currency:'usd',amount:q.total,amount_capturable:piState==='requires_capture'?q.total:0,status:piState}}
const req=(path,body,headers={})=>new Request(origin+path,{method:'POST',headers:{origin,'content-type':'application/json',...headers},body:JSON.stringify(body)});
const payment=async(body,status,config=env)=>assert.equal((await handlePayments(req('/api/payments',body),config,fake)).status,status);
const driver=async(body,status,auth='Bearer '+env.DARTRUN_DRIVER_PASSWORD)=>{
 const r=await handleDispatch(req('/api/dispatch',body,{authorization:auth}),env,fake);assert.equal(r.status,status);return r.json()
};
const signed=async(event,status,signature)=>{
 const raw=JSON.stringify(event),t=Math.floor(Date.now()/1000),sig=createHmac('sha256',env.STRIPE_WEBHOOK_SECRET).update(t+'.'+raw).digest('hex');
 const request=new Request(origin+'/api/stripe-webhook',{method:'POST',headers:{'stripe-signature':signature??'t='+t+',v1='+sig},body:raw});
 const r=await handleStripeWebhook(request,env,fake);assert.equal(r.status,status,await r.text());
};
await payment({act:'create',kind:'order',token,order,confirmedTotal:q.total},503,{...env,SUPABASE_SECRET_KEY:''});
await payment({act:'create',kind:'order',token,order:{...order,details:{...order.details,site:''}},confirmedTotal:q.total},400);
await payment({act:'create',kind:'order',token,order,confirmedTotal:q.total},200);
assert.equal(row.id,id);assert.equal(checkout,1);assert.equal(row.payment_state,'pending');assert.equal(mail+sms,0);
await driver({act:'list'},403,'Bearer wrong');
assert.equal((await driver({act:'list'},200)).orders.length,0);
await payment({act:'create',kind:'order',token,order:{...order,details:{...order.details,site:'Changed'}},confirmedTotal:q.total},409);
const event={livemode:false,type:'payment_intent.amount_capturable_updated',data:{object:intent()}};
await signed(event,400,'t=1,v1='+'a'.repeat(64));
assert.equal(verifyStripeSignature('{}','t=1,v1='+'b'.repeat(64),env.STRIPE_WEBHOOK_SECRET),false);
await signed({...event,livemode:true},200);
await signed({...event,data:{object:{...intent(),metadata:{...meta,kind:'pro'}}}},200);
assert.equal(mail+sms,0);
await Promise.all([signed(event,200),signed(event,200)]);
assert.equal(mail,1);assert.equal(sms,1);assert.equal(row.email_state,'queued');assert.equal(row.sms_state,'queued');
assert.equal(row.payment_state,'authorized');assert.equal((await driver({act:'list'},200)).orders[0].details.site,'Sample site');
await driver({act:'accept',id},200);await driver({act:'accept',id},409);
piState='canceled';await signed({...event,type:'payment_intent.canceled',data:{object:intent()}},200);
assert.equal(row.payment_state,'canceled');await signed(event,200);assert.equal(mail+sms,2);assert.equal(row.payment_state,'canceled');
row.payment_state='pending';row.payment_intent=null;row.sms_state='pending';row.email_state='pending';row.accepted_at=null;piState='requires_capture';failSms=true;
await signed(event,200);assert.equal(row.sms_state,'failed');await signed(event,200);assert.equal(sms,2);
console.log('Dispatch mock tests passed: signed sandbox authorization, no prepayment or Pro alerts, private inbox, duplicate prevention, payment cancellation, provider failure.');

