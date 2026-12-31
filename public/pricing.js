'use strict';
const bySku=new Map(products.map(p=>[p.sku,p]));
const dollars=n=>(n/100).toLocaleString('en-US',{style:'currency',currency:'USD'});
function quantityName(p){
 const u=p?.unit||'';
 return /box|pieces/.test(u)?'Boxes':/pack|count/.test(u)?'Packs':/pair/.test(u)?'Pairs':/bag/.test(u)?'Bags':/roll/.test(u)?'Rolls':/sheet/.test(u)?'Sheets':/bundle/.test(u)?'Bundles':'Qty'
}
function words(raw){
 return raw.toLowerCase().replace(/(\d)([½¼¾⅛⅜⅝⅞])/g,'$1 $2').normalize('NFKC')
  .replace(/⁄/g,'/').replace(/(\d)[- ]+(\d\/\d)/g,'$1_$2')
  .replace(/(\d)\s*(?:["”′″]|inches?\b|inch\b|in\b)/g,'$1 ')
  .replace(/(\d)\s*['’]/g,'$1 ft').replace(/(\d)\s*[x×]\s*(?=\d)/g,'$1 ')
  .replace(/(\d)\s*\/\s*(\d)/g,'$1/$2')
  .replace(/\bboxes\b/g,'box').replace(/(\d)\s*(?:pounds?|lbs?)\b/g,'$1 lb')
  .replace(/\bno\.?\s*(?=\d)/g,'').replace(/\b1\.25\b/g,'1_1/4').replace(/\b1\.625\b/g,'1_5/8')
  .replace(/rain[\s-]*tight/g,'raintight').replace(/set[\s-]*screw/g,'setscrew')
  .replace(/couplers?|cplgs?/g,'coupling').replace(/torx/g,'star').replace(/philips/g,'phillips')
  .replace(/['’]/g,'').replace(/[^a-z0-9_/\.]+/g,' ').replace(/\.(?!\d)/g,' ')
  .split(/\s+/).filter(w=>w&&!['the','a','x','inch','in','inches','of','thread','head','standard','and'].includes(w))
  .map(w=>w.length>3?w.replace(/s$/,''):w)
}
const indexed=products.map(item=>({item,tokens:words([item.name,item.searchName,item.unit,item.sku,item.group,item.sku==='100573633'?'compression':'',quantityName(item)==='Boxes'?'box':''].join(' '))}));
function findProducts(raw,answers={},group=''){
 const {pack,style,...attrs}=answers;
 const description=[raw,style,...Object.values(attrs)].filter(Boolean).join(' ');
 const keys=words(description);
 // Package weight and screw length are separate. A 1 lb box does not match a 1 inch screw.
 const screwDimensions=keys.includes('screw')?words(description.replace(/\b\d+\s*(?:lbs?|pounds?|pack|count|pieces?)\b/gi,'')).filter(t=>/^\d/.test(t)):[];

 return indexed.filter(({item,tokens})=>{
  if(group&&item.group!==group)return false;
  if(screwDimensions.length&&screwDimensions.some(d=>!words(item.name).includes(d)&&d!==item.sku))return false;
  if(pack&&['Boxes','Packs','Bags','Rolls','Pairs'].includes(pack)&&quantityName(item)!==pack)return false;
  if(pack==='Individual pieces'&&quantityName(item)!=='Qty')return false;
  if((style==='Standard'||style==='Standard compression'||/\bstandard\b/i.test(raw))&&tokens.includes('raintight'))return false;
  return keys.every(w=>tokens.some(t=>t===w||(w!=='screw'&&/^[a-z]{3,}$/.test(w)&&t.startsWith(w))))
 }).map(r=>r.item).sort((a,b)=>b.sources.length-a.sources.length||Number(b.name.includes('drywall screws'))-Number(a.name.includes('drywall screws')))
}
// A typed request stays editable. Never turn a count of loose pieces into boxes.
function autoReference(name,spec,items){
 if(!name||spec?.note||!items.length)return;
 const a=spec?.answers||{};
 const raw=[name,...Object.values(a)].join(' ');
 const tokens=words(raw.replace(/\b\d+\s*(?:lb|pound)s?\b/gi,'')),item=items[0];
 if(!tokens.includes('screw'))return;
 if(!tokens.includes('box')||quantityName(item)!=='Boxes')return;
 const size=item.name.match(/#(\d+) × ([\d¼½¾⅝]+) in/);
 if(!size||!tokens.includes(size[1])||!tokens.includes(words(size[2])[0]))return;
 if(!['drywall','deck','roofing','wood'].some(t=>tokens.includes(t)))return;
 if(tokens.includes('drywall')&&!tokens.some(t=>['coarse','fine'].includes(t)))return;
 if(items.length!==1)return;
 return item
}
function basis(item){
 const n=item.sources?.length||1;
 return n>1?'Average of '+n+' stores':'1 reference price'
}
function sources(item){
 const rows=item.sources.map(s=>`<div><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.store)} ↗</a><b>${dollars(s.cost)}</b></div>`).join('');
 return `<details class="sourceList"><summary>${basis(item)} · See prices</summary>${rows}<small>Reference prices before tax · ${priceDate}. Your store choice stays the same.</small></details>`
}
function lineTotal(p){return p.product.cost*p.qty}
function pricedLine(p){
 if(!p.product)return '<small>Price needed from store</small>';
 const item=p.product;
 return '<small class="priceTrace">'+esc(item.unit)+' · '+basis(item)+'</small><strong class="priceMath">Est. '+dollars(item.cost)+' × '+p.qty+' = '+dollars(lineTotal(p))+'</strong>'
}

function listTotals(parts){
 const active=parts.filter(p=>p.name);
 const priced=active.filter(p=>p.product&&Number.isInteger(p.qty)&&p.qty>0);
 return {sum:priced.reduce((s,p)=>s+lineTotal(p),0),count:priced.length,unknown:active.length-priced.length}
}
function subtotal(parts){
 const {sum,count,unknown}=listTotals(parts||[]);
 if(!count&&!unknown)return '';
 return '<div class="listSubtotal">'+(count?'<div class="row"><span>'+(unknown?'Partial estimate':'Estimated materials')+'</span><strong>'+dollars(sum)+'</strong></div>':'')+
 (unknown?'<small class="unpriced">'+unknown+(unknown===1?' item needs':' items need')+' a store price.</small>':'')+
 (count?'<small>Before tax · '+priceDate+'<br>Confirm price and stock at the store.</small>':'')+'</div>'
}
function matchPrompt(items){
 if(items.length>1&&items.every(p=>p.unit.includes('1 lb')&&p.name.includes('screws'))){
  const prices=items.map(p=>p.cost);
  return 'Est. '+dollars(Math.min(...prices))+'–'+dollars(Math.max(...prices))+' per 1 lb box. Choose the type and size.'
 }
 return 'Choose a match to estimate your total'
}
function offers(items,limit=3){
 if(limit===3&&items.length>3&&items.every(p=>p.name.includes('screws'))){
  const seen=new Set(),first=[],rest=[];
  for(const p of items){
   const kind=p.name.match(/coarse|fine|deck|roofing|machine|sheet metal|wood/i)?.[0].toLowerCase();
   (seen.has(kind)?rest:first).push(p);seen.add(kind)
  }
  items=first.concat(rest)
 }
 return items.slice(0,limit).map(p=>`<button class="offer" type="button" data-sku="${p.sku}"><span>${esc(p.name)}<small>${esc(p.unit)} · ${basis(p)}</small></span><strong>Est. ${dollars(p.cost)}</strong></button>`).join('')
}
function searchFor(row,spec){return findProducts(readPart(row).name,spec?.answers)}
function drawRow(row){
 const panel=row.querySelector('.pricePick'), p=readPart(row);
 const items=!row.product&&p.name?searchFor(row,p.spec):[];
 row.estimate=row.product?null:autoReference(p.name,p.spec,items);
 const item=row.product||row.estimate;
 const input=row.querySelector('.partName');
 const label=row.querySelector('.qty').previousElementSibling;
 label.textContent=quantityName(item);
 row.querySelector('.qty').setAttribute('aria-label',label.textContent+' for '+row.querySelector('label').textContent.toLowerCase());
 input.readOnly=!!row.product;
 if(item){
  row.querySelector('.partHelp').hidden=!!row.product;
  panel.innerHTML=`<div class="picked"><div class="between"><strong>Est. ${dollars(item.cost)} · ${esc(item.unit)}</strong>${row.product?'<button type="button" class="text" data-edit>Change</button>':''}</div>${row.estimate?'<small>Based on '+esc(item.name)+'</small>':''}<div class="extPrice"></div>${sources(item)}</div>`;
  drawExtension(row);return
 }
 panel.innerHTML=(p.name?(items.length?'<small>'+matchPrompt(items)+'</small><div class="offerList">'+offers(items)+'</div>':'<small>No matching estimate yet. You can still request this item.</small>'):'')+
 '<button type="button" class="text browse">'+icon('store',17)+(p.name&&items.length>3?'See all '+items.length+' results':'Browse price estimates')+'</button>'
}

function drawExtension(row){
 const p=readPart(row);if(!p.product)return;
 row.querySelector('.extPrice').textContent=Number.isInteger(p.qty)&&p.qty>0?p.qty+' × '+dollars(p.product.cost)+' = '+dollars(lineTotal(p))+' before tax':'Enter a whole quantity'
}
function wirePrices(row,part){
 const panel=document.createElement('div');panel.className='pricePick';row.append(panel);
 if(!part.estimateOnly&&part.product&&bySku.has(part.product.sku)){
  row.product=bySku.get(part.product.sku);row.querySelector('.partName').value=row.product.name
 }
 panel.onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.sku)return confirmItem(row,bySku.get(b.dataset.sku));
  if(b.hasAttribute('data-edit')){
   const field=row.querySelector('.partName');
   row.product=null;field.value='';row.spec=null;row.querySelector('.qty').value=1;
   field.dispatchEvent(new Event('input',{bubbles:true}));field.focus();relist();return
  }
  browsePrices(row)
 };
 row.querySelector('.qty').addEventListener('input',()=>drawExtension(row));drawRow(row)
}
function relist(){
 all('.part').forEach(row=>{if(!row.product)drawRow(row)});
 clearErrors();refreshQuote()
}
function browsePrices(row){
 const current=readPart(row);
 const options=key=>[...new Set(products.map(p=>p[key]))].sort().map(s=>'<option>'+esc(s)+'</option>').join('');
 popup('Price estimates','<div class="catalog"><small>Before tax · '+priceDate+'. Choose an item without changing your store.</small>'+
 '<label for="findItem">Find a product</label><input type="search" id="findItem" placeholder="Name, size or product number" autocomplete="off">'+
 '<div class="storeFilters"><select aria-label="Filter by category" id="filterTrade"><option value="">All trades</option>'+options('group')+'</select></div>'+
 '<div class="between"><small id="resultCount" role="status"></small><button type="button" class="text" id="resetSearch">Clear filters</button></div><div id="matches" class="offerList"></div></div>');
 const q=$('#findItem'),trade=$('#filterTrade');
 q.value=current.name;
 const filter=()=>{
  const found=findProducts(q.value,{},trade.value);
  $('#resultCount').textContent=found.length+' product'+(found.length===1?'':'s');
  $('#matches').innerHTML=offers(found,found.length)||'<p class="rule">No listing found. Clear filters or close this window to enter a custom item.</p>'
 };
 $('#resetSearch').onclick=()=>{q.value='';trade.value='';filter();q.focus()};
 q.oninput=trade.onchange=filter;
 $('#matches').onclick=e=>{const sku=e.target.closest('button')?.dataset.sku;if(sku)confirmItem(row,bySku.get(sku))};
 filter();modal.scrollTop=0;q.focus({preventScroll:true});q.select()
}
function confirmItem(row,item){
 const p=readPart(row), unit=quantityName(item);
 const bundle=unit!=='Qty'&&unit!=='Pairs';
 const ask=bundle&&p.qty>1&&!(unit==='Boxes'&&(words(p.name).includes('box')||p.spec?.answers?.pack==='Boxes'));
 popup('Confirm item',`<form id="chooseProduct">
 <h3>${esc(item.name)}</h3>
 <div class="unitBanner"><strong>Est. ${dollars(item.cost)}</strong> · ${esc(item.unit)}</div>
 ${sources(item)}
 ${p.name?'<p class="wasItem">This product will replace your request<br><b>'+esc(p.qty||1)+' × '+esc(partDescription(p))+'</b></p>':''}
 ${bundle?'<p class="rule">Sold as a whole '+esc(item.unit)+'. Enter how many '+unit.toLowerCase()+' to buy.</p>':''}
 <label for="buyQty">${unit==='Qty'?'Quantity':unit}</label>
 <input id="buyQty" inputmode="numeric" required pattern="[0-9]+" maxlength="6" placeholder="Enter quantity" value="${ask?'':p.qty||1}">
 <div id="linePreview" class="row" aria-live="polite"></div>
 <button class="primary wide" type="submit">Use this item</button>
 <button class="text wide" type="button" data-act="close">Keep my request</button></form>`);
 const q=$('#buyQty');
 const preview=()=>{
  const valid=/^[0-9]{1,6}$/.test(q.value)&&+q.value>0;
  $('#linePreview').innerHTML=valid?'<span>Estimate before tax</span><strong>'+dollars(item.cost*Number(q.value))+'</strong>':'Enter a quantity of 1 or more.';
  $('#chooseProduct button[type=submit]').disabled=!valid
 };
 q.oninput=preview;preview();
 $('#chooseProduct').onsubmit=e=>{
  e.preventDefault();if(!+q.value||!q.validity.valid)return;
  row.product=item;row.spec=null;
  row.querySelector('.partName').value=item.name;
  row.querySelector('.qty').value=q.value;
  $('#parts').dataset.sample='';
  modal.close();drawRow(row);relist();row.querySelector('.qty').focus({preventScroll:true});row.scrollIntoView({block:'nearest'})
 };
 modal.scrollTop=0
}
function specPrices(row,spec){
 const out=$('#specPrices');
 if(!out)return;
 const results=searchFor(row,spec);
 out.innerHTML=results.length?'<small>'+matchPrompt(results)+'</small><div class="offerList">'+offers(results,results.length)+'</div>':'<small>Price needed from store. You can still save these details.</small>';
 out.onclick=e=>{
  const sku=e.target.closest('[data-sku]')?.dataset.sku;
  if(sku){row.spec=detailText(spec)?spec:null;showHint(row);drawRow(row);refreshQuote();confirmItem(row,bySku.get(sku))}
 }
}


// Material prices are per store selling unit. All estimates are before tax.
function estimateData(r){
 const t=listTotals(r.parts||[]);
 return {...t,delivery:r.fee*100,total:t.sum+r.fee*100}
}
