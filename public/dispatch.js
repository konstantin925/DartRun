'use strict';
const byId=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const dollars=n=>'$'+(n/100).toFixed(2);
let password='',busy=false,loggedIn=false,session=0,latestOrders=[],driverWatch=null,activeId=null,view=null,locationTimer=null;
const {progress}=RunMap;
const savedPassword='dartrun-driver-session';
try{password=sessionStorage.getItem(savedPassword)||''}catch{}
const message=(text='')=>{byId('message').textContent=text;byId('message').hidden=!text};
async function api(act,extra={}){
 const r=await fetch('/api/dispatch',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json',Authorization:'Bearer '+password},body:JSON.stringify({act,...extra})});
 const j=await r.json().catch(()=>({error:'Driver inbox is not available on this deployment.'}));
 if(!r.ok)throw Object.assign(new Error(j.error||'Driver inbox unavailable.'),{status:r.status});
 return j;
}
function showOrders(orders){
 latestOrders=orders;
 if(activeId){
  const active=orders.find(o=>o.id===activeId);
  if(!active||active.payment_state!=='authorized'||active.driver_status==='delivered'){
   stopSharing();byId('driverMapDialog').close();
  }else if(byId('runTicket')?.dataset.stage!==String(progress(active).n)){
   renderRunTicket(active);
  }
 }
 const count=byId('orderCount');if(count){count.textContent=orders.length;count.setAttribute('aria-label',orders.length+(orders.length===1?' order':' orders'))}
 const field=(label,value)=>value?'<div><dt>'+esc(label)+'</dt><dd>'+esc(value)+'</dd></div>':'';
 const state=v=>({pending:'Not sent',sending:'Sending / unconfirmed',queued:'Queued by provider',failed:'Failed / unconfirmed'})[v]||'Unknown';
 byId('orders').innerHTML=orders.length?orders.map(o=>{
  const d=o.details||{},status=o.payment_state==='authorized'?(o.accepted_at?progress(o).label:'New order'):o.payment_state==='captured'?'Captured (test)':'Canceled';
  const active=o.payment_state==='authorized'&&!!o.accepted_at&&o.driver_status!=='delivered';
  return '<article class="panel inbox-order"><div class="order-top"><div><h3>Order #'+esc(o.id.slice(0,8).toUpperCase())+'</h3><p class="muted">'+esc(new Date(o.created_at).toLocaleString())+'</p></div><span class="order-status">'+status+'</span></div>'+
  '<b>'+ (d.returnType==='exchange'?'Return &amp; exchange':d.returnType?'Return only':d.shop?'Shop for materials':'Pick up prepaid order')+'</b><dl class="order-fields">'+field('Delivery tier',tierLabel(d.type))+field('Load',tierLoadLabel(d.load))+field('Customer',d.contactName)+(d.contactPhone?'<div><dt>Customer phone</dt><dd><a href="tel:'+esc(d.contactPhone)+'">'+esc(d.contactPhone)+'</a></dd></div>':'')+(d.contactEmail?'<div><dt>Customer email</dt><dd><a href="mailto:'+esc(d.contactEmail)+'">'+esc(d.contactEmail)+'</a></dd></div>':'')+(d.returnType?field('Collect from job site',d.site)+field('Pickup notes',d.notes)+field('Extra instructions',d.instructions)+field('Return items',d.items)+field('Receipt / RMA',d.ticket)+field('Return to store',d.pickup)+(d.returnType==='exchange'?field('Replacement for same job site',d.correctItem)+field('Replacement pickup',d.exchangeRef||'Even exchange'):'')+field('Requested time',d.when)+(d.returnPhoto?'<div class="dispatch-return-photo"><dt>Customer item photo</dt><dd><img src="'+esc(d.returnPhoto.data)+'" alt="Customer photo of return item"></dd></div>':''): field('Pickup',d.pickup)+field('Order number',d.ticket)+field('Job site',d.site)+field('Delivery time',d.when)+field('Notes',d.notes)+field('Extra instructions',d.instructions)+field('Items',d.items))+'</dl>'+
  (d.parts?.length?'<ul class="order-items">'+d.parts.map(p=>'<li>'+esc(p.qty)+' × '+esc(p.name)+(p.sku?'<small> · SKU '+esc(p.sku)+'</small>':'')+'</li>').join('')+'</ul>':'')+
  '<div class="row"><span>Authorized maximum (test)</span><strong>'+dollars(o.service+o.material_limit)+'</strong></div>'+
  (o.payment_state==='authorized'&&!o.accepted_at?'<button class="primary wide" data-accept="'+esc(o.id)+'">Accept run</button>':'')+
  (active?'<button class="secondary wide" data-open-map="'+esc(o.id)+'">'+(activeId===o.id?'Resume run':'Open route &amp; share GPS')+'</button>':'')+
  '<p class="order-notifications">Email: '+state(o.email_state)+' · SMS: '+state(o.sms_state)+'</p></article>'
 }).join(''):'<p class="panel">No authorized orders yet. Complete checkout and refresh.</p>';
 document.querySelectorAll('[data-accept]').forEach(button=>button.onclick=async()=>{
  if(busy)return;busy=true;button.disabled=true;message();
  try{await api('accept',{id:button.dataset.accept});const result=await api('list');if(!loggedIn)return;showOrders(result.orders);const order=latestOrders.find(x=>x.id===button.dataset.accept);if(order)await openDriverMap(order,true)}
  catch(e){message(e.message)}
  finally{busy=false;await refresh(false)}
 });
 document.querySelectorAll('[data-open-map]').forEach(button=>button.onclick=()=>{const order=latestOrders.find(x=>x.id===button.dataset.openMap);if(order)openDriverMap(order,true)});

}
function openDriverMap(order,startSharing){
 const dialog=byId('driverMapDialog');
 if(!loggedIn||!order.accepted_at||order.payment_state!=='authorized'||order.driver_status==='delivered')return;
 const resume=activeId===order.id;
 byId('driverMapTitle').textContent='Run #'+order.id.slice(0,8).toUpperCase();
 if(!dialog.open)dialog.showModal();
 if(!resume){
  stopSharing();
  activeId=order.id;
  view=RunMap.mount(byId('driverMap'),order,true);
 }
 renderRunTicket(order);
 dialog.scrollTop=0;
 if(startSharing&&driverWatch===null)startSharingFor(order);
}
function startSharingFor(order){
 const ticket=view;
 if(!navigator.geolocation){ticket.status('Location unavailable on this device.');return}
 const options={enableHighAccuracy:true,maximumAge:5000,timeout:18000};
 let lastSent=0;
 const fail=error=>{
  if(view!==ticket)return;
  ticket.status(error.code===1?'Location off · Allow GPS and reopen the ticket.':'Waiting for GPS signal');
  if(error.code===1)clearGPS();
 };
 const read=async pos=>{
  if(view!==ticket||Date.now()-pos.timestamp>30000)return;
  const {latitude:lat,longitude:lng,accuracy}=pos.coords;
  ticket.position([lat,lng]);
  if(Date.now()-lastSent<55000)return;
  lastSent=Date.now();
  try{
   await api('location',{id:order.id,lat,lng,accuracy});
   if(view===ticket)ticket.status('GPS updated · '+new Date(pos.timestamp).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}),true);
  }catch(e){
   if(view!==ticket)return;
   if(e.status===403)return signOut();
   if(e.status===409){byId('driverMapDialog').close();stopSharing();message(e.message);refresh(false);return}
   ticket.status('GPS update failed · Retrying shortly');
  }
 };
 ticket.status('Waiting for location access');
 driverWatch=navigator.geolocation.watchPosition(read,fail,options);
 locationTimer=setInterval(()=>{
  if(!document.hidden&&view===ticket)navigator.geolocation.getCurrentPosition(read,fail,options);
 },60000);
}
function clearGPS(){
 if(driverWatch!==null)navigator.geolocation.clearWatch(driverWatch);
 clearInterval(locationTimer);
 driverWatch=locationTimer=null;
}
function stopSharing(){
 clearGPS();
 view?.remove();view=null;activeId=null;
 byId('runTicket')?.remove();
}
window.addEventListener('pagehide',()=>{stopSharing();byId('driverMapDialog').close()});
function signOut(){
 stopSharing();byId('driverMapDialog')?.close();session++;password='';loggedIn=false;try{sessionStorage.removeItem(savedPassword)}catch{}byId('signin').hidden=false;byId('inbox').hidden=true;byId('logout').hidden=true;byId('orders').replaceChildren();byId('password').value='';message();
}
async function refresh(clear=true){
 if(busy||!password)return;
 busy=true;const generation=session;byId('refresh').disabled=true;if(clear)message();
 try{
  const result=await api('list');if(generation!==session)return;loggedIn=true;byId('signin').hidden=true;byId('inbox').hidden=false;byId('logout').hidden=false;showOrders(result.orders);
 }catch(e){if(generation!==session)return;if(e.status===403)signOut();message(e.message)}
 finally{busy=false;byId('refresh').disabled=false}
}
byId('signin').onsubmit=async e=>{e.preventDefault();if(busy)return;password=byId('password').value;await refresh();if(loggedIn){try{sessionStorage.setItem(savedPassword,password)}catch{}byId('password').value=''}else password=''};
byId('logout').onclick=signOut;
byId('refresh').onclick=()=>refresh();
setInterval(()=>{if(loggedIn&&!document.hidden)refresh(false)},15000);
if(password)refresh(false);

