import {createHash,createHmac,timingSafeEqual} from 'node:crypto';

const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
const digest=value=>createHash('sha256').update(value).digest();
const equal=(a,b)=>typeof a==='string'&&typeof b==='string'&&timingSafeEqual(digest(a),digest(b));
const idOK=id=>typeof id==='string'&&/^[a-f0-9]{64}$/.test(id);
const intentOK=id=>typeof id==='string'&&/^pi_[A-Za-z0-9]{8,100}$/.test(id);
export const dispatchEnabled=env=>env.DARTRUN_DISPATCH==='1';
function dbConfig(env){
 const url=env.SUPABASE_URL||'',key=env.SUPABASE_SECRET_KEY||env.SUPABASE_SERVICE_ROLE_KEY||'';
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url)||!key)throw fail('Test dispatch database is not configured.',503);
 return {url:url.replace(/\/$/,''),key};
}
function site(env){
 const url=env.DARTRUN_SITE_URL||'';
 if(!/^https:\/\/[a-zA-Z0-9.-]+\/?$/.test(url))throw fail('Test dispatch site URL is not configured.',503);
 return url.replace(/\/$/,'');
}
function ready(env){
 dbConfig(env);site(env);
 if(!/^whsec_\S+$/.test(env.STRIPE_WEBHOOK_SECRET||'')||typeof env.DARTRUN_DRIVER_PASSWORD!=='string'||env.DARTRUN_DRIVER_PASSWORD.length<20)throw fail('Test dispatch authentication is not configured.',503);
 if(!env.RESEND_API_KEY&&!env.TWILIO_ACCOUNT_SID)throw fail('Configure at least one dispatch notification provider.',503);
 if(env.RESEND_API_KEY&&(!env.DARTRUN_DRIVER_EMAIL||!env.DARTRUN_FROM_EMAIL))throw fail('Email alerts are not configured.',503);
 if(env.TWILIO_ACCOUNT_SID&&(!env.TWILIO_AUTH_TOKEN||!/^\+[1-9]\d{7,14}$/.test(env.DARTRUN_DRIVER_PHONE||'')||!/^\+[1-9]\d{7,14}$/.test(env.TWILIO_FROM_NUMBER||'')))throw fail('SMS alerts are not configured.',503);
}
function clean(value,max,required=false){
 if(value==null&&!required)return '';
 if(typeof value!=='string'||value.length>max||required&&!value.trim())throw fail('Review your delivery details.');
 return value.trim().replace(/[\u0000-\u001f\u007f]/g,' ');
}
export function dispatchDetails(order,q){
 const d=order.details;
 if(!d||typeof d!=='object')throw fail('Review your delivery details.');
 const extra={};
 if(d.returnType!==undefined){
  if(order.shop||!['return','exchange'].includes(d.returnType))throw fail('Invalid return service.');
  extra.returnType=d.returnType;
  if(d.returnPhoto!==undefined){
   const photo=d.returnPhoto;
   if(!photo||photo.type!=='image/jpeg'||typeof photo.data!=='string'||photo.data.length>43000||!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(photo.data))throw fail('Invalid return item photo.');
   extra.returnPhoto={type:'image/jpeg',data:photo.data};
  }
  if(d.returnType==='exchange'){
   extra.correctItem=clean(d.correctItem,190,true);
   extra.exchangeRef=clean(d.exchangeRef,40);
  }else if(d.correctItem||d.exchangeRef)throw fail('Choose exchange to request a replacement.');
 }
 return {...extra,type:q.tier,load:q.load,shop:order.shop,asap:order.asap,pickup:clean(d.pickup,150,true),site:clean(d.site,150,true),notes:clean(d.notes,130),when:clean(d.when,100,true),
  deliverBy:Number.isSafeInteger(d.deliverBy)&&d.deliverBy>0?d.deliverBy:null,
  ticket:order.shop?'':clean(d.ticket,40,true),items:order.shop?'':clean(d.items,190,true),
  parts:order.shop?order.parts.map((p,i)=>({sku:p.sku,qty:p.qty,...(p.sku?{}:{unitEstimate:p.unitEstimate}),name:clean(d.parts?.[i]?.name,240,true)})):[]};
}
async function db(env,fetcher,query,method='GET',body,prefer){
 const {url,key}=dbConfig(env);
 const headers={apikey:key,'Content-Type':'application/json'};
 if(!key.startsWith('sb_secret_'))headers.Authorization='Bearer '+key;
 if(prefer)headers.Prefer=prefer;
 const r=await fetcher(url+'/rest/v1/dartrun_test_orders?'+query,{method,headers,body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(8000)});
 if(!r.ok)throw fail('Test dispatch database unavailable.',503);
 const raw=await r.text();
 return raw.trim()?JSON.parse(raw):[];
}
const one=async(env,f,id)=> (await db(env,f,'id=eq.'+id+'&limit=1'))[0];
const patch=(env,f,id,condition,fields)=>db(env,f,'id=eq.'+id+condition,'PATCH',fields,'return=representation');
export async function prepareDispatch(env,fetcher,id,order,q,customerId=null){
 ready(env);
 const details=dispatchDetails(order,q);
 await db(env,fetcher,'on_conflict=id','POST',{id,details,service:q.service,material_limit:q.limit,...(customerId?{customer_id:customerId}:{})},'resolution=ignore-duplicates,return=minimal');
 const saved=await one(env,fetcher,id);
 // JSONB object keys may be returned in a different order. Compare canonical recursively.
 const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
 if(!saved||(saved.customer_id??null)!==customerId||saved.service!==q.service||saved.material_limit!==q.limit||JSON.stringify(canonical(saved.details))!==JSON.stringify(canonical(details)))throw fail('Order changed. Start a new checkout.',409);
}
export function verifyStripeSignature(raw,header,secret,now=Date.now()){
 if(!secret||typeof header!=='string')return false;
 const fields=header.split(',').map(v=>v.split('='));
 const t=fields.find(([k])=>k==='t')?.[1];
 if(!/^\d{1,16}$/.test(t||'')||Math.abs(now/1000-Number(t))>300)return false;
 const expected=createHmac('sha256',secret).update(t+'.'+raw).digest('hex');
 return fields.some(([k,v])=>k==='v1'&&/^[a-f0-9]{64}$/.test(v||'')&&equal(expected,v));
}
const dollars=cents=>'$'+(cents/100).toFixed(2);
const shortId=id=>id.slice(0,8).toUpperCase();
async function notifyChannel(env,f,row,channel){
 const key=channel+'_state';
 if(channel==='email'&&!env.RESEND_API_KEY||channel==='sms'&&!env.TWILIO_ACCOUNT_SID)return;
 // Conditional atomic claim prevents concurrent/retried Stripe events from sending duplicates.
 const claimed=await patch(env,f,row.id,'&'+key+'=eq.pending&payment_state=eq.authorized',{[key]:'sending'});
 if(!claimed.length)return;
 const d=row.details,link=site(env)+'/dispatch.html',ref=shortId(row.id);
 let succes=false;
 try{
  if(channel==='email'){
   const list=d.shop?d.parts.map(p=>p.qty+' x '+p.name+(p.sku?' (SKU '+p.sku+')':p.unitEstimate?' (customer estimate ).join('\n'):d.returnType?'Collect from job site and return: '+d.items+(d.correctItem?'\nBring back to same site: '+d.correctItem+(d.exchangeRef?' (prepaid)':' (even exchange)'):''):d.items;
   const text='TEST ORDER '+ref+'\n'+(d.returnType==='exchange'?'Return and exchange':d.returnType?'Return only':d.shop?'Shop for materials':'Pick up prepaid order')+'\nDelivery: '+d.when+(d.load?'\nLoad: '+d.load.count+' units, '+(d.load.weightLb==null?'weight unknown':d.load.weightLb+' lb')+', '+d.load.handling:'')+'\nMaterials:\n'+list+'\nAuthorized maximum: '+dollars(row.service+row.material_limit)+' (test only)\nOpen your private inbox for the store, job site, and order details: '+link+'\nNo real purchases or deliveries.';
   const response=await f('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'dartrun-test-'+row.id},body:JSON.stringify({from:env.DARTRUN_FROM_EMAIL,to:[env.DARTRUN_DRIVER_EMAIL],subject:'DartRun TEST order #'+ref,text}),signal:AbortSignal.timeout(8000)});
   succes=response.ok;
  }else{
   const sid=env.TWILIO_ACCOUNT_SID;
   const response=await f('https://api.twilio.com/2010-04-01/Accounts/'+encodeURIComponent(sid)+'/Messages.json',{method:'POST',headers:{Authorization:'Basic '+Buffer.from(sid+':'+env.TWILIO_AUTH_TOKEN).toString('base64'),'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({To:env.DARTRUN_DRIVER_PHONE,From:env.TWILIO_FROM_NUMBER,Body:'DartRun TEST order #'+ref+'. Card authorized. Open '+link+' to review. No real delivery.'}),signal:AbortSignal.timeout(8000)});
   succes=response.ok;
  }
 }catch{/* Unknown delivery result: do not blindly retry an SMS. */}
 await patch(env,f,row.id,'&'+key+'=eq.sending',{[key]:succes?'queued':'failed'});
}
export async function handleStripeWebhook(req,env=process.env,f=fetch){
 try{
  if(req.method!=='POST')return reply({error:'Use POST.'},405);
  if(!dispatchEnabled(env))return reply({disabled:true});
  ready(env);
  const raw=await req.text();
  if(raw.length>1000000||!verifyStripeSignature(raw,req.headers.get('stripe-signature'),env.STRIPE_WEBHOOK_SECRET))return reply({error:'Invalid Stripe signature.'},400);
  let event;try{event=JSON.parse(raw)}catch{return reply({error:'Invalid event.'},400)}
  if(event.livemode!==false||!['payment_intent.amount_capturable_updated','payment_intent.canceled','payment_intent.succeeded'].includes(event.type))return reply({ignored:true});
  const pi=event.data?.object,m=pi?.metadata;
  if(pi?.livemode!==false||m?.purpose!=='dartrun-test-v1'||m.kind!=='order'||m.dispatch!=='1'||!idOK(m.owner)||!intentOK(pi.id))return reply({ignored:true});
  const row=await one(env,f,m.owner);
  if(!row)throw fail('Order not found yet.',503);
  if(pi.currency!=='usd'||pi.capture_method!=='manual'||pi.amount!==row.service+row.material_limit||Number(m.service)!==row.service||Number(m.limit)!==row.material_limit||row.payment_intent&&row.payment_intent!==pi.id)return reply({error:'Authorization mismatch.'},409);
  // Retrieve current sandbox state so late or out-of-order events cannot revive canceled orders.
  const key=env.STRIPE_SECRET_KEY||env.Secert_key;
  if(!/^sk_test_[A-Za-z0-9]+$/.test(key||''))throw fail('Stripe test mode required.',503);
  const response=await f('https://api.stripe.com/v1/payment_intents/'+pi.id,{headers:{Authorization:'Bearer '+key,'Stripe-Version':'2025-09-30.clover'},signal:AbortSignal.timeout(8000)});
  if(!response.ok)throw fail('Could not verify authorization.',503);
  const current=await response.json();
  if(current.livemode!==false||current.id!==pi.id||current.amount!==pi.amount||current.metadata?.owner!==m.owner||current.currency!=='usd'||current.capture_method!=='manual')throw fail('Authorization mismatch.',409);
  if(current.status==='canceled'||current.status==='succeeded'){
   await patch(env,f,row.id,'&or=(payment_intent.is.null,payment_intent.eq.'+pi.id+')',{payment_intent:pi.id,payment_state:current.status==='canceled'?'canceled':'captured'});
   return reply({received:true});
  }
  if(current.status!=='requires_capture'||current.amount_capturable!==pi.amount)return reply({ignored:true});
  await patch(env,f,row.id,'&payment_state=eq.pending',{payment_intent:pi.id,payment_state:'authorized'});
  // Test orders only. Email and SMS are genuine notifications, never purchases.
  await Promise.all([notifyChannel(env,f,row,'email'),notifyChannel(env,f,row,'sms')]);
  return reply({received:true});
 }catch(e){return reply({error:e.status?e.message:'Test dispatch service unavailable.'},e.status||503)}
}
export async function handleDispatch(req,env=process.env,f=fetch){
 try{
  if(req.method!=='POST')return reply({error:'Use POST.'},405);
  if(!dispatchEnabled(env))throw fail('Test dispatch is not enabled yet.',503);
  ready(env);
  if(req.headers.get('origin')!==site(env)||req.headers.get('content-type')?.split(';')[0]!=='application/json')throw fail('Open the DartRun driver inbox directly.',403);
  if(!equal(req.headers.get('authorization'),'Bearer '+env.DARTRUN_DRIVER_PASSWORD))throw fail('Incorrect driver password.',403);
  const raw=await req.text();if(raw.length>2000)throw fail('Invalid request.',413);
  let b;try{b=JSON.parse(raw)}catch{throw fail('Invalid request.')}
  if(b?.act==='list'){
   const rows=await db(env,f,'payment_state=neq.pending&order=created_at.desc&limit=100');
   return reply({orders:rows});
  }
  if(b?.act==='accept'&&idOK(b.id)){
   const updated=await patch(env,f,b.id,'&payment_state=eq.authorized&accepted_at=is.null',{accepted_at:new Date().toISOString()});
   if(!updated.length)throw fail('Order already accepted or no longer authorized.',409);
   return reply({accepted:true});
  }
  throw fail('Unknown action.');
 }catch(e){return reply({error:e.status?e.message:'Driver inbox unavailable.'},e.status||503)}
}

+(p.unitEstimate/100).toFixed(2)+' each)':'')).join('\n'):d.returnType?'Collect from job site and return: '+d.items+(d.correctItem?'\nBring back to same site: '+d.correctItem+(d.exchangeRef?' (prepaid)':' (even exchange)'):''):d.items;
   const text='TEST ORDER '+ref+'\n'+(d.returnType==='exchange'?'Return and exchange':d.returnType?'Return only':d.shop?'Shop for materials':'Pick up prepaid order')+'\nDelivery: '+d.when+(d.load?'\nLoad: '+d.load.count+' units, '+(d.load.weightLb==null?'weight unknown':d.load.weightLb+' lb')+', '+d.load.handling:'')+'\nMaterials:\n'+list+'\nAuthorized maximum: '+dollars(row.service+row.material_limit)+' (test only)\nOpen your private inbox for the store, job site, and order details: '+link+'\nNo real purchases or deliveries.';
   const response=await f('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'dartrun-test-'+row.id},body:JSON.stringify({from:env.DARTRUN_FROM_EMAIL,to:[env.DARTRUN_DRIVER_EMAIL],subject:'DartRun TEST order #'+ref,text}),signal:AbortSignal.timeout(8000)});
   succes=response.ok;
  }else{
   const sid=env.TWILIO_ACCOUNT_SID;
   const response=await f('https://api.twilio.com/2010-04-01/Accounts/'+encodeURIComponent(sid)+'/Messages.json',{method:'POST',headers:{Authorization:'Basic '+Buffer.from(sid+':'+env.TWILIO_AUTH_TOKEN).toString('base64'),'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({To:env.DARTRUN_DRIVER_PHONE,From:env.TWILIO_FROM_NUMBER,Body:'DartRun TEST order #'+ref+'. Card authorized. Open '+link+' to review. No real delivery.'}),signal:AbortSignal.timeout(8000)});
   succes=response.ok;
  }
 }catch{/* Unknown delivery result: do not blindly retry an SMS. */}
 await patch(env,f,row.id,'&'+key+'=eq.sending',{[key]:succes?'queued':'failed'});
}
export async function handleStripeWebhook(req,env=process.env,f=fetch){
 try{
  if(req.method!=='POST')return reply({error:'Use POST.'},405);
  if(!dispatchEnabled(env))return reply({disabled:true});
  ready(env);
  const raw=await req.text();
  if(raw.length>1000000||!verifyStripeSignature(raw,req.headers.get('stripe-signature'),env.STRIPE_WEBHOOK_SECRET))return reply({error:'Invalid Stripe signature.'},400);
  let event;try{event=JSON.parse(raw)}catch{return reply({error:'Invalid event.'},400)}
  if(event.livemode!==false||!['payment_intent.amount_capturable_updated','payment_intent.canceled','payment_intent.succeeded'].includes(event.type))return reply({ignored:true});
  const pi=event.data?.object,m=pi?.metadata;
  if(pi?.livemode!==false||m?.purpose!=='dartrun-test-v1'||m.kind!=='order'||m.dispatch!=='1'||!idOK(m.owner)||!intentOK(pi.id))return reply({ignored:true});
  const row=await one(env,f,m.owner);
  if(!row)throw fail('Order not found yet.',503);
  if(pi.currency!=='usd'||pi.capture_method!=='manual'||pi.amount!==row.service+row.material_limit||Number(m.service)!==row.service||Number(m.limit)!==row.material_limit||row.payment_intent&&row.payment_intent!==pi.id)return reply({error:'Authorization mismatch.'},409);
  // Retrieve current sandbox state so late or out-of-order events cannot revive canceled orders.
  const key=env.STRIPE_SECRET_KEY||env.Secert_key;
  if(!/^sk_test_[A-Za-z0-9]+$/.test(key||''))throw fail('Stripe test mode required.',503);
  const response=await f('https://api.stripe.com/v1/payment_intents/'+pi.id,{headers:{Authorization:'Bearer '+key,'Stripe-Version':'2025-09-30.clover'},signal:AbortSignal.timeout(8000)});
  if(!response.ok)throw fail('Could not verify authorization.',503);
  const current=await response.json();
  if(current.livemode!==false||current.id!==pi.id||current.amount!==pi.amount||current.metadata?.owner!==m.owner||current.currency!=='usd'||current.capture_method!=='manual')throw fail('Authorization mismatch.',409);
  if(current.status==='canceled'||current.status==='succeeded'){
   await patch(env,f,row.id,'&or=(payment_intent.is.null,payment_intent.eq.'+pi.id+')',{payment_intent:pi.id,payment_state:current.status==='canceled'?'canceled':'captured'});
   return reply({received:true});
  }
  if(current.status!=='requires_capture'||current.amount_capturable!==pi.amount)return reply({ignored:true});
  await patch(env,f,row.id,'&payment_state=eq.pending',{payment_intent:pi.id,payment_state:'authorized'});
  // Test orders only. Email and SMS are genuine notifications, never purchases.
  await Promise.all([notifyChannel(env,f,row,'email'),notifyChannel(env,f,row,'sms')]);
  return reply({received:true});
 }catch(e){return reply({error:e.status?e.message:'Test dispatch service unavailable.'},e.status||503)}
}
export async function handleDispatch(req,env=process.env,f=fetch){
 try{
  if(req.method!=='POST')return reply({error:'Use POST.'},405);
  if(!dispatchEnabled(env))throw fail('Test dispatch is not enabled yet.',503);
  ready(env);
  if(req.headers.get('origin')!==site(env)||req.headers.get('content-type')?.split(';')[0]!=='application/json')throw fail('Open the DartRun driver inbox directly.',403);
  if(!equal(req.headers.get('authorization'),'Bearer '+env.DARTRUN_DRIVER_PASSWORD))throw fail('Incorrect driver password.',403);
  const raw=await req.text();if(raw.length>2000)throw fail('Invalid request.',413);
  let b;try{b=JSON.parse(raw)}catch{throw fail('Invalid request.')}
  if(b?.act==='list'){
   const rows=await db(env,f,'payment_state=neq.pending&order=created_at.desc&limit=100');
   return reply({orders:rows});
  }
  if(b?.act==='accept'&&idOK(b.id)){
   const updated=await patch(env,f,b.id,'&payment_state=eq.authorized&accepted_at=is.null',{accepted_at:new Date().toISOString()});
   if(!updated.length)throw fail('Order already accepted or no longer authorized.',409);
   return reply({accepted:true});
  }
  throw fail('Unknown action.');
 }catch(e){return reply({error:e.status?e.message:'Driver inbox unavailable.'},e.status||503)}
}

