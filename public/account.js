'use strict';
const el=id=>document.getElementById(id);
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const usd=n=>'$'+(n/100).toFixed(2);
let current=null,busy=false,trackingBusy=false,accountMaps=new Map(),snapshot='',allOrders=[],runFilter='all';
const query=new URLSearchParams(location.search);
const trackView=query.get('next')==='tracking',runsView=trackView||query.get('next')==='runs';
const trackSignIn=query.get('signin')==='1';
function trackingPlaceholder(show,guest=false){
 el('trackingPlaceholder').hidden=!show;
 el('trackingSignIn').hidden=!guest;
 el('historyControls').hidden=show;
 el('orders').hidden=show;
}
let submitted=new URLSearchParams(location.search).get('ordered')||'';
const {progress}=RunMap;
const message=(text='')=>{el('message').textContent=text;el('message').hidden=!text};
async function api(act,data={}){
 const r=await fetch('/api/accounts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({act,...data}),cache:'no-store'});
 const j=await r.json().catch(()=>({error:'Customer account service unavailable.'}));
 if(!r.ok)throw Object.assign(new Error(j.error||'Unable to complete request.'),{status:r.status,code:j.code});
 return j;
}
function mode(signup){el('loginForm').hidden=signup;el('signupForm').hidden=!signup;el('loginTab').setAttribute('aria-pressed',String(!signup));el('signupTab').setAttribute('aria-pressed',String(signup));}
function signalAuth(){try{localStorage.setItem('dartrun-auth-change',String(Date.now()))}catch{}}
function signedOut(){allOrders=[];accountMaps.forEach(m=>m.remove());accountMaps.clear();snapshot='';current=null;el('dashboard').hidden=true;el('auth').hidden=false;el('logout').hidden=true;el('accountTitle').textContent='Welcome to DartRun';trackingPlaceholder(false);el('orders').replaceChildren();if(trackView&&!trackSignIn){el('auth').hidden=true;el('accountTitle').textContent='Track order';trackingPlaceholder(true,true)}el('profileName').textContent='';el('profileEmail').textContent='';el('address').value='';}
function profile(customer){current=customer;showAccountPro(customer);el('auth').hidden=true;el('dashboard').hidden=false;el('logout').hidden=false;el('accountTitle').textContent=trackView?'Track order':runsView?'My runs':'My account';el('profileCard').hidden=runsView;el('accountBack').hidden=!runsView;el('profileName').textContent=customer.username;el('profileEmail').textContent=customer.email;el('address').value=customer.saved_address||'';}
function isActiveOrder(o){return o.payment_state==='authorized'&&o.driver_status!=='delivered'&&!o.completed_at}
function orders(items){
 allOrders=items;
 snapshot=JSON.stringify(items);
 const displayed=trackView?items.filter(isActiveOrder):items.filter(o=>runFilter==='all'||(runFilter==='active'?isActiveOrder(o):!isActiveOrder(o)));
 el('runFilters').hidden=trackView;
 el('historyHeading').textContent=trackView?'Active orders':'Order history';
 el('historyDescription').hidden=trackView;
 trackingPlaceholder(trackView&&displayed.length===0);
 if(trackView&&!displayed.length){accountMaps.forEach(m=>m.remove());accountMaps.clear();el('orders').replaceChildren();return}
 const oldMaps=accountMaps;
 accountMaps=new Map();
 const expanded=new Set([...el('orders').querySelectorAll('details[open]')].map(node=>node.closest('article').dataset.order));
 const field=(label,v)=>v?'<div><dt>'+esc(label)+'</dt><dd>'+esc(v)+'</dd></div>':'';
 el('orders').innerHTML=displayed.length?displayed.map(o=>{
 const d=o.details||{},state=o.payment_state==='canceled'?'Canceled':o.accepted_at?progress(o).label:o.payment_state==='captured'?'Captured':'Awaiting driver';
 const live=isActiveOrder(o);
 return '<article class="account-order" data-order="'+esc(o.id)+'"><div class="order-top"><div><strong>Order #'+esc(o.id.slice(0,8).toUpperCase())+'</strong><div><small>'+esc(new Date(o.created_at).toLocaleString())+'</small></div></div><span class="order-status">'+state+'</span></div>'+(live?'<div class="customer-route-title"><strong>'+esc(progress(o).label)+'</strong><small>Driver-confirmed route</small></div><div id="customer-map-'+esc(o.id)+'"></div>':'')+'<b>'+(d.returnType==='exchange'?'Return &amp; exchange':d.returnType?'Return only':d.shop?'Shop for materials':'Pick up order')+'</b><dl>'+field('Delivery tier',tierLabel(d.type))+field('Load',tierLoadLabel(d.load))+(d.returnType?field('Collect from job site',d.site)+field('Pickup notes',d.notes)+field('Return items',d.items)+field('Receipt / RMA',d.ticket)+field('Return to store',d.pickup)+(d.returnType==='exchange'?field('Replacement for same job site',d.correctItem)+field('Replacement pickup',d.exchangeRef||'Even exchange'):'')+field('Requested time',d.when):field('Pickup',d.pickup)+field('Delivery',d.site)+field('Requested time',d.when)+field('Items',d.items))+'</dl>'+
 (d.parts?.length?'<ul>'+d.parts.map(p=>'<li>'+esc(p.qty)+' × '+esc(p.name)+'</li>').join('')+'</ul>':'')+'<div class="order-total"><span>Original authorization (test)</span><strong>'+usd(o.service+o.material_limit)+'</strong></div>'+
 (o.payment_state!=='canceled'?progress(o).html:'')+'</article>'
 }).join(''):'<p class="panel muted">'+(items.length?'No runs match this filter.':'No submitted orders yet. Start a new delivery while signed in and complete secure checkout.')+'</p>';
 for(const order of displayed){
  const node=el('customer-map-'+order.id);
  if(!node)continue;
  const saved=oldMaps.get(order.id);
  if(saved){
   node.replaceWith(saved.node);saved.update(order);accountMaps.set(order.id,saved);
   oldMaps.delete(order.id);
  }else accountMaps.set(order.id,{node,...RunMap.mount(node,order)});
 }
 oldMaps.forEach(m=>m.remove());
 for(const node of el('orders').querySelectorAll('details')){
  if(expanded.has(node.closest('article').dataset.order)||node.closest('article').querySelector('.rm'))node.open=true;
 }
}
async function task(button,fn){if(busy)return;busy=true;if(button)button.disabled=true;message();try{await fn()}catch(e){if(e.status===401&&current)signedOut();if(e.code==='email_not_confirmed'){el('verificationHelp').open=true;if(el('login').value.includes('@'))el('resendEmail').value=el('login').value}message(e.message)}finally{busy=false;if(button)button.disabled=false}}
async function loadHistory(){if(trackingBusy)return;trackingBusy=true;try{const r=await api('history');profile(r.customer);orders(r.orders);if(submitted&&r.orders.some(o=>o.id.slice(0,8).toUpperCase()===submitted)){message('Order #'+submitted+' submitted to dispatch. Your driver’s confirmed updates appear here.');submitted='';history.replaceState(null,'',location.pathname+'?next=tracking')}}finally{trackingBusy=false}}
el('loginTab').onclick=()=>{mode(false);message()};
el('signupTab').onclick=()=>{mode(true);message()};
el('loginForm').onsubmit=e=>{e.preventDefault();task(e.submitter,async()=>{const password=el('password').value;el('password').value='';const r=await api('login',{login:el('login').value,password});signalAuth();profile(r.customer);await loadHistory()})};
el('signupForm').onsubmit=e=>{e.preventDefault();task(e.submitter,async()=>{const password=el('newPassword').value;el('newPassword').value='';const r=await api('signup',{username:el('username').value,email:el('email').value,password});el('login').value=el('email').value;el('resendEmail').value=el('email').value;mode(false);el('verificationHelp').open=!r.confirmed;message(r.message)})};
el('resendForm').onsubmit=e=>{e.preventDefault();task(e.submitter,async()=>{const r=await api('resend-verification',{email:el('resendEmail').value});message(r.message)})};
el('addressForm').onsubmit=e=>{e.preventDefault();task(e.submitter,async()=>{const r=await api('save-address',{address:el('address').value});profile(r.customer);message('Saved delivery address updated.')})};
el('refresh').onclick=e=>task(e.currentTarget,loadHistory);
el('runFilters').querySelectorAll('button').forEach(b=>b.onclick=()=>{runFilter=b.dataset.filter;el('runFilters').querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));orders(allOrders)});
el('logout').onclick=e=>task(e.currentTarget,async()=>{await api('logout');signalAuth();signedOut();el('password').value='';message('Signed out.')});
(async()=>{
 let recoveryToken='';
 function recovery(reset){
  signedOut();trackingPlaceholder(false);el('auth').hidden=true;el('recovery').hidden=false;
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
 if(location.hash)history.replaceState(null,'',location.pathname+location.search);
 if(params.get('type')==='recovery'){
  recoveryToken=params.get('access_token')||'';
  recovery(!!recoveryToken);
  if(!recoveryToken)message('Request a fresh password reset link.');
  return;
 }
 if(verificationError){signedOut();trackingPlaceholder(false);el('auth').hidden=false;message('This email link is invalid or expired. Use Forgot password? for a new reset link or request another verification email below.');return}
 try{const r=await api('identity');if(!r.enabled){signedOut();el('auth').hidden=true;message('Customer accounts are not enabled yet. You can still order as a guest.');return}
 if(r.customer){profile(r.customer);await loadHistory()}else{signedOut();if(verificationError){el('verificationHelp').open=true;message('The verification link expired or is invalid. Request a new email below.')}else if(confirm){trackingPlaceholder(false);el('auth').hidden=false;message('Email confirmation complete. Sign in to continue.')}}}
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


async function syncRun(){
 if(!current||busy||trackingBusy||document.hidden)return;
 const before=current;
 trackingBusy=true;
 try{
  const r=await api('history');
  if(current!==before||busy)return;
  if(r.customer.id!==before.id)return signedOut();
  const next=JSON.stringify(r.orders);
  if(next!==snapshot)orders(r.orders);
  else for(const order of r.orders)accountMaps.get(order.id)?.update(order);
 }catch(e){if(e.status===401)signedOut();else message('Tracking paused. Retrying shortly.')}
 finally{trackingBusy=false}
}
setInterval(syncRun,15000);
document.addEventListener('visibilitychange',syncRun);