function renderRunTicket(order){
 const d=order.details||{}, dialog=byId('driverMapDialog');
 let panel=byId('runTicket');if(!panel){panel=document.createElement('section');panel.id='runTicket';byId('driverMap').after(panel)}
 const stops=d.returnType?[['Collect return',d.site],['Return to store',d.pickup],...(d.returnType==='exchange'?[['Deliver replacement',d.site]]:[])]:[[d.shop?'Shop for materials':'Collect prepaid order',d.pickup],['Deliver to job site',d.site]];
 const key='dartrun-ticket-'+order.id;
 const {n,html}=progress(order);
 view.update(order);
 panel.dataset.stage=String(n);
 const step=n===4?1:0;
 const action=d.returnType?['','Start pickup','Confirm collection','Head to store',d.correctItem?'Confirm exchange and redelivery':'Confirm return']:['','Start trip to store','Confirm store arrival','Head to job site','Confirm delivery'];
 const items=d.parts?.length?d.parts.map(p=>p.qty+' × '+p.name):[d.items||'Confirm materials with customer'];
 const checked=new Set();try{JSON.parse(sessionStorage.getItem(key+'-items')||'[]').forEach(i=>checked.add(i))}catch{}
 function draw(){
 const [stop,address]=stops[step];
 const title=n===4&&d.correctItem?'Exchange and deliver replacement':progress(order).label;
 const destination=n===3?'Current stop':n===4&&d.correctItem?'Exchange at':'Next stop';
 const shopping=n===3&&!d.returnType;
 panel.innerHTML='<div class="ticket-kicker" style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin:14px 0"><strong>'+esc(d.returnType?'Returns & exchanges':d.shop?'Shop for me':'Pick up my order')+'</strong><span class="order-status">'+esc(d.when||'')+'</span></div><h2 style="font-size:1.5rem;margin:8px 0">'+esc(title)+'</h2><p class="destination"><small>'+destination+' · '+esc(stop)+'</small>'+esc(address||'Confirm location')+'</p><div style="display:flex;gap:8px;margin:12px 0;flex-wrap:wrap">'+(address&&!/any hardware store/i.test(address)?'<a class="secondary" style="padding:10px" target="_blank" rel="noopener" href="https://maps.apple.com/?daddr='+encodeURIComponent(address)+'">Navigate</a>':'')+(d.contactPhone?'<a class="secondary" style="padding:10px" href="tel:'+esc(d.contactPhone)+'">Call customer</a><a class="secondary" style="padding:10px" href="sms:'+esc(d.contactPhone)+'">Text</a>':'')+'</div>'+(d.returnType?'<p>'+esc([d.items,d.correctItem,d.exchangeRef,d.site].filter(Boolean).join(' · '))+'</p>':'')+(d.ticket?'<p><b>Order / receipt:</b> '+esc(d.ticket)+'</p>':'')+(d.notes||d.instructions?'<p><b>Instructions:</b> '+esc([d.notes,d.instructions].filter(Boolean).join(' · '))+'</p>':'')+(shopping?'<h3>Verify materials</h3>'+items.map((x,i)=>'<label style="display:flex;align-items:center;gap:10px;padding:12px 0;border-bottom:1px solid #dce5ea"><input style="width:22px;height:22px;min-height:0" type="checkbox" data-item="'+i+'" '+(checked.has(i)?'checked':'')+'>'+esc(x)+'</label>').join(''):'')+'<button id="ticketNext" class="primary wide" style="margin-top:16px">'+action[n]+'</button><p id="stageError" role="alert"></p>'+html;
 panel.querySelectorAll('[data-item]').forEach(c=>c.onchange=()=>{const i=Number(c.dataset.item);c.checked?checked.add(i):checked.delete(i);try{sessionStorage.setItem(key+'-items',JSON.stringify([...checked]))}catch{}});
 byId('ticketNext').onclick=async e=>{
  const button=e.currentTarget,err=byId('stageError');
  if(shopping&&checked.size<items.length){err.textContent='Check each item before leaving.';return}
  button.disabled=true;
  try{
   const result=await api('advance',{id:order.id,stage:n+1});
   if(!button.isConnected||!loggedIn||activeId!==order.id)return;
   if(n===4){stopSharing();dialog.close();message('Run completed.')}
   else {renderRunTicket(result.order);dialog.scrollTop=0}
   await refresh(false);
  }catch(error){err.textContent=error.message;button.disabled=false}
 };
 }draw();
}
