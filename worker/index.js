import {driverRequest} from './driver.js';
// The site stays private. Pairing connects two signed-in devices with a single-use code.
// Only the most recent fix is retained, and stale coordinates are never returned.
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
const ended=()=>json({error:'Session ended. Get a new code from the tracking screen.'},410);
async function gps(request,env){
 const owner=request.headers.get('oai-authenticated-user-id');
 if(!owner)return json({error:'Open DartRun in a signed-in browser to connect devices.'},401);
 if(request.method!=='POST'||request.headers.get('X-DartRun')!=='gps'||request.headers.get('sec-fetch-site')==='cross-site')return json({error:'Use the DartRun map.'},403);
 const now=Date.now(),db=env.DB;
 const query=(s,...v)=>db.prepare(s).bind(...v);
 const body=await request.json().catch(()=>null);
 if(!body||typeof body!=='object')return json({error:'Invalid request.'},400);
 const {act,key,code,lat,lng,accuracy,age}=body;
 if(act==='create'){
  const viewer=crypto.randomUUID();
  const letters='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const pin=Array.from(crypto.getRandomValues(new Uint8Array(8)),n=>letters[n%32]).join('');
  await db.batch([
   query('DELETE FROM gps_session WHERE valid_until <= ? OR fix_at <= ?',now,now-90000),
   query('INSERT INTO gps_session (viewer,owner,code,valid_until) VALUES (?,?,?,?)',viewer,owner,pin,now+600000)
  ]);
  return json({key:viewer,code:pin})
 }
 if(act==='pair'){
  if(typeof code!=='string'||!/^[A-Z2-9]{8}$/.test(code))return ended();
  const sender=crypto.randomUUID();
  const result=await query('UPDATE gps_session SET sender=?,code=NULL,valid_until=? WHERE code=? AND owner=? AND valid_until>?',sender,now+7200000,code,owner,now).run();
  return result.meta.changes?json({key:sender}):json({error:'Code invalid or expired. Check the code and account.'},404)
 }
 if(typeof key!=='string'||key.length!==36)return ended();
 if(act==='end'){
  await query('DELETE FROM gps_session WHERE (viewer=? OR sender=?) AND owner=?',key,key,owner).run();
  return json({stopped:true})
 }
 if(act==='fix'){
  if(![lat,lng,accuracy,age].every(Number.isFinite)||Math.abs(lat)>90||Math.abs(lng)>180||accuracy<0||age<0||age>30000)return json({error:'A fresh GPS fix is required.'},400);
  const stamp=now-Math.round(age);
  const result=await query('UPDATE gps_session SET latitude=?,longitude=?,accuracy=?,fix_at=? WHERE owner=? AND sender=? AND valid_until>? AND (fix_at IS NULL OR (fix_at>? AND fix_at<=?))',lat,lng,accuracy,stamp,owner,key,now,now-90000,stamp).run();
  return result.meta.changes?json({sent:true}):ended()
 }
 if(act==='read'||act==='ping'){
  const column=act==='read'?'viewer':'sender';
  const rec=await query('SELECT sender IS NOT NULL AS paired, valid_until, fix_at, latitude,longitude,accuracy FROM gps_session WHERE '+column+'=? AND owner=?',key,owner).first();
  if(!rec)return ended();
  if(rec.valid_until<=now||(rec.fix_at&&rec.fix_at<=now-90000)){
   await query('DELETE FROM gps_session WHERE '+column+'=? AND owner=? AND (valid_until<=? OR fix_at<=?)',key,owner,now,now-90000).run();
   return ended()
  }
  const age=rec.fix_at?Math.max(0,now-rec.fix_at):null;
  const fix=act==='read'&&age!==null&&age<30000?{lat:rec.latitude,lng:rec.longitude,accuracy:rec.accuracy,age}:null;
  return json({paired:!!rec.paired,fix,stale:age!==null&&age>=30000})
 }
 return json({error:'Unknown action.'},400)
}
export default {async fetch(request,env){
 const path=new URL(request.url).pathname;
 if(path==='/api/driver'){
  try{return await driverRequest(request,env)}catch{return json({error:'Unable to sync this run. Try again.'},503)}
 }
 if(path==='/api/gps'){
  try{return await gps(request,env)}catch{return json({error:'Tracking is temporarily unavailable. Try again.'},503)}
 }
 const asset=assets[path==='/'?'/index.html':path==='/driver'?'/driver.html':path];
 if(!Array.isArray(asset))return new Response('Not found',{status:404});
 const [type,b64]=asset;
 const bytes=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));
 return new Response(request.method==='HEAD'?null:bytes,{headers:{'Content-Type':type+(type.startsWith('text/')?'; charset=utf-8':''),'Permissions-Policy':'geolocation=(self)','Referrer-Policy':'strict-origin-when-cross-origin','Cache-Control':'private, no-cache'}})
}};
