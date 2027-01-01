'use strict';
const el=id=>document.getElementById(id),main=el('job'),dialog=el('driverModal');
const safe=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const money=n=>(n/100).toLocaleString('en-US',{style:'currency',currency:'USD'});
let key='',job=null,busy=false,revision=-1,reading=false;
const saved='dart-driver-device';
function remember(value){
 key=value;
 try{if(value)localStorage.setItem(saved,value);else localStorage.removeItem(saved)}catch{}
}
function notice(msg=''){el('driverError').textContent=msg;el('driverError').hidden=!msg}
async function send(act,extra={},keepalive=false){
 const response=await fetch('/api/driver',{method:'POST',headers:{'Content-Type':'application/json','X-DartRun':'driver'},body:JSON.stringify({act,key,...extra}),cache:'no-store',keepalive});
 const d=await response.json().catch(()=>null);
 // A private server also returns 404 for a used or expired code.
 if(response.status===405||(response.status===404&&typeof d?.error!=='string')||(response.ok&&!d)){
  throw Object.assign(new Error('Driver pairing needs the connected server. You can still try a sample run.'),{status:response.status,unavailable:true})
 }
 if(!d)throw new Error('Invalid server response');
 if(!response.ok)throw Object.assign(new Error(d.error),{status:response.status});
 return d
}
function title(text){
 main.innerHTML=text;
 main.querySelector('h1')?.focus({preventScroll:true})
}
function login(){
 job=null;revision=-1;el('signal').hidden=true;
 title(`<section class="driverIntro"><div class="overline"><b class="stripes"></b>Driver check-in</div><h1 tabindex="-1">Ready for<br>your run?</h1></section>
 ${staticPilot?'<p class="panel">Practice a delivery here. Live run codes work on the private DartRun site.</p>':''}
 <form class="panel driverLogin" id="joinRun" ${staticPilot?'hidden':''}>
 <label for="runCode">Run code</label>
 <input id="runCode" placeholder="ABCD 2345" maxlength="10" required autocomplete="off" autocapitalize="characters" spellcheck="false">
 <p class="muted">Enter the one-time code from the foreman to accept this run.</p>
 <button class="primary wide">Accept run</button></form>
 <button class="try" id="tryDriver"><i>${icon('play',22)}</i><span>Try a sample run<small>Practice shopping and drop-off.</small></span></button>`);
 const preset=location.hash.slice(1);
 if(/^[A-Z2-9]{8}$/.test(preset)){el('runCode').value=preset;history.replaceState(null,'',location.pathname)}
 el('joinRun').onsubmit=e=>{e.preventDefault();join(el('runCode').value.toUpperCase().replace(/[ -]/g,''))};
 el('tryDriver').onclick=()=>join(null)
}
async function join(code){
 if(busy)return;
 if(code!==null&&!/^[A-Z2-9]{8}$/.test(code))return notice('Enter all 8 characters of the run code.');
 busy=true;notice();
 try{
  if(!code){
   const order={id:1048,shop:true,sample:true,pm:'approved',load:tierLabel(0),when:'ASAP',site:'1550 Market St, Denver, CO',notes:'Meet the foreman at the north gate.',pickup:'Any hardware store nearby',parts:[['100573633',6],['100152392',1]].map(([sku,qty])=>{
    const {name,unit,cost}=products.find(item=>item.sku===sku);
    return {name,unit,cost,qty}
   })};
   // This is a practice run. Keep it on this screen, with no pairing or GPS.
   order.stage=0;
   for(const item of order.parts)item.state='waiting';
   show({job:order,revision:0});
   return
  }
  const token=crypto.randomUUID();
  const result=await send('claim',{code,key:token});
  remember(token);show(result)
 }catch(e){notice(e.status?e.message:'Could not connect. Check your signal and retry.')}
 finally{busy=false}
}
function directions(address,label){
 const query=address==='Any hardware store nearby'?'hardware store':address;
 const url='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(query);
 return `<a class="directions" href="${safe(url)}" target="_blank" rel="noopener noreferrer">${icon('pin',19)}${label}</a>`
}
let draftStore='',finderCoords=null,storeSearchSeq=0;
function routeBlock(j){
 const store=j.actualStore||draftStore||j.pickup;
 const findStore=j.shop&&j.stage===0;
 return `<div class="panel"><div class="stops"><i>${icon('store')}</i><div><small>${j.shop?'Shop at':'Pick up at'}</small><b id="currentStore">${safe(store)}</b></div>
 <i>${icon('pin')}</i><div><small>Job site</small><b>${safe(j.site)}</b>${j.notes?'<p class="muted">'+safe(j.notes)+'</p>':''}</div></div>
 ${findStore?'<button type="button" class="directions" id="findStores">'+icon('pin',19)+'Find nearby stores</button>':j.stage===2?directions(j.site,'Open job site in Maps'):j.stage===0?directions(store,'Open pickup location in Maps'):''}
 ${findStore?'<section id="storeFinder" class="nearbyFinder" hidden><div class="nearbyHead"><h2>Stores near the job site</h2><label for="storeRadius">Search radius</label><select id="storeRadius"><option value="3">3 miles</option><option value="5" selected>5 miles</option><option value="10">10 miles</option><option value="15">15 miles</option><option value="25">25 miles</option><option value="50">50 miles</option></select></div><p id="storeStatus" class="actionNote" role="status" aria-live="polite"></p><div id="storeResults" class="nearbyResults"></div></section>':''}</div>`
}
async function searchNearbyStores(){
 const status=el('storeStatus'),results=el('storeResults'),seq=++storeSearchSeq;
 status.textContent='Finding the job site…';results.replaceChildren();
 try{
  if(!finderCoords){
   const query=job.site+', Colorado, USA';
   const geo=await fetch('https://photon.komoot.io/api/?q='+encodeURIComponent(query)+'&limit=1&lang=en',{headers:{Accept:'application/json'},signal:AbortSignal.timeout(10000)});
   if(!geo.ok)throw Error('Job site lookup is unavailable. Check the address and try again.');
   const place=(await geo.json()).features?.[0],coords=place?.geometry?.coordinates;
   if(!Array.isArray(coords)||!Number.isFinite(coords[0])||!Number.isFinite(coords[1]))throw Error('Could not locate the job site address. Check the address on the order.');
   finderCoords={lat:coords[1],lon:coords[0]};
  }
  if(seq!==storeSearchSeq)return;
  status.textContent='Searching nearby hardware and supply stores…';
  const r=await fetch('/api/stores',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...finderCoords,radius:Number(el('storeRadius').value)}),cache:'no-store',signal:AbortSignal.timeout(12000)});
  const data=await r.json().catch(()=>null);
  if(!r.ok)throw Error(data?.error||'Store search is unavailable. Try again.');
  if(seq!==storeSearchSeq)return;
  const stores=Array.isArray(data.stores)?data.stores:[];
  status.textContent=stores.length?'Closest stores are listed first. Choose one to add it to this run.':'No stores found in that radius. Increase the radius or enter a store manually.';
  for(const store of stores){
   const card=document.createElement('article');card.className='nearbyStore';
   const info=document.createElement('span'),name=document.createElement('strong'),address=document.createElement('small'),distance=document.createElement('small'),pick=document.createElement('button');
   name.textContent=store.name;address.textContent=store.address;distance.textContent=(Number(store.distance)||0).toFixed(1)+' mi · '+(store.category||'Hardware & trade supplies');
   pick.type='button';pick.className='storePick';pick.textContent='Select';
   pick.setAttribute('aria-pressed',String(draftStore===store.name+' · '+store.address));
   pick.onclick=()=>{draftStore=store.name+' · '+store.address;el('store').value=draftStore;el('currentStore').textContent=draftStore;el('store').dispatchEvent(new Event('input',{bubbles:true}));status.textContent='Selected '+store.name+'. Press Start shopping to continue.';for(const button of results.querySelectorAll('.storePick'))button.setAttribute('aria-pressed',String(button===pick));notice('Selected '+store.name+'. Press Start shopping to continue.')};
   info.append(name,address,distance);card.append(info,pick);results.append(card);
  }
 }catch(e){if(seq===storeSearchSeq)status.textContent=e.message||'Could not find nearby stores. Try again or enter a store manually.'}
}
function shopping(j){
 const ready=j.parts.every(p=>p.state==='found');
 const missing=j.parts.some(p=>p.state==='missing');
 return `<div class="panel"><div class="topLine"><h2>Shopping list</h2><span>${j.parts.filter(p=>p.state==='found').length} of ${j.parts.length} found</span></div>
 ${j.limit?'<div class="cashLimit">Previous approval <b>'+money(j.limit)+'</b></div>':'<div class="cashLimit">Practice order · No real purchases</div>'}
 <p class="actionNote">Exact quantities only. No extra packs or substitutes.</p>
 ${j.parts.map((p,i)=>`<div class="driverItem"><strong>${p.qty} × ${safe(p.name)}</strong>
 <small>${safe([p.unit,p.cost?money(p.cost*p.qty)+' estimated before tax':'Confirm price in store'].filter(Boolean).join(' · '))}</small>
 ${j.stage===1?`<div class="actions"><button data-line="${i}" data-state="found" aria-pressed="${p.state==='found'}">${icon('check',18)}Found</button><button data-line="${i}" data-state="missing" aria-pressed="${p.state==='missing'}">Unavailable</button></div>`:''}</div>`).join('')}
 ${missing?'<div class="pending">Shopping paused. Resume only if you find the exact item.</div>':''}
 ${ready&&j.stage===1?`<form id="receipt"><label for="spent">Receipt total including tax</label><div class="moneyBox"><input inputmode="decimal" id="spent" required placeholder="0.00" maxlength="12"></div>
 <p id="remainingBudget" class="actionNote" aria-live="polite"></p><button class="primary wide">Confirm purchase and leave</button></form>`:''}</div>`
}
function show(data){
 const previousId=job?.id;
 const j=job=data.job;revision=data.revision;
 if(previousId!==j.id){draftStore=j.actualStore||'';finderCoords=null;storeSearchSeq++}
 else if(j.actualStore)draftStore=j.actualStore;
 const done=j.stage>=3;
 if(done){stopGps();dialog.close()}
 el('signal').hidden=done||j.sample;
 if(!watching())gpsLabel('GPS off');
 const heading=['Head to the store',j.shop?'Shop for materials':'Collect the order','Deliver to the job site','Delivered','Run canceled'][j.stage];
 const pickup=`<section class="panel"><h2>Pickup number</h2><div class="ticket"><b>${safe(j.ticket)}</b></div><p>${safe(j.items)}</p>${j.stage===1?'<button class="primary wide" id="collect">I have the order</button>':''}</section>`;
 const arrival=`<form class="panel" id="arrive"><h2>At the store</h2>${j.shop?'<label for="store">Store name and location</label><input id="store" maxlength="180" placeholder="Store and street" required value="'+safe(draftStore||(j.pickup==='Any hardware store nearby'?'':j.pickup))+'">':''}<button class="primary wide">${j.shop?'Start shopping':'I’m at the pickup counter'}</button></form>`;
 const finish=`<form class="panel" id="finish"><h2>Confirm drop-off</h2><label for="handoff">Who received it or where did you leave it?</label><input id="handoff" required maxlength="140" placeholder="e.g. Handed to foreman at gate 2"><button class="primary wide">Confirm delivery</button></form>`;
 const summary=`<section class="panel">${j.stage===3?'<span class="success">'+icon('check',38)+'</span><h2>Delivery complete</h2><p class="muted">'+safe(j.handoff)+'</p><small>'+safe(new Date(j.deliveredAt).toLocaleString())+'</small>':'<p>Do not purchase or deliver this order.</p>'}
 ${j.spent?'<p class="receipt">Receipt total · '+money(j.spent)+'</p>':''}<button class="primary wide" id="nextRun">Back to check-in</button></section>`;
 title(`<div class="topLine"><span>${j.sample?'Practice · ':''}Run #${j.id} · ${safe(j.load)}</span><span>${safe(j.when)}</span></div>
 <h1 tabindex="-1">${heading}</h1><div class="driverSteps">${[0,1,2,3].map(n=>'<span class="'+(n<=j.stage?'lit':'')+'"></span>').join('')}</div>
 ${done?summary:routeBlock(j)+(j.stage===0?arrival:'')+(j.stage<2?(j.shop?shopping(j):pickup):finish)}
 ${j.sample&&!done?'<button class="text wide" id="exitSample">End practice</button>':''}`);
 if(el('arrive')){el('store')?.addEventListener('input',e=>{draftStore=e.target.value;if(el('currentStore'))el('currentStore').textContent=draftStore||j.pickup});el('arrive').onsubmit=e=>{e.preventDefault();update('arrive',{store:el('store')?.value})}}
 if(el('findStores'))el('findStores').onclick=()=>{el('storeFinder').hidden=false;el('findStores').disabled=true;searchNearbyStores();el('storeFinder').scrollIntoView({behavior:'smooth',block:'nearest'})};
 if(el('storeRadius'))el('storeRadius').onchange=()=>searchNearbyStores();
 if(el('collect'))el('collect').onclick=()=>update('collect');
 main.querySelectorAll('[data-line]').forEach(b=>b.onclick=()=>update('item',{index:+b.dataset.line,state:b.getAttribute('aria-pressed')==='true'?'waiting':b.dataset.state}));
 if(el('receipt')){
  const spent=()=>{const v=el('spent').value.trim().replace(/^\$/,'');return /^(?:\d{1,8}(?:\.\d{0,2})?|\.\d{1,2})$/.test(v)?Math.round(+v*100):0};
  el('spent').oninput=()=>{let n=spent();el('remainingBudget').textContent=!n?'Enter a valid receipt total.':!j.limit?'Demo receipt · '+money(n):n>j.limit?money(n-j.limit)+' over the limit. Do not buy.':money(j.limit-n)+' under the limit.'};
  el('receipt').onsubmit=e=>{e.preventDefault();let n=spent();if(!n)return notice('Enter the receipt total above $0.');if(j.limit&&n>j.limit)return notice('Enter a receipt total between $0.01 and '+money(j.limit)+'.');update('collect',{spent:n})}
 }
 if(el('finish'))el('finish').onsubmit=e=>{e.preventDefault();const handoff=el('handoff').value.trim();if(!handoff)return notice('Add a drop-off note.');confirmStep('Complete delivery?',handoff,'Mark delivered',()=>update('deliver',{handoff}))};
 for(const id of ['nextRun','exitSample'])if(el(id))el(id).onclick=()=>{notice();remember('');login();window.scrollTo(0,0)}
}
function confirmStep(title,text,label,action){
 dialog.innerHTML=`<h2 id="driverTitle">${safe(title)}</h2><p>${safe(text)}</p><button class="primary wide" id="yes">${safe(label)}</button><button class="text wide" id="no">Cancel</button>`;
 el('yes').onclick=()=>{dialog.close();action()};el('no').onclick=()=>dialog.close();dialog.showModal()
}
function practiceStep(j,act,extra){
 if(act==='arrive'&&j.stage===0){
  if(!extra.store?.trim())return 'Enter the store name and location.';
  j.actualStore=extra.store.trim();j.stage=1
 }else if(act==='item'&&j.stage===1&&j.parts[extra.index]&&['found','missing','waiting'].includes(extra.state)){
  j.parts[extra.index].state=extra.state
 }else if(act==='collect'&&j.stage===1){
  if(j.parts.some(p=>p.state!=='found'))return 'Find every requested item before checkout.';
  if(!Number.isSafeInteger(extra.spent)||extra.spent<=0)return 'Enter the receipt amount.';
  j.spent=extra.spent;j.stage=2
 }else if(act==='deliver'&&j.stage===2&&extra.handoff?.trim()){
  j.handoff=extra.handoff.trim();j.deliveredAt=Date.now();j.stage=3
 }else return 'Check the current practice step.'
}
async function update(act,extra={}){
 if(job?.sample&&!key){
  const error=practiceStep(job,act,extra);
  if(error)return notice(error);
  notice();show({job,revision:revision+1});
  if(act!=='item')window.scrollTo(0,0);
  return
 }
 const polling=act==='read';
 if(!key||busy||(polling&&reading))return;
 if(polling)reading=true;else busy=true;
 const token=key;
 try{
  const result=await send(act,extra);
  if(token!==key||result.revision<revision||(polling&&busy))return;
  if(polling&&el('driverError').textContent.startsWith('Connection lost'))notice();
  if(!polling||result.revision!==revision){
   notice();show(result);
   if(act!=='item')window.scrollTo(0,0);
   else main.querySelector('[data-line="'+extra.index+'"]')?.focus({preventScroll:true})
  }
 }catch(e){
  if(token!==key)return;
  if(e.status===410||(e.unavailable&&!job)){stopGps();remember('');login()}
  notice(e.status?e.message:'Connection lost. Check your signal. Changes need a connection.')
 }finally{if(polling)reading=false;else busy=false}
}
let watch=null,session=0,last=0,requested=0,recheck=null,lastAt=0;
const watching=()=>watch!==null;
function gpsLabel(s){
 el('signalLabel').textContent=s;
 el('signal').classList.toggle('active',watching());
 el('gpsToggle').textContent=watching()?'Stop sharing':'Share GPS'
}
function stopGps(){
 const active=watching();session++;
 if(active)navigator.geolocation.clearWatch(watch);
 watch=null;recheck=null;last=lastAt=0;
 if(active&&key)send('stop',{},true).catch(()=>{});
 gpsLabel('GPS off')
}
function shareGps(){
 if(!job||job.stage>=3||job.sample||!key)return;
 if(!navigator.geolocation||!window.isSecureContext)return notice('Open the private site in a browser that allows location.');
 const current=++session;
 const fail=e=>{if(current!==session)return;if(e.code===1){stopGps();notice('Location access denied. You can continue with GPS off.')}else gpsLabel('Waiting for GPS')};
 const fix=async p=>{
  const now=Date.now();
  if(session!==current||now-last<3000||now-p.timestamp>30000||p.timestamp<=lastAt)return;
  last=now;lastAt=p.timestamp;
  const {latitude:lat,longitude:lng,accuracy}=p.coords;
  try{
   await send('location',{lat,lng,accuracy,age:Math.max(0,now-p.timestamp)});
   if(current===session)gpsLabel('Sharing GPS · Keep open')
  }catch(e){if(current!==session)return;if(e.status===410||e.status===409)stopGps();else gpsLabel('GPS update failed')}
 };
 const opts={enableHighAccuracy:true,maximumAge:0,timeout:14000};
 try{
  watch=navigator.geolocation.watchPosition(fix,fail,opts);
  gpsLabel('Waiting for GPS');requested=Date.now();
  recheck=()=>{if(Date.now()-requested>12000&&Date.now()-last>12000){requested=Date.now();navigator.geolocation.getCurrentPosition(fix,fail,opts)}if(lastAt&&Date.now()-lastAt>30000)gpsLabel('Waiting for GPS')}
 }catch{stopGps();notice('Location unavailable. Check your browser permissions.')}
}
el('gpsToggle').onclick=()=>watching()?stopGps():confirmStep('Share your location?','The foreman can see your latest GPS position for this run. Keep this page open. Leave the page, finish delivery or tap Stop sharing to end it.','Start sharing',shareGps);
window.addEventListener('pagehide',stopGps);
setInterval(()=>{if(key&&!document.hidden&&(!job||job.stage<3)){recheck?.();update('read')}},4500);
try{key=localStorage.getItem(saved)||''}catch{}
if(key){main.innerHTML='<p>Opening your run…</p>';update('read')}else login();
