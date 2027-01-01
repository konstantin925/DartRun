'use strict';
const returning=()=>mode==='returns';
function syncReturns(){
 const active=returning(),exchange=active&&get('returnType')==='exchange';
 $('#returnFields').hidden=!active;
 $('#prepaidFields').hidden=active;
 $('#exchangeFields').hidden=$('#bothWays').hidden=!exchange;
 $('#siteTitle').textContent=active?(exchange?'Pickup & replacement delivery':'Pickup at your job site'):'Drop-off';
 $('label[for="supplier"]').textContent=active?(exchange?'Store for return and replacement pickup':'Original store for return'):'Pickup store';
 $('#returnSummary').innerHTML=(exchange?'Exchange item: <b>'+esc(get('correctItem')||'exact item listed above')+'</b> will be collected from the same store and brought to this job site. ':'Return item will be delivered to the store you select. ')+'<a href="#returns">Edit return details</a>.';
 $('#ticket').required=$('#items').required=!active;
 $('#returnRef').required=false;$('#returnItems').required=active;
 $('#correctItem').required=exchange;
}
const services={returns:'Returns & Exchanges',pickup:'Pick up my order',shop:'Shop for me'};
let mode='pickup',partNumber=0;
const shopping=()=>mode==='shop';
const shopExamples=[
 [["100573633",3],["100152392",1]].map(([sku,qty])=>({name:bySku.get(sku).name,product:bySku.get(sku),qty})),
 [['196197',3],['492801',2],['303357779',1]].map(([sku,qty])=>({name:bySku.get(sku).name,product:bySku.get(sku),qty})),
 [['505709',10]].map(([sku,qty])=>({name:bySku.get(sku).name,product:bySku.get(sku),qty}))
];
const anyStore='Any hardware store nearby';
function setMode(m){
 mode=m;
 all('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===mode));
 $('#pickupFields').hidden=shopping();
 $('#shopFields').hidden=!shopping();
 $('#modeTitle').textContent=services[mode];
 $('#modeIcon').innerHTML=icon(returning()?'returns':shopping()?'cart':'store');syncReturns();
 $('#shopBranch').hidden=get('shopStore')!=='specific';
 $('#pmNote').hidden=!$('#pm').checked;
 clearErrors();refreshQuote();
}
function addPart(part={name:'',qty:1}){
 const row=document.createElement('div');const id=++partNumber;
 row.className='part';
 row.innerHTML=`<div><label for="item${id}">Item</label><textarea rows="1" maxlength="145" id="item${id}" class="partName" placeholder="What do you need?" required></textarea></div><div><label for="qty${id}">Qty</label><input id="qty${id}" class="qty" inputmode="numeric" maxlength="6" required></div>`;
 row.querySelector('.partName').value=part.name;
 row.querySelector('.qty').value=part.qty;
 wirePart(row,part);wirePrices(row,part);$('#parts').append(row);numberParts();return row
}
function numberParts(){
 const rows=all('.part');
 rows.forEach((row,i)=>{
  row.querySelector('label').textContent='Item '+(i+1);
  row.querySelector('.qty').setAttribute('aria-label',quantityName(row.product||row.estimate)+' for item '+(i+1));
  row.querySelector('.remove')?.remove();
  if(rows.length>1)row.querySelector('.partHelp').insertAdjacentHTML('beforebegin',`<button type="button" class="remove" aria-label="Remove item ${i+1}" data-act="removePart">${icon('x')}</button>`)
 })
}
function setParts(list=[{name:'',qty:1}]){
 $('#quote').after($('#problem'));$('#parts').replaceChildren();list.forEach(p=>addPart(p))
}
function partsData(){
 return all('.part').map(readPart)
}
function cents(s){
 const val=s.trim().replace(/^\$/,'');
 return /^(?:\d{1,8}(?:\.\d{0,2})?|\.\d{1,2})$/.test(val)?Math.round(Number(val)*100):0
}
const amount=n=>'$'+(n/100).toLocaleString('en-US',{minimumFractionDigits:n%100===0?0:2,maximumFractionDigits:2});
function invalid(el,msg){
 el.setAttribute('aria-invalid','true');
 const anchor=el.closest('.part,.timing')||el;
 const box=$('#problem');anchor.after(box);box.textContent=msg;box.hidden=false;
 el.focus();el.scrollIntoView({block:'center'});return false
}
function checkShop(){
 if(get('shopStore')==='specific'&&!get('branch'))return invalid($('#branch'),'Enter the hardware store name and location.');
 for(const row of all('.part')){
  const name=row.querySelector('.partName'),q=row.querySelector('.qty');
  if(!name.value.trim())return invalid(name,'Type the item name and size.');
  if(!/^\d+$/.test(q.value.trim())||Number(q.value)<1||Number(q.value)>999)return invalid(q,'Enter a whole number from 1 to 999.');
 }
 if(promptMissing())return false;
 return true
}
function shoppingData(){
 const parts=partsData();
 return {parts,shop:true,pm:$('#pm').checked?'pending':'authorized',storeChoice:get('shopStore'),pickup:get('shopStore')==='specific'?get('branch'):anyStore}
}
function partList(r){
 return '<ul class="partLines">'+r.parts.map(p=>`<li><b>${esc(p.qty)} ×</b><span>${esc(partDescription(p))}${pricedLine(p)}</span></li>`).join('')+'</ul>'
}
function shopSummary(r){
 return stop('cart','Shop for me',r.actualStore||r.pickup,r.actualStore?'Requested: '+r.pickup:'')+
 `<div class="line"><i class="bubble">${icon('package')}</i><div><small>${loads[r.type].name} · Exact quantities only</small>${partList(r)}<small>No substitutions or extra packs.</small></div></div>`
}
function pending(r){return r.stage===0&&r.shop&&r.pm==='pending'}
function shopStatus(r){
 const est=estimateData(r);
 const result=r.spent?'<b>Store receipt</b> '+dollars(r.spent)+' · <b>Total</b> '+dollars(r.spent+est.delivery):
  est.unknown?'Materials pending · Delivery '+dollars(est.delivery):'<b>Estimated total</b> '+dollars(est.total)+' before tax, including delivery';
 return '<div class="receipt"><p>'+result+'</p>'+(r.pm==='approved'?'<small>Project manager approved · Demo</small>':r.pm==='declined'?'<small>Project manager declined · Demo</small>':'')+'</div>'
}
function managerReview(r,deadline=r.deliverBy){
 if(!pending(r))return;
 const expired=deadline&&deadline<=Date.now();
 const when=deadline?deadlineText(deadline):r.when;
 popup('Project manager review',`<p class="muted">Simulation only. No one will be contacted.</p><p><b>${esc(r.site)}</b></p><p>${esc(r.pickup)}</p>
 <p>${esc(when)}</p>${expired?'<p class="pending" role="alert">That delivery time has passed. Choose a new time before approving.</p>':''}
 <div class="receipt">${partList(r)}</div>
 <small>Only these quantities. No substitutions or extra packs.</small>${price(r)}
 <button class="primary wide" id="approve">${expired?'Choose a new time':'Approve &amp; '+paymentInfo(r).label}</button>
 <button class="text wide" id="decline">Decline request</button>`);
 $('#approve').onclick=()=>{
  if(!runs.includes(r)||!pending(r)){modal.close();notify('This request has changed. Check My runs.');return}
  if(deadline&&deadline<=Date.now()){timeDialog(deadline,ms=>managerReview(r,ms));return}
  if(deadline){r.deliverBy=deadline;r.when=when}
  r.pm='approved';r.payment=paymentRecord(r);advance(r,0);if(r.manual)assignDriver(r)
 };
 $('#decline').onclick=()=>{r.pm='declined';advance(r,4)}
}
function purchaseSummary(r){
 const fee=r.fee*100;
 const total=(r.spent||0)+fee;
 const status=pending(r)?'Needs PM approval':r.pm==='declined'?'Declined':milestones(r)[r.stage];
 popup('Purchase summary',`
 <div class="purchase">
  <div class="between"><small>Run #${esc(r.id)}</small><span class="status s${r.stage}">${status}</span></div>
  <div class="purchaseStore">${icon('store',20)}<b>${esc(r.actualStore||r.pickup)}</b></div>
  ${partList(r)}
  <div class="purchaseCost">
   ${r.spent?'<div class="row"><span>Materials with tax</span><strong>'+dollars(r.spent)+'</strong></div><div class="row"><span>Delivery fee</span><strong>'+dollars(fee)+'</strong></div><div class="row total"><span>Total</span><strong>'+dollars(total)+'</strong></div>':price(r)}
   ${paymentNote(r)}
  </div>
  <div class="destination">${icon('pin',20)}<div><small>Job site · ${esc(r.when)}</small><strong>${esc(r.site)}</strong>${r.notes?'<small>'+esc(r.notes)+'</small>':''}</div></div>
 </div>
 <button type="button" class="primary wide" data-act="close">Done</button>`);
}
function addReceipt(r){
 if(!r.shop||![2,3].includes(r.stage))return;
 popup('Receipt total',`<form id="receiptForm">
 <label for="spent">Materials with tax</label>
 <div class="moneyBox"><span>$</span><input id="spent" required inputmode="decimal" maxlength="12" placeholder="0.00"></div>
 <p class="error" id="receiptError" role="alert" hidden></p>
 <button class="primary wide">Save total</button></form>`);
 if(r.spent)$('#spent').value=(r.spent/100).toFixed(2);
 $('#spent').oninput=()=>{$('#receiptError').hidden=true};
 $('#receiptForm').onsubmit=ev=>{
  ev.preventDefault();
  const spent=cents(get('spent')),error=$('#receiptError');
  if(!spent||(r.limit&&spent>r.limit)){
   error.hidden=false;
   error.textContent=!spent?'Enter a receipt total above $0.':'That’s '+amount(spent-r.limit)+' over the materials limit.';
   $('#spent').focus();return
  }
  r.spent=spent;modal.close();save('Receipt saved');showBoard();focusRun(r.id)
 }
}
