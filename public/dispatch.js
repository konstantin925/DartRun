'use strict';
const byId=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const dollars=n=>'$'+(n/100).toFixed(2);
let password='',busy=false,loggedIn=false,session=0,latestOrders=[],driverWatch=null,shareOrder=null,lastLocationSent=0,driverMap=null,driverMarker=null,jobMarker=null,jobCoords=null,locationTimer=null,latestDriverFix=null;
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
 const count=byId('orderCount');if(count){count.textContent=orders.length;count.setAttribute('aria-label',orders.length+(orders.length===1?' order':' orders'))}
 const field=(label,value)=>value?'<div><dt>'+esc(label)+'</dt><dd>'+esc(value)+'</dd></div>':'';
 const state=v=>({pending:'Not sent',sending:'Sending / unconfirmed',queued:'Queued by provider',failed:'Failed / unconfirmed'})[v]||'Unknown';
 byId('orders').innerHTML=orders.length?orders.map(o=>{
  const d=o.details||{},status=o.payment_state==='authorized'?(o.accepted_at?(o.driver_status==='delivered'?'Delivered':o.driver_status==='enroute'?'On the way':'Accepted'):'New order'):o.payment_state==='captured'?'Captured (test)':'Canceled';
  const active=o.payment_state==='authorized'&&!!o.accepted_at&&o.driver_status!=='delivered';
  return '<article class="panel inbox-order"><div class="order-top"><div><h3>Order #'+esc(o.id.slice(0,8).toUpperCase())+'</h3><p class="muted">'+esc(new Date(o.created_at).toLocaleString())+'</p></div><span class="order-status">'+status+'</span></div>'+
  '<b>'+ (d.returnType==='exchange'?'Return &amp; exchange':d.returnType?'Return only':d.shop?'Shop for materials':'Pick up prepaid order')+'</b><dl class="order-fields">'+field('Delivery tier',tierLabel(d.type))+field('Load',tierLoadLabel(d.load))+field('Customer',d.contactName)+(d.contactPhone?'<div><dt>Customer phone</dt><dd><a href="tel:'+esc(d.contactPhone)+'">'+esc(d.contactPhone)+'</a></dd></div>':'')+(d.contactEmail?'<div><dt>Customer email</dt><dd><a href="mailto:'+esc(d.contactEmail)+'">'+esc(d.contactEmail)+'</a></dd></div>':'')+(d.returnType?field('Collect from job site',d.site)+field('Pickup notes',d.notes)+field('Extra instructions',d.instructions)+field('Return items',d.items)+field('Receipt / RMA',d.ticket)+field('Return to store',d.pickup)+(d.returnType==='exchange'?field('Replacement for same job site',d.correctItem)+field('Replacement pickup',d.exchangeRef||'Even exchange'):'')+field('Requested time',d.when)+(d.returnPhoto?'<div class="dispatch-return-photo"><dt>Customer item photo</dt><dd><img src="'+esc(d.returnPhoto.data)+'" alt="Customer photo of return item"></dd></div>':''): field('Pickup',d.pickup)+field('Order number',d.ticket)+field('Job site',d.site)+field('Delivery time',d.when)+field('Notes',d.notes)+field('Extra instructions',d.instructions)+field('Items',d.items))+'</dl>'+
  (d.parts?.length?'<ul class="order-items">'+d.parts.map(p=>'<li>'+esc(p.qty)+' × '+esc(p.name)+(p.sku?'<small> · SKU '+esc(p.sku)+'</small>':'')+'</li>').join('')+'</ul>':'')+
  '<div class="row"><span>Authorized maximum (test)</span><strong>'+dollars(o.service+o.material_limit)+'</strong></div>'+
  (o.payment_state==='authorized'&&!o.accepted_at?'<button class="primary wide" data-accept="'+esc(o.id)+'">Accept run</button>':'')+
  (active?'<button class="secondary wide" data-open-map="'+esc(o.id)+'">'+(o.driver_location_at?'Open live map':'Open driver map &amp; share location')+'</button><button class="text wide" data-delivered="'+esc(o.id)+'">Mark delivered</button>':'')+
  '<p class="order-notifications">Email: '+state(o.email_state)+' · SMS: '+state(o.sms_state)+'</p></article>'
 }).join(''):'<p class="panel">No authorized orders yet. Complete checkout and refresh.</p>';
 document.querySelectorAll('[data-accept]').forEach(button=>button.onclick=async()=>{
  if(busy)return;busy=true;button.disabled=true;message();
  try{await api('accept',{id:button.dataset.accept});await refresh(false);const order=latestOrders.find(x=>x.id===button.dataset.accept);if(order)await openDriverMap(order,true)}
  catch(e){message(e.message)}
  finally{busy=false;await refresh(false)}
 });
 document.querySelectorAll('[data-open-map]').forEach(button=>button.onclick=()=>{const order=latestOrders.find(x=>x.id===button.dataset.openMap);if(order)openDriverMap(order,true)});
 document.querySelectorAll('[data-delivered]').forEach(button=>button.onclick=async()=>{
  if(busy)return;busy=true;button.disabled=true;
  try{await api('delivered',{id:button.dataset.delivered});if(shareOrder===button.dataset.delivered)stopSharing();message('Run marked delivered.')}
  catch(e){message(e.message)}
  finally{busy=false;await refresh(false)}
 });
}
function statusText(o){return o.driver_status==='delivered'?'Delivered':o.driver_status==='enroute'?'Driver is on the way':'Driver accepted the run';}
async function geocodeSite(site){
 try{
  const r=await fetch('https://photon.komoot.io/api/?limit=1&q='+encodeURIComponent(site),{cache:'no-store'});
  if(!r.ok)return null;const j=await r.json(),c=j.features?.[0]?.geometry?.coordinates;
  return Array.isArray(c)&&Number.isFinite(c[0])&&Number.isFinite(c[1])?[c[1],c[0]]:null;
 }catch{return null}
}
async function openDriverMap(order,startSharing){
 const dialog=byId('driverMapDialog');if(!dialog)return;
 byId('driverMapTitle').textContent='Run #'+order.id.slice(0,8).toUpperCase();
 byId('driverMapStatus').textContent=order.driver_location_at?'Location sharing is on. Updates send about once a minute.':'Accepting the run opens location sharing on this device.';
 byId('driverMapSite').textContent=order.details?.site||'Job site';
 if(!dialog.open)dialog.showModal();
 if(!driverMap){
  driverMap=L.map('driverMap',{zoomControl:true,attributionControl:true}).setView([39.75,-104.99],12);
  L.tileLayer('https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}',{maxZoom:19,attribution:'USGS · The National Map'}).addTo(driverMap);
  setTimeout(()=>driverMap?.invalidateSize(),100);
 }
 jobCoords=await geocodeSite(order.details?.site||'');
 if(jobCoords&&!jobMarker)jobMarker=L.marker(jobCoords).addTo(driverMap).bindPopup('Job site');
 if(jobCoords)driverMap.setView(jobCoords,13);
 if(startSharing)startSharingFor(order);
}
function sendDriverLocation(){
 if(!shareOrder||!latestDriverFix||Date.now()-lastLocationSent<55000)return;
 const id=shareOrder,fix=latestDriverFix;lastLocationSent=Date.now();
 api('location',{id,...fix}).catch(e=>{if(shareOrder===id)byId('driverMapStatus').textContent=e.message||'Location update failed. Will retry shortly.'});
}
function startSharingFor(order){
 if(!navigator.geolocation){byId('driverMapStatus').textContent='Location sharing is unavailable in this browser.';return}
 shareOrder=order.id;latestDriverFix=null;lastLocationSent=0;
 if(driverWatch!==null)navigator.geolocation.clearWatch(driverWatch);
 if(locationTimer)clearInterval(locationTimer);
 byId('driverMapStatus').textContent='Allow location access. Your customer sees the latest point about once a minute while this page stays open.';
 driverWatch=navigator.geolocation.watchPosition(pos=>{
  const c=pos.coords;latestDriverFix={lat:c.latitude,lng:c.longitude,accuracy:c.accuracy};
  if(!driverMarker)driverMarker=L.circleMarker([c.latitude,c.longitude],{radius:9,color:'#007d91',fillColor:'#13d6e4',fillOpacity:1,weight:3}).addTo(driverMap);
  else driverMarker.setLatLng([c.latitude,c.longitude]);
  if(jobCoords)driverMap.fitBounds(L.latLngBounds([[c.latitude,c.longitude],jobCoords]).pad(.25),{maxZoom:15});
  byId('driverMapStatus').textContent='Sharing location · latest reading '+new Date(pos.timestamp).toLocaleTimeString()+' · ±'+Math.round(c.accuracy)+' m';
  sendDriverLocation();
 },err=>{
  byId('driverMapStatus').textContent=err.code===1?'Location permission is off. Allow it in browser settings, then reopen the map.':'Waiting for a GPS location. Keep this page open.';
 },{enableHighAccuracy:true,maximumAge:15000,timeout:20000});
 locationTimer=setInterval(sendDriverLocation,60000);
}
function stopSharing(){
 if(driverWatch!==null&&navigator.geolocation)navigator.geolocation.clearWatch(driverWatch);
 if(locationTimer)clearInterval(locationTimer);
 driverWatch=null;locationTimer=null;shareOrder=null;latestDriverFix=null;lastLocationSent=0;
}
window.addEventListener('pagehide',stopSharing);
function signOut(){
 session++;password='';loggedIn=false;try{sessionStorage.removeItem(savedPassword)}catch{}byId('signin').hidden=false;byId('inbox').hidden=true;byId('logout').hidden=true;byId('orders').replaceChildren();byId('password').value='';message();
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
