const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
const err=(msg,status=400)=>json({error:msg},status);
const noRun=()=>err('This run is no longer available.',410);
function readOrder(input){
 const str=(v,n,optional=false)=>{
  if(optional&&!v)return '';
  if(typeof v!=='string'||!v.trim()||v.length>n)throw Error();
  return v.trim()
 };
 const num=(v,max)=>{
  if(!Number.isSafeInteger(v)||v<1||v>max)throw Error();
  return v
 };
 const job={id:num(input.id,100000000),shop:input.shop===true,stage:0,
  pickup:str(input.pickup,180),site:str(input.site,180),notes:str(input.notes,160,true),
  load:str(input.load,60),when:str(input.when,40),sample:input.sample===true};
 if(job.shop){
  if(!['authorized','approved'].includes(input.pm)||!Array.isArray(input.parts)||!input.parts.length||input.parts.length>100)throw Error();
  // Keep existing pilot approvals intact for legacy runs. New demo orders have no spending field.
  if(input.limit!==undefined)job.limit=num(input.limit,9999999999);
  job.parts=input.parts.map(p=>({name:str(p.name,1600),qty:num(p.qty,999999),unit:str(p.unit,80,true),sku:str(p.sku,80,true),cost:p.cost?num(p.cost,9999999999):0,state:'waiting'}))
 }else{
  job.ticket=str(input.ticket,50);job.items=str(input.items,210)
 }
 return job
}
export async function driverRequest(req,env){
 const user=req.headers.get('oai-authenticated-user-id');
 if(!user)return err('Sign in to this private site first.',401);
 if(req.method!=='POST'||req.headers.get('X-DartRun')!=='driver'||req.headers.get('sec-fetch-site')==='cross-site')return err('Use the DartRun driver screen.',403);
 const raw=await req.text();
 if(raw.length>128000)return err('Order is too large.');
 const data=JSON.parse(raw||'{}');
 const {act,key,code}=data,now=Date.now();
 const query=(sql,...vals)=>env.DB.prepare(sql).bind(...vals);
 const makeCode=()=>Array.from(crypto.getRandomValues(new Uint8Array(8)),x=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[x%32]).join('');
 const uuid=v=>typeof v==='string'&&/^[0-9a-f-]{36}$/i.test(v);
 if(act==='create'){
  let job;try{job=readOrder(data.order)}catch{return err('Check the order details and approval before assigning this run.')}
  const ownerKey=crypto.randomUUID(),pin=makeCode();
  await env.DB.batch([
   query('DELETE FROM driver_runs WHERE valid_until<=?',now),
   query('INSERT INTO driver_runs (owner_key,owner_id,code,code_until,job,valid_until) VALUES (?,?,?,?,?,?)',ownerKey,user,pin,now+1800000,JSON.stringify(job),now+86400000)
  ]);
  return json({key:ownerKey,code:pin,until:now+1800000})
 }
 if(!uuid(key))return noRun();
 if(act==='claim'){
  if(typeof code!=='string'||!/^[A-Z2-9]{8}$/.test(code))return err('Enter the eight characters in your code.');
  const result=await query('UPDATE driver_runs SET driver_id=?,driver_key=?,code=NULL,revision=revision+1 WHERE code=? AND code_until>? AND valid_until>? AND driver_key IS NULL',user,key,code,now,now).run();
  if(!result.meta.changes)return err('Code expired or already used. Ask for a new code.',404)
 }
 const owner=['status','cancel','renew','map'].includes(act);
 const auth=owner?'owner_key=? AND owner_id=?':'driver_key=? AND driver_id=?';
 const row=await query('SELECT * FROM driver_runs WHERE '+auth+' AND valid_until>?',key,user,now).first();
 if(!row)return noRun();
 const job=JSON.parse(row.job);
 const response=()=>json({job,revision:row.revision,assigned:!!row.driver_id,...(owner?{code:row.code,until:row.code_until}:{})});
 if(['status','claim','read'].includes(act))return response();
 if(act==='map'){
  const age=now-row.fix_time;
  return json({done:job.stage>=3,paired:!!row.driver_id,stale:!!row.fix&&age>=30000,fix:row.fix&&age<30000?{...JSON.parse(row.fix),age}:null})
 }
 if(job.stage>=3)return err('This run has already ended.',409);
 if(act==='location'||act==='stop'){
  const {lat,lng,accuracy,age}=data;
  if(act==='location'&&(![lat,lng,accuracy,age].every(Number.isFinite)||Math.abs(lat)>90||Math.abs(lng)>180||accuracy<0||age<0||age>30000))return err('A fresh GPS position is needed.');
  await query('UPDATE driver_runs SET fix=?,fix_time=? WHERE owner_key=? AND revision=?',act==='stop'?null:JSON.stringify({lat,lng,accuracy}),act==='stop'?null:now-age,row.owner_key,row.revision).run();
  return json({ok:true})
 }
 if(act==='renew'&&!row.driver_id){
  const pin=makeCode();
  const update=await query('UPDATE driver_runs SET code=?,code_until=?,revision=revision+1 WHERE owner_key=? AND driver_id IS NULL AND revision=?',pin,now+1800000,row.owner_key,row.revision).run();
  return update.meta.changes?json({code:pin,until:now+1800000}):err('Run changed. Refresh the page.',409)
 }
 if(act==='cancel'&&job.stage<2)job.stage=4;
 else if(owner)return err('This action is unavailable.',409);
 else if(act==='arrive'&&job.stage===0){
  if(job.shop){
   if(typeof data.store!=='string'||!data.store.trim()||data.store.length>180)return err('Enter the store name and location.');
   job.actualStore=data.store.trim()
  }
  job.stage=1
 }else if(act==='item'&&job.shop&&job.stage===1){
  if(!Number.isInteger(data.index)||!job.parts[data.index]||!['waiting','found','missing'].includes(data.state))return err('Select an item and status.');
  job.parts[data.index].state=data.state
 }else if(act==='collect'&&job.stage===1){
  if(job.shop){
   if(job.parts.some(p=>p.state!=='found'))return err('Find every requested item before checkout.');
   if(!Number.isSafeInteger(data.spent)||data.spent<=0||data.spent>9999999999)return err('Enter a valid receipt amount.');
   if(job.limit&&data.spent>job.limit)return err('Receipt must be within the approved materials limit.');
   job.spent=data.spent
  }
  job.stage=2
 }else if(act==='deliver'&&job.stage===2){
  if(typeof data.handoff!=='string'||!data.handoff.trim()||data.handoff.length>140)return err('Enter who received the order or where you left it.');
  job.handoff=data.handoff.trim();job.deliveredAt=now;job.stage=3
 }else return err('Run changed. Check the current step.',409);
 const finished=job.stage>=3;
 const result=await query('UPDATE driver_runs SET job=?,revision=revision+1,code=NULL,fix=CASE WHEN ? THEN NULL ELSE fix END,fix_time=CASE WHEN ? THEN NULL ELSE fix_time END WHERE owner_key=? AND revision=?',JSON.stringify(job),Number(finished),Number(finished),row.owner_key,row.revision).run();
 if(!result.meta.changes)return err('The run changed. Check its status and try again.',409);
 row.revision++;row.code=null;
 return response()
}
