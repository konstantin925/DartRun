import assert from 'node:assert/strict';
import {quote,handlePayments} from '../server/payments.js';
import {dispatchDetails} from '../server/dispatch.js';
import vm from 'node:vm';
import fs from 'node:fs';
const site='Job site', pickup='Original store',ticket='RMA-42',items='Wrong fitting';
const sample={type:0,shop:false,asap:false,load:{count:2,weightLb:5,handling:'standard'},details:{site,pickup,ticket,items,when:'Scheduled',returnType:'return'}};
for(const [count,fee] of [[2,2500],[6,4500],[10,6500]]){
 for(const exchange of [true,false]){
 const order={...sample,load:{...sample.load,count},details:{...sample.details,...(exchange?{returnType:'exchange',correctItem:'2 x 1 inch fittings',exchangeRef:'ABC'}:{})}};
 const q=quote(order);assert.equal(q.total,fee);assert.equal(q.limit,0);
 assert.equal(quote({...order,asap:true}).total,fee+1000);
 const d=dispatchDetails(order,q);
 assert.equal(d.site,site);assert.equal(d.ticket,ticket);assert.equal(d.correctItem,order.details.correctItem);
 assert.equal(d.exchangeRef,order.details.exchangeRef);
 for(const file of ['public/dispatch.js','public/account.js']){
 const code=fs.readFileSync(file,'utf8'),start=code.indexOf('(d.returnType?field(');
 const html=vm.runInNewContext(code.slice(start,code.indexOf("+'</dl>'",start)),{d,field:(a,b)=>a+' '+b});
 assert.ok(html.includes(ticket)&&html.includes(items)&&html.includes(site)&&html.includes(pickup));
 assert.equal(html.includes('ABC'),exchange);
 }
 }}
for(const changes of [{returnType:'other'},{returnType:'exchange',correctItem:' '},{ticket:''},{items:''},{correctItem:'unexpected'}])assert.throws(()=>dispatchDetails({...sample,details:{...sample.details,...changes}},quote(sample)));
const req=new Request('https://example.org/api/payments',{method:'POST',headers:{origin:'https://example.org','content-type':'application/json'},body:JSON.stringify({act:'create',token:'a'.repeat(64),kind:'order',order:sample,confirmedTotal:2500})});
assert.equal((await handlePayments(req,{STRIPE_SECRET_KEY:'sk_test_mock'})).status,503);
console.log('Return and exchange checks passed.');
