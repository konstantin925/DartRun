import {createHash,timingSafeEqual} from 'node:crypto';
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(x);
const username=x=>typeof x==='string'&&/^[a-z0-9][a-z0-9_.-]{2,29}$/.test(x);
const email=x=>typeof x==='string'&&x.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x);
const normalized=x=>typeof x==='string'?x.trim().toLowerCase():'';
const safeEqual=(a,b)=>typeof a==='string'&&typeof b==='string'&&timingSafeEqual(createHash('sha256').update(a).digest(),createHash('sha256').update(b).digest());
const orderFields='id,customer_id,created_at,details,service,material_limit,payment_state,accepted_at,driver_status,driver_lat,driver_lng,driver_accuracy_m,driver_location_at,store_departure_at,store_arrival_at,site_departure_at,completed_at';
const profileFields='id,username,email,email_verified,created_at,saved_address';
const AC='__Host-dartrun_access',RC='__Host-dartrun_refresh';
export const accountsEnabled=env=>env.DARTRUN_ACCOUNTS==='1';
function config(env,admin=false){
 const url=env.SUPABASE_URL||env.NEXT_PUBLIC_SUPABASE_URL||'';
 const key=admin?(env.SUPABASE_SECRET_KEY||env.SUPABASE_SERVICE_ROLE_KEY||''):(env.SUPABASE_PUBLISHABLE_KEY||env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||env.SUPABASE_ANON_KEY||env.NEXT_PUBLIC_SUPABASE_ANON_KEY||'');
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url)||!key)throw fail('Customer account service is not configured.',503);
 // Never use a server/admin key for password authentication.
 if(!admin&&(key.startsWith('sb_secret_')||key===env.SUPABASE_SERVICE_ROLE_KEY||key===env.SUPABASE_SECRET_KEY))throw fail('Customer account public key is not configured.',503);
 return {url:url.replace(/\/$/,''),key};
}
function checkMail(r){
 if(r.ok)return;
 const code=r.data?.error_code||r.data?.code;
 if(code==='email_address_not_authorized')throw fail('DartRun cannot send verification emails to this address yet. Please contact support.',503);
 if(code==='over_email_send_rate_limit'||r.status===429)throw fail('Email request limit reached. Check your inbox for the latest link before requesting another.',429);
 if(code==='email_address_invalid')throw fail('Check your email address and try again.');
 if(/sending confirmation email/i.test(r.data?.msg||r.data?.message||''))throw fail('Verification email could not be sent. Please try again later.',503);
}
function origin(env){
 if(env.VERCEL==='1'||env.NODE_ENV==='production')return 'https://www.dartrun.app';
 const v=env.DARTRUN_SITE_URL||'';
 if(!/^https:\/\/[a-zA-Z0-9.-]+\/?$/.test(v))throw fail('Customer account site is not configured.',503);
 return v.replace(/\/$/,'');
}
function equivalentOrigin(a,b){
 try{
  const x=new URL(a),y=new URL(b);
  const host=u=>u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&u.pathname==='/'&&!u.search&&!u.hash?u.hostname.toLowerCase().replace(/^www\./,''):'';
  return !!host(x)&&host(x)===host(y);
 }catch{return false}
}
function cookies(req){
 const out={};
 for(const item of (req.headers.get('cookie')||'').split(';')){
  const i=item.indexOf('=');
  if(i>0){const k=item.slice(0,i).trim();if([AC,RC].includes(k))out[k]=item.slice(i+1).trim()}
 }
 return out;
}
const validToken=x=>typeof x==='string'&&x.length>=8&&x.length<=5000&&/^[A-Za-z0-9._~-]+$/.test(x);
const cookie=(name,value,maxAge)=>name+'='+value+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age='+maxAge;
const clearCookies=()=>[cookie(AC,'',0),cookie(RC,'',0)];
function sessionCookies(s){
 if(!validToken(s.access_token)||!validToken(s.refresh_token))throw fail('Unexpected authentication response.',502);
 const maxAge=Number.isSafeInteger(s.expires_in)?Math.max(1,Math.min(86400,s.expires_in)):3600;
 return [cookie(AC,s.access_token,maxAge),cookie(RC,s.refresh_token,60*60*24*30)];
}
function reply(data,status=200,setCookies=[]){
 const headers=new Headers({'Cache-Control':'no-store','Referrer-Policy':'no-referrer'});
 for(const value of setCookies)headers.append('Set-Cookie',value);
 return Response.json(data,{status,headers});
}
async function call(env,f,path,{admin=false,token,method='GET',body,prefer}={}){
 const {url,key}=config(env,admin);
 const headers={apikey:key,'Content-Type':'application/json'};
 if(token)headers.Authorization='Bearer '+token;
 else if(admin&&!key.startsWith('sb_secret_'))headers.Authorization='Bearer '+key;
 if(prefer)headers.Prefer=prefer;
 let r;try{r=await f(url+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(8000)})}
 catch{throw fail('Customer account service is temporarily unavailable.',503)}
 let data=null;
 const raw=await r.text();
 if(raw.trim())try{data=JSON.parse(raw)}catch{throw fail('Customer account service returned an unexpected response.',502)}
 return {ok:r.ok,status:r.status,data};
}
function dbPath(table,filters){
 return '/rest/v1/'+table+'?'+new URLSearchParams(filters);
}
async function rows(env,f,table,filters,opts={}){
 const r=await call(env,f,dbPath(table,filters),opts);
 if(!r.ok||!Array.isArray(r.data))throw fail('Customer database unavailable. Check that the account migration is installed.',503);
 return r.data;
}
async function userFor(env,f,token){
 if(!validToken(token))return null;
 const r=await call(env,f,'/auth/v1/user',{token});
 if(r.status===401||r.status===403)return null;
 if(!r.ok)throw fail('Authentication service unavailable.',503);
 if(!uuid(r.data?.id)||!email(r.data.email)||!r.data.email_confirmed_at)return null;
 return r.data;
}
async function profileFor(env,f,user,token){
 const found=await rows(env,f,'dartrun_customers',{select:profileFields,id:'eq.'+user.id,limit:'1'},{token});
 if(found.length!==1||found[0].id!==user.id||!found[0].email_verified)throw fail('Customer profile not found. Please verify your email and sign in again.',403);
 return found[0];
}
async function resolve(env,f,req,refresh){
 const c=cookies(req),a=c[AC],b=c[RC];
 if(!a&&!b)return {profile:null,cookies:[]};
 let token=a,user=await userFor(env,f,a),updated=[];
 if(!user&&refresh&&validToken(b)){
  const r=await call(env,f,'/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:b}});
  if(r.ok){updated=sessionCookies(r.data);token=r.data.access_token;user=await userFor(env,f,token)}
  else if(r.status>=500||r.status===429)throw fail('Authentication service unavailable.',503);
 }
 if(!user)throw Object.assign(fail('Your session expired. Please sign in again.',401),{clearSession:refresh});
 return {profile:await profileFor(env,f,user,token),token,cookies:updated};
}
// Payment handlers only trust the verified Auth identity; never an ID from the checkout body.
// The account page refreshes an expired access token before checkout.
export async function checkoutCustomer(req,env,f){
 if(!accountsEnabled(env))return null;
 const result=await resolve(env,f,req,false);
 return result.profile?.id||null;
}
async function history(env,f,id,token,admin=false){
 return rows(env,f,'dartrun_test_orders',{select:orderFields,customer_id:'eq.'+id,payment_state:'neq.pending',order:'created_at.desc',limit:'100'},{token,admin});
}
function ownerAllowed(req,env){
 const pwd=env.DARTRUN_OWNER_PASSWORD;
 return typeof pwd==='string'&&pwd.length>=16&&pwd!==env.DARTRUN_DRIVER_PASSWORD&&safeEqual(req.headers.get('authorization'),'Bearer '+pwd);
}
export async function handleAccounts(req,env=process.env,f=fetch){
 try{
  if(req.method!=='POST')return reply({error:'Use POST.'},405);
  if(req.headers.get('content-type')?.split(';')[0]!=='application/json'||req.headers.get('sec-fetch-site')==='cross-site')throw fail('Open DartRun directly.',403);
  const raw=await req.text();if(raw.length>5000)throw fail('Request too large.',413);
  let b;try{b=JSON.parse(raw)}catch{throw fail('Invalid request.')}
  if(!accountsEnabled(env))return b?.act==='identity'?reply({enabled:false,customer:null}):reply({error:'Customer accounts are not enabled yet.'},503);
  if(!equivalentOrigin(req.headers.get('origin')||'',origin(env)))throw fail('Open DartRun directly.',403);
  if(b?.act==='forgot-password'){
   const address=normalized(b.email);
   if(!email(address))throw fail('Enter a valid email address.');
   const r=await call(env,f,'/auth/v1/recover?redirect_to='+encodeURIComponent(origin(env)+'/account.html'),{method:'POST',body:{email:address}});
   checkMail(r);
   if(!r.ok&&r.data?.error_code!=='user_not_found')throw fail('Unable to request a reset link. Please try later.',503);
   return reply({message:'If this email is registered, check your inbox and spam folder for a password reset link.'});
  }
  if(b?.act==='reset-password'){
   if(typeof b.password!=='string'||b.password.length<8||b.password.length>72)throw fail('Use 8–72 characters.');
   const expired='This link is invalid or expired. Request a new password reset link.';
   if(!await userFor(env,f,b.token))throw fail(expired,401);
   const r=await call(env,f,'/auth/v1/user',{method:'PUT',token:b.token,body:{password:b.password}});
   if(!r.ok){
    if(r.status===401||r.status===403)throw fail(expired,401);
    if(r.status===422)throw fail('Choose a stronger password different from your previous one.');
    throw fail('Could not change the password. Please try again later.',503);
   }
   try{await call(env,f,'/auth/v1/logout?scope=global',{method:'POST',token:b.token})}catch{}
   return reply({message:'Password updated. Sign in with your new password.'},200,clearCookies());
  }
  if(b?.act==='signup'){
   const name=normalized(b.username),address=normalized(b.email);
   if(!username(name)||!email(address)||typeof b.password!=='string'||b.password.length<8||b.password.length>72)throw fail('Use a 3–30 character username, valid email and password of 8–72 characters.');
   const r=await call(env,f,'/auth/v1/signup?redirect_to='+encodeURIComponent(origin(env)+'/account.html'),{method:'POST',body:{email:address,password:b.password,data:{dartrun_username:name}}});
   checkMail(r);
   if(r.ok&&r.data?.access_token&&r.data?.user?.email_confirmed_at)return reply({confirmed:true,message:'Account confirmed. Sign in with your email and password.'});
   if(!r.ok){if(r.status===429)throw fail('Too many attempts. Please wait before trying again.',429);if(r.status>=500)throw fail('Registration failed. Username may be taken, or the account database may need setup.',409);throw fail('Could not create the account. Check the username, email and password.',400)}
   // Do not disclose whether an existing email was registered. Confirmation is handled by Auth.
   return reply({message:'Already verified? Sign in with your email and password. You won’t receive another confirmation email. For a new account, open the confirmation link in your inbox or spam folder first.'});
  }
  if(b?.act==='resend-verification'){
   const address=normalized(b.email);
   if(!email(address))throw fail('Enter a valid email address.');
   const r=await call(env,f,'/auth/v1/resend?redirect_to='+encodeURIComponent(origin(env)+'/account.html'),{method:'POST',body:{type:'signup',email:address}});
   checkMail(r);
   if(!r.ok&&r.data?.error_code!=='user_not_found')throw fail('Unable to request a verification email. Try signing in or request a link later.',503);
   // Never expose whether the email exists or has already been verified.
   return reply({message:'If this account still needs verification, we will send a new link. Check your inbox and spam folder.'});
  }
  if(b?.act==='login'){
   let address=normalized(b.login);
   if(typeof b.password!=='string'||b.password.length<1||b.password.length>72)throw fail('Invalid username or password.',401);
   if(!email(address)){
    if(!username(address))throw fail('Invalid username or password.',401);
    const p=await rows(env,f,'dartrun_customers',{select:'email',username:'eq.'+address,limit:'1'},{admin:true});
    // Always make an Auth request even if no account matched, to avoid a cheap username oracle.
    address=p[0]?.email||'nonexistent-login@example.invalid';
   }
   const r=await call(env,f,'/auth/v1/token?grant_type=password',{method:'POST',body:{email:address,password:b.password}});
   if(!r.ok){if(r.status===429)throw fail('Too many attempts. Please wait before trying again.',429);if(r.status>=500)throw fail('Authentication service unavailable.',503);if(r.data?.code==='email_not_confirmed'||r.data?.error_code==='email_not_confirmed')return reply({error:'Confirm your email before signing in. Check your inbox or request a new email below.',code:'email_not_confirmed'},403);throw fail('Invalid username or password.',401)}
   const c=sessionCookies(r.data),u=await userFor(env,f,r.data.access_token);
   if(!u)throw fail('Confirm your email before signing in.',403);
   const profile=await profileFor(env,f,u,r.data.access_token);
   return reply({customer:profile},200,c);
  }
  if(b?.act==='logout'){
   const token=cookies(req)[AC];
   if(validToken(token))try{await call(env,f,'/auth/v1/logout?scope=local',{token,method:'POST'})}catch{}
   return reply({ok:true},200,clearCookies());
  }
  if(['owner-list','owner-orders'].includes(b?.act)){
   if(!ownerAllowed(req,env))throw fail('Owner access denied.',403);
   if(b.act==='owner-orders'){
    if(!uuid(b.id))throw fail('Invalid customer.');
    const found=await rows(env,f,'dartrun_customers',{select:profileFields,id:'eq.'+b.id,limit:'1'},{admin:true});
    if(!found.length)throw fail('Customer not found.',404);
    return reply({customer:found[0],orders:await history(env,f,b.id,undefined,true)});
   }
   const q=normalized(b.query);
   if(q.length>100||q&&!/^[a-z0-9@._+\-]+$/.test(q))throw fail('Search by username or email.');
   const page=Number.isSafeInteger(b.page)&&b.page>=0&&b.page<=10000?b.page:0;
   const filters={select:profileFields,order:'created_at.desc,id.asc',limit:'51',offset:String(page*50)};
   if(q)filters.or='(username.ilike.*'+q+'*,email.ilike.*'+q+'*)';
   const found=await rows(env,f,'dartrun_customers',filters,{admin:true});
   return reply({customers:found.slice(0,50),more:found.length>50,page});
  }
  if(['identity','history','save-address'].includes(b?.act)){
   const s=await resolve(env,f,req,true);
   if(b.act==='identity')return reply({enabled:true,customer:s.profile},200,s.cookies);
   if(!s.profile)throw fail('Sign in to your customer account.',401);
   if(b.act==='history')return reply({customer:s.profile,orders:await history(env,f,s.profile.id,s.token)},200,s.cookies);
   if(typeof b.address!=='string'||b.address.length>150||/[\u0000-\u001f\u007f]/.test(b.address))throw fail('Enter a delivery address up to 150 characters.');
   const result=await rows(env,f,'dartrun_customers',{id:'eq.'+s.profile.id,select:profileFields},{token:s.token,method:'PATCH',body:{saved_address:b.address.trim()},prefer:'return=representation'});
   if(result.length!==1)throw fail('Could not save address.',409);
   return reply({customer:result[0]},200,s.cookies);
  }
  throw fail('Unknown action.');
 }catch(e){return reply({error:e.status?e.message:'Customer account service unavailable.'},e.status||503,e.clearSession?clearCookies():[])}
}
