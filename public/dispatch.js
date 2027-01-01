'use strict';
const byId=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const dollars=n=>'$'+(n/100).toFixed(2);
let password='',busy=false,loggedIn=false,session=0,latestOrders=[],driverWatch=null,activeId=null,view=null,locationTimer=null;
const {progress}=RunMap;
let seenUnaccepted=new Set(),newOrderIds=new Set();
function incomingOrders(orders){
 const waiting=orders.filter(o=>o.payment_state==='authorized'&&!o.accepted_at);
 const waitingIds=new Set(waiting.map(o=>o.id));
 const newly=waiting.filter(o=>!seenUnaccepted.has(o.id));
 waiting.forEach(o=>seenUnaccepted.add(o.id));
 newOrderIds=new Set([...newOrderIds].filter(id=>waitingIds.has(id)));
 newly.forEach(o=>newOrderIds.add(o.id));
 const banner=byId('newOrderBanner'),alert=byId('incomingOrderDialog'),label=byId('newOrderCount');
 if(!banner||!alert)return;
 banner.hidden=!newOrderIds.size;
 label.textContent=newOrderIds.size+' new '+(newOrderIds.size===1?'order':'orders');
 const first=waiting.find(o=>newOrderIds.has(o.id));
 if(first){
  const detail=first.details||{};
  byId('incomingOrderTitle').textContent=newOrderIds.size===1?'New delivery request':newOrderIds.size+' new delivery requests';
  byId('incomingOrderLine').textContent=(detail.shop?'Shop for me':detail.returnType?'Returns & exchanges':'Pick up my order')+' · #'+first.id.slice(0,8).toUpperCase();
  if(newly.length&&!document.hidden&&!byId('driverMapDialog').open&&!alert.open)alert.showModal();
 }else if(alert.open)alert.close();
}
function reviewNewOrders(){
 const id=[...newOrderIds][0];
 if(byId('incomingOrderDialog').open)byId('incomingOrderDialog').close();
 newOrderIds.clear();byId('newOrderBanner').hidden=true;
 const item=id&&[...byId('orders').querySelectorAll('[data-order-id]')].find(el=>el.dataset.orderId===id);
 item?.scrollIntoView({behavior:'smooth',block:'start'});
}
byId('incomingReview').onclick=reviewNewOrders;
byId('newOrderReview').onclick=reviewNewOrders;
byId('incomingDismiss').onclick=()=>byId('incomingOrderDialog').close();

