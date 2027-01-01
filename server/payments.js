import {createHash,timingSafeEqual} from 'node:crypto';
import {dispatchEnabled,prepareDispatch,reconcileAuthorizedDispatch} from './dispatch.js';
import {checkoutCustomer} from './accounts.js';
import catalog from './catalog.json' with {type:'json'};
import '../public/tiers.js';
const tierPolicy=globalThis.DartRunTierPolicy;

const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const hash=v=>createHash('sha256').update(v).digest('hex');
const matching=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.length===b.length&&timingSafeEqual(Buffer.from(hash(a)),Buffer.from(hash(b)));
const integer=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const validToken=t=>typeof t==='string'&&/^[0-9a-f]{64}$/.test(t);
const validSession=id=>typeof id==='string'&&/^cs_test_[A-Za-z0-9_]{10,200}$/.test(id);
const validIntent=id=>typeof id==='string'&&/^pi_[A-Za-z0-9]{8,100}$/.test(id);
const PURPOSE='dartrun-test-v1';

export function quote(order){
 if(!order||typeof order!=='object'||!integer(order.type,0,2)||typeof order.shop!=='boolean'||typeof order.asap!=='boolean')throw fail('Invalid order.');
 let materials=0,shopCount=0;
 if(order.shop){
  if(!Array.isArray(order.parts)||!order.parts.length||order.parts.length>100)throw fail('Review your material list.');
  for(const p of order.parts){
   if(!p||typeof p.sku!=='string'||!integer(p.qty,1,999))throw fail('Check item quantities.');
   const manual=p.sku==='';
   if(!manual&&!Object.hasOwn(catalog,p.sku))throw fail('Refresh the item price before checkout.');
   if(manual&&!integer(p.unitEstimate,1,100000))throw fail('Enter an estimated unit price for each unlisted item.');
   materials+=(manual?p.unitEstimate:catalog[p.sku])*p.qty;
   shopCount+=p.qty;
  }
 }
 // Recompute the load from authoritative quantities, never trust the selected tier or a claimed shop count.
 if(!order.load||typeof order.load!=='object')throw fail('Enter the delivery load quantity, weight and handling. Refresh DartRun if these fields are missing.');
 const load={count:order.shop?shopCount:order.load.count,weightLb:order.load.weightLb,handling:order.load.handling};
 const assessment=tierPolicy.assess(load);
 if(!assessment.valid)throw fail(assessment.error);
 const tier=assessment.type,service=tierPolicy.tiers[tier].base*100+(order.asap?1000:0);
 // Provisional pilot allowance includes estimated supplier tax and price variance.
 const limit=Math.ceil(materials*115/100);
 if(limit>100000)throw fail('Pilot material authorization is limited to $1,000.');
 return {service,materials,limit,total:service+limit,tier,load};
}
function meta(form,prefix,values){
 for(const [k,v] of Object.entries(values))form.set(prefix+'['+k+']',String(v));
}
function line(form,i,name,cents,recurring=false){
 const p='line_items['+i+']';
 form.set(p+'[quantity]','1');form.set(p+'[price_data][currency]','usd');
 form.set(p+'[price_data][unit_amount]',String(cents));form.set(p+'[price_data][product_data][name]',name);
 if(recurring)form.set(p+'[price_data][recurring][interval]','month');
}
function getOrigin(req,env){
 const u=new URL(env.VERCEL==='1'||env.NODE_ENV==='production'?'https://www.dartrun.app':env.DARTRUN_SITE_URL||req.url);
 if(u.protocol!=='https:'&&!(u.protocol==='http:'&&['localhost','127.0.0.1'].includes(u.hostname)))throw fail('Invalid site configuration.',503);
 return u.origin;
}
function config(env){
 const key=env.STRIPE_SECRET_KEY||env.Secert_key;
 // Explicitly refuse live keys, even if they were added accidentally.
 if(typeof key!=='string'||!/^sk_test_[A-Za-z0-9]+$/.test(key))throw fail('Stripe test mode is not configured. No real payments are accepted.',503);
 return key;
}
async function stripe(key,path,{form,idempotency,fetcher=fetch}={}){
 const headers={Authorization:'Bearer '+key,'Stripe-Version':'2025-09-30.clover'};
 if(form)headers['Content-Type']='application/x-www-form-urlencoded';
 if(idempotency)headers['Idempotency-Key']=idempotency;
 const result=await fetcher('https://api.stripe.com/v1/'+path,{method:form?'POST':'GET',headers,body:form,signal:AbortSignal.timeout(12000)});
 const data=await result.json();
 if(!result.ok)throw fail('Stripe could not complete the test request. Check the test dashboard and try again.',502);
 if(data.livemode===true)throw fail('Live Stripe objects are not accepted.',503);
 return data;
}
export async function handlePayments(req,env=process.env,fetcher=fetch){
 try{
  if(req.method!=='POST')return reply({error:'Use POST.'},405);
  const origin=getOrigin(req,env);
  if(req.headers.get('origin')!==origin||req.headers.get('sec-fetch-site')==='cross-site'||req.headers.get('content-type')?.split(';')[0]!=='application/json')throw fail('Use DartRun directly.',403);
  const raw=await req.text();if(raw.length>60000)throw fail('Request too large.',413);
  let b;try{b=JSON.parse(raw)}catch{throw fail('Invalid JSON.')}
  if(!b||typeof b!=='object')throw fail('Invalid request.');
  if(b.act==='quote')return reply(quote(b.order));
  const key=config(env);
  const call=(path,options={})=>stripe(key,path,{...options,fetcher});
  if(b.act==='create'){
   if(!validToken(b.token)||!['order','pro'].includes(b.kind))throw fail('Invalid checkout.');
   const q=b.kind==='order'?quote(b.order):null;
   // Prevent a catalog or fee change from silently increasing the amount the customer reviewed.
   if(q&&b.confirmedTotal!==q.total)throw fail('The estimate changed. Review the new authorization.');
   const customer=await checkoutCustomer(req,env,fetcher);
   if(b.fromAccount&&!customer)throw fail('Sign in again before continuing checkout.',401);
   const dispatch=q&&dispatchEnabled(env);
   if(q&&!dispatch)throw fail('Dispatch is unavailable. No order has been submitted. Try again later.',503);
   if(dispatch)await prepareDispatch(env,fetcher,hash(b.token),b.order,q,customer);
   const metadata={...(dispatch?{dispatch:'1'}:{}),...(customer?{customer}:{}),purpose:PURPOSE,owner:hash(b.token),kind:b.kind,...(q?{service:q.service,limit:q.limit}: {})};
   const form=new URLSearchParams({mode:q?'payment':'subscription',success_url:origin+'/?stripe_session={CHECKOUT_SESSION_ID}#runs',cancel_url:origin+'/?stripe_cancel=1#runs','payment_method_types[0]':'card','adaptive_pricing[enabled]':'false'});
   meta(form,'metadata',metadata);
   if(q){
    line(form,0,b.order.details?.returnType==='exchange'?'DartRun return and exchange (test)':b.order.details?.returnType?'DartRun return (test)':'DartRun delivery (test)',q.service);
    if(q.limit)line(form,1,'Materials authorization allowance (test)',q.limit);
    form.set('payment_intent_data[capture_method]','manual');meta(form,'payment_intent_data[metadata]',metadata);
   }else{
    line(form,0,'DartRun Pro (test)',4999,true);meta(form,'subscription_data[metadata]',metadata);
   }
   const session=await call('checkout/sessions',{form,idempotency:'dartrun:'+hash(b.token)});
   if(!validSession(session.id)||session.livemode!==false||typeof session.url!=='string'||new URL(session.url).origin!=='https://checkout.stripe.com')throw fail('Unexpected Stripe checkout response.',502);
   return reply({id:session.id,url:session.url,quote:q});
  }
  if(b.act==='status'){
   if(!validToken(b.token)||!validSession(b.id))throw fail('Invalid checkout reference.');
   const s=await call('checkout/sessions/'+b.id+'?expand[]=payment_intent&expand[]=subscription');
   const m=s.metadata||{};
   if(s.livemode!==false||m.purpose!==PURPOSE||!matching(m.owner,hash(b.token)))throw fail('Checkout not found.',404);
   if(m.customer&&m.customer!==await checkoutCustomer(req,env,fetcher))throw fail('Checkout not found.',404);
   if(m.kind==='pro'){
    const sub=s.subscription;
    return reply({kind:'pro',status:s.status==='complete'&&s.payment_status==='paid'&&sub?.status==='active'?'active':(sub?.status||s.status),amount:4999});
   }
   if(m.kind!=='order')throw fail('Unknown checkout.',404);
   const p=s.payment_intent;
   if(m.dispatch==='1'&&s.status==='complete'&&p?.status==='requires_capture')await reconcileAuthorizedDispatch(env,fetcher,p,m.owner);
   return reply({kind:'order',orderRef:m.owner.slice(0,8).toUpperCase(),status:p?.status||s.status,authorized:p?.amount_capturable||0,captured:p?.amount_received||0,service:Number(m.service),limit:Number(m.limit)});
  }
  // Optional owner-only server endpoint. Never put this independent admin credential in the browser.
  if(b.act==='capture'||b.act==='cancel'){
   const admin=env.DARTRUN_PAYMENT_ADMIN_TOKEN;
   if(typeof admin!=='string'||admin.length<32||!matching(req.headers.get('authorization'),'Bearer '+admin))throw fail('Not authorized.',403);
   if(!validIntent(b.id))throw fail('Invalid payment reference.');
   const p=await call('payment_intents/'+b.id);
   const m=p.metadata||{},service=Number(m.service),limit=Number(m.limit);
   if(p.livemode!==false||m.purpose!==PURPOSE||m.kind!=='order'||p.currency!=='usd'||!integer(service,2500,7500)||!integer(limit,0,100000)||p.amount!==service+limit||p.status!=='requires_capture')throw fail('Payment is not an eligible uncaptured DartRun test authorization.',409);
   if(b.act==='cancel'){
    const result=await call('payment_intents/'+b.id+'/cancel',{form:new URLSearchParams(),idempotency:'dartrun-cancel:'+b.id});
    return reply({status:result.status});
   }
   if(!integer(b.receiptCents,0,limit)||service+b.receiptCents>p.amount_capturable)throw fail('Receipt exceeds the authorized materials amount.');
   const amount=service+b.receiptCents;
   const form=new URLSearchParams({amount_to_capture:String(amount),'metadata[receipt_cents]':String(b.receiptCents)});
   const result=await call('payment_intents/'+b.id+'/capture',{form,idempotency:'dartrun-capture:'+b.id+':'+amount});
   return reply({status:result.status,captured:result.amount_received});
  }
  throw fail('Unknown payment action.');
 }catch(e){return reply({error:e.status?e.message:'Payment service unavailable. No payment confirmation was recorded.'},e.status||503)}
}


