import assert from 'node:assert/strict';
import {handleStores,normalizeStores,distanceMiles} from '../server/stores.js';
const origin='https://dartrun.example';
const call=(body,env={GEOAPIFY_API_KEY:'fake-key'},fetcher=()=>{throw Error('not expected')},headers={})=>handleStores(new Request(origin+'/api/stores',{method:'POST',headers:{origin,'content-type':'application/json',...headers},body:JSON.stringify(body)}),env,fetcher);
const item=(name,lat,lon,place_id,address_line2='100 Main St, Denver, CO')=>({properties:{name,lat,lon,place_id,address_line2,categories:['commercial.houseware_and_hardware.hardware_and_tools']}});
const lat=39.74,lon=-104.99;
const fixtures=[item('Far',40.1,lon,'far'),item('Second',39.76,lon,'second'),item('First',39.745,lon,'first'),item('First',39.745,lon,'duplicate'),item('<script> test',39.75,lon,'script'),item('',lat,lon,'unnamed')];
const list=normalizeStores(fixtures,lat,lon,3);
assert.deepEqual(list.map(x=>x.name),['First','<script> test','Second']);
assert.ok(distanceMiles(lat,lon,lat,lon)===0);
assert.equal((await call({lat,lon,radius:4})).status,400);
assert.equal((await call({lat:'39.74',lon,radius:5})).status,400);
assert.equal((await call({zip:'bad',radius:5})).status,400);
assert.equal((await call({lat,lon,radius:5},{})).status,503);
assert.equal((await call({lat,lon,radius:5},undefined,undefined,{origin:'https://foreign.example'})).status,403);
let calls=0;
let result=await call({zip:'80202',radius:5},undefined,async u=>{
 calls++;assert.equal(u.hostname,'api.geoapify.com');assert.equal(u.searchParams.get('apiKey'),'fake-key');
 if(calls===1){assert.equal(u.pathname,'/v1/geocode/search');assert.equal(u.searchParams.get('postcode'),'80202');return Response.json({results:[{lat,lon}]})}
 assert.equal(u.pathname,'/v2/places');assert.equal(u.searchParams.get('filter'),'circle:-104.99,39.74,8047');return Response.json({features:fixtures});
});
assert.equal(calls,2);assert.equal(result.status,200);const raw=await result.text();assert.ok(!raw.includes('fake-key'));assert.equal(JSON.parse(raw).stores.length,3);
result=await call({lat,lon,radius:3},undefined,async()=>new Response('error',{status:429}));assert.equal(result.status,502);assert.ok(!(await result.text()).includes('fake-key'));
result=await call({zip:'00000',radius:10},undefined,async()=>Response.json({results:[]}));assert.equal(result.status,404);
console.log('Store tests passed: GPS/ZIP, radius, ordering, duplicates, request validation, missing configuration, upstream error and secret protection.');