const savedPassword='dartrun-driver-session';
try{password=sessionStorage.getItem(savedPassword)||''}catch{}
const message=(text='')=>{byId('message').textContent=text;byId('message').hidden=!text};
async function api(act,extra={}){
 const r=await fetch('/api/dispatch',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json',Authorization:'Bearer '+password},body:JSON.stringify({act,...extra})});
 const j=await r.json().catch(()=>({error:'Driver inbox is not available on this deployment.'}));
 if(!r.ok)throw Object.assign(new Error(j.error||'Driver inbox unavailable.'),{status:r.status});
 return j;
}
// Driver-only reference aid: no images or customer information are sent automatically.
function itemChecks(name){
 const s=String(name||'').toLowerCase();
 if (/\b(drill|impact driver|battery|charger|combo kit)\b/.test(s)) return 'Check brand, battery platform/voltage, tool type, and whether batteries and charger are included.';
 if (/\b(emt|conduit|coupling|connector|fitting|elbow|tee|valve|press)\b/.test(s)) return 'Match nominal size, material, connection style, and any required rating (such as rain-tight or press).';
 if (/\b(capacitor|contactor|thermostat)\b/.test(s)) return 'Match the exact model and electrical ratings on the label. Confirm any uncertain specification with the customer.';
 if (/\b(screw|fastener|anchor|bolt)\b/.test(s)) return 'Match length, diameter or gauge, head and drive type, finish, and box quantity.';
 if (/\b(tile|flooring|grout|laminate)\b/.test(s)) return 'Match color, finish, dimensions, product code, and lot if specified.';
 if (/\b(paint|primer|coating)\b/.test(s)) return 'Match brand, color code, finish, base, and container size.';
 if (/\b(cable|wire|cat6|cat5e)\b/.test(s)) return 'Match type, gauge or category, conductor count, jacket rating, and length.';
 return 'Compare the item name, size, model, finish and package quantity with the customer’s request.';
}
function partHelp(part,id){
 const name=String(part?.name||'').trim(),sku=String(part?.sku||'').trim();
 if(!name)return '';
 const q=encodeURIComponent([name,sku?'SKU '+sku:''].filter(Boolean).join(' '));
 const label='Item help for '+name;
 return '<details class="item-help" data-help-key="'+esc(id)+'"><summary aria-label="'+esc(label)+'"><span class="item-help-icon" aria-hidden="true">?</span> Item help</summary><div class="item-help-body"><strong>What to check</strong><p>'+esc(itemChecks(name))+'</p>'+(sku?'<p class="item-sku">Requested SKU: <b>'+esc(sku)+'</b></p>':'')+'<div class="item-help-links"><a href="https://www.google.com/search?tbm=isch&amp;q='+q+'" target="_blank" rel="noopener noreferrer">View product photos ↗</a><a href="https://www.google.com/search?q='+q+'" target="_blank" rel="noopener noreferrer">Find product details ↗</a></div><small>Reference results may differ. Match the requested part; ask the customer before substituting.</small></div></details>';
}
function showOrders(orders){
 const openHelp=new Set([...byId('orders').querySelectorAll('details[data-help-key][open]')].map(el=>el.dataset.helpKey));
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
  return '<article class="panel inbox-order" data-order-id="'+esc(o.id)+'"><div class="order-top"><div><h3>Order #'+esc(o.id.slice(0,8).toUpperCase())+'</h3><p class="muted">'+esc(new Date(o.created_at).toLocaleString())+'</p></div><span class="order-status">'+status+'</span></div>'+
  '<b>'+ (d.returnType==='exchange'?'Return &amp; exchange':d.returnType?'Return only':d.shop?'Shop for materials':'Pick up prepaid order')+'</b><dl class="order-fields">'+field('Delivery tier',tierLabel(d.type))+field('Load',tierLoadLabel(d.load))+field('Customer',d.contactName)+(d.contactPhone?'<div><dt>Customer phone</dt><dd><a href="tel:'+esc(d.contactPhone)+'">'+esc(d.contactPhone)+'</a></dd></div>':'')+(d.contactEmail?'<div><dt>Customer email</dt><dd><a href="mailto:'+esc(d.contactEmail)+'">'+esc(d.contactEmail)+'</a></dd></div>':'')+(d.returnType?field('Collect from job site',d.site)+field('Pickup notes',d.notes)+field('Extra instructions',d.instructions)+field('Return items',d.items)+field('Receipt / RMA',d.ticket)+field('Return to store',d.pickup)+(d.returnType==='exchange'?field('Replacement for same job site',d.correctItem)+field('Replacement pickup',d.exchangeRef||'Even exchange'):'')+field('Requested time',d.when)+(d.returnPhoto?'<div class="dispatch-return-photo"><dt>Customer item photo</dt><dd><img src="'+esc(d.returnPhoto.data)+'" alt="Customer photo of return item"></dd></div>':''): field('Pickup',d.pickup)+field('Order number',d.ticket)+field('Job site',d.site)+field('Delivery time',d.when)+field('Notes',d.notes)+field('Extra instructions',d.instructions)+field('Items',d.items))+'</dl>'+
  (d.parts?.length?'<ul class="order-items">'+d.parts.map((p,i)=>'<li><div>'+esc(p.qty)+' × '+esc(p.name)+(p.sku?'<small> · SKU '+esc(p.sku)+'</small>':'')+'</div>'+partHelp(p,o.id+'-'+i)+'</li>').join('')+'</ul>':!d.returnType&&d.items?partHelp({name:d.items},o.id+'-pickup'):'')+
  '<div class="row"><span>Authorized maximum (test)</span><strong>'+dollars(o.service+o.material_limit)+'</strong></div>'+
  (o.payment_state==='authorized'&&!o.accepted_at?'<button class="primary wide" data-accept="'+esc(o.id)+'">Accept run</button>':'')+
  (active?'<button class="secondary wide" data-open-map="'+esc(o.id)+'">'+(activeId===o.id?'Resume run':'Open route &amp; share GPS')+'</button>':'')+
  '<p class="order-notifications">Email: '+state(o.email_state)+' · SMS: '+state(o.sms_state)+'</p></article>'
 }).join(''):'<p class="panel">No authorized orders yet. Complete checkout and refresh.</p>';
 incomingOrders(orders);
 byId('orders').querySelectorAll('details[data-help-key]').forEach(el=>{el.open=openHelp.has(el.dataset.helpKey)});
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
 stopSharing();byId('driverMapDialog')?.close();byId('incomingOrderDialog')?.close();newOrderIds.clear();seenUnaccepted.clear();byId('newOrderBanner').hidden=true;session++;password='';loggedIn=false;try{sessionStorage.removeItem(savedPassword)}catch{}byId('signin').hidden=false;byId('inbox').hidden=true;byId('logout').hidden=true;byId('orders').replaceChildren();byId('password').value='';message();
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
setInterval(()=>{if(loggedIn&&!document.hidden)refresh(false)},5000);
document.addEventListener('visibilitychange',()=>{if(loggedIn&&!document.hidden)refresh(false)});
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
 const parts=d.parts?.length?d.parts:[{name:d.items||'Confirm materials with customer'}];
 const items=parts.map(p=>p.qty?p.qty+' × '+p.name:p.name);
 const checked=new Set();try{JSON.parse(sessionStorage.getItem(key+'-items')||'[]').forEach(i=>checked.add(i))}catch{}
 function draw(){
 const [stop,address]=stops[step];
 const title=n===4&&d.correctItem?'Exchange and deliver replacement':progress(order).label;
 const destination=n===3?'Current stop':n===4&&d.correctItem?'Exchange at':'Next stop';
 const shopping=n===3&&!d.returnType;
 panel.innerHTML='<div class="ticket-kicker" style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin:14px 0"><strong>'+esc(d.returnType?'Returns & exchanges':d.shop?'Shop for me':'Pick up my order')+'</strong><span class="order-status">'+esc(d.when||'')+'</span></div><h2 style="font-size:1.5rem;margin:8px 0">'+esc(title)+'</h2><p class="destination"><small>'+destination+' · '+esc(stop)+'</small>'+esc(address||'Confirm location')+'</p><div style="display:flex;gap:8px;margin:12px 0;flex-wrap:wrap">'+(address&&!/any hardware store/i.test(address)?'<a class="secondary" style="padding:10px" target="_blank" rel="noopener" href="https://maps.apple.com/?daddr='+encodeURIComponent(address)+'">Navigate</a>':'')+(d.contactPhone?'<a class="secondary" style="padding:10px" href="tel:'+esc(d.contactPhone)+'">Call customer</a><a class="secondary" style="padding:10px" href="sms:'+esc(d.contactPhone)+'">Text</a>':'')+'</div>'+(d.returnType?'<p>'+esc([d.items,d.correctItem,d.exchangeRef,d.site].filter(Boolean).join(' · '))+'</p>':'')+(d.ticket?'<p><b>Order / receipt:</b> '+esc(d.ticket)+'</p>':'')+(d.notes||d.instructions?'<p><b>Instructions:</b> '+esc([d.notes,d.instructions].filter(Boolean).join(' · '))+'</p>':'')+(!d.returnType&&n<=3?'<h3 class="ticket-material-title">'+(shopping?'Verify materials':'Materials to collect')+'</h3>'+items.map((x,i)=>'<div class="ticket-material">'+(shopping?'<label class="ticket-material-check"><input type="checkbox" data-item="'+i+'" '+(checked.has(i)?'checked':'')+'><span>'+esc(x)+'</span></label>':'<p class="ticket-material-preview">'+esc(x)+'</p>')+partHelp(parts[i],order.id+'-ticket-'+i)+'</div>').join(''):'')+'<button id="ticketNext" class="primary wide" style="margin-top:16px">'+action[n]+'</button><p id="stageError" role="alert"></p>'+html;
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
