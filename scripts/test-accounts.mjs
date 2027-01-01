import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {handleAccounts,checkoutCustomer} from '../server/accounts.js';
import {handlePayments,quote} from '../server/payments.js';
const origin='https://dart.example',url='https://example.supabase.co';
const env={DARTRUN_ACCOUNTS:'1',DARTRUN_DISPATCH:'1',DARTRUN_SITE_URL:origin,STRIPE_SECRET_KEY:'sk_test_mock',STRIPE_WEBHOOK_SECRET:'whsec_mock',SUPABASE_URL:url,SUPABASE_SECRET_KEY:'sb_secret_mock',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_mock',DARTRUN_DRIVER_PASSWORD:'driver-test-password-1234',DARTRUN_OWNER_PASSWORD:'owner-test-password-12345',RESEND_API_KEY:'mock',DARTRUN_DRIVER_EMAIL:'driver@example.invalid',DARTRUN_FROM_EMAIL:'Test <test@example.invalid>'};
const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222';
const customers=[{id:A,username:'alice',email:'alice@example.invalid',email_verified:true,created_at:'2026-01-01T00:00:00Z',saved_address:''},{id:B,username:'bob',email:'bob@example.invalid',email_verified:true,created_at:'2026-01-01T00:00:00Z',saved_address:''}];
const orders=[{id:'a'.repeat(64),customer_id:A,payment_state:'authorized',details:{site:'Alice site'},service:3500,material_limit:0},{id:'b'.repeat(64),customer_id:B,payment_state:'authorized',details:{site:'Bob site'},service:3500,material_limit:0},{id:'c'.repeat(64),customer_id:null,payment_state:'authorized',details:{site:'Guest site'},service:3500,material_limit:0}];
const accessA='valid.access.alice',accessB='valid.access.bob',refreshA='valid.refresh.alice';
let stripeCount=0,meta,registerBody,resendBody,logoutCount=0;
const user=token=>token===accessA?customers[0]:token===accessB?customers[1]:null;
const fake=async(raw,opts={})=>{
 const u=new URL(raw),method=opts.method||'GET',token=opts.headers?.Authorization?.replace('Bearer ','');
 const body=opts.body&&typeof opts.body==='string'?JSON.parse(opts.body):opts.body;
 const p=u.searchParams,customer=user(token),admin=opts.headers?.apikey===env.SUPABASE_SECRET_KEY;
 if(u.host==='api.stripe.com'){
  stripeCount++;
  if(method==='POST'){meta=Object.fromEntries([...opts.body].filter(([k])=>k.startsWith('metadata[')).map(([k,v])=>[k.slice(9,-1),v]));return Response.json({id:'cs_test_111111111111',livemode:false,url:'https://checkout.stripe.com/test'})}
  return Response.json({livemode:false,metadata:meta,status:'complete',payment_intent:{id:'pi_1234567890',livemode:false,metadata:meta,status:'requires_capture',amount:3500,amount_capturable:3500,currency:'usd',capture_method:'manual'}});
 }
 if(u.host==='api.resend.com')return Response.json({id:'mock'});
 if(u.pathname.startsWith('/auth/v1/')){
  assert.equal(opts.headers.apikey,env.SUPABASE_PUBLISHABLE_KEY);
  if(u.pathname.endsWith('/signup')){registerBody=body;return Response.json({id:'new-id'})}
  if(u.pathname.endsWith('/resend')){resendBody=body;assert.equal(p.get('redirect_to'),origin+'/account.html');return Response.json({})}
  if(u.pathname.endsWith('/token')){
   if(p.get('grant_type')==='refresh_token'&&body.refresh_token===refreshA)return Response.json({access_token:accessA,refresh_token:refreshA,expires_in:3600});
   const c=customers.find(c=>c.email===body.email);
   if(c&&body.password==='unconfirmed-password')return Response.json({code:'email_not_confirmed'},{status:400});
   if(c&&body.password==='test-password')return Response.json({access_token:c.id===A?accessA:accessB,refresh_token:refreshA,expires_in:3600});
   return Response.json({}, {status:400});
  }
  if(u.pathname.endsWith('/logout')){logoutCount++;return new Response(null,{status:204})}
  if(u.pathname.endsWith('/user'))return customer?Response.json({...customer,email_confirmed_at:'2026-01-01T00:00:00Z'}):Response.json({}, {status:401});
 }
 if(u.pathname.endsWith('/dartrun_customers')){
  if(!admin)assert(customer,'user token required');
  let found=customers.filter(c=>admin||c.id===customer.id);
  if(p.has('id'))found=found.filter(c=>'eq.'+c.id===p.get('id'));
  if(p.has('username'))found=found.filter(c=>'eq.'+c.username===p.get('username'));
  if(method==='PATCH'){assert(!admin);assert.deepEqual(Object.keys(body),['saved_address']);found.forEach(c=>c.saved_address=body.saved_address)}
  return Response.json(found);
 }
 if(u.pathname.endsWith('/dartrun_test_orders')){
  if(method==='POST'){assert(admin);if(!orders.some(o=>o.id===body.id))orders.push({...body,payment_state:'pending',email_state:'pending',sms_state:'pending'});return new Response(null,{status:201})}
  let found=orders.filter(o=>admin||customer&&o.customer_id===customer.id&&o.payment_state!=='pending');
  if(p.has('customer_id'))found=found.filter(o=>'eq.'+o.customer_id===p.get('customer_id'));
  if(p.has('id'))found=found.filter(o=>'eq.'+o.id===p.get('id'));
  if(p.has('payment_state'))found=found.filter(o=>p.get('payment_state')==='neq.pending'?o.payment_state!=='pending':p.get('payment_state')==='eq.'+o.payment_state);
  if(p.has('email_state'))found=found.filter(o=>p.get('email_state')==='eq.'+o.email_state);
  if(method==='PATCH')found.forEach(o=>Object.assign(o,body));
  return Response.json(found);
 }
 throw Error('Unexpected request: '+u.pathname);
};
const cook=(a,b)=>[a?'__Host-dartrun_access='+a:'',b?'__Host-dartrun_refresh='+b:''].filter(Boolean).join('; ');
const req=(path,body,headers={})=>new Request(origin+path,{method:'POST',headers:{origin,'content-type':'application/json',...headers},body:JSON.stringify(body)});
async function account(b,status,headers={},e=env){const r=await handleAccounts(req('/api/accounts',b,headers),e,fake);const d=await r.json();assert.equal(r.status,status,JSON.stringify(d));return {d,r}}
await account({act:'identity'},200,{}, {...env,DARTRUN_ACCOUNTS:'0'});
assert.equal((await account({act:'identity'},200)).d.customer,null);
await account({act:'signup',username:'Bad space',email:'new@example.invalid',password:'test-password'},400);
await account({act:'signup',username:'NEW_USER',email:'New@example.invalid',password:'test-password'},200);
assert.deepEqual(registerBody.data,{dartrun_username:'new_user'});
await account({act:'resend-verification',email:'not-an-email'},400);
await account({act:'resend-verification',email:'New@example.invalid'},200);
assert.deepEqual(resendBody,{type:'signup',email:'new@example.invalid'});
assert.equal((await account({act:'login',login:'alice',password:'unconfirmed-password'},403)).d.code,'email_not_confirmed');
await account({act:'login',login:'alice',password:'wrong'},401);
const login=await account({act:'login',login:'ALICE',password:'test-password'},200);
assert.equal(login.d.customer.id,A);assert(!JSON.stringify(login.d).includes(accessA));
assert.equal(login.r.headers.getSetCookie().length,2);assert(login.r.headers.getSetCookie().every(c=>c.includes('HttpOnly')&&c.includes('Secure')));
const a={cookie:cook(accessA,refreshA)},b={cookie:cook(accessB)},owner={authorization:'Bearer '+env.DARTRUN_OWNER_PASSWORD};
assert.deepEqual((await account({act:'history',id:B},200,a)).d.orders.map(x=>x.customer_id),[A]);
assert.deepEqual((await account({act:'history',id:A},200,b)).d.orders.map(x=>x.customer_id),[B]);
await account({act:'history'},401);
await account({act:'history'},403,{...a,origin:'https://evil.example'});
await account({act:'save-address',address:'My site',id:B},200,a);assert.equal(customers[0].saved_address,'My site');assert.equal(customers[1].saved_address,'');
const refreshed=await account({act:'identity'},200,{cookie:cook('expired.token',refreshA)});assert.equal(refreshed.d.customer.id,A);assert.equal(refreshed.r.headers.getSetCookie().length,2);
await account({act:'owner-list'},403,a);await account({act:'owner-list'},403,{authorization:'Bearer '+env.DARTRUN_DRIVER_PASSWORD});
// Owner password length follows the UI; still reject short, missing, shared, and wrong credentials.
const shortOwner='short-owner-key',validOwner='unique-test-key-123';
await account({act:'owner-list'},403,{authorization:'Bearer '+shortOwner},{...env,DARTRUN_OWNER_PASSWORD:shortOwner});
await account({act:'owner-list'},200,{authorization:'Bearer '+validOwner},{...env,DARTRUN_OWNER_PASSWORD:validOwner});
await account({act:'owner-list'},403,{authorization:'Bearer '+validOwner},{...env,DARTRUN_OWNER_PASSWORD:validOwner,DARTRUN_DRIVER_PASSWORD:validOwner});
await account({act:'owner-list'},403,{authorization:'Bearer '+validOwner},{...env,DARTRUN_OWNER_PASSWORD:undefined});
await account({act:'owner-list'},403,{authorization:'Bearer incorrect-owner-123'});

assert.equal((await account({act:'owner-list'},200,owner)).d.customers.length,2);
assert.deepEqual((await account({act:'owner-orders',id:B},200,owner)).d.orders.map(x=>x.customer_id),[B]);
assert.equal(await checkoutCustomer(req('/api/payments',{},a),env,fake),A);
const order={type:0,load:{count:2,weightLb:10,handling:'standard'},shop:false,asap:true,parts:[],details:{contactName:'Alice',contactPhone:'3035550102',site:'Sample address',pickup:'Sample store',when:'ASAP',ticket:'123',items:'Parts'}},q=quote(order);
const body={act:'create',kind:'order',order,confirmedTotal:q.total,token:'1'.repeat(64),customer_id:B};
const pay=async(b,h={},status=200)=>{const r=await handlePayments(req('/api/payments',b,h),env,fake);const d=await r.json();assert.equal(r.status,status,JSON.stringify(d));return d};
await pay(body,a);assert.equal(meta.customer,A);assert.equal(orders.at(-1).customer_id,A);
await pay(body,b,409);assert.equal(stripeCount,1);
await pay({act:'status',id:'cs_test_111111111111',token:body.token},b,404);
await pay({act:'status',id:'cs_test_111111111111',token:body.token},a,200);
assert.equal(orders.at(-1).payment_state,'authorized');assert.equal(orders.at(-1).email_state,'queued');
assert.equal((await account({act:'history'},200,a)).d.orders.length,2);
assert.equal((await account({act:'history'},200,b)).d.orders.length,1);
await pay({...body,fromAccount:true,token:'4'.repeat(64)}, {},401);
await pay({...body,token:'2'.repeat(64)},{});assert.equal(meta.customer,undefined);assert.equal(orders.at(-1).customer_id,undefined);
await pay({...body,token:'3'.repeat(64)},{cookie:cook('invalid.token')},401);
const loggedOut=await account({act:'logout'},200,a);assert.equal(logoutCount,1);assert(loggedOut.r.headers.getSetCookie().every(x=>x.includes('Max-Age=0')));
console.log('Account tests passed: signup, normalized username, Auth login, cookie privacy, refresh, owner permissions, address and order isolation, verified checkout ownership, guest checkout.');
