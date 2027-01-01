'use strict';
const el=id=>document.getElementById(id);
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const usd=n=>'$'+(n/100).toFixed(2);
let password='',page=0,query='',more=false,busy=false,selected='';
const msg=(text='')=>{el('message').textContent=text;el('message').hidden=!text};
async function api(act,data={}){
 const r=await fetch('/api/accounts',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+password},body:JSON.stringify({act,...data}),cache:'no-store'});
 const j=await r.json().catch(()=>({error:'Customer database unavailable.'}));
 if(!r.ok)throw Object.assign(new Error(j.error||'Unable to complete request.'),{status:r.status});
 return j;
}
function signout(){
 password='';selected='';el('signin').hidden=false;el('dashboard').hidden=true;el('logout').hidden=true;el('detail').hidden=true;el('customers').replaceChildren();el('orders').replaceChildren();el('detailName').textContent='';el('detailEmail').textContent='';el('detailAddress').textContent='';el('ownerPassword').value='';
}
async function task(fn,button){if(busy)return;busy=true;el('logout').disabled=true;if(button)button.disabled=true;msg();try{await fn()}catch(e){if(e.status===403)signout();msg(e.message)}finally{busy=false;el('logout').disabled=false;if(button)button.disabled=false;el('prev').disabled=page<=0;el('next').disabled=!more}}
function list(items){
 el('customers').innerHTML=items.length?items.map(c=>'<button class="panel customer-entry" data-id="'+esc(c.id)+'" aria-current="'+(selected===c.id)+'"><strong>'+esc(c.username)+'</strong><span>'+esc(c.email)+'</span><small>'+ (c.email_verified?'Email confirmed':'Awaiting email confirmation')+' · Joined '+esc(new Date(c.created_at).toLocaleDateString())+'</small></button>').join(''):'<p class="panel muted">No matching customers.</p>';
 document.querySelectorAll('[data-id]').forEach(b=>b.onclick=()=>task(async()=>{await detail(b.dataset.id);document.querySelectorAll('[data-id]').forEach(x=>x.setAttribute('aria-current',String(x.dataset.id===selected)))},b));
}
async function load(){
 const r=await api('owner-list',{query,page});page=r.page;more=r.more;el('signin').hidden=true;el('dashboard').hidden=false;el('logout').hidden=false;list(r.customers);
}
async function detail(id){
 const r=await api('owner-orders',{id});selected=id;el('detail').hidden=false;el('detailName').textContent=r.customer.username;el('detailEmail').textContent=r.customer.email;el('detailAddress').textContent=r.customer.saved_address?'Saved address: '+r.customer.saved_address:'No saved address';
 el('orders').innerHTML=r.orders.length?r.orders.map(o=>'<article class="account-order"><div class="order-top"><b>Order #'+esc(o.id.slice(0,8).toUpperCase())+'</b><span class="order-status">'+esc(o.payment_state)+'</span></div><small>'+esc(new Date(o.created_at).toLocaleString())+'</small><p>'+esc(tierLabel(o.details?.type))+(tierLabel(o.details?.type)?' · ':'')+(tierLoadLabel(o.details?.load)?esc(tierLoadLabel(o.details.load))+' · ':'')+esc(o.details?.pickup)+' → '+esc(o.details?.site)+'</p><div class="order-total"><span>Original test authorization</span><strong>'+usd(o.service+o.material_limit)+'</strong></div></article>').join(''):'<p class="muted">No authorized orders.</p>';
 if(matchMedia('(max-width:690px)').matches)el('detail').scrollIntoView({behavior:'smooth',block:'start'});
}
el('signin').onsubmit=e=>{e.preventDefault();task(async()=>{password=el('ownerPassword').value;el('ownerPassword').value='';page=0;query='';await load()},e.submitter)};
el('searchForm').onsubmit=e=>{e.preventDefault();task(async()=>{query=el('search').value.trim();page=0;selected='';el('detail').hidden=true;await load()},e.submitter)};
el('prev').onclick=()=>task(async()=>{if(page>0){page--;await load()}});
el('next').onclick=()=>task(async()=>{if(more){page++;await load()}});
el('logout').onclick=()=>{if(!busy){signout();msg('Signed out.')}};
