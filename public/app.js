'use strict';
const $=s=>document.querySelector(s), all=s=>Array.from(document.querySelectorAll(s));
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const loads=deliveryTiers;
const modal=$('#modal'),form=$('#order');
const get=id=>$('#'+id).value.trim();
const picture=i=>'<span aria-hidden="true" class="loadArt load'+i+'"></span>';
let runOwner=null,runReady=false,storage='relayrun-guest';
const runsNav=$('[data-tab="runs"]');
runsNav.hidden=true;
runsNav.style.display='none';
function headerAccount(name){
 const link=$('.accountNav');
 const label=link.querySelector('span')||link.lastChild;
 label.textContent=name||'Account';
 link.title=name?'Signed in as '+name:'Account';
 link.setAttribute('aria-label',name?'My account, signed in as '+name:'Account');
}
function lockRuns(){
 headerAccount(null);
 runsNav.hidden=true;runsNav.style.display='none';
 $('#board').hidden=true;$('#board').replaceChildren();
 $('#recent').replaceChildren();modal.close();
}
let runCheck=0;
async function checkRunOwner(){
 const seq=++runCheck;
 let id=null;
 let name=null;
 try{
  const customer=typeof customerIdentity==='function'?await customerIdentity():{id:await paymentCustomer()};
  id=customer?.id||null;
  name=customer?.username;
 }catch{}
 if(seq!==runCheck)return;
 if(runReady&&id!==runOwner){lockRuns();location.reload();return}
 const first=!runReady;
 runReady=true;runOwner=id;
 headerAccount(id&&name);
 if(first){storage=id?'relayrun-v2-'+id:'relayrun-guest';runs=read()}
 runsNav.hidden=!id;runsNav.style.display=id?'':'none';
 updateCount();
 if(first){
  if(!id&&location.hash==='#runs'&&/[?&]stripe_(session|cancel)=/.test(location.search))history.replaceState(null,'',location.pathname+location.search+'#start');
  render();stripeReturn();
 }
}
function read(){if(!runOwner)return [];try{const result=JSON.parse(localStorage.getItem(storage));return Array.isArray(result)?result:[]}catch{return []}}
let runs=read(),type=0,chosenType=0,screen='',filter='all',timer;
function notify(msg){let box=$('#toast');box.hidden=false;box.textContent=msg;clearTimeout(timer);timer=setTimeout(()=>box.hidden=true,2900)}
function save(msg){
 try{if(runOwner)localStorage.setItem(storage,JSON.stringify(runs));notify(msg)}catch{notify('Saved until you reload. Browser storage is off.')}
 updateCount()
}
function updateCount(){let n=runs.filter(r=>r.stage<3).length;$('#count').textContent=n;$('#count').hidden=!n}
window.addEventListener('storage',ev=>{if(ev.key===storage){runs=read();updateCount();if(isBoard())showBoard()}});
all('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
$('#choices').innerHTML=loads.map((l,i)=>`<button type="button" class="choice" data-act="choose" data-type="${i}" aria-label="Select ${l.name.toLowerCase()}, ${l.example}, ${['lower','medium','higher'][i]} delivery price tier"><span class="tier-heading"><span class="name">${l.name}</span>${picture(i)}</span><span class="choiceText"><span class="tier-kind">${l.example}</span><span class="tier-examples">${l.examples}</span></span><span class="tier-price-row"><span class="tier-price" aria-hidden="true">${'&#36;'.repeat(i+1)}</span><span class="tier-select">Select <span class="motion-arrow" aria-hidden="true"></span></span></span></button>`).join('');
function popup(title,content){
 modal.innerHTML=`<div class="between"><h2 id="dlgTitle">${title}</h2><button class="square" data-act="close" aria-label="Close">${icon('x')}</button></div>${content}`;
 if(!modal.open)modal.showModal()
}
modal.addEventListener('click',ev=>{if(ev.target===modal){const b=modal.getBoundingClientRect();if(ev.clientX<b.left||ev.clientX>b.right||ev.clientY<b.top||ev.clientY>b.bottom)modal.close()}});
function help(){popup('How DartRun works',`<ol><li><b>Pick up my order.</b> Already ordered? Have the store hold it for a driver and give us the order number.</li><li><b>Shop for me.</b> Choose any nearby store or name one. Enter the item, size and quantity. We average matching prices per box, pack or piece. A single price is labeled. The receipt determines the materials cost.</li><li><b>Return &amp; exchange.</b> Give us your item and receipt at the job site. We can bring back an even exchange or prepaid replacement from the same store for one delivery fee.</li><li><b>Checkout.</b> Review your items and delivery fee, then tap Pay to try the demo. You can also request project manager approval.</li><li><b>Track your run.</b> My runs shows when your order is on the way and when it arrives. Follow the shopping list in My runs. Use Demo dispatch to flag unavailable items. Shopping pauses until the exact item is found. The demo takes one minute after approval, plus any pauses.</li></ol>
<p class="muted">This is a Denver demo. ${staticPilot?'Tracking is simulated. You can see your own location and set a job pin.':'Driver runs share order details with the assigned driver. Other orders stay in this browser. Optional GPS sharing sends your phone’s latest position to the paired map.'} No payments, deliveries or messages go out.</p><button class="primary wide" data-act="close">Got it</button>`)}
function sizes(){popup('Which DartRun tier fits?', '<p class="muted">The highest tier required by the package count, total weight or size is applied automatically.</p>'+loads.map((l,i)=>`<button class="sizeOption" data-act="choose" data-type="${i}">${picture(i)}<span><b>${l.name}</b><small>${l.tip}</small></span></button>`).join(''))}
function toggleStore(){
 syncReturns();
 const other=get('supplier')==='other';
 $('#shopBranch').hidden=get('shopStore')!=='specific';$('#pmNote').hidden=!$('#pm').checked;
 $('#extra').hidden=!other;$('#other').required=other;
}
function calc(){
 const base=loads[type].base,rush=timingMode==='ASAP'?10:0;
 return {base,rush,fee:base+rush}
}
// This pilot records only the simulated payment. Never collect card data.
function paymentInfo(r){
 const {delivery,total,unknown,count}=estimateData(r);
 const due=unknown?delivery:total;
 return {due,unknown,count,label:unknown?'Pay delivery '+dollars(delivery):'Pay '+dollars(due)}
}
function price(r){
 const {sum,delivery,total,count,unknown}=estimateData(r);
 const row=(title,value)=>'<div class="row"><span>'+title+'</span><strong>'+value+'</strong></div>';
 const returnTrip=r.returnType?'<div class="return-review"><b>'+ (r.returnType==='exchange'?'Return & replacement':'Return only')+'</b><p>Collect from '+esc(r.site)+' · return to '+esc(r.pickup)+'</p>'+ (r.returnType==='exchange'?'<p>Bring back '+esc(r.correctItem)+' to the same job site</p>':'')+'</div>':'';
 const materials=r.shop&&(count||unknown)?row(unknown&&count?'Priced items':'Materials',count?dollars(sum):'Price pending'):'';
 return returnTrip+materials+row('Delivery',dollars(r.base*100))+(r.rush?row('ASAP',dollars(r.rush*100)):'')+
 (unknown?'<p class="awaitingPrice">'+unknown+(unknown===1?' item needs':' items need')+' a price estimate. Enter it at checkout to include materials in the authorization.</p>':'')+
 '<div class="row total"><span>'+(unknown?'Delivery fee before materials':count?'Estimated total':'Delivery total')+'</span><strong>'+dollars(unknown?delivery:total)+'</strong></div>'+
 (count&&!unknown?'<small>Before tax. Final materials cost comes from the receipt.</small>':r.returnType?'<small>One delivery fee. Store refunds and price differences are handled separately.</small>':!r.shop?'<small>Pay the store separately for materials.</small>':'')
}
// Keep the initial selection separate from the automatically calculated tier.
function orderLoad(){
 const active=shopping()?partsData().filter(p=>p.name):[];
 const units=shopping()?(active.length&&active.every(p=>Number.isSafeInteger(p.qty)&&p.qty>=1&&p.qty<=999)?active.reduce((n,p)=>n+p.qty,0):null):
  ($('#loadCount').value.trim()?$('#loadCount').valueAsNumber:null);
 return {count:units,weightLb:($('#loadWeight').validity.badInput||$('#loadWeight').value.trim())?$('#loadWeight').valueAsNumber:null,handling:get('loadHandling')}
}
function refreshTier(){
 const load=orderLoad(),assessment=DartRunTierPolicy.assess(load);
 type=assessment.hasEstimate?assessment.type:chosenType;
 $('#pickupCountField').hidden=shopping();$('#shopCountField').hidden=!shopping();
 $('#shopCount').textContent=DartRunTierPolicy.countOK(load.count)?load.count+' '+(load.count===1?'unit':'units'):'Add items above';
 const label=loads[type].name,previous=loads[chosenType].name;
 const heading=assessment.capacity?'Capacity check needed':assessment.hasEstimate?(type!==chosenType?'Changed from '+previous+' to '+label+(assessment.valid?'':' (estimate)'):label+(assessment.valid&&load.weightLb!=null?' is the correct tier':' · estimated tier')):'Your tier will be calculated automatically';
 const detail=assessment.valid?tierLoadLabel(load)+(load.weightLb==null?' · Based on count and size.':' · Based on count, weight and size.'):
  assessment.capacity?assessment.error:assessment.hasEstimate?assessment.error:'Enter quantity to estimate your tier.';
 const large=shopping()&&partsData().some(p=>{
  const desc=p.name+' '+(p.product?.unit||'');
  return /\b(?:[5][1-9]|[6-9]\d|\d{3,})\s*(?:lbs?|pounds?)\b/i.test(desc)||
   (/\b(?:drywall|sheetrock|plywood|stud|osb|panel)\b/i.test(desc)&&/\b(?:4\s*[x×]\s*8|2\s*[x×]\s*4\s*[x×]\s*8|96\s*in|8\s*ft)\b/i.test(desc));
 });
 const caution=large&&!assessment.capacity?'<small>Check package size. Choose Special handling for a package over 50 lb or longer than 6 ft.</small>':'';
 const status=$('#loadStatus'),message=caution+'<strong>'+esc(heading)+'</strong><small>'+esc(detail)+'</small>';
 if(status.innerHTML!==message)status.innerHTML=message;
 status.classList.toggle('needs-review',assessment.capacity);
 $('#loadSummary').innerHTML=loadBlock(type,assessment.valid,assessment.capacity);
 return {load,assessment}
}
function refreshQuote(){
 const {assessment}=refreshTier();
 if(assessment.capacity){
  $('#phonePrice').textContent='—';$('#phoneLabel').textContent='Capacity check required';
  $('#quote').innerHTML='<p class="pending">Contact DartRun to confirm vehicle capacity before ordering.</p>';return
 }
 const r={type,returnType:returning()?get('returnType'):undefined,parts:shopping()?partsData():[],...calc(),shop:shopping()};
 const {total,delivery,count,unknown}=estimateData(r);
 $('#phonePrice').textContent=dollars(unknown?delivery:total);
 $('#phoneLabel').textContent=assessment.valid?(unknown?'Delivery only':count?'Est. before tax':'Delivery fee'):(unknown||!count?'Delivery estimate':'Estimated total');
 $('#quote').innerHTML=price(r)
}

function loadBlock(i,valid,capacity){
 return `<div class="between"><h2>${loads[i].name}</h2><small class="tier-auto-label">${capacity?'Capacity check':valid?'Auto-calculated':'Estimated tier'}</small></div>`
}
function resetDraft(){
 clearErrors();form.reset();if(typeof resetStoreFinder==='function')resetStoreFinder();setTiming();setParts();$('#items').dataset.sample='';$('#parts').dataset.sample='';
}
function fill(){
 resetDraft();$('#details .sample').hidden=true;
 type=chosenType;$('#loadWeight').value=[8,35,65][type];$('#loadCount').value=[3,6,10][type];
 if(shopping()){
  setParts(shopExamples[type]);$('#parts').dataset.sample='yes';
  $('#pm').checked=false
 }else{
  $('#supplier').value='other';$('#other').value='Rexel Denver · 425 Quivas St';$('#items').dataset.sample='yes';
  if(returning()){$('#returnItems').value=loads[type].items}
  $('#ticket').value='WC-1048';$('#items').value=loads[type].items;
 }
 $('#site').value='1550 Market St, Denver, CO';$('#notes').value='Meet at the north gate';
 setTiming('ASAP');toggleStore();refreshQuote()
}
function repeat(r){
 resetDraft();type=chosenType=r.type;setMode(r.returnType?'returns':r.shop?'shop':'pickup');
 if(r.load){$('#loadCount').value=r.load.count;$('#loadWeight').value=r.load.weightLb;$('#loadHandling').value=r.load.handling}
 if(r.shop){
  setParts(r.parts);
  if(r.storeChoice==='specific'&&r.pickup){$('#shopStore').value='specific';$('#branch').value=r.pickup}
  $('#pm').checked=r.pm!=='authorized'
 }else{
  const opt=[...$('#supplier').options].find(o=>o.value===r.pickup);
  $('#supplier').value=opt?r.pickup:'other';if(!opt)$('#other').value=r.pickup;
  if(r.returnType){$('#returnType').value=r.returnType;$('#returnItems').value=r.items;$('#correctItem').value=r.correctItem||'';$('#exchangeRef').value=r.exchangeRef||''}else $('#items').value=r.items
 }
 $('#site').value=r.site;$('#notes').value=r.notes||'';$('#instructions').value=r.instructions||'';
 if(r.when==='ASAP')setTiming('ASAP');
 else if(r.deliverBy>Date.now())setTiming('time',r.deliverBy);
 if(r.returnType){$('#returnRef').value=r.ticket||'';$('#exchangeRef').value=r.exchangeRef||''}
 go('details');notify(r.returnType?'Enter your new receipt number.':r.shop?'Check the items and delivery address.':'Enter the new order number.')
}
function clearErrors(){all('[aria-invalid]').forEach(el=>el.removeAttribute('aria-invalid'));$('#problem').hidden=true;$('#problem').removeAttribute('aria-labelledby')}
function updateDetails(){
 setMode(mode);$('#details .sample').hidden=(shopping()?partsData().some(p=>p.name):!!get('ticket'))&&!!get('site');
 $('#detailsTitle').textContent=returning()?'Returns & Exchanges':'Delivery details';
 $('#details .sample').hidden=returning()||$('#details .sample').hidden;
 if(returning()&&!$('#returnPhoto').files.length)$('#returnPhotoPreview').hidden=true;
 $('#items').placeholder='Example: '+loads[type].items;
 $('#recent').innerHTML=runs.length?`<button type="button" data-act="recent" class="text">Use last site · ${esc(runs[0].site)}</button>`:'';
 toggleStore();refreshQuote();clearErrors()
}
form.oninput=ev=>{
 clearErrors();if(!returning()&&!get('site')&&!get('ticket'))$('#details .sample').hidden=false;
 if(ev.target.id==='items')$('#items').dataset.sample='';
 if(ev.target.closest('#parts'))$('#parts').dataset.sample='';
 if(ev.target.closest('#parts,.load-details'))refreshQuote()
};
form.onchange=()=>{toggleStore();refreshQuote();clearErrors()};
$('#returnType').onchange=()=>{syncReturns();refreshQuote();clearErrors()};
const errors={supplier:'Choose a supply house.',other:'Enter the store name and address.',ticket:'Enter your pickup order number.',items:'Tell us what to pick up.',site:'Enter the job site address.'};
function validate(){
 clearErrors();
 for(const [id,msg] of [['contactName','Enter your name.'],['contactPhone','Enter a mobile number where the driver can reach you.']]){
  if(!get(id))return invalid($('#'+id),msg);
 }
 const phone=get('contactPhone');
 if(!/^[+()\d.\-\s]+$/.test(phone)||!/^\d{10}$/.test(phone.replace(/\D/g,''))&&!/^1\d{10}$/.test(phone.replace(/\D/g,'')))return invalid($('#contactPhone'),'Enter a valid 10-digit US mobile number.');
 const email=get('contactEmail');
 if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return invalid($('#contactEmail'),'Check the email address.');

 if(shopping()&&!checkShop())return false;
 if(returning()){
  if($('#returnPhoto').files[0]&&$('#returnPhoto').files[0].size>5*1024*1024)return invalid($('#returnPhoto'),'Choose a photo under 5 MB.');
  for(const [id,msg] of [['returnItems','Describe the item to return.'],['correctItem','Describe the exact replacement item.']]){
   if($('#'+id).required&&!get(id))return invalid($('#'+id),msg);
  }
 }
 for(const id of shopping()?['site']:Object.keys(errors)){
  const el=$('#'+id);if(el.required&&!get(id))return invalid(el,errors[id])
 }
 const {assessment}=refreshTier();
 if(!assessment.valid){const field=assessment.field==='count'?(shopping()?$('#parts .qty'):$('#loadCount')):assessment.field==='weightLb'?$('#loadWeight'):$('#loadHandling');return invalid(field,assessment.error)}
 return validateTiming()
}
connectTiming();
form.onsubmit=beginCheckout;
function draft(){
 const source=shopping()?shoppingData():{pickup:get('supplier')==='other'?get('other'):get('supplier'),...(returning()?{returnType:get('returnType'),ticket:get('returnRef'),items:get('returnItems'),...(get('returnType')==='exchange'?{correctItem:get('correctItem'),exchangeRef:get('exchangeRef')}:{})}:{ticket:get('ticket'),items:get('items')})};
 const {load}=refreshTier();
 return {type,returnType:returning()?get('returnType'):undefined,correctItem:returning()?get('correctItem'):'',exchangeRef:returning()?get('exchangeRef'):'',load,...source,site:get('site'),notes:get('notes'),instructions:get('instructions'),contactName:get('contactName'),contactPhone:get('contactPhone'),contactEmail:get('contactEmail'),when:deliverBy?deadlineText(deliverBy):timingMode,deliverBy,...calc()}
}
function stop(symbol,label,headline,sub){
 return `<div class="line"><i class="bubble">${icon(symbol)}</i><div><small>${label}</small><strong>${esc(headline)}</strong>${sub?'<span class="muted">'+esc(sub)+'</span>':''}</div></div>`
}
function route(r){
 const instructionStop=r.instructions?stop('info','Extra instructions',r.instructions,''):'';
 if(r.returnType)return '<div class="route">'+stop('pin','Collect from job site',r.site,r.notes)+instructionStop+stop('package','Return these items',r.items,'Receipt / RMA: '+r.ticket)+stop('store','Return to',r.pickup,'Subject to store approval')+(r.returnType==='exchange'?stop('returns','Bring back to the same job site',r.correctItem,r.exchangeRef?'Prepaid pickup #'+r.exchangeRef:'Even exchange'):'')+stop('clock','Requested time',r.when,'One delivery fee')+'</div>';
 return `<div class="route">${r.shop?shopSummary(r):stop('store','Pickup',r.pickup,'Order #'+r.ticket)+stop('package',loads[r.type].name,r.items,tierLoadLabel(r.load))}${stop('pin','Job site',r.site,r.notes)}${instructionStop}${stop('clock','Delivery time',r.when,'')}</div>`
}
function contactTicket(r){return '<p class="rule"><b>Customer contact</b><br>'+esc(r.contactName)+' · '+esc(r.contactPhone)+(r.contactEmail?' · '+esc(r.contactEmail):'')+'</p>'}
function reviewItems(r){
 if(r.returnType)return '<h2>'+(r.returnType==='exchange'?'Return &amp; exchange':'Return only')+'</h2>'+contactTicket(r)+route(r)+(r.returnPhoto?.data?'<img class="return-review-photo" src="'+esc(r.returnPhoto.data)+'" alt="Customer photo of return item">':'');
 if(!r.shop)return '<h2>Pick up my order</h2>'+contactTicket(r)+route(r)+(r.returnPhoto?.data?'<img class="return-review-photo" src="'+esc(r.returnPhoto.data)+'" alt="Customer photo of return item">':'');
 const products=r.parts.map(p=>{
  const detail=p.product?(p.product.unit==='each'?'':esc(p.product.unit)+' · ')+dollars(p.product.cost)+' each':'Confirm price in store';
  return `<li><b class="lineQty">${p.qty} ×</b><div><strong>${esc(partDescription(p))}</strong><small>${detail}</small></div><b class="lineAmount">${p.product?dollars(lineTotal(p)):'Pending'}</b></li>`
 }).join('');
 return `<h2>Shop for me</h2><ul class="reviewItems">${products}</ul>${contactTicket(r)}
 <div class="route">${stop('store','Shop at',r.pickup,'')+stop('pin','Deliver to',r.site,r.notes)+(r.instructions?stop('info','Extra instructions',r.instructions,''):'')+stop('clock','Delivery time',r.when,loads[r.type].name+' · '+tierLoadLabel(r.load))}</div>`
}
function paymentRecord(r){
 const {due,unknown}=paymentInfo(r);
 return {demo:true,cents:due,deliveryOnly:!!unknown||!r.shop}
}
function paymentNote(r){
 return r.payment?.demo?'<small class="demoPaid">'+icon('check',16)+' Demo payment · '+dollars(r.payment.cents)+(r.payment.deliveryOnly?' delivery only':'')+' · No charge</small>':''
}
async function review(){
 let r=draft();try{r=await prepareReturnDraft(r)}catch(e){notify(e.message);go('details',true);return}if(screen!=='review')return;const hold=r.pm==='pending';
 $('#review').innerHTML=`<div class="heading"><div><div class="step">Step 3 of 3 <span class="meter three"><b></b><b></b><b></b></span></div><h1 tabindex="-1">Checkout</h1></div><a class="plain" href="#details">${icon('edit',17)}Edit order</a></div>
 <div class="columns"><div class="panel">${reviewItems(r)}</div><form class="panel summary" id="send"><h2>Order summary</h2><div class="review-tier"><strong>${r.returnType?'RETURNS &amp; EXCHANGES':r.shop?'SHOP FOR ME':'PICK UP MY ORDER'}</strong><small>${loads[r.type].name} · ${esc(tierLoadLabel(r.load))}</small></div>${price(r)}
 ${hold?'<div class="pending">Your project manager reviews and pays in My runs.</div>':''}
 ${hold?'':'<div id="stripeCheckout"><p>Loading Stripe test quote…</p></div>'}
 <div class="demoNotice">Original demo · No money will be charged.</div>
 <button type="submit" class="primary wide payButton">${hold?'Request PM approval':'Simulate '+paymentInfo(r).label}</button>
 <details class="driverOption" ${staticPilot||r.returnType?'hidden':''}><summary>Driver options</summary><label class="agree"><input type="checkbox" id="manualDriver"><span>Use the driver app<small>Wait for a driver code instead of automatic demo tracking.</small></span></label></details>
 </form></div>`;
 if(!hold)attachStripeCheckout(r);
 $('#send').onsubmit=ev=>{
  ev.preventDefault();if(screen!=='review')return;
  if(r.deliverBy&&r.deliverBy<=Date.now()){go('details',true);validateTiming();return}
  const id=runs.reduce((n,v)=>Math.max(n,Number(v.id)||0),1000)+1;
  const manual=$('#manualDriver').checked;
  const newRun={...r,id,manual,stage:0,...(hold?{}:{payment:paymentRecord(r)}),...(hold||manual?{}:{demoStart:Date.now()})};
  runs.unshift(newRun);save(hold?'Waiting for demo approval':'Demo payment complete · No charge');
  resetDraft();type=chosenType=0;setMode('pickup');filter='all';go('runs',true);if(manual&&!pending(newRun))assignDriver(newRun)
 }
}

function isBoard(){return ['runs','dispatch'].includes(screen)}
function go(p,replace=false){
 if(location.hash.slice(1)!==p)history[replace?'replaceState':'pushState'](null,'','#'+p);
 render()
}
function render(){
 if(!runReady)return;
 if(!runOwner&&/^#(runs|dispatch|gps-\d+)$/.test(location.hash)){
  lockRuns();location.replace('/account.html?next=runs');return;
 }
 modal.close();
 const last=screen;
 screen=location.hash.slice(1);
 if(last==='gps')gpsClose();
 if(/^gps(?:-[0-9]+)?$/.test(screen))screen='gps';
 if(!['start','returns','details','review','runs','dispatch','gps'].includes(screen))screen='start';
 if(screen==='review'&&!validate()){go('details',true);if(shopping())promptMissing();return}
 if(last!==screen)filter='all';
 for(const id of ['start','returns','details','review','board','gps'])$('#'+id).hidden=id!==(isBoard()?'board':screen);
 all('nav a').forEach(a=>a.dataset.tab===(isBoard()||screen==='gps'?screen:'new')?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
 if(screen==='details')updateDetails();
 if(screen==='returns'){setMode('returns');$('#returns h1').focus({preventScroll:true})}
 if(screen==='gps')gpsOpen(runs.find(r=>'#gps-'+r.id===location.hash));
 if(screen==='review')review();
 if(isBoard()){showBoard();syncDrivers()}
 updateCount();window.scrollTo(0,0);
 if(last)$('#'+(isBoard()?'board':screen)+' h1').focus({preventScroll:true})
}
window.addEventListener('hashchange',render);
const photoInput=$('#returnPhoto');photoInput.onchange=()=>{const f=photoInput.files[0],box=$('#returnPhotoPreview');box.replaceChildren();box.hidden=!f;if(f&&f.size<=5*1024*1024&&['image/jpeg','image/png','image/webp'].includes(f.type)){const img=document.createElement('img');img.alt='Preview of item photo';if(returnPhotoUrl)URL.revokeObjectURL(returnPhotoUrl);returnPhotoUrl=URL.createObjectURL(f);img.src=returnPhotoUrl;box.append(img)}else if(f){photoInput.value='';box.hidden=true;notify('Choose a JPG, PNG or WebP photo under 5 MB.')}};
// Accelerated local preview. Only newly requested or explicitly started demo runs use this clock.
const demoTimes=[0,12000,32000,60000];
function milestones(r){
 if(r.returnType)return ['Requested','Collected',r.returnType==='exchange'?'Bringing back':'At store',r.returnType==='exchange'?'Delivered':'Returned','Canceled'];
 return ['Requested',r.shop?'Shopping':'At store','On the way','Delivered','Canceled']
}
function demoActive(r){return !r.manual&&!r.gpsHold&&r.demoStart&&r.stage<3&&!pending(r)&&!issue(r)}
function remaining(r){return Math.max(0,Math.ceil((r.demoStart+demoTimes[3]-Date.now())/1000))+' sec'}
function updateDemo(){
 if(modal.open)return;
 const now=Date.now();
 let changed=false;
 for(const r of runs){
  if(r.gpsHold&&!gpsLink(r.id)){resumeRun(r);changed=true}
  if(!demoActive(r))continue;
  if(isBoard())paintTracking(r,$('#run'+r.id));
  while(r.stage<3 && now-r.demoStart>=demoTimes[r.stage+1]){r.stage++;changed=true}
  const time=$('[data-clock="'+r.id+'"]');
  if(time)time.textContent=remaining(r)
 }
 if(!changed)return;
 try{if(runOwner)localStorage.setItem(storage,JSON.stringify(runs))}catch{}
 updateCount();
 if(!isBoard())return;
 const open=all('.run details').map(el=>[el.closest('article').id,el.classList.contains('shopProgress')?'details.shopProgress':'details:not(.shopProgress)',el.open]);
 const focused=document.activeElement,card=focused.closest('article')?.id,act=focused.dataset.act;
 showBoard();
 for(const [id,selector,expanded] of open){const d=$('#'+id+' '+selector);if(d)d.open=expanded}
 if(card&&act)$('#'+card+' [data-act="'+act+'"]')?.focus({preventScroll:true})
}
function showBoard(){
 if(!runOwner)return;
 const dispatch=screen==='dispatch';
 const filtered=runs.filter(r=>filter==='all'||(filter==='open'?r.stage<3:r.stage>=3));
 const tabs=[['all','All'],['open','Active'],['past','Past']];
 $('#board').innerHTML=`<div class="heading"><div><div class="step">Denver · Demo</div><h1 tabindex="-1">${dispatch?'Dispatch':'My runs'}</h1></div><a class="primary" href="#start">${icon('plus',19)}New delivery</a></div>
 ${runs.length?'<div class="filters">'+tabs.map(([id,t])=>`<button data-act="filter" data-filter="${id}" aria-pressed="${filter===id}">${t}</button>`).join('')+'</div>':''}
 ${filtered.length?filtered.map(r=>runCard(r,dispatch)).join(''):`<div class="panel empty">${icon(dispatch?'route':'package',44)}<h2>${runs.length?'No '+(filter==='open'?'active':'past')+' runs':'No runs yet'}</h2><p class="muted">${runs.length?'Change the filter to see your other runs.':'Your deliveries will appear here after you place an order.'}</p>${runs.length?'<button class="primary" data-act="filter" data-filter="all">Show all runs</button>':''}</div>`}
 <p class="pending" id="syncNote" role="status" hidden>Driver updates disconnected. Retrying…</p><div class="quiet">Demo only. No real deliveries are booked.</div>`;
 filtered.forEach(r=>paintTracking(r,$('#run'+r.id)))
}
function runCard(r,dispatch){
 const done=r.stage>2,hold=pending(r);
 const progress=milestones(r);
 const status=hold?'Needs PM approval':issue(r)?'Item unavailable':r.driverExpired?'Assignment expired':r.assigned&&r.stage===0?'Driver accepted':r.pm==='declined'?'Declined':progress[r.stage];
 let action;
 if(done)action='<button class="secondary" data-act="repeat">Repeat delivery</button>';
 else if(hold)action=dispatch?'':'<button class="primary" data-act="manager">Review as PM (demo)</button>';
 else if(r.driverKey)action='';
 else if(r.manual)action='<button class="primary" data-act="assignDriver">Get driver code</button>';
 else if(issue(r))action='';
 else if(r.gpsHold)action='<a class="primary" href="#gps-'+r.id+'">View GPS map</a>';
 else if(dispatch)action=`<button class="primary" data-act="next">${(r.returnType?['Collect return',r.returnType==='exchange'?'Collect replacement':'At store',r.returnType==='exchange'?'Deliver replacement':'Confirm return']:[r.shop?'Start shopping':'At store',r.shop?'Mark purchased':'Mark picked up','Mark delivered'])[r.stage]}</button>`;
 else action=r.demoStart?'':'<button class="primary" data-act="play">Play tracking demo</button>';
 return `<article id="run${r.id}" class="run panel"><div class="between"><h3>Run #${r.id} · ${r.returnType==='exchange'?'Return & exchange':r.returnType?'Return only':r.shop?'Shop for me':'Pickup'}</h3><span class="status s${r.stage} ${hold?'waiting':''}">${status}</span></div>
 <h2>${esc(r.site)}</h2><p class="muted">${esc(r.actualStore||r.pickup)}</p>
 ${hold?'<div class="pending">Waiting for project manager approval.</div>':r.stage!==4?'<div class="track">'+progress.slice(0,4).map((s,i)=>`<div class="${r.stage>=i?'done':''}">${s}</div>`).join('')+'</div>':''}
 ${driverInfo(r)}${done?'':livePanel(r,dispatch&&!r.manual)}
 <div class="grip">${icon(r.shop?'cart':'route')} ${loads[r.type].name} · ${esc(r.when)}${!r.shop?' · $'+r.fee+' delivery':''}</div>
 ${paymentNote(r)}${r.shop?shopStatus(r):''}
 ${!r.shop||dispatch?`<details ${dispatch&&!done&&!r.shop?'open':''}><summary>Order details</summary>${route(r)}</details>`:''}
 ${r.returnPhoto?.data?'<div class="return-run-photo"><img src="'+esc(r.returnPhoto.data)+'" alt="Customer photo of return item"></div>':''}<div class="chips">${action}
 ${r.shop?'<button class="secondary" data-act="purchase">Order summary</button>':''}
 ${!r.manual&&dispatch&&r.shop&&[2,3].includes(r.stage)?'<button class="text" data-act="receipt">'+(r.spent?'Edit':'Add')+' receipt total</button>':''}
 ${r.stage<2?'<button class="text" data-act="cancel">Cancel run</button>':''}
 ${!r.returnType&&!staticPilot&&!dispatch&&!r.manual&&!hold&&r.stage<2?'<button class="secondary" data-act="offerDriver">Use driver app</button>':''}
 ${!r.manual&&!dispatch&&r.shop&&!done&&!hold?'<button class="text" data-act="simulate">Demo dispatch</button>':''}
 ${dispatch?'<button class="text" data-act="view">View in My runs</button>':''}</div></article>`
}
function focusRun(id){
 let card=$('#run'+id);
 if(card){card.scrollIntoView({block:'nearest'});card.querySelector('.chips button')?.focus({preventScroll:true})}
}
function advance(r,stage){
 if((pending(r)||issue(r))&&stage>0&&stage<4)return;
 if(stage>=3)endForRun(r.id);
 modal.close();r.stage=stage;
 if(stage<3&&!r.manual)r.demoStart=Date.now()-demoTimes[stage];
 save('Run #'+r.id+' · '+milestones(r)[stage]);showBoard();focusRun(r.id)
}
function cancel(r){
 popup('Cancel run #'+r.id+'?',`<p>${esc(r.site)}</p><p class="muted">You’ll still see this run under Past.</p><button class="primary dark wide" id="cancel">Yes, cancel run</button><button class="text wide" data-act="close">Keep run</button>`);
 $('#cancel').onclick=()=>{if(r.driverKey){modal.close();driverControl(r,'cancel')}else advance(r,4)}
}
function sample(fromStart){
 const replace=()=>{modal.close();if(fromStart)type=chosenType=0;fill();go('details')};
 if(['items','ticket','site','notes','other','supplier','branch'].some(id=>get(id))||partsData().some(p=>p.name)){
 popup('Use sample details?', '<p>This replaces your current delivery form. Your saved runs stay the same.</p><button class="primary wide" id="replace">Use example</button><button class="text wide" data-act="close">Keep my details</button>');
 $('#replace').onclick=replace
 }else replace()
}
document.addEventListener('click',ev=>{
 const b=ev.target.closest('[data-act]');if(!b)return;
 const r=runs.find(v=>'run'+v.id===b.closest('article')?.id);
 switch(b.dataset.act){
 case 'assignDriver':assignDriver(r);break;
 case 'renewDriver':driverControl(r,'renew');break;
 case 'offerDriver':
  popup('Use the driver app?', '<p class="muted">This stops the automatic demo and starts a new driver checklist for this order. A driver with site access and your one-time code will see the order, store, job site and notes.</p><button id="makeCode" class="primary wide">Get driver code</button><button class="text wide" data-act="close">Keep demo</button>');
  $('#makeCode').onclick=()=>{modal.close();assignDriver(r)};break;
 case 'hours':
  popup('24/7 emergency requests',`<p>Need parts to finish a job? Request a run any time, including nights and weekends.</p><p>Choose <b>Time</b> to request a delivery deadline in Denver time or <b>ASAP</b> for the earliest available delivery. The store must be open for pickup and a courier must be available.</p><p class="muted">Denver demo only. No real deliveries are booked.</p><button class="primary wide" data-act="close">Got it</button>`);break;
 case 'help':help();break;
 case 'mode':setMode(b.dataset.mode);break;
 case 'startReturn':{const required=[$('#returnQuickSite'),$('#returnItems'),...($('#returnType').value==='exchange'?[$('#correctItem')]:[])];const missing=required.find(el=>!el.checkValidity());if(missing){missing.reportValidity();break}setMode('returns');$('#site').value=get('returnQuickSite');setTiming($('#returnQuickWhen').value==='ASAP'?'ASAP':undefined);go('details');break}
 case 'purchase':purchaseSummary(r);break;
 case 'receipt':addReceipt(r);break;
 case 'manager':managerReview(r);break;
 case 'addPart':clearErrors();if(promptMissing())break;$('#parts').dataset.sample='';addPart().querySelector('.partName').focus();break;
 case 'removePart':clearErrors();$('#parts').dataset.sample='';b.closest('.part').remove();numberParts();relist();break;
 case 'sample':sample(true);break;
 case 'fill':sample(false);break;
 case 'choose':chosenType=Number(b.dataset.type);type=chosenType;go('details');break;
 case 'ticket':popup('Find your order number','<p>Look for the order number on your store receipt or confirmation email. The driver uses it at the pickup counter.</p><p>For this demo, try <b>WC-1048</b>.</p><button class="primary wide" data-act="close">Got it</button>');break;
 case 'recent':$('#site').value=runs[0].site;$('#notes').value=runs[0].notes||'';clearErrors();$('#site').focus();break;
 case 'sizes':sizes();break;
 case 'close':modal.close();break;
 case 'repeat':repeat(r);break;
 case 'filter':filter=b.dataset.filter;showBoard();$('#board [aria-pressed=true]')?.focus({preventScroll:true});break;
 case 'simulate':go('dispatch');focusRun(r.id);break;
 case 'view':go('runs');focusRun(r.id);break;
 case 'cancel':cancel(r);break;
 case 'play':if(!pending(r)&&!r.demoStart&&r.stage<3)advance(r,r.stage);break;
 case 'found':case 'missing':changeItem(r,Number(b.dataset.index),b.dataset.act==='missing');break;
 case 'next':if(screen==='dispatch'&&r.stage<3)advance(r,r.stage+1);break
 }
});
setParts();setMode(mode);checkRunOwner();updateDemo();setInterval(updateDemo,1000);

$('#stripeTests').onclick=e=>{e.preventDefault();showStripeTests()};
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
window.addEventListener('pagehide',lockRuns);
window.addEventListener('storage',e=>{if(e.key==='dartrun-auth-change')checkRunOwner()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkRunOwner()});
setInterval(()=>{if(!document.hidden&&isBoard())checkRunOwner()},60000);


const footInfo={
 about:'DartRun helps contractors across trades arrange store pickups, shopping and returns without leaving the job site.',
 area:'Store search covers the Denver metro area. Enter your job site ZIP or use your location to find nearby suppliers. Confirm stock and hours with the store.',
 payment:'Checkout shows your delivery fee and the maximum card hold. For unlisted items, enter an estimated price per unit. The material allowance includes 15% for taxes and price changes. Stripe is currently in test mode. No real payment or delivery is booked.',
 access:'Open <a href="/account.html">My account</a> to sign in or create an account. Choose Forgot password? to request a reset link. For a new account, check your inbox and spam folder for the verification email.',
 returns:'Confirm that the original store accepts third-party returns and have your receipt ready. The store determines eligibility and issues any refund. One delivery fee covers a same-store return and replacement. Arrange any price difference with the store.',
 privacy:'DartRun uses your email and account details for sign-in and saved addresses. Order information is shared with dispatch for fulfillment. Supabase handles accounts and Stripe handles card details. This browser stores session cookies, run information and checkout references. Sign out on shared devices. Clearing site data removes local references but does not delete your account.',
 loads:'Check with DartRun before ordering loads over 100 lb, a single package over 50 lb, items longer than 6 feet or anything requiring two people. Mark bulky items under Size &amp; handling.'
};
document.querySelector('.drFooter')?.addEventListener('click',event=>{
 const button=event.target.closest('button');if(!button)return;
 const {service,info}=button.dataset;
 if(service){go('start');setMode(service);const option=document.querySelector('[data-mode="'+service+'"]');option.focus();option.scrollIntoView({block:'center'});}
 if(info==='guarantee')popup('The DartRun Guarantee',document.querySelector('.promiseList').innerHTML);
 else if(info&&Object.hasOwn(footInfo,info))popup(button.textContent,'<p>'+footInfo[info]+'</p>');
});
