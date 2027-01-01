'use strict';
let gpsPage=null;
const mapSlot=id=>'dart-gps-v2-'+(runOwner||'guest')+'-'+(id||'standalone');
const gpsMemory=new Map();
function gpsLink(id){
 let link=gpsMemory.get(mapSlot(id));
 try{link=JSON.parse(localStorage.getItem(mapSlot(id)))||link}catch{}
 return link&&link.expires>Date.now()?link:null
}
function setGpsLink(id,value){
 const k=mapSlot(id);
 if(value)gpsMemory.set(k,value);else gpsMemory.delete(k);
 try{if(value)localStorage.setItem(k,JSON.stringify(value));else localStorage.removeItem(k)}catch{}
}
async function gpsApi(act,values={},keepalive=false){
 const res=await fetch('/api/gps',{method:'POST',headers:{'Content-Type':'application/json','X-DartRun':'gps'},body:JSON.stringify({act,...values}),cache:'no-store',keepalive});
 const data=await res.json().catch(()=>null);
 if((res.status===404&&!data?.error)||res.status===405)throw Object.assign(new Error('Phone pairing is only available on the private site.'),{status:res.status});
 if(!data)throw Error('Invalid GPS response');
 if(!res.ok)throw Object.assign(new Error(data.error),{status:res.status});
 return data
}
function resumeRun(r){
 if(!r?.gpsHold)return;
 if(r.demoStart&&!issue(r))r.demoStart+=Date.now()-r.gpsHold;
 delete r.gpsHold;
 try{if(runOwner)localStorage.setItem(storage,JSON.stringify(runs))}catch{}
}
function endForRun(id){
 const link=gpsLink(id);setGpsLink(id,null);
 if(link)gpsApi('end',{key:link.key},true).catch(()=>{});
 resumeRun(runs.find(r=>r.id===id))
}
function gpsClose(){
 if(gpsPage)gpsPage.close();
 gpsPage=null
}
window.addEventListener('pagehide',gpsClose);
window.addEventListener('pageshow',ev=>{if(ev.persisted&&screen==='gps')render()});
// Reject HTTP error images before the browser can paint them as streets.
async function streetTile({z,x,y},signal){
 const url='https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/'+z+'/'+y+'/'+x;
 const result=await fetch(url,{credentials:'omit',signal});
 if(!result.ok||!/^image\/(png|jpeg|webp)\b/i.test(result.headers.get('Content-Type')||''))throw Error('Map unavailable');
 return result.blob()
}
function streetLayer(map){
 const notice=$('#tileNotice');
 const Streets=L.GridLayer.extend({
  createTile(coords,done){
   const tile=document.createElement('div');
   const controller=new AbortController();
   const timer=setTimeout(()=>controller.abort(),9000);
   let objectUrl=null,removed=false;
   const clean=()=>{
    clearTimeout(timer);
    if(objectUrl)URL.revokeObjectURL(objectUrl);
    objectUrl=null
   };
   tile.dispose=()=>{removed=true;controller.abort();clean()};
   (async()=>{
    try{
     const blob=await streetTile(coords,controller.signal);
     if(removed)return;
     const img=new Image();img.alt='';img.draggable=false;
     img.src=objectUrl=URL.createObjectURL(blob);
     await img.decode();
     if(removed)return;
     if(img.naturalWidth!==256||img.naturalHeight!==256)throw Error('Invalid tile');
     tile.append(img)
    }catch{
     if(removed)return;
     tile.classList.add('missingMap');
    }finally{
     clean();
     if(!removed)done(null,tile)
    }
   })();
   return tile
  }
 });
 const streets=new Streets({minZoom:3,maxZoom:19,maxNativeZoom:16,updateWhenIdle:true,keepBuffer:1,
  attribution:'<a href="https://www.usgs.gov/programs/national-geospatial-program/national-map" target="_blank" rel="noopener">USGS · The National Map</a>'});
 function check(){
  const bounds=map.getContainer().getBoundingClientRect();
  notice.hidden=![...map.getContainer().querySelectorAll('.missingMap')].some(el=>{
   const r=el.getBoundingClientRect();
   return r.right>bounds.left&&r.left<bounds.right&&r.top<bounds.bottom&&r.bottom>bounds.top
  })
 }
 streets.on('tileunload',ev=>ev.tile.dispose());
 streets.on('load',check);
 streets.addTo(map);
 map.on('moveend',check);
 map.on('unload',()=>map.off('moveend',check));
 $('#tileRetry').onclick=()=>{notice.hidden=true;streets.redraw()};
 L.control.scale({metric:false,maxWidth:85}).addTo(map)
}
function gpsOpen(run){
 const id=run?.id;
 const driverKey=run?.driverKey;
 let link=driverKey?{key:driverKey}:gpsLink(id);
 const home=[39.74941,-104.99847];
 const known=run&&/^1550 market (st|street)\b.*denver/i.test(run.site);
 let job=known?home:null;
 let refreshFix=null,generation=0,jobMark,point,halo,watch=null,sender=null,fix=null,busy=false,closed=false,follow=true,placing=false,starting=false,mode=link?'viewer':'idle',lastSent=0,lastTry=0,first=true;
 const root=$('#gps');
 root.innerHTML=`<div class="heading"><div><div class="step">${id?'Run #'+esc(id):'DartRun'}</div><h1 tabindex="-1">GPS map</h1></div><a class="text" href="#runs">My runs</a></div>
 <div class="gpsGrid"><div class="gpsSurface"><div id="streetMap" aria-label="Delivery map"></div>
 <button class="centerGPS" id="recenter" type="button">${icon('pin',18)}<span>Recenter</span></button>
 <span id="pinTarget" hidden>+</span>
 </div>
 <section class="panel gpsCard">
 <div class="mapWarning" id="tileNotice" role="status" hidden>Some streets couldn’t load. GPS and pins still work. <button type="button" class="text" id="tileRetry">Retry map</button></div>
 <div id="gpsState" role="status"></div><p id="gpsMessage"></p>
 <div id="gpsStats" hidden></div>
 <div id="gpsControls"></div>
 <div class="jobPin"><strong>${icon('pin',18)}Job site</strong><p>${run?esc(run.site):'Choose a drop-off point on the map.'}</p>
 <small id="pinNote"></small><button id="pinJob" type="button" class="text">Set job pin</button>
 <button id="cancelPin" type="button" class="text" hidden>Cancel</button></div>
 </section></div>
 <p class="gpsPrivacy">${staticPilot?'Phone pairing is available on the private DartRun site.':driverKey?'The assigned driver can start and stop GPS sharing in the driver app.':'Private GPS test · Both devices must have access to this site under the same account. Share only from the delivery phone with permission. Keep this page open and the screen awake.'} Street images load from USGS for the area in view.</p>`;
 const map=L.map('streetMap',{zoomControl:true,attributionControl:true,scrollWheelZoom:true}).setView(job||[39.7504,-104.9973],15);
 map.attributionControl.setPrefix(false);
 streetLayer(map);
 const resize=new ResizeObserver(()=>{if(!closed)map.invalidateSize()});resize.observe($('#streetMap'));
 function flag(title,body,active=false){
  $('#gpsState').textContent=title;
  $('#gpsState').classList.toggle('receiving',active);
  $('#gpsMessage').textContent=body
 }
 function freshStats(){
  const stats=$('#gpsStats');stats.hidden=!fix;
  if(!fix)return;
  const age=Math.max(0,Math.floor((Date.now()-fix.at)/1000));
  if(age>=30){
   removePoint();flag('Signal lost','Waiting for a fresh GPS reading.');return
  }
  const dist=job?map.distance([fix.lat,fix.lng],job):0;
  stats.innerHTML='<strong>'+age+' sec ago · ±'+Math.ceil(fix.accuracy*3.28084)+' ft</strong><small>'+fix.lat.toFixed(5)+', '+fix.lng.toFixed(5)+'</small>'+
  (job?'<small>'+ (dist<160.934?Math.round(dist*3.28084)+' ft':(dist/1609.344).toFixed(2)+' mi')+' to job pin in a straight line</small>':'')
 }
 function removePoint(){
  if(point)point.remove();if(halo)halo.remove();
  point=halo=fix=null;first=true;
  if(!closed)$('#gpsStats').hidden=true
 }
 function drawFix(pos){
  if(closed)return;
  fix=pos;
  const xy=[pos.lat,pos.lng];
  if(!point){
   halo=L.circle(xy,{radius:pos.accuracy,weight:1,color:'#007cad',fillOpacity:.10,interactive:false}).addTo(map);
   point=L.marker(xy,{icon:L.divIcon({className:'gpsDot',html:'<span></span>',iconSize:[26,26]}),title:mode==='viewer'?'Delivery phone':'This phone'}).addTo(map)
  }else{point.setLatLng(xy);halo.setLatLng(xy).setRadius(pos.accuracy)}
  if(follow&&!placing){
   if(first)map.setView(xy,16,{animate:false});else map.panTo(xy,{animate:false});
   first=false
  }
  freshStats()
 }
 function showJob(){
  if(jobMark)jobMark.remove();
  if(job)jobMark=L.marker(job,{title:'Job site',icon:L.divIcon({className:'jobMarker',html:icon('pin',22),iconSize:[34,34],iconAnchor:[17,32]})}).addTo(map);
  $('#pinNote').textContent=job?job.map(n=>n.toFixed(5)).join(', ')+' · This map only':'No pin set';
  $('#pinJob').textContent=job?'Move job pin':'Set job pin';freshStats()
 }
 showJob();
 function editPin(active){
  placing=active;follow=!active;
  $('#pinTarget').hidden=$('#cancelPin').hidden=!active;
  if(active){$('#pinJob').textContent='Use map center';$('#pinNote').textContent='Move the map under the crosshair.'}
  else showJob()
 }
 $('#pinJob').onclick=()=>{if(placing){const c=map.getCenter();job=[c.lat,c.lng];editPin(false)}else editPin(true)};
 $('#cancelPin').onclick=()=>editPin(false);
 map.on('dragstart',()=>{follow=false});
 $('#recenter').onclick=()=>{follow=true;if(fix)map.setView([fix.lat,fix.lng],16);else map.setView(job||home,15)};
 function release(){
  generation++;refreshFix=null;
  if(watch!==null)navigator.geolocation.clearWatch(watch);watch=null;
  const token=sender;sender=null;
  if(token)gpsApi('end',{key:token},true).catch(()=>{});
  removePoint()
 }
 const controls=$('#gpsControls');
 function idle(message){
  mode='idle';
  if(staticPilot){
   flag('My location',message||'See your position and the distance to your job pin.');
   controls.innerHTML='<button class="primary wide" id="localGps">Show my location</button>';
   $('#localGps').onclick=()=>beginWatch(false);
   return
  }
  flag('No phone connected',message||'Connect a delivery phone to see its position here.');
  controls.innerHTML=`<button class="primary wide" id="connectGps">Track a phone</button>
   <button class="secondary wide" id="joinGps">Share this phone’s GPS</button>
   <button class="text wide" id="localGps">Show my location only</button>`;
  $('#connectGps').onclick=startViewer;$('#joinGps').onclick=join;
  $('#localGps').onclick=()=>beginWatch(false)
 }
 function viewer(){
  mode='viewer';
  controls.innerHTML='<div class="codeBox" id="pairBox"><small>One-time code</small><strong id="pairCode"></strong><small>On the delivery phone, open GPS map, choose Share this phone’s GPS and enter this code. Valid for 10 minutes.</small></div><button class="secondary wide stopGps" id="endGps">End tracking</button>';
  $('#pairCode').textContent=link.code?link.code.slice(0,4)+' '+link.code.slice(4):'';
  $('#pairBox').hidden=!link.code;
  flag('Waiting for GPS','Only the paired phone can send a location.');
  $('#endGps').onclick=()=>{endForRun(id);link=null;removePoint();idle('Tracking ended.')};
  poll()
 }
 async function startViewer(){
  if(starting)return;starting=true;
  try{
   const data=await gpsApi('create');
   if(closed||mode!=='idle'){gpsApi('end',{key:data.key},true).catch(()=>{});return}
   link={...data,expires:Date.now()+600000};setGpsLink(id,link);
   const current=runs.find(r=>r.id===id);
   if(current&&current.stage<3&&!current.gpsHold){current.gpsHold=Date.now();save('Demo timer paused during GPS tracking')}
   viewer()
  }catch(e){if(!closed)flag('Could not connect',e.status?e.message:'Check your connection and retry.')}
  finally{starting=false}
 }
 function join(){
  mode='pair';
  flag('Delivery phone','Enter the code shown on the tracking device.');
  controls.innerHTML=`<form id="pairForm"><label for="gpsCode">One-time code</label><input id="gpsCode" maxlength="10" required autocomplete="off" autocapitalize="characters" placeholder="ABCD 2345">
  <p>Starting shares this phone’s latest location and accuracy with the paired viewer for up to 2 hours. Stop anytime or leave this page to end sharing.</p>
  <button class="primary wide">Start sharing GPS</button><button class="text wide" type="button" id="cancelGps">Cancel</button></form>`;
  $('#gpsCode').focus();
  $('#cancelGps').onclick=()=>idle();
  $('#pairForm').onsubmit=async ev=>{
   ev.preventDefault();if(starting)return;
   const code=get('gpsCode').toUpperCase().replace(/[ -]/g,'');
   if(!/^[A-Z2-9]{8}$/.test(code)){flag('Check the code','Enter the 8 characters shown on the other screen.');return}
   starting=true;
   try{
    const data=await gpsApi('pair',{code});
    if(closed||mode!=='pair'){gpsApi('end',{key:data.key},true).catch(()=>{});return}
    sender=data.key;beginWatch(true)
   }catch(e){if(!closed)flag('Pairing failed',e.status?e.message:'Check your connection and retry.')}
   finally{starting=false}
  }
 }
 function stop(message){release();idle(message)}
 function beginWatch(share){
  if(!navigator.geolocation||!window.isSecureContext||document.permissionsPolicy?.allowsFeature('geolocation')===false||document.featurePolicy?.allowsFeature('geolocation')===false){
   stop('GPS is blocked here. Open DartRun directly in a browser with location enabled.');return
  }
  const session=++generation;lastSent=0;lastTry=0;
  mode=share?'sender':'local';
  controls.innerHTML='<button class="secondary wide stopGps" id="stopGps">'+(share?'Stop sharing':'Turn off location')+'</button>';
  $('#stopGps').onclick=()=>stop(share?'GPS sharing stopped.':'Location turned off.');
  flag('Getting location','Allow location access on this device.');
  const ok=pos=>{
   if(closed||session!==generation||!['sender','local'].includes(mode)||pos.timestamp<Date.now()-30000)return;
   const c=pos.coords;
   drawFix({lat:c.latitude,lng:c.longitude,accuracy:c.accuracy,at:pos.timestamp});
   if(mode==='local')flag('Your location','Your position is not shared with another phone.',true);
   else transmit()
  };
  const fail=e=>{
   if(closed||session!==generation||!['local','sender'].includes(mode))return;
   if(e.code===1)stop('Location permission denied. Allow location for DartRun in your browser and try again.');
   else flag('Waiting for a GPS fix','Check device location settings and signal. Keep this page open.')
  };
  let queried=Date.now();
  refreshFix=()=>{
   if(!document.hidden&&Date.now()-queried>11000&&(!fix||Date.now()-fix.at>11000)){
    queried=Date.now();
    navigator.geolocation.getCurrentPosition(ok,fail,{enableHighAccuracy:true,maximumAge:0,timeout:10500})
   }
  };
  try{watch=navigator.geolocation.watchPosition(ok,fail,{enableHighAccuracy:true,maximumAge:0,timeout:18000})}catch{stop('Unable to use device location. Check browser permissions.')}
 }
 async function transmit(){
  if(closed||busy||!sender||Date.now()-lastTry<2500)return;
  const token=sender;
  const pos=fix;
  const send=pos&&pos.at>lastSent&&Date.now()-pos.at<30000;
  busy=true;lastTry=Date.now();
  try{
   await gpsApi(send?'fix':'ping',{key:token,...(send?{lat:pos.lat,lng:pos.lng,accuracy:pos.accuracy,age:Math.max(0,Date.now()-pos.at)}:{})});
   if(closed||sender!==token)return;
   if(send){lastSent=pos.at;flag('Sharing GPS','Keep this screen open. The paired map can see this phone.',true)}
  }catch(e){
   if(closed||sender!==token)return;
   if(e.status===410||e.status===401)stop('Tracking ended. Start again with a new code.');
   else flag('Update failed','Trying to reconnect.')
  }finally{busy=false}
 }
 async function poll(){
  if(closed||busy||!link)return;
  const token=link.key;busy=true;
  try{
   const data=driverKey?await driverCall('map',{key:token}):await gpsApi('read',{key:token});
   if(closed||link?.key!==token)return;
   if(driverKey&&!data.fix){
    removePoint();
    if(data.done){link=null;flag('Tracking ended','This run has ended.');return}
    flag(data.stale?'Signal lost':'Waiting for driver GPS',data.stale?'Waiting for a fresh position.':'The driver can share their location from the driver app.');return
   }
   if(data.paired&&link.code){
    link.code=null;link.expires=Date.now()+7200000;setGpsLink(id,link);$('#pairBox').hidden=true
   }
   if(data.fix){
    drawFix({...data.fix,at:Date.now()-data.fix.age});
    flag('Delivery phone connected','Latest GPS position from the paired phone.',true)
   }else{
    removePoint();
    flag(data.stale?'Signal lost':data.paired?'Phone paired':'Waiting for phone',data.stale?'Waiting for a fresh position.':data.paired?'Waiting for permission and the first GPS fix.':'Use the code on the delivery phone.')
   }
  }catch(e){
   if(closed||link?.key!==token)return;
   if(driverKey&&e.status===410){link=null;removePoint();flag('Tracking ended','This run has expired.');return}
   if(e.status===410){endForRun(id);link=null;removePoint();idle('Session ended. Create a new code to reconnect.')}
   else flag('Connection interrupted','Retrying automatically.')
  }finally{busy=false}
 }
 const tick=setInterval(()=>{
  freshStats();
  if(mode==='viewer'&&!document.hidden)poll();
  refreshFix?.();
  if(mode==='sender')transmit()
 },3500);
 gpsPage={close:()=>{closed=true;clearInterval(tick);release();resize.disconnect();map.remove();root.replaceChildren()}};
 if(driverKey){
  controls.innerHTML='<a href="#runs" class="secondary wide">Back to run</a>';flag('Checking driver GPS','Getting the latest update.');poll()
 }else if(link)viewer();else idle()
}
