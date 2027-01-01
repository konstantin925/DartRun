'use strict';
const el=id=>document.getElementById(id);
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const usd=n=>'$'+(n/100).toFixed(2);
let current=null,busy=false,trackingBusy=false,accountMaps=new Map(),siteCache=new Map();
const message=(text='')=>{el('message').textContent=text;el('message').hidden=!text};
async function api(act,data={}){
 const r=await fetch('/api/accounts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({act,...data}),cache:'no-store'});
 const j=await r.json().catch(()=>({error:'Customer account service unavailable.'}));
 if(!r.ok)throw Object.assign(new Error(j.error||'Unable to complete request.'),{status:r.status,code:j.code});
 return j;
}
function mode(signup){el('loginForm').hidden=signup;el('signupForm').hidden=!signup;el('loginTab').setAttribute('aria-pressed',String(!signup));el('signupTab').setAttribute('aria-pressed',String(signup));}
function signalAuth(){try{localStorage.setItem('dartrun-auth-change',String(Date.now()))}catch{}}
function signedOut(){current=null;el('dashboard').hidden=true;el('auth').hidden=false;el('logout').hidden=true;el('accountTitle').textContent='Welcome to DartRun';el('orders').replaceChildren();el('profileName').textContent='';el('profileEmail').textContent='';el('address').value='';}
function profile(customer){current=customer;showAccountPro(customer);el('auth').hidden=true;el('dashboard').hidden=false;el('logout').hidden=false;el('accountTitle').textContent='My account';el('profileName').textContent=customer.username;el('profileEmail').textContent=customer.email;el('address').value=customer.saved_address||'';}
function orders(items){
 accountMaps.forEach(m=>m.remove());accountMaps.clear();
 const field=(label,v)=>v?'<div><dt>'+esc(label)+'</dt><dd>'+esc(v)+'</dd></div>':'';
 el('orders').innerHTML=items.length?items.map(o=>{
 const d=o.details||{},state=o.payment_state==='canceled'?'Canceled':o.accepted_at?progress(o).label:o.payment_state==='captured'?'Captured':'Authorized';
 const live=o.payment_state==='authorized'&&!!o.accepted_at&&o.driver_status!=='delivered';
 return '<article class="account-order"><div class="order-top"><div><strong>Order #'+esc(o.id.slice(0,8).toUpperCase())+'</strong><div><small>'+esc(new Date(o.created_at).toLocaleString())+'</small></div></div><span class="order-status">'+state+'</span></div><b>'+(d.returnType==='exchange'?'Return &amp; exchange':d.returnType?'Return only':d.shop?'Shop for materials':'Pick up order')+'</b><dl>'+field('Delivery tier',tierLabel(d.type))+field('Load',tierLoadLabel(d.load))+(d.returnType?field('Collect from job site',d.site)+field('Pickup notes',d.notes)+field('Return items',d.items)+field('Receipt / RMA',d.ticket)+field('Return to store',d.pickup)+(d.returnType==='exchange'?field('Replacement for same job site',d.correctItem)+field('Replacement pickup',d.exchangeRef||'Even exchange'):'')+field('Requested time',d.when):field('Pickup',d.pickup)+field('Delivery',d.site)+field('Requested time',d.when)+field('Items',d.items))+'</dl>'+
 (d.parts?.length?'<ul>'+d.parts.map(p=>'<li>'+esc(p.qty)+' × '+esc(p.name)+'</li>').join('')+'</ul>':'')+'<div class="order-total"><span>Original authorization (test)</span><strong>'+usd(o.service+o.material_limit)+'</strong></div>'+
 (o.accepted_at&&o.payment_state!=='canceled'?progress(o).html:'')+(live?'<section class="account-live"><strong>Live delivery</strong><p data-track-status="'+esc(o.id)+'">Waiting for the driver’s first location update.</p><div class="account-live-map" id="customer-map-'+esc(o.id)+'" aria-label="Driver location map"></div><small data-track-time="'+esc(o.id)+'">Updates arrive about once a minute while the driver is sharing location.</small></section>':'')+'</article>'
 }).join(''):'<p class="panel muted">No authorized orders yet. Start a new delivery while signed in.</p>';
 items.filter(o=>o.payment_state==='authorized'&&o.accepted_at&&o.driver_status!=='delivered').forEach(o=>mountCustomerMap(o));
}
async function geocodeCustomerSite(site){
 if(siteCache.has(site))return siteCache.get(site);
 try{
  const r=await fetch('https://photon.komoot.io/api/?limit=1&q='+encodeURIComponent(site),{cache:'no-store'});
  const j=r.ok?await r.json():null,c=j?.features?.[0]?.geometry?.coordinates;
  const result=Array.isArray(c)&&Number.isFinite(c[0])&&Number.isFinite(c[1])?[c[1],c[0]]:null;
  siteCache.set(site,result);return result;
 }catch{return null}
}
async function mountCustomerMap(o){
 const id='customer-map-'+o.id,node=document.getElementById(id);if(!node||!window.L)return;
 const driver=o.driver_lat!==null&&o.driver_lat!==undefined&&o.driver_lng!==null&&o.driver_lng!==undefined&&Number.isFinite(Number(o.driver_lat))&&Number.isFinite(Number(o.driver_lng))?[Number(o.driver_lat),Number(o.driver_lng)]:null;
 const site=await geocodeCustomerSite(o.details?.site||'');
 if(!node.isConnected)return;
 const center=driver||site||[39.7392,-104.9903];
 const map=L.map(node,{zoomControl:true,scrollWheelZoom:false}).setView(center,driver&&site?12:13);
 L.tileLayer('https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}',{maxZoom:19,attribution:'USGS · The National Map'}).addTo(map);
 if(site)L.marker(site).addTo(map).bindPopup('Delivery site');
 if(driver)L.circleMarker(driver,{radius:9,color:'#007d91',fillColor:'#13d6e4',fillOpacity:1,weight:3}).addTo(map).bindPopup('Driver’s latest location');
 if(driver&&site)map.fitBounds(L.latLngBounds([driver,site]).pad(.22),{maxZoom:15});
 accountMaps.set(id,map);
 const status=document.querySelector('[data-track-status="'+CSS.escape(o.id)+'"]');
 const time=document.querySelector('[data-track-time="'+CSS.escape(o.id)+'"]');
 if(status)status.textContent=driver?'Latest shared driver location.':'Driver accepted the run. Waiting for the first location update.';
 if(time&&o.driver_location_at){
  const age=Math.max(0,Math.floor((Date.now()-Date.parse(o.driver_location_at))/60000));
  time.textContent='Last location update '+(age<1?'just now':age+' min ago')+(o.driver_accuracy_m?' · accuracy ±'+Math.round(o.driver_accuracy_m)+' m':'')+'.';
 }
}
async function task(button,fn){if(busy)return;busy=true;if(button)button.disabled=true;message();try{await fn()}catch(e){if(e.status===401&&current)signedOut();if(e.code==='email_not_confirmed'){el('verificationHelp').open=true;if(el('login').value.includes('@'))el('resendEmail').value=el('login').value}message(e.message)}finally{busy=false;if(button)button.disabled=false}}
async function loadHistory(){if(trackingBusy)return;trackingBusy=true;try{const r=await api('history');profile(r.customer);orders(r.orders)}finally{trackingBusy=false}}
el('loginTab').onclick=()=>{mode(false);message()};
el('signupTab').onclick=()=>{mode(true);message()};
el('loginForm').onsubmit=e=>{e.preventDefault();task(e.submitter,async()=>{const password=el('password').value;el('password').value='';const r=await api('login',{login:el('login').value,password});signalAuth();if(new URLSearchParams(location.search).get('next')==='runs'){location.replace('/#runs');return}profile(r.customer);await loadHistory()})};
el('signupForm').onsubmit=e=>{e.preventDefault();task(e.submitter,async()=>{const password=el('newPassword').value;el('newPassword').value='';const r=await api('signup',{username:el('username').value,email:el('email').value,password});el('login').value=el('email').value;el('resendEmail').value=el('email').value;mode(false);el('verificationHelp').open=!r.confirmed;message(r.message)})};
el('resendForm').onsubmit=e=>{e.preventDefault();task(e.submitter,async()=>{const r=await api('resend-verification',{email:el('resendEmail').value});message(r.message)})};
el('addressForm').onsubmit=e=>{e.preventDefault();task(e.submitter,async()=>{const r=await api('save-address',{address:el('address').value});profile(r.customer);message('Saved delivery address updated.')})};
el('refresh').onclick=e=>task(e.currentTarget,loadHistory);
el('logout').onclick=e=>task(e.currentTarget,async()=>{await api('logout');signalAuth();signedOut();el('password').value='';message('Signed out.')});
(async()=>{
 let recoveryToken='';
 function recovery(reset){
  signedOut();el('auth').hidden=true;el('recovery').hidden=false;
  el('forgotForm').hidden=reset;el('resetForm').hidden=!reset;
  el('accountTitle').textContent=reset?'Choose a new password':'Reset your password';
  message();
 }
 el('forgot').onclick=()=>{
  recovery(false);
  el('forgotEmail').value=el('login').value.includes('@')?el('login').value:'';
  el('forgotEmail').focus();
 };
 el('forgotForm').onsubmit=e=>{
  e.preventDefault();
  task(e.submitter,async()=>{
   const r=await api('forgot-password',{email:el('forgotEmail').value});
   message(r.message);
  });
 };
 el('resetForm').onsubmit=e=>{
  e.preventDefault();
  task(e.submitter,async()=>{
   const password=el('resetPassword').value;
   if(password!==el('repeatPassword').value)return message('Passwords don’t match. Please retype them.');
   let r;
   try{r=await api('reset-password',{token:recoveryToken,password})}
   catch(err){if(err.status===401){recoveryToken='';el('resetForm').reset();recovery(false)}throw err}
   recoveryToken='';el('resetForm').reset();el('recovery').hidden=true;
   signedOut();mode(false);message(r.message);
  });
 };
 const params=new URLSearchParams(location.hash.slice(1));const verificationError=params.has('error')||params.has('error_code');const confirm=params.get('type')==='signup'&&params.has('access_token');
 if(location.hash)history.replaceState(null,'',location.pathname);
 if(params.get('type')==='recovery'){
  recoveryToken=params.get('access_token')||'';
  recovery(!!recoveryToken);
  if(!recoveryToken)message('Request a fresh password reset link.');
  return;
 }
 if(verificationError){signedOut();message('This email link is invalid or expired. Use Forgot password? for a new reset link or request another verification email below.');return}
 try{const r=await api('identity');if(!r.enabled){signedOut();el('auth').hidden=true;message('Customer accounts are not enabled yet. You can still order as a guest.');return}
 if(r.customer){profile(r.customer);await loadHistory()}else{signedOut();if(verificationError){el('verificationHelp').open=true;message('The verification link expired or is invalid. Request a new email below.')}else if(confirm)message('Email confirmation complete. Sign in to continue.')}}
 catch(e){signedOut();message(e.message)}
})();

function notify(text){el('proStatus').textContent=text}
async function showAccountPro(customer){
 const button=el('joinPro');
 button.hidden=false;button.disabled=false;
 notify('');
 const record=paymentTests().find(x=>x.kind==='pro'&&x.account===customer.id&&x.id);
 if(!record)return;
 button.disabled=true;
 try{
  const result=await refreshStripe(record);
  if(current!==customer)return;
  button.hidden=result.status==='active';
  if(button.hidden)notify('Pro subscription active in Stripe test mode.');
  else if(result.status==='open')button.textContent='Resume checkout';
 }catch{
  if(current===customer){notify('Could not verify your subscription. Reload before trying again.');return}
 }
 if(current===customer)button.disabled=false;
}
el('joinPro').onclick=()=>{
 if(current?.id)startStripe('pro',null,null,el('joinPro'),current.id);
};

let snapshot='';
async function syncRun(){
 if(!current||busy||trackingBusy||document.hidden)return;
 const before=current;
 trackingBusy=true;
 try{
  const r=await api('history');
  if(current!==before||busy)return;
  if(r.customer.id!==before.id)return signedOut();
  const next=JSON.stringify(r.orders);
  if(next!==snapshot){orders(r.orders);snapshot=next}
 }catch(e){if(e.status===401)signedOut();else message('Tracking paused. Retrying shortly.')}
 finally{trackingBusy=false}
}
setInterval(syncRun,15000);
document.addEventListener('visibilitychange',syncRun);

function progress(o){
 const d=o.details||{}, times=[o.accepted_at,o.store_departure_at,o.store_arrival_at,o.site_departure_at,o.completed_at];
 const labels=['Order received','Going to store',d.shop?'At store · Shopping':'Arrived at store','Heading to job site','Completed'];
 if(d.returnType)labels.splice(1,3,'Going to job site','Collecting return',d.correctItem?'Store exchange & redelivery':'Heading to store');
 const n=o.driver_status==='delivered'?5:times.filter(Boolean).length;
 const html='<ol aria-label="Run progress" style="background:#102440;color:white;border-radius:16px;padding:12px 16px;list-style:none;margin:14px 0">'+labels.map((label,i)=>{
 const color=i<n?'#25e0e4':'#8194ae';
 return '<li style="position:relative;display:flex;align-items:center;gap:12px;min-height:40px;font-size:14px;color:'+(i<n?'white':'#bac8dc')+'">'+
 (i<4?'<span style="position:absolute;left:10px;top:50%;height:100%;width:4px;background:'+(i+1<n?color:'#536680')+'"></span>':'')+
 '<span style="position:relative;box-sizing:border-box;border:3px solid '+color+';background:'+(i<n?color:'#102440')+';color:#09223e;border-radius:50%;width:24px;height:24px;flex:none;display:grid;place-items:center;font-weight:bold">'+(i<n?'✓':'')+'</span><span>'+esc(label)+'</span><small style="margin-left:auto;color:'+color+'">'+(times[i]?esc(new Date(times[i]).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})):'')+'</small></li>'
 }).join('')+'</ol>';
 return {n,html,label:labels[n-1]||'Awaiting driver'};
}
