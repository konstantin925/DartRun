'use strict';
// Resolve common descriptions locally. A typed request stays intact. Only a customer's
// saved selections and notes are added to what the store sees.
function partGuide(raw){
 const trade=tradeGuide(raw);
 if(trade)return trade;
 const s=raw.toLowerCase().replace(/[‐‑‒–—-]/g,' ').replace(/\s+/g,' ').trim();
 const emt=/\b(?:e\.?\s*m\.?\s*t|electrical metallic tubing)\b/.test(s);
 const coupling=/\b(?:coupl(?:ings?|ers?|ins?)|cplgs?|couplngs?)\b/.test(s);
 const connector=/\b(?:connect(?:ors?|ers?)|conns?|connectrs?)\b/.test(s);
 const size=/(?:\d|[¼½¾])\s*(?:["″”]|in(?:ch(?:es)?)?\b)|\b[1-7]\s*\/\s*[248]\b|\b(?:one|two|three|four) inch\b|[¼½¾]/.test(s);
 const groups=[];
 const add=(key,title,choices,required=false)=>groups.push({key,title,choices,required});
 let title='Item details',hint='Size, material or part number';
 const transition=/\b(?:to|transition|combination|rigid|imc|flex|pvc|reducing|expansion)\b/.test(s);
 if(emt && coupling!==connector && !transition){
  const noun=coupling?'coupling':'connector';
  title=`Which ${noun}?`;
  if(!size)add('size','What size?', ['½″','¾″','1″','1¼″','1½″','2″'],true);
  const positive=s.replace(/\b(?:no|not|non|without)\s+(?:a\s+)?(?:rain\s*tight|set\s*screws?|compression|standard|regular|indoor|dry)\b/g,'');
  const rain=/\brain\s*tight\b/.test(positive);
  const screw=/\bset\s*screws?\b/.test(positive);
  const compression=/\b(?:compression|comp)\b/.test(positive);
  const standard=/\b(?:standard|regular|dry|indoor)\b/.test(positive);
  if(!screw&&!rain&&!(standard&&compression)){
   if(compression)add('style','Which compression fitting?', ['Standard','Rain-tight'],true);
   else add('style','Which type do you need?', ['Set-screw','Standard compression','Rain-tight compression'],true)
  }
  if(connector&&!/\binsulated\b/.test(s))add('throat','Throat (optional)',['Insulated throat','Non-insulated throat']);
  hint='Material or part number';
 }else if((coupling||connector)&&!emt&&!transition&&!/\b(?:copper|brass|pex|steel|cast iron|hose|wire|data|usb|cable|water|gas|air|aluminum|conduit body)\b/.test(s)){
  title=coupling?'Coupling details':'Connector details';
  hint='What does it connect? Include the size and type.';
 }else if(emt&&!transition&&!/\b(?:bend|strap|elbow|bender|pull|clamp|locknut|bushing|offset|hanger)\b/.test(s)){
  title='EMT details';
  if(!size)add('size','Trade size',['½″','¾″','1″','1¼″','1½″','2″']);
  hint='Length per piece, material or part number';
 }else if(/\b(?:thhn|thwn|xhhw|building wire)\b/.test(s)){
  title='Wire details';
  if(!/\b(?:cu|al|copper|aluminum)\b/.test(s))add('metal','Conductor',['Copper','Aluminum']);
  if(!/\b(?:solid|stranded)\b/.test(s))add('wire','Construction',['Solid','Stranded']);
  hint='Gauge, color and length per cut';
 }else if(/\bbreakers?\b/.test(s)){
  title='Breaker details';
  if(!/\d\s*(?:a\b|amps?\b)|\bamp\b/.test(s))add('amps','Amperage',['15 A','20 A','30 A','40 A','50 A']);
  if(!/\bpoles?\b|\d\s*p\b/.test(s))add('pole','Poles',['Single-pole','Double-pole','Three-pole']);
  hint='Panel brand, exact part number and rating';
 }else if(/\b(?:outlets?|receptacles?)\b/.test(s)){
  title='Outlet details';
  if(!/\d\s*(?:a\b|amps?\b)/.test(s))add('amps','Amperage',['15 A','20 A']);
  if(!/\b(?:gfci|gfi|standard|usb)\b/.test(s))add('outlet','Outlet type',['Standard duplex','GFCI','USB']);
  hint='Color, rating or model number';
 }else if(/\b(?:screws?|bolts?|anchors?)\b/.test(s)){
  title='Fastener details';hint='Diameter, length, thread and finish';
 }else if(coupling||connector||/\b(?:pvc|pex|pipes?|elbows?|tees?)\b/.test(s)){
  title='Fitting details';hint='Material, size at each end and connection type';
 }
 if(title==='Item details')groups.push({key:'dimensions',title:'Size or dimensions',placeholder:'Include units if needed',free:true});
 return {title,hint,groups,auto:groups.some(g=>g.required)||groups.length>1}
}
function detailText(spec){
 return [...Object.values(spec?.answers||{}),spec?.note].filter(Boolean).join(' · ')
}
function partDescription(p){
 const {pack,...rest}=p.spec?.answers||{};
 const unit={'Individual pieces':'','Each':'','Boxes':'Box of ','Packs':'Pack of ','Pairs':'Pair of ','Bags':'Bag of ','Pallets':'Pallet of ','Bundles':'Bundle of ','Squares':'Square of ','Rolls':'Roll of ','Cubic yards':'Cubic yard of ','Square feet':'Square foot of ','Pieces':''};
 const prefix=pack&&Object.hasOwn(unit,pack)?unit[pack]:'';
 let name=p.product&&!p.estimateOnly?(bySku.get(p.product.sku)?.name||p.name):p.name;
 if(rest.screw&&/^screws?$/i.test(name)){
  const type=rest.screw;
  name=/\bscrews?$/i.test(type)?type:type+' screw';
  if((p.qty>1||prefix)&&!name.endsWith('s'))name+='s';
  delete rest.screw
 }
 name=prefix+name;
 if(pack&&!Object.hasOwn(unit,pack))rest.pack=pack;
 return [name,detailText({answers:rest,note:p.spec?.note})].filter(Boolean).join(' — ')
}
function readPart(row){
 const name=row.querySelector('.partName').value.trim();
 const qty=Number(row.querySelector('.qty').value.trim());
 return {name,qty,...(row.product?{product:row.product}:row.estimate?{product:row.estimate,estimateOnly:true}:{}),...(row.spec?{spec:row.spec}:{})}
}
function needsAnswer(row){
 const {name,spec}=readPart(row);
 return !row.product&&!!name&&partGuide(name).groups.some(g=>g.required&&!spec?.answers?.[g.key])
}
function showHint(row){
 const p=readPart(row),button=row.querySelector('.partHelp');
 button.hidden=!p.name;
 if(!p.name)return;
 const info=partGuide(p.name),needed=needsAnswer(row),details=detailText(p.spec);
 const summary=details||(needed?(info.groups.some(g=>g.key==='size'&&g.required)?'What size do you need?':info.groups.find(g=>g.required).title):info.auto?info.title:'Add details');
 button.classList.toggle('incomplete',needed);
 button.classList.toggle('specified',!!details);
 button.innerHTML=`${icon(details?'edit':needed?'help':'plus',18)}<span>${esc(summary)}</span>${details||needed?'<b>'+(details?'Edit':'Choose')+'</b>':''}`;
}
function wirePart(row,part){
 const field=row.querySelector('.partName');
 row.spec=part.spec||null;
 const button=document.createElement('button');
 button.type='button';button.className='partHelp';button.setAttribute('aria-haspopup','dialog');
 button.onclick=()=>detailDialog(row);
 row.append(button);
 showHint(row);
 let pause,asked=false;
 field.addEventListener('input',e=>{
  clearTimeout(pause);
  if(row.product)return;
  if(row.spec){row.spec=null;asked=false;notify('Item changed. Check its details again.')}
  showHint(row);drawRow(row);
  if(!field.value.trim()||!partGuide(field.value).auto)asked=false;
  if(row.estimate||e.isComposing||asked||!partGuide(field.value).auto)return;
  pause=setTimeout(()=>{
   if(row.isConnected&&document.activeElement===field&&!modal.open&&shopping()&&partGuide(field.value).auto){
    asked=true;detailDialog(row)
   }
  },1250)
 });
 field.addEventListener('blur',()=>clearTimeout(pause));
 field.addEventListener('keydown',e=>{
  if(!row.product&&e.key==='Enter'&&!e.isComposing&&field.value.trim()){
   e.preventDefault();clearTimeout(pause);asked=true;detailDialog(row)
  }
 })
}
function promptMissing(){
 const row=all('.part').find(needsAnswer);
 if(!row)return false;
 row.scrollIntoView({block:'center'});
 detailDialog(row);
 return true
}

function detailDialog(row){
 const p=readPart(row);
 if(row.product||!p.name||!shopping())return;
 const info=partGuide(p.name);
 const questions=info.groups.map(g=>{
  const value=p.spec?.answers?.[g.key];
  if(g.free){
   return `<div class="specField broad"><label for="q-${g.key}">${g.title}</label><input type="text" maxlength="95" id="q-${g.key}" placeholder="${esc(g.placeholder)}" value="${esc(value)}"><small class="specError" role="alert" hidden></small></div>`
  }
  const custom=(g.required||g.menu)&&!!value&&!g.choices.includes(value);
  if(g.menu){
   const opts=g.choices.map(v=>`<option ${v===value?'selected':''}>${esc(v)}</option>`).join('');
   return `<div class="specField ${g.required||g.key==='pack'?'broad':''}"><label for="q-${g.key}">${esc(g.title)}</label>
    <select id="q-${g.key}"><option value="">${g.required?'Choose type':'Optional'}</option>${opts}<option value="other" ${custom?'selected':''}>Other…</option></select>
    <input class="customSpec" id="more-${g.key}" aria-label="Other ${g.key}" maxlength="80" placeholder="Type details" value="${custom?esc(value):''}" ${custom?'':'hidden'}>
    <small class="specError" role="alert" hidden></small></div>`
  }
  const options=g.choices.map(choice=>`<label><input type="radio" name="${g.key}" value="${esc(choice)}" ${value===choice?'checked':''}><span>${esc(choice)}</span></label>`).join('');
  const other=g.required?`<label><input type="radio" name="${g.key}" value="other" ${custom?'checked':''}><span>Other</span></label>`:`<label><input type="radio" name="${g.key}" value="" ${value?'':'checked'}><span>Skip</span></label>`;
  return `<fieldset><legend>${g.title}</legend><div class="specChoices ${g.key==='style'?'styles':''}">${options}${other}</div>
   ${g.required?`<input class="customSpec" id="more-${g.key}" aria-label="Other ${g.key}" placeholder="${g.key==='size'?'Enter the size with units':'Describe the exact type'}" maxlength="80" value="${custom?esc(value):''}" ${custom?'':'hidden'}>`:''}
   <small class="specError" role="alert" hidden></small></fieldset>`
 }).join('');
 popup(info.title,`<form id="specForm" novalidate>
  <div class="itemRef">${icon('package',21)}<b>${esc(p.name)}</b></div>
  <div id="specPrices"></div><div class="specGrid">${questions}</div>
  <label for="partNote">${questions?'Extra details':'What should we look for?'} <span>(optional)</span></label>
  <textarea id="partNote" rows="2" maxlength="180" placeholder="${esc(info.hint)}">${esc(p.spec?.note||'')}</textarea>
  <div class="specPreview"><small>Shopping list</small><div aria-live="polite"></div></div>
  <button type="submit" class="primary wide">Save details</button>
 </form>`);
 const dialogForm=$('#specForm');
 const readAnswers=check=>{
  const answers={};
  let first;
  for(const g of info.groups){
   const control=$('#q-'+g.key);
   const group=control||dialogForm.elements.namedItem(g.key);
   const input=$('#more-'+g.key);
   const error=(control||group[0]).closest('.specField,fieldset').querySelector('.specError');
   const other=!g.free&&group.value==='other';
   if(input)input.hidden=!other;
   const val=other?input.value.trim():group.value.trim();
   error.hidden=true;
   if(val)answers[g.key]=val;
   else if(check&&g.required){
    error.hidden=false;
    error.textContent=other?'Type the '+g.key+' you need.':'Choose a '+(g.key==='size'?'size':'type')+' or select Other.';
    first ||= other?input:(control||group[0])
   }
  }
  if(first){first.focus();return null}
  return {answers,note:get('partNote')}
 };
 function preview(){
  const spec=readAnswers(false);specPrices(row,spec);const item=partDescription({...p,spec});
  $('.specPreview div').textContent=(Number.isInteger(p.qty)&&p.qty>0?p.qty+' × ':'')+item
 }
 dialogForm.oninput=preview;
 dialogForm.onchange=()=>{
  const kind=$('#q-screw')?.value||p.name;
  const dims=$('#q-screwSize');
  if(dims&&dims.placeholder.includes('×')){
   dims.placeholder=/machine/i.test(kind)?'e.g. #8-32 × 1″ or M6 × 1 × 25 mm':'e.g. #8 × 2″ or M6 × 25 mm'
  }
  if(info.title==='Screw details'){
   $('#partNote').placeholder=/self.drill/i.test(kind)?'Drill point number or pack count':/structural/i.test(kind)?'Exact model or product number':info.hint
  }
  preview()
 };
 dialogForm.onsubmit=e=>{
  e.preventDefault();
  const spec=readAnswers(true);
  if(!spec)return;
  row.spec=detailText(spec)?spec:null;
  $('#parts').dataset.sample='';
  showHint(row);drawRow(row);clearErrors();modal.close();refreshQuote();
  row.querySelector('.partHelp').focus({preventScroll:true})
 };
 dialogForm.onchange();
 modal.scrollTop=0
}
