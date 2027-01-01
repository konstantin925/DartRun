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
// Supplier references for brand discovery only. No stock or price inference.
// https://www.homedepot.com/b/Tools-Power-Tools-Drills-Power-Drills/Drill-Driver/Cordless/Tool-Only/N-5yc1vZc7jjZ1z140i3Z1z1cs7oZ1z23lsz
// https://www.homedepot.com/b/Tools-Power-Tools-Drills/RIDGID-18V/Drill-Driver/Cordless/N-5yc1vZc27fZ1z140i3Z1z1cs7oZ1z236dm
// https://www.lowes.com/best-sellers/tools/power-tools/drills-drivers/drills/4294607722
// https://www.denverwinair.com/products-category.html
// https://www.abcsupply.com/location/denver-co-80207-1326/
// https://www.sherwin-williams.com/homeowners/paints-and-supplies/shop-brands/purdy
// https://www.generalair.com/welder-repair/
// https://www.flooranddecor.com/tile-mortars-and-thinsets-installation-materials
// https://www.siteone.com/en/irrigation-controllers/c/sh1414116
// https://www.homedepot.com/b/Building-Materials-Drywall/Premixed-Joint-Compound/Conventional-Weight/N-5yc1vZar3dZ1z10nvrZ1z1sfi8
// https://www.homedepot.com/b/Building-Materials-Concrete-Cement-Masonry/Quikrete/N-5yc1vZarlkZ2kj
// https://www.homedepot.com/p/345878029
// https://www.homedepot.com/b/Tools-Power-Tools-Nail-Guns-Framing-Nailers/Cordless/N-5yc1vZc2bfZ1z1spvr
// https://www.homedepot.com/b/Tools-Power-Tools-Saws-Circular-Saws/N-5yc1vZc2dc
// https://www.homedepot.com/b/Tools-Power-Tools-Drills-Impact-Drivers/N-5yc1vZc29x
const brandGroups={
 "drill": [
  "Milwaukee",
  "DEWALT",
  "Makita",
  "RYOBI",
  "RIDGID",
  "Bosch",
  "CRAFTSMAN",
  "Kobalt"
 ],
 "thermostat": [
  "Honeywell",
  "ecobee",
  "American Standard",
  "White Rodgers"
 ],
 "exhaust fan": [
  "Broan",
  "Penn",
  "ThermoTek"
 ],
 "booster fan": [
  "DiversiTech",
  "Suncourt"
 ],
 "duct fitting": [
  "Southwark"
 ],
 "flex duct": [
  "JPL"
 ],
 "air register": [
  "Hart & Cooley",
  "Metal-Fab"
 ],
 "water heater": [
  "A. O. Smith",
  "Rinnai"
 ],
 "duct tape": [
  "Polyken"
 ],
 "smoke detector": [
  "Kidde"
 ],
 "carbon monoxide detector": [
  "Kidde"
 ],
 "vacuum pump": [
  "JB Industries"
 ],
 "zone damper": [
  "Honeywell"
 ],
 "condenser pad": [
  "DiversiTech"
 ],
 "vent pipe": [
  "Metal-Fab"
 ],
 "coil cleaner": [
  "Nu-Calgon"
 ],
 "duct adhesive": [
  "Hardcast"
 ],
 "mini split": [
  "LG"
 ],
 "attic fan": [
  "QuietCool"
 ],
 "push fit fitting": [
  "SharkBite"
 ],
 "asphalt shingles": [
  "CertainTeed",
  "GAF",
  "Malarkey",
  "Owens Corning",
  "TAMKO"
 ],
 "roof tile": [
  "Boral",
  "Eagle",
  "Ludowici",
  "Bartile"
 ],
 "paint brush": [
  "Purdy"
 ],
 "paint roller": [
  "Purdy"
 ],
 "welder": [
  "Miller",
  "Lincoln Electric",
  "Hobart",
  "ESAB"
 ],
 "thinset": [
  "MAPEI",
  "Schluter"
 ],
 "epoxy grout": [
  "MAPEI"
 ],
 "mortar mixer": [
  "Rubi"
 ],
 "irrigation controller": [
  "Hunter",
  "Rain Bird",
  "Toro"
 ],
 "joint compound": [
  "USG Sheetrock",
  "ProForm"
 ],
 "concrete mix": [
  "Quikrete"
 ],
 "thhn wire": [
  "Cerrowire"
 ],
 "framing nailer": [
  "Milwaukee",
  "DEWALT",
  "Makita",
  "RYOBI"
 ],
 "circular saw": [
  "Milwaukee",
  "DEWALT",
  "Makita"
 ],
 "impact driver": [
  "Milwaukee",
  "DEWALT",
  "Makita",
  "RYOBI"
 ],
 "clamp meter": [
  "Klein Tools",
  "Fluke"
 ],
 "tubing cutter": [
  "RIDGID",
  "Milwaukee"
 ],
 "drill bit": [
  "Bosch",
  "DEWALT",
  "Milwaukee"
 ],
 "hammer drill": [
  "Milwaukee",
  "DEWALT",
  "Makita",
  "RYOBI",
  "RIDGID",
  "Bosch"
 ],
 "paint sprayer": [
  "Graco",
  "Wagner"
 ],
 "sprinkler head": [
  "Rain Bird",
  "Hunter"
 ],
 "string trimmer": [
  "RYOBI",
  "EGO",
  "DEWALT"
 ],
 "drywall screw gun": [
  "Makita",
  "DEWALT",
  "Milwaukee"
 ],
 "joist hanger": [
  "Simpson Strong-Tie"
 ],
 "garden hose": [
  "Flexzilla",
  "Gilmour"
 ],
 "safety glasses": [
  "3M",
  "Milwaukee"
 ],
 "pipe wrench": [
  "RIDGID",
  "Milwaukee"
 ],
 "multimeter": [
  "Klein Tools",
  "Fluke"
 ],
 "angle grinder": [
  "DEWALT",
  "Makita",
  "Milwaukee"
 ],
 "tape measure": [
  "Stanley",
  "Milwaukee",
  "DEWALT"
 ],
 "shingles": [
  "CertainTeed",
  "GAF",
  "Malarkey",
  "Owens Corning",
  "TAMKO"
 ],
 "grout": [
  "MAPEI",
  "Custom Building Products"
 ],
 "hammer": [
  "Estwing",
  "Stanley"
 ],
 "drywall screws": [
  "Grip-Rite",
  "Everbilt"
 ],
 "framing nails": [
  "Grip-Rite",
  "Paslode"
 ],
 "roofing nails": [
  "PRO-FIT",
  "Everbilt"
 ],
 "laser level": [
  "Bosch",
  "DEWALT",
  "Milwaukee"
 ]
};
function brandOptions(raw){
 const tokens=words(raw);
 if(tokens.includes('drill')&&tokens.some(t=>['screw','battery','adapter','charger','case','brush','attachment','chuck','press','hole','auger'].includes(t)))return [];
 const group=Object.keys(brandGroups).sort((a,b)=>b.length-a.length).find(k=>words(k).every(w=>tokens.includes(w)));
 if(!group)return [];
 const brands=brandGroups[group];
 if(brands.some(b=>words(b).every(w=>tokens.includes(w))))return [];
 return brands.filter(b=>raw.length+b.length+1<=145);
}
function brandPicker(name){
 const brands=brandOptions(name);
 if(!brands.length)return '';
 const chip=b=>'<button type="button" data-brand="'+esc(b)+'">'+esc(b)+'</button>';
 return '<div class="brandOptions" role="group" aria-label="Optional brands"><small>Brand preference <span>· optional</span></small>'+brands.slice(0,4).map(chip).join('')+(brands.length>4?'<button type="button" data-morebrands>More brands</button>':'')+'</div>';
}
const indexed=products.map(item=>({item,tokens:words([item.name,item.searchName,item.name==='2 × 4 wood stud'?'8 ft':'',item.searchName?.includes('ScotchBlue')?'blue':'',item.unit,item.sku,item.group,item.sku==='100573633'?'compression':'',quantityName(item)==='Boxes'?'box':''].join(' '))}));
function listingKey(value){
 return String(value||'').normalize('NFKC').toLowerCase().replace(/[\u200b-\u200d\ufeff\u00ad]/g,'').replace(/[‐‑‒–—−]/g,'-').replace(/^#+\s*/,'').replace(/\s+/g,' ').trim();
}
const exactListings=new Map();
for(const p of products){
 const keys=[p.sku,p.searchName];
 if(p.model)keys.push(p.model,'Milwaukee '+p.model,'Model # '+p.model,p.searchName.replace(/^Milwaukee /,''),p.name);
 for(const key of new Set(keys.filter(Boolean).map(listingKey))){
  exactListings.set(key,exactListings.has(key)?null:p);
 }
}
function findProducts(raw,answers={},group=''){
 const exact=exactListings.get(listingKey(raw));
 if(exact&&!Object.values(answers).some(Boolean)&&(!group||exact.group===group))return [exact];
 const {pack,style,...attrs}=answers;
 const description=[raw,style,...Object.values(attrs)].filter(Boolean).join(' ');
 const keys=words(description);
 // Package weight and screw length are separate. A 1 lb box does not match a 1 inch screw.
 const screwDimensions=keys.includes('screw')?words(description.replace(/\b\d+\s*(?:lbs?|pounds?|pack|count|pieces?)\b/gi,'')).filter(t=>/^\d/.test(t)):[];

 return indexed.filter(({item,tokens})=>{
  if(item.model&&keys.length===1&&keys[0]==='drill')return false;
  if(keys.includes('drill')&&!keys.includes('star')&&/^star drill/i.test(item.name))return false;
  if(keys.includes('drill')&&!keys.includes('screw')&&tokens.includes('screw'))return false;
  if(keys.includes('roller')&&!keys.includes('cover')&&tokens.includes('cover'))return false;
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
 if(items.length===1&&!Object.values(a).some(Boolean)&&exactListings.get(listingKey(name))===items[0])return items[0];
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
 return `<details class="sourceList"><summary>${basis(item)} · See prices</summary>${rows}<small>Reference prices before tax · ${item.priceDate||priceDate}. Your store choice stays the same.</small></details>`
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
 return items.slice(0,limit).map(p=>`<button class="offer" type="button" data-sku="${p.sku}"><span>${esc(p.searchName||p.name)}<small>${esc(p.unit)} · ${basis(p)}</small></span><strong>Est. ${dollars(p.cost)}</strong></button>`).join('')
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
 panel.innerHTML=brandPicker(p.name)+(p.name&&items.length?'<small>Optional matches</small><div class="offerList">'+offers(items,2)+'</div>':'')+
 (!p.name||items.length>2?'<button type="button" class="text browse">'+icon('store',17)+(p.name?'All '+items.length+' matches':'Browse price estimates')+'</button>':'')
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
  if(b.hasAttribute('data-morebrands')){
   b.outerHTML=brandOptions(readPart(row).name).slice(4).map(v=>'<button type="button" data-brand="'+esc(v)+'">'+esc(v)+'</button>').join('');
   return
  }
  if(b.dataset.brand){
   const field=row.querySelector('.partName');
   field.value=b.dataset.brand+' '+field.value.trim();
   showHint(row);drawRow(row);refreshQuote();field.focus();field.setSelectionRange(field.value.length,field.value.length);return
  }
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
 <input id="buyQty" inputmode="numeric" required pattern="[0-9]+" maxlength="3" placeholder="Enter quantity" value="${ask?'':p.qty||1}">
 <div id="linePreview" class="row" aria-live="polite"></div>
 <button class="primary wide" type="submit">Use this item</button>
 <button class="text wide" type="button" data-act="close">Keep my request</button></form>`);
 const q=$('#buyQty');
 const preview=()=>{
  const valid=/^[0-9]{1,3}$/.test(q.value)&&+q.value>0;
  $('#linePreview').innerHTML=valid?'<span>Estimate before tax</span><strong>'+dollars(item.cost*Number(q.value))+'</strong>':'Enter 1–999 selling units.';
  $('#chooseProduct button[type=submit]').disabled=!valid
 };
 q.oninput=preview;preview();
 $('#chooseProduct').onsubmit=e=>{
  e.preventDefault();if(!Number.isInteger(+q.value)||+q.value<1||+q.value>999||!q.validity.valid)return;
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

