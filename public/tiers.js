'use strict';
// Shared delivery tier labels. Keep indices aligned with the server price schedule.
const deliveryTiers=[
 {name:'Dart',example:'Single or small items · connectors, screws',base:25,items:'Connectors, screws or a small box of fittings',tip:'One small item or a handful of small parts, such as connectors, screws, fittings or switches. A compact package one person can carry.'},
 {name:'Darts',example:'Multiple items · boxes, light fixtures',base:45,items:'3 boxes of electrical supplies and 2 light fixtures',tip:'Several items, medium-sized boxes, light fixtures or supplies that take up more space than a Dart. Include quantities and any long dimensions.'},
 {name:'Bucket of Darts',example:'Bulky or oversized items · large loads',base:65,items:'Large cartons, bulky equipment or a bundle of conduit',tip:'Bulky, heavy or oversized orders, large cartons, equipment or long bundles. Include dimensions and weight so the driver can confirm vehicle capacity.'}
];
const tierLabel=type=>Number.isInteger(type)&&deliveryTiers[type]?deliveryTiers[type].name:'';
