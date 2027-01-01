'use strict';
// Simulated shopping and order stages are separate from paired GPS updates.
function issue(r){return !!(r.shop&&r.stage===1&&r.missing?.length)}
function itemState(r,i){
 if(r.stage===4)return 'Canceled';
 if(r.stage===3)return 'Delivered';
 if(r.stage===2)return 'Purchased';
 if(r.stage===0)return 'Waiting';
 if(r.missing?.includes(i))return 'Unavailable';
 if(r.found?.includes(i))return 'Found';
 if(r.manual)return 'Waiting';
 const elapsed=(r.pausedAt||r.gpsHold||Date.now())-r.demoStart-demoTimes[1];
 const step=(demoTimes[2]-demoTimes[1])/(r.parts.length+1);
 const n=r.demoStart?Math.max(0,Math.floor(elapsed/step)):0;
 return i<n?'Found':i===n?'Looking now':'Waiting'
}
function trackingItem(r,p,i,dispatch){
 return `<li class="trackItem"><div><strong>${p.qty} × ${esc(partDescription(p))}</strong>
 <small>${p.product?esc(p.product.unit)+' · '+dollars(lineTotal(p))+' estimated':'Price needed from store'}</small></div>
 <span class="itemState" data-item="${i}"></span>
 ${dispatch&&r.stage===1?'<div class="itemOps"><button class="secondary" data-act="found" data-index="'+i+'">Found</button><button class="text" data-act="missing" data-index="'+i+'">Unavailable</button></div>':''}</li>`
}
function livePanel(r,dispatch){
 if(r.stage>=3)return '';
 const active=demoActive(r);
 const heading=r.returnType?['Waiting for job site pickup','Taking your item to the store',r.returnType==='exchange'?'Bringing the replacement back':'Processing the return'][r.stage]:pending(r)?'Waiting for approval':issue(r)?'Shopping paused':r.stage===3?'Delivered':r.stage===2?'Heading to your job site':r.stage===1?(r.shop?'Shopping at the store':'Collecting your order'):r.manual?(r.assigned?'Driver heading to store':'Waiting for a driver'):'Request received';
 return `<section class="liveRun" aria-label="Live tracking">
 <div class="liveHeader"><strong>Order status</strong><span>${r.manual?'Driver app':'Simulation'}</span></div>
 <div class="liveTitle"><b>${heading}</b>${active?'<span data-eta></span>':''}</div>
 ${issue(r)?'<p class="pending" role="status">An item is unavailable. No substitutions. Shopping can resume when the exact item is found, or you can cancel this run.</p>':''}
 ${pending(r)||r.manual&&!r.assigned?'':r.gpsHold?'<p class="rule">GPS session open. The demo timer is paused.</p>':'<a class="mapAction" href="#gps-'+r.id+'">'+icon('pin',20)+(staticPilot?'Open GPS map':'Track on GPS map')+'</a>'}
 <div class="pathNames"><span>${esc(r.returnType&&(r.stage<2||r.returnType==='return')?r.site:r.actualStore||r.pickup)}</span><span>${esc(r.returnType&&(r.stage<2||r.returnType==='return')?r.pickup:r.site)}</span></div>

 ${r.shop?`<details class="shopProgress" ${r.stage<3?'open':''}><summary>Shopping list <span data-found></span></summary>
 <ul>${r.parts.map((p,i)=>trackingItem(r,p,i,dispatch)).join('')}</ul>
 ${r.spent?'<small>Receipt with tax · '+dollars(r.spent)+'</small>':subtotal(r.parts)}
 </details>`:''}
 </section>`
}
function paintTracking(r,card){
 const panel=card?.querySelector('.liveRun');
 if(!panel)return;
 const eta=panel.querySelector('[data-eta]');
 if(eta)eta.textContent='Arrives in '+remaining(r);

 if(!r.shop)return;
 let count=0;
 panel.querySelectorAll('[data-item]').forEach(span=>{
  const state=itemState(r,+span.dataset.item);
  const done=['Found','Purchased','Delivered'].includes(state);
  if(done)count++;
  if(span.textContent!==state){
   span.textContent=state;
   span.className='itemState '+(done?'got':state==='Looking now'?'looking':state==='Unavailable'?'out':'')
  }
 });
 const el=panel.querySelector('[data-found]'),txt=count+' of '+r.parts.length+' '+(r.stage===3?'delivered':r.stage===2?'purchased':'found');
 if(el.textContent!==txt)el.textContent=txt
}
function changeItem(r,i,missing){
 if(screen!=='dispatch'||!r?.shop||r.stage!==1||!r.parts[i])return;
 const paused=issue(r);
 r.missing=(r.missing||[]).filter(n=>n!==i);
 r.found=(r.found||[]).filter(n=>n!==i);
 if(missing)r.missing.push(i);else r.found.push(i);
 // GPS tracking and an unavailable item can pause the same clock. Count their overlap once.
 if(!paused&&issue(r))r.pausedAt=r.gpsHold||Date.now();
 if(paused&&!issue(r)){
  if(r.gpsHold)r.gpsHold=r.pausedAt;
  else if(r.demoStart)r.demoStart+=Date.now()-r.pausedAt;
  delete r.pausedAt
 }
 save(issue(r)?'Awaiting the exact item':'Shopping updated');
 showBoard();
 $('#run'+r.id+' [data-act="'+(missing?'missing':'found')+'"][data-index="'+i+'"]')?.focus({preventScroll:true})
}
