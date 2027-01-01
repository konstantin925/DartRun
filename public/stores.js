'use strict';
let storeOrigin=null,storeGeneration=0,storeSelected='',storeController=null;
const storeEl=id=>document.getElementById(id);
const storeRadius=()=>Number(storeEl('storeRadius').value);
function storeStatus(message){storeEl('storeStatus').textContent=message}
function resetStoreFinder(){
 storeGeneration++;storeController?.abort();storeController=null;storeOrigin=null;storeSelected='';
 storeEl('storeResults').replaceChildren();storeEl('storeResults').hidden=true;storeEl('storeCredit').hidden=true;
 storeStatus('Use your location or enter the job site ZIP code to find stores.');
 storeEl('storeGPS').disabled=false;storeEl('storeZipSearch').disabled=false;
}
function chooseNearbyStore(store){
 const value=store.name+' · '+store.address;
 // The existing checkout and dispatch functions use these fields.
 if(shopping()){
  storeEl('shopStore').value='specific';storeEl('branch').value=value;
 }else{
  storeEl('supplier').value='other';storeEl('other').value=value;
 }
 storeSelected=value;
 toggleStore();clearErrors();
 for(const el of storeEl('storeResults').querySelectorAll('button'))el.setAttribute('aria-pressed',String(el.dataset.store===value));
 storeStatus('Selected: '+store.name);
 const field=shopping()?storeEl('branch'):storeEl('other');field.scrollIntoView({block:'nearest'});
}
async function findStores(origin){
 storeOrigin=origin;const gen=++storeGeneration;storeController?.abort();storeController=new AbortController();
 const radius=storeRadius(),results=storeEl('storeResults');
 results.hidden=true;results.replaceChildren();storeEl('storeCredit').hidden=true;
 storeStatus('Finding stores within '+radius+' miles…');
 try{
  const r=await fetch('/api/stores',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...origin,radius}),signal:storeController.signal});
  const data=await r.json();
  if(gen!==storeGeneration)return;
  if(!r.ok)throw new Error(data.error||'Store search unavailable.');
  const stores=Array.isArray(data.stores)?data.stores:[];
  storeStatus(stores.length?stores.length+(data.limited?' or more':'')+(stores.length===1?' store within ':' stores within ')+radius+' miles · '+(origin.zip?'ZIP '+origin.zip:'your location'):'No mapped stores found within '+radius+' miles. Increase the radius or enter your store manually.');
  for(const store of stores){
   const b=document.createElement('button');b.type='button';b.className='store-result';b.dataset.store=store.name+' · '+store.address;
   b.setAttribute('aria-pressed',String(b.dataset.store===storeSelected));
   const info=document.createElement('span'),name=document.createElement('strong'),address=document.createElement('small'),dist=document.createElement('span');
   name.textContent=store.name;address.textContent=store.address+' · '+store.category;dist.className='store-distance';dist.textContent=store.distance.toFixed(1)+' mi';
   info.append(name,address);b.append(info,dist);b.onclick=()=>chooseNearbyStore(store);results.append(b);
  }
  results.hidden=!stores.length;storeEl('storeCredit').hidden=!!data.local;
 }catch(e){if(gen===storeGeneration&&e.name!=='AbortError')storeStatus(e.message||'Unable to find stores. Enter your store manually.')}
}
function searchStoreZIP(){
 const zip=storeEl('storeZip').value.trim();
 if(!/^\d{5}$/.test(zip)){storeStatus('Enter a five-digit US ZIP code.');storeEl('storeZip').focus();return}
 findStores({zip});
}
storeEl('storeGPS').onclick=()=>{
 if(!navigator.geolocation){storeStatus('Location is unavailable. Enter your job site ZIP code.');return}
 const gen=++storeGeneration;storeController?.abort();storeEl('storeGPS').disabled=true;
 storeEl('storeResults').hidden=true;storeEl('storeCredit').hidden=true;
 storeStatus('Allow location access to find nearby stores.');
 navigator.geolocation.getCurrentPosition(p=>{
  storeEl('storeGPS').disabled=false;if(gen!==storeGeneration)return;
  storeEl('storeZip').value='';
  findStores({lat:Math.round(p.coords.latitude*10000)/10000,lon:Math.round(p.coords.longitude*10000)/10000});
 },()=>{
  storeEl('storeGPS').disabled=false;if(gen===storeGeneration)storeStatus('Location access was unavailable. Use your job site ZIP code instead.');
 },{enableHighAccuracy:false,timeout:12000,maximumAge:60000});
};
storeEl('storeZipSearch').onclick=searchStoreZIP;
storeEl('storeZip').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();searchStoreZIP()}});
const zipField=storeEl('storeZip');
zipField.addEventListener('input',()=>{
 storeGeneration++;storeController?.abort();storeOrigin=null;
 storeEl('storeResults').hidden=true;storeEl('storeCredit').hidden=true;
 storeStatus('Enter your five-digit ZIP or use your location.');
 if(/^\d{5}$/.test(zipField.value.trim()))searchStoreZIP();
});
storeEl('storeRadius').addEventListener('change',()=>{
 if(zipField.value.trim())searchStoreZIP();
 else if(storeOrigin)findStores(storeOrigin);
 else storeEl('storeGPS').click();
});
for(const id of ['supplier','other','shopStore','branch']){
 storeEl(id).addEventListener('input',()=>{
  const value=shopping()?(storeEl('shopStore').value==='specific'?storeEl('branch').value:''):(storeEl('supplier').value==='other'?storeEl('other').value:'');
  storeSelected=value;for(const b of storeEl('storeResults').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.store===value));
 });
}
