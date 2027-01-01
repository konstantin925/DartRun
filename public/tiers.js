'use strict';
// This policy is shared by the browser, server quote, and dispatch.
// Count the units handled by the driver (one box, pack, roll, or individual loose item).
globalThis.DartRunTierPolicy=(()=>{
 const tiers=Object.freeze([
  Object.freeze({name:'Dart',example:'1–4 units · up to 20 lb',examples:'Connectors, screws, fittings, switches',base:25,items:'Connectors, screws or a small box of fittings',tip:'1–4 delivery units and up to 20 lb total, standard size. Examples: connectors, screws, fittings or switches.'}),
  Object.freeze({name:'Darts',example:'5–8 units or over 20 lb (max 50 lb)',examples:'Several boxes, light fixtures, supply orders',base:45,items:'3 boxes of electrical supplies and 2 light fixtures',tip:'5–8 delivery units or more than 20 lb up to 50 lb total. If the order is bulky, over 50 lb or 9+ units, it moves to Bucket of Darts.'}),
  Object.freeze({name:'Bucket of Darts',example:'9+ units, over 50 lb or bulky',examples:'Large cartons, equipment, conduit bundles',base:65,items:'Large cartons, bulky equipment or a bundle of conduit',tip:'9+ delivery units, over 50 lb total, or bulky items. Self-service limit: 100 lb total, 50 lb per package and 6 ft maximum length; special handling needs a capacity check.'})
 ]);
 const countOK=n=>Number.isSafeInteger(n)&&n>=1&&n<=99900;
 const weightOK=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0.1;
 const handlingOK=h=>['standard','bulky','special'].includes(h);
 function assess(load={}){
  const count=load?.count,weightLb=load?.weightLb,handling=load?.handling;
  const counted=countOK(count),weighed=weightOK(weightLb),sized=handlingOK(handling);
  const type=Math.max(counted?(count>8?2:count>4?1:0):0,weighed?(weightLb>50?2:weightLb>20?1:0):0,handling==='bulky'||handling==='special'?2:0);
  const capacity=weightLb>100||(count===1&&weightLb>50)||handling==='special';
  let field='',error='';
  if(capacity){field=weightLb>100||(count===1&&weightLb>50)?'weightLb':'handling';error='This load needs a capacity check before ordering (over 100 lb total, over 50 lb in one package, over 6 ft long, or two-person handling). Contact DartRun before checkout.'}
  else if(!counted){field='count';error='Enter the number of packages or individual delivery units.'}
  else if(weightLb!=null&&!weighed){field='weightLb';error='Enter the estimated total packed weight in pounds (at least 0.1 lb).'}
  else if(!sized){field='handling';error='Choose the size and handling of your load.'}
  return {type,valid:!error,capacity,field,error,hasEstimate:counted||weighed||handling==='bulky'||handling==='special'};
 }
 return Object.freeze({tiers,assess,countOK})
})();
const deliveryTiers=DartRunTierPolicy.tiers;
const tierLabel=type=>Number.isInteger(type)&&deliveryTiers[type]?deliveryTiers[type].name:'';
const tierLoadLabel=load=>load&&DartRunTierPolicy.countOK(load.count)?
 load.count+' '+(load.count===1?'unit':'units')+' · '+(load.weightLb==null?'Weight unknown':load.weightLb+' lb')+(load.handling==='bulky'?' · Bulky/long':''):'';
