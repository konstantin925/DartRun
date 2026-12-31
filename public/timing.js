'use strict';
// Delivery deadlines are Denver wall times regardless of the device's timezone.
const serviceZone='America/Denver';
const dateParts=new Intl.DateTimeFormat('en-US',{timeZone:serviceZone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const dateLabel=new Intl.DateTimeFormat('en-US',{timeZone:serviceZone,month:'short',day:'numeric',year:'numeric'});
const timeLabel=new Intl.DateTimeFormat('en-US',{timeZone:serviceZone,hour:'numeric',minute:'2-digit',timeZoneName:'short'});
function denverFields(ms){
 const d=Object.fromEntries(dateParts.formatToParts(ms).map(({type,value})=>[type,value]));
 return {day:d.year+'-'+d.month+'-'+d.day,time:d.hour+':'+d.minute}
}
function deadlineText(ms){
 return 'By '+timeLabel.format(ms).replace(/\s/g,' ')+' · '+dateLabel.format(ms)
}
function deadlineFor(day,time,now=Date.now()){
 if(!/^\d{4}-\d\d-\d\d$/.test(day)||!/^\d\d:\d\d$/.test(time))return {error:'Choose a date and time.'};
 const wall=Date.parse(day+'T'+time+':00Z');
 if(!Number.isFinite(wall))return {error:'Choose a valid date and time.'};
 // Test both Mountain offsets. Skip nonexistent spring times. On a repeated
 // fall hour, show the first future occurrence with its specific abbreviation.
 const matches=[6,7].map(h=>wall+h*3600000).filter(ms=>{
  const fields=denverFields(ms);
  return fields.day===day&&fields.time===time
 });
 if(!matches.length)return {error:'That time doesn’t exist in Denver on this date. Choose another time.'};
 const ms=matches.find(t=>t>now);
 return ms?{ms,label:deadlineText(ms)}:{error:'Choose a time in the future.'}
}
function followingDay(day){
 return new Date(Date.parse(day+'T00:00:00Z')+86400000).toISOString().slice(0,10)
}
let timingMode='',deliverBy=null;
function setTiming(mode='',ms=null,animate=false){
 timingMode=mode;deliverBy=mode==='time'?ms:null;
 const timed=$('#chooseTime'),rush=$('#chooseRush');
 timed.setAttribute('aria-pressed',mode==='time');
 rush.setAttribute('aria-pressed',mode==='ASAP');
 $('#timeSub').textContent=deliverBy?'Edit time':'Included';
 $('#chosenTime').hidden=!deliverBy;
 $('#chosenTime').textContent=deliverBy?deadlineText(deliverBy):'';
 if(animate){
  clearErrors();refreshQuote();
  const chosen=mode==='time'?timed:rush;
  chosen.classList.remove('pickedTime');
  void chosen.offsetWidth;
  chosen.classList.add('pickedTime')
 }
}
function timeDialog(selected=deliverBy,onSave){
 const now=Date.now(),today=denverFields(now).day,tomorrow=followingDay(today);
 const start=denverFields(selected>now?selected:Math.ceil((now+3600000)/1800000)*1800000);
 popup('Deliver by',`<form id="deadlineForm" novalidate>
  <small class="zoneNote">Choose the date and time you need it on site. All times are Denver time.</small>
  <div class="dayShortcuts"><button type="button" data-day="${today}">Today</button><button type="button" data-day="${tomorrow}">Tomorrow</button></div>
  <div class="deadlineFields">
   <div><label for="deliveryDate">Date</label><input type="date" id="deliveryDate" required min="${today}" max="9999-12-31" value="${start.day}"></div>
   <div><label for="deliveryTime">Time</label><input type="time" id="deliveryTime" required value="${start.time}"></div>
  </div>
  <div class="deadlinePreview" aria-live="polite">${icon('clock',22)}<strong id="deadlineLabel"></strong></div>
  <button class="primary wide" type="submit">Set delivery time</button>
  <button type="button" class="text wide" data-act="close">Cancel</button>
 </form>`);
 const f=$('#deadlineForm'),date=$('#deliveryDate'),time=$('#deliveryTime');
 const preview=()=>{
  const result=deadlineFor(date.value,time.value);
  all('#deadlineForm [data-day]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.day===date.value));
  $('#deadlineLabel').textContent=result.error||result.label;
  $('.deadlinePreview').classList.toggle('invalidTime',!!result.error);
  return result
 };
 f.oninput=f.onchange=preview;
 all('#deadlineForm [data-day]').forEach(btn=>btn.onclick=()=>{date.value=btn.dataset.day;preview()});
 f.onsubmit=e=>{
  e.preventDefault();
  const result=preview();
  if(result.error){(!date.value||date.value<denverFields(Date.now()).day?date:time).focus();return}
  if(onSave){onSave(result.ms);return}
  modal.close();setTiming('time',result.ms,true);$('#chooseTime').focus({preventScroll:true})
 };
 preview();modal.scrollTop=0
}
function validateTiming(){
 if(!timingMode)return invalid($('#chooseTime'),'Choose Time or ASAP.');
 if(timingMode==='time'&&!(deliverBy>Date.now()))return invalid($('#chooseTime'),'That delivery time has passed. Pick a new time or ASAP.');
 return true
}
function connectTiming(){
 $('#chooseTime').onclick=()=>timeDialog();
 $('#chooseRush').onclick=()=>setTiming('ASAP',null,true);
}
function beginCheckout(e){
 e.preventDefault();
 if(form.hasAttribute('aria-busy')||!validate())return;
 const button=e.submitter||form.querySelector('.desktopReview');
 const proceed=()=>{
  form.removeAttribute('aria-busy');
  button.classList.remove('checkingOut');
  if(screen==='details'&&validate())go('review')
 };
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)return proceed();
 form.setAttribute('aria-busy','true');
 button.classList.add('checkingOut');
 setTimeout(proceed,340)
}
