'use strict';
async function driverCall(act,data){
 const resp=await fetch('/api/driver',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json','X-DartRun':'driver'},body:JSON.stringify({act,...data})});
 const result=await resp.json().catch(()=>null);
 if(!result||resp.status===404||resp.status===405)throw new Error('Driver pairing unavailable');
 if(!resp.ok)throw Object.assign(new Error(result.error),{status:resp.status});
 return result
}
function driverPayload(r){
 const {id,shop,pickup,site,notes,when,limit,pm,ticket,items}=r;
 return {id,shop,pickup,site,notes,when,limit,pm,ticket,items,load:loads[r.type].name,
 parts:r.parts?.map(p=>({name:partDescription(p),qty:p.qty,unit:p.product?.unit,cost:p.product?.cost}))}
}
function updateAssigned(r,d){
 if(!r.driverKey||d.revision<(r.driverRev||0))return;
 const j=d.job;
 Object.assign(r,{driverRev:d.revision,code:d.code,codeUntil:d.until,assigned:d.assigned,actualStore:j.actualStore,stage:j.stage,spent:j.spent,handoff:j.handoff,deliveredAt:j.deliveredAt});
 if(j.parts){
  r.found=[];r.missing=[];
  j.parts.forEach((p,i)=>{if(p.state==='found')r.found.push(i);if(p.state==='missing')r.missing.push(i)})
 }
}
function driverInfo(r){
 if(r.driverExpired)return '<p class="pending">The driver session expired. Check the handoff before repeating this run.</p>';
 if(!r.driverKey)return '';
 if(r.handoff)return '<div class="rule"><b>Delivered · '+esc(new Date(r.deliveredAt).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'}))+'</b><p>'+esc(r.handoff)+'</p></div>';
 if(r.stage>=3)return '';
 if(r.assigned)return '<div class="rule">Driver accepted · Updates from the driver app</div>';
 return `<div class="codeBox"><small>One-time driver code</small><strong>${esc(r.code?.slice(0,4))} ${esc(r.code?.slice(4))}</strong>
 <small>Valid until ${esc(new Date(r.codeUntil).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}))}. Give this only to the assigned driver with site access.</small>
 <div class="chips"><a class="secondary" href="/driver#${encodeURIComponent(r.code||'')}" target="_blank" rel="noopener">Open driver view</a>
 <button class="text" data-act="renewDriver">New code</button></div></div>`
}
const assigning=new Set();
async function assignDriver(r){
 if(!r||pending(r)||r.driverKey||r.stage>=2||assigning.has(r.id))return;
 // Leave the demo clock alone until a driver code is actually available.
 assigning.add(r.id);
 let d;
 try{
  d=await driverCall('create',{order:driverPayload(r)});
  if(!d.key||!d.code||!Number.isFinite(d.until))throw new Error('Incomplete driver code');
 }catch(e){
  if(!runs.includes(r)||r.stage>=2||r.driverKey)return;
  if(r.manual){
   r.manual=false;
   r.demoStart??=(r.pausedAt||r.gpsHold||Date.now())-demoTimes[r.stage]
  }
  save((e.status?e.message:'Driver pairing unavailable.')+' Using demo tracking.');
  if(isBoard())showBoard();
  return
 }finally{assigning.delete(r.id)}
 if(!runs.includes(r)||r.stage>=2||r.driverKey){
  driverCall('cancel',{key:d.key}).catch(()=>{});
  return
 }
 Object.assign(r,{manual:true,driverKey:d.key,code:d.code,codeUntil:d.until,driverRev:0,assigned:false,stage:0,found:[],missing:[]});
 delete r.demoStart;delete r.pausedAt;endForRun(r.id);save('Driver code ready');
 if(isBoard()){showBoard();focusRun(r.id)}
}
async function driverControl(r,act){
 try{
  const data=await driverCall(act,{key:r.driverKey});
  if(act==='renew'){r.code=data.code;r.codeUntil=data.until}
  else updateAssigned(r,data);
  save(act==='renew'?'New driver code ready':'Run canceled');if(isBoard())showBoard()
 }catch(e){notify(e.status?e.message:'Unable to sync. Check your connection.')}
}
let driverSyncing=false;
async function syncDrivers(){
 if(driverSyncing||document.hidden||(!isBoard()&&screen!=='gps'))return;
 driverSyncing=true;let changed=false,lost=false;
 try{
  await Promise.all(runs.filter(r=>r.driverKey&&r.stage<3).map(async r=>{
   try{
    const d=await driverCall('status',{key:r.driverKey});
    if(!runs.includes(r)||d.revision<=r.driverRev)return;
    updateAssigned(r,d);changed=true
   }catch(e){
    if(e.status===410&&runs.includes(r)){r.driverExpired=true;r.stage=4;changed=true}
    else lost=true
   }
  }));
  if(changed){
   try{localStorage.setItem(storage,JSON.stringify(runs))}catch{}
   updateCount();if(isBoard())showBoard()
  }
  const note=$('#syncNote');if(note)note.hidden=!lost
 }finally{driverSyncing=false}
}
setInterval(syncDrivers,4000);
