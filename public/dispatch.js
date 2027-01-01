'use strict';
const byId=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const dollars=n=>'$'+(n/100).toFixed(2);
let password='',busy=false,loggedIn=false,session=0;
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
 const count=byId('orderCount');if(count){count.textContent=orders.length;count.setAttribute('aria-label',orders.length+(orders.length===1?' order':' orders'))}
 const field=(label,value)=>value?'<div><dt>'+esc(label)+'</dt><dd>'+esc(value)+'</dd></div>':'';
 const state=v=>({pending:'Not sent',sending:'Sending / unconfirmed',queued:'Queued by provider',failed:'Failed / unconfirmed'})[v]||'Unknown';
 byId('orders').innerHTML=orders.length?orders.map(o=>{
  const d=o.details||{},status=o.payment_state==='authorized'?(o.accepted_at?'Accepted':'New order'):o.payment_state==='captured'?'Captured (test)':'Canceled';
  return '<article class="panel inbox-order"><div class="order-top"><div><h3>Order #'+esc(o.id.slice(0,8).toUpperCase())+'</h3><p class="muted">'+esc(new Date(o.created_at).toLocaleString())+'</p></div><span class="order-status">'+status+'</span></div>'+
  '<b>'+ (d.returnType==='exchange'?'Return &amp; exchange':d.returnType?'Return only':d.shop?'Shop for materials':'Pick up prepaid order')+'</b><dl class="order-fields">'+field('Delivery tier',tierLabel(d.type))+field('Load',tierLoadLabel(d.load))+field('Customer',d.contactName)+(d.contactPhone?'<div><dt>Customer phone</dt><dd><a href="tel:'+esc(d.contactPhone)+'">'+esc(d.contactPhone)+'</a></dd></div>':'')+(d.contactEmail?'<div><dt>Customer email</dt><dd><a href="mailto:'+esc(d.contactEmail)+'">'+esc(d.contactEmail)+'</a></dd></div>':'')+(d.returnType?field('Collect from job site',d.site)+field('Pickup notes',d.notes)+field('Extra instructions',d.instructions)+field('Return items',d.items)+field('Receipt / RMA',d.ticket)+field('Return to store',d.pickup)+(d.returnType==='exchange'?field('Replacement for same job site',d.correctItem)+field('Replacement pickup',d.exchangeRef||'Even exchange'):'')+field('Requested time',d.when)+(d.returnPhoto?'<div class="dispatch-return-photo"><dt>Customer item photo</dt><dd><img src="'+esc(d.returnPhoto.data)+'" alt="Customer photo of return item"></dd></div>':''): field('Pickup',d.pickup)+field('Order number',d.ticket)+field('Job site',d.site)+field('Delivery time',d.when)+field('Notes',d.notes)+field('Extra instructions',d.instructions)+field('Items',d.items))+'</dl>'+
  (d.parts?.length?'<ul class="order-items">'+d.parts.map(p=>'<li>'+esc(p.qty)+' × '+esc(p.name)+'<small> · SKU '+esc(p.sku)+'</small></li>').join('')+'</ul>':'')+
  '<div class="row"><span>Authorized maximum (test)</span><strong>'+dollars(o.service+o.material_limit)+'</strong></div>'+
  (o.payment_state==='authorized'&&!o.accepted_at?'<button class="primary wide" data-accept="'+esc(o.id)+'">Accept test order</button>':'')+
  '<p class="order-notifications">Email: '+state(o.email_state)+' · SMS: '+state(o.sms_state)+'</p></article>'
 }).join(''):'<p class="panel">No authorized test orders yet. Complete a Stripe test checkout and refresh.</p>';
 document.querySelectorAll('[data-accept]').forEach(button=>button.onclick=async()=>{
  if(busy)return;busy=true;button.disabled=true;message();
  try{await api('accept',{id:button.dataset.accept});message('Test order accepted. No real delivery is authorized.')}
  catch(e){message(e.message)}
  finally{busy=false;await refresh(false)}
 });
}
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
