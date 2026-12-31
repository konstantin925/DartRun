import api from '../dist/server/index.js';
import {memoryDB} from './local-db.mjs';
import assert from 'node:assert/strict';
const env={DB:memoryDB()};
const base='https://dart.example';
let time=Date.now();
Date.now=()=>time;
async function post(act,data={},expect=200,owner='owner'){
 const r=await api.fetch(new Request(base+'/api/gps',{method:'POST',headers:{'oai-authenticated-user-id':owner,'X-DartRun':'gps'},body:JSON.stringify({act,...data})}),env);
 const body=await r.json();assert.equal(r.status,expect,act+' '+(body.error||''));return body
}
for(const url of ['/','/gps.js','/media/dartrun.webp','/vendor/leaflet.min.js','/app.js']){
 const r=await api.fetch(new Request(base+url),env);assert.equal(r.status,200);assert((await r.arrayBuffer()).byteLength>1000)
}
await post('create',{},401,'');
const {key,code}=await post('create');
assert.equal(code.length,8);
await post('pair',{code},404,'someone-else');
const sender=(await post('pair',{code})).key;
await post('pair',{code},404);
await post('read',{key},410,'someone-else');
assert.equal((await post('read',{key})).paired,true);
await post('fix',{key:sender,lat:100,lng:20,accuracy:1,age:0},400);
const loc={lat:39.75,lng:-105,accuracy:10,age:10};
await post('fix',{...loc,key},410);
await post('fix',{...loc,key:sender});
assert.deepEqual((await post('read',{key})).fix,loc);
time+=5000;await post('fix',{...loc,key:sender,lng:-104.99});
assert.equal((await post('read',{key})).fix.lng,-104.99);
time+=31000;assert.equal((await post('read',{key})).fix,null);
assert.equal((await post('read',{key})).stale,true);
time+=60000;await post('read',{key},410);
const other=await post('create');
const source=await post('pair',{code:other.code});
await post('end',{key:source.key});
await post('read',{key:other.key},410);
const exp=await post('create');
time+=601000;await post('pair',{code:exp.code},404);
console.log('GPS pairing, identity, fixes, expiry, stop, served files passed.');
