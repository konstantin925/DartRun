'use strict';
(()=>{
 const calc=document.getElementById('tripCalc');
 if(!calc)return;
 const fee=calc.elements.fee;
 const money=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
 for(const tier of DartRunTierPolicy.tiers)fee.add(new Option(tier.name+' · '+money.format(tier.base),tier.base));
 function update(){
  const {rate,minutes,fuel,rush}=calc.elements;
  const valid=[rate,minutes,fuel].every(input=>input.validity.valid&&Number.isFinite(input.valueAsNumber));
  const trip=Math.round(100*(rate.valueAsNumber*minutes.valueAsNumber/60+fuel.valueAsNumber))/100;
  const delivery=Number(fee.value)+(rush.checked?10:0);
  const difference=trip-delivery;
  document.getElementById('tripCost').textContent=valid?money.format(trip):'—';
  document.getElementById('tripFee').textContent=money.format(delivery);
  document.getElementById('tripLabel').textContent=!valid?'Enter valid amounts':difference<0?'Extra delivery cost':'Potential savings per run';
  document.getElementById('tripResult').textContent=valid?money.format(Math.abs(difference)):'—';
 }
 calc.addEventListener('input',update);
 calc.addEventListener('change',update);
 calc.onsubmit=e=>e.preventDefault();
 update();
 for(const btn of document.querySelectorAll('[data-learn]'))btn.onclick=()=>{
  if(location.hash!=='#start')go('start');
  document.getElementById(btn.dataset.learn).focus();
 };
})();