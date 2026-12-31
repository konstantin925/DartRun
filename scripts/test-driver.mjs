import api from '../dist/server/index.js';
import {memoryDB} from './local-db.mjs';
import assert from 'node:assert/strict';
const env={DB:memoryDB()};
const base='https://dart.example';
let time=Date.now();
Date.now=()=>time;
async function call(who,act,data={},expected=200){
 const req=new Request(base+'/api/driver',{method:'POST',headers:{'oai-authenticated-user-id':who,'X-DartRun':'driver'},body:JSON.stringify({act,...data})});
 const r=await api.fetch(req,env);
 const result=await r.json();assert.equal(r.status,expected,act+' '+(result.error||''));return result
}
const html=await api.fetch(new Request(base+'/driver'),env);assert.equal(html.status,200);assert((await html.text()).includes('DartRun Driver'));
const order={id:1042,shop:true,pickup:'Home Depot',site:'Job site',notes:'By gate',when:'ASAP',load:'Small items',pm:'approved',limit:3000,parts:[{name:'EMT',qty:2,cost:100},{name:'screws',qty:1,cost:597,unit:'1 lb box'}]};
await call('','create',{order},401);
await call('crew','create',{order:{...order,pm:'pending'}},400);
const job=await call('crew','create',{order});
const key=crypto.randomUUID(),auth={key},owner={key:job.key};
await call('other','status',owner,410);
await call('phone','claim',{key,code:job.code});
await call('another','claim',{key:crypto.randomUUID(),code:job.code},404);
await call('other','read',auth,410);
assert((await call('crew','status',owner)).assigned);
await call('crew','renew',owner,409);
await call('phone','deliver',{key,handoff:'gate'},409);
await call('phone','arrive',{key,store:'Home Depot Denver'});
await call('phone','item',{key,index:0,state:'found'});
await call('phone','item',{key,index:1,state:'missing'});
assert.equal((await call('crew','status',owner)).job.parts[1].state,'missing');
await call('phone','collect',{key,spent:2000},400);
await call('phone','item',{key,index:1,state:'found'});
await call('phone','collect',{key,spent:3001},400);
await call('phone','collect',{key,spent:2600});
await call('crew','cancel',owner,409);
await call('phone','location',{key,lat:39.75,lng:-105,accuracy:10,age:0});
assert.equal((await call('crew','map',owner)).fix.lat,39.75);
time+=31000;assert.equal((await call('crew','map',owner)).fix,null);
await call('phone','stop',{key});
await call('phone','deliver',{key,handoff:'By gate'});
const complete=(await call('crew','status',owner)).job;
assert.equal(complete.stage,3);assert.equal(complete.spent,2600);assert.equal(complete.handoff,'By gate');
await call('phone','location',{key,lat:39.75,lng:-105,accuracy:10,age:0},409);
const pickup={...order,shop:false,items:'One box',ticket:'P-123'};
const request=await call('crew','create',{order:pickup});
const pin=await call('crew','renew',{key:request.key});
const k=crypto.randomUUID();
await call('phone','claim',{key:k,code:request.code},404);
await call('phone','claim',{key:k,code:pin.code});
await call('phone','arrive',{key:k});await call('phone','collect',{key:k});
await call('phone','deliver',{key:k,handoff:'Foreman'});
const cancelled=await call('crew','create',{order});
await call('crew','cancel',{key:cancelled.key});
await call('phone','claim',{key:crypto.randomUUID(),code:cancelled.code},404);
const expired=await call('crew','create',{order});
time+=1800001;
await call('phone','claim',{key:crypto.randomUUID(),code:expired.code},404);
console.log('Driver assignment, roles, shopping, cap, GPS, handoff, pickup, cancellation and expiry passed');
// New practice orders need no customer-entered budget or approved card.
const current={...order,id:1044,pm:'authorized',limit:undefined};
const pilot=await call('crew','create',{order:current});
const pilotKey=crypto.randomUUID();
await call('phone','claim',{key:pilotKey,code:pilot.code});
await call('phone','arrive',{key:pilotKey,store:'Test branch'});
for(const index of [0,1])await call('phone','item',{key:pilotKey,index,state:'found'});
await call('phone','collect',{key:pilotKey,spent:0},400);
await call('phone','collect',{key:pilotKey,spent:1200});
assert.equal((await call('crew','status',{key:pilot.key})).job.spent,1200);
console.log('New shopping flow and demo receipt passed');

// Practice must work on a static deployment with no assignment database.
const {readFileSync}=await import('node:fs');
const {runInNewContext}=await import('node:vm');
const driver=readFileSync('public/driver.js','utf8');
const step=runInNewContext(driver.slice(driver.indexOf('function practiceStep('),driver.indexOf('async function update('))+'\npracticeStep');
const demo={stage:0,parts:[{state:'waiting'}]};
assert(step(demo,'arrive',{store:'  '}));assert.equal(demo.stage,0);
assert(!step(demo,'arrive',{store:'Practice store'}));
assert(!step(demo,'item',{index:0,state:'missing'}));
assert(step(demo,'collect',{spent:750}));assert.equal(demo.stage,1);
assert(!step(demo,'item',{index:0,state:'found'}));
assert(!step(demo,'collect',{spent:750}));assert.equal(demo.spent,750);
assert(!step(demo,'deliver',{handoff:'North gate'}));
assert.equal(demo.stage,3);assert.equal(demo.handoff,'North gate');
console.log('Offline driver practice passed.');

// Exercise the customer code request with the actual private Worker and static-host responses.
const assignment=readFileSync('public/assign.js','utf8');
const crewRun={...pickup,parts:undefined,type:0,stage:0,manual:true};
const client={
 runs:[crewRun],loads:[{name:'Small items'}],pending:()=>false,Date,demoTimes:[0,12000,32000,60000],
 setInterval(){},endForRun(){},isBoard:()=>false,save(message){client.message=message},
 fetch:async()=>new Response('<html>Not found</html>',{status:404})
};
const assign=runInNewContext(assignment+'\nassignDriver',client);
await assign(crewRun);
assert.equal(crewRun.manual,false);
assert.equal(crewRun.demoStart,time);
assert.match(client.message,/demo tracking/i);
crewRun.stage=1;crewRun.pausedAt=time+14000;
const before={...crewRun};
for(const fail of [()=>new Response('Method not allowed',{status:405}),()=>Response.json({}),()=>{throw Error('offline')}]){
 client.fetch=fail;
 await assign(crewRun);
 assert.deepEqual(crewRun,before);
}
const workerFetch=who=>(path,options)=>api.fetch(new Request(base+path,{...options,headers:{...options.headers,'oai-authenticated-user-id':who}}),env);
client.fetch=workerFetch('crew');
await assign(crewRun);
assert(crewRun.driverKey&&crewRun.code);
assert.equal(crewRun.demoStart,undefined);
assert.equal(crewRun.manual,true);
const send=runInNewContext(driver.slice(driver.indexOf('async function send('),driver.indexOf('function title('))+'\nsend',{key:crypto.randomUUID(),fetch:workerFetch('phone')});
assert.equal((await send('claim',{code:crewRun.code})).job.id,crewRun.id);
await assert.rejects(send('claim',{code:crewRun.code}),/expired or already used/);
const canceled={...pickup,parts:undefined,type:0,stage:0,manual:true};
client.runs.push(canceled);
const pendingCode=assign(canceled);
canceled.stage=4;
await pendingCode;
assert.equal(canceled.stage,4);
assert.equal(canceled.driverKey,undefined);
console.log('Static fallback, preserved demo state, driver pairing, reused codes and cancellation race passed.');
