import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
const app=readFileSync('public/app.js','utf8');
const html=readFileSync('public/index.html','utf8');
assert(!/by end of day|elements\.when/i.test(html+app));
const src=readFileSync('public/timing.js','utf8')+app.slice(app.indexOf('function calc()'),app.indexOf('function paymentInfo'));
function test(){
 const now=Date.parse('2026-12-31T17:00Z');
 assert.equal(followingDay('2026-12-31'),'2027-01-01');
 assert.equal(denverFields(now).time,'10:00');
 assert(deadlineFor('2026-12-31','09:45',now).error);
 assert(deadlineFor('2026-12-31','10:00',now).error);
 assert(deadlineFor('','10:00',now).error);
 assert(deadlineFor('2027-03-14','02:15',now).error);
 assert.equal(deadlineFor('2027-11-07','01:30',now).ms,Date.parse('2027-11-07T07:30Z'));
 assert.equal(deadlineFor('2027-11-07','01:30',Date.parse('2027-11-07T07:35Z')).ms,Date.parse('2027-11-07T08:30Z'));
 const result=deadlineFor('2027-01-01','16:30',now);
 assert.equal(result.ms,Date.parse('2027-01-01T23:30Z'));
 assert.match(result.label,/By 4:30 PM MST · Jan 1, 2027/);
 assert(result.label.length<=40);
 assert.equal(deadlineFor('2027-06-01','12:01',now).ms,Date.parse('2027-06-01T18:01Z'));
 const elements={};
 globalThis.$=key=>elements[key]??={setAttribute(k,v){this[k]=v}};
 globalThis.invalid=()=>false;
 setTiming();assert.equal(validateTiming(),false);
 setTiming('ASAP');assert.equal(calc().fee,35);
 setTiming('time',Date.now()+86400000);assert.equal(validateTiming(),true);
 assert.equal(calc().fee,25);assert.equal($('#chooseRush')['aria-pressed'],false);
 assert.equal($('#chosenTime').hidden,false);
 setTiming('time',now-3600000);assert(!validateTiming());
 setTiming('ASAP');assert.equal(deliverBy,null);assert.equal($('#chosenTime').hidden,true);
 let reviewed=0,callback;
 globalThis.screen='details';globalThis.validate=()=>true;globalThis.go=()=>reviewed++;
 globalThis.matchMedia=()=>({matches:false});
 globalThis.setTimeout=fn=>callback=fn;
 globalThis.form={busy:false,hasAttribute(){return this.busy},setAttribute(){this.busy=true},removeAttribute(){this.busy=false}};
 const e={preventDefault(){},submitter:{classList:{add(){},remove(){}}}};
 beginCheckout(e);beginCheckout(e);assert.equal(reviewed,0);callback();assert.equal(reviewed,1);
 globalThis.matchMedia=()=>({matches:true});beginCheckout(e);assert.equal(reviewed,2);
}
runInNewContext(src+'\n('+test.toString()+')()',{assert,loads:[{base:25}],type:0});
console.log('Scheduling, Denver dates, time changes, ASAP pricing, animation and reduced motion passed.');
const shopping=readFileSync('public/shopping.js','utf8');
function testApproval(){
 let now=Date.parse('2026-12-31T17:00Z'),html,choose,advances=0;
 Date.now=()=>now;
 const r={shop:true,pm:'pending',stage:0,deliverBy:now+1000};
 const controls={'#approve':{},'#decline':{}};
 Object.assign(globalThis,{
  runs:[r],$:key=>controls[key],esc:String,partList:()=>'',price:()=>'',
  paymentInfo:()=>({label:'Pay $25.00'}),paymentRecord:()=>({demo:true}),
  advance:()=>advances++,popup:(_,text)=>{html=text}
 });
 timeDialog=(deadline,fn)=>{choose=fn};
 managerReview(r);
 assert.match(html,/Approve/);
 now+=1000;
 controls['#approve'].onclick();
 assert.equal(advances,0);
 assert.equal(r.payment,undefined);
 managerReview(r);
 assert.match(html,/Choose a new time/);
 controls['#approve'].onclick();
 choose(now+3600000);
 assert.match(html,/11:00 AM MST/);
 assert.equal(r.deliverBy,now,'Tentative time must not change the saved request');
 controls['#approve'].onclick();
 assert.equal(advances,1);
 assert.equal(r.pm,'approved');
 assert.equal(r.deliverBy,now+3600000);
 assert.equal(r.when,deadlineText(r.deliverBy));
}
runInNewContext(src+'\n'+shopping.slice(shopping.indexOf('function pending('))+'\n('+testApproval.toString()+')()',{assert});
console.log('Expired delivery times and rescheduling during manager approval passed.');
function testHold(){
 let renders=0;
 const run={gpsHold:Date.now()-1000,stage:0,demoStart:Date.now()-2000,id:1};
 Object.assign(globalThis,{
  runs:[run],modal:{open:false},gpsLink:()=>null,issue:()=>false,pending:()=>false,
  isBoard:()=>true,paintTracking:()=>{},$:()=>null,all:()=>[],updateCount:()=>{},
  document:{activeElement:{closest:()=>null,dataset:{}}},showBoard:()=>renders++,
  storage:'runs',localStorage:{setItem(){}}
 });
 updateDemo();
 assert.equal(run.gpsHold,undefined);
 assert.equal(renders,1);
 updateDemo();
 assert.equal(renders,1);
}
const gps=readFileSync('public/gps.js','utf8');
runInNewContext(gps.slice(gps.indexOf('function resumeRun('),gps.indexOf('function endForRun('))+
 app.slice(app.indexOf('const demoTimes='),app.indexOf('function showBoard('))+'\n('+testHold.toString()+')()',{assert});
console.log('Expired GPS sessions immediately refresh tracking on My runs.');
function testOverlap(){
 let now=100000;
 Date.now=()=>now;
 Object.assign(globalThis,{screen:'dispatch',save(){},showBoard(){},$:()=>null});
 for(const gpsFirst of [false,true])for(const gpsEndsFirst of [false,true]){
  const r={shop:true,parts:[{}],stage:1,demoStart:now-12000};
  const gpsStart=()=>{r.gpsHold=now},gpsEnd=()=>resumeRun(r);
  const missing=()=>changeItem(r,0,true),found=()=>changeItem(r,0,false);
  (gpsFirst?gpsStart:missing)();now+=5000;
  (gpsFirst?missing:gpsStart)();now+=10000;
  (gpsEndsFirst?gpsEnd:found)();now+=5000;
  (gpsEndsFirst?found:gpsEnd)();
  assert.equal(now-r.demoStart,12000);
  assert.equal(r.gpsHold,undefined);
  assert.equal(r.pausedAt,undefined);
 }
}
runInNewContext(gps.slice(gps.indexOf('function resumeRun('),gps.indexOf('function endForRun('))+
 readFileSync('public/tracking.js','utf8')+'\n('+testOverlap.toString()+')()',{assert});
console.log('Overlapping GPS and shopping pauses count once in all four start/end orders.');
