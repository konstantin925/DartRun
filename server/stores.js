// Geoapify Places, using an explicitly chosen location. Never return the server key.
const RADII = [3,5,10,15,25,50];
const MILE = 1609.344;
const CATEGORY = 'commercial.houseware_and_hardware';
const LIMIT = 100;
const json = (data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
const finite = (n,min,max)=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max;
export function distanceMiles(a,b,c,d){
 const rad=n=>n*Math.PI/180;
 const h=Math.sin(rad(c-a)/2)**2+Math.cos(rad(a))*Math.cos(rad(c))*Math.sin(rad(d-b)/2)**2;
 return 3958.7613*2*Math.asin(Math.sqrt(Math.min(1,h)));
}
function label(value){return typeof value==='string'?value.trim().replace(/\s+/g,' '):''}
export function normalizeStores(features,lat,lon,radius){
 const byId=new Map(),seen=new Set();
 for(const f of Array.isArray(features)?features:[]){
  const p=f?.properties||{}, name=label(p.name), address=label(p.address_line2)||label(p.formatted);
  const a=p.lat,b=p.lon;
  if(!name||!address||!finite(a,-90,90)||!finite(b,-180,180))continue;
  const distance=distanceMiles(lat,lon,a,b);
  if(distance>radius)continue;
  const id=label(p.place_id)||name+'|'+a+'|'+b;
  const key=(name+'|'+address).toLowerCase();
  if(byId.has(id)||seen.has(key))continue;
  // Do not silently truncate a pickup address used by dispatch.
  if((name+' · '+address).length>150)continue;
  const tags=Array.isArray(p.categories)?p.categories:[];
  const category=tags.includes(CATEGORY+'.building_materials')?'Building materials':tags.includes(CATEGORY+'.hardware_and_tools')?'Hardware & tools':tags.includes(CATEGORY+'.doityourself')?'Home improvement':'Hardware & trade supplies';
  seen.add(key);byId.set(id,{id,name,address,category,distance:Math.round(distance*100)/100});
 }
 return [...byId.values()].sort((a,b)=>a.distance-b.distance||a.name.localeCompare(b.name));
}
const recent=new Map();
function allowed(ip,now=Date.now()){
 for(const [k,v] of recent)if(now-v.start>60000)recent.delete(k);
 const v=recent.get(ip)||{start:now,count:0};
 if(v.count>=12)return false;
 v.count++;recent.set(ip,v);return true;
}
export async function handleStores(request,env=process.env,fetcher=fetch){
 if(request.method!=='POST')return json({error:'Use POST.'},405);
 const origin=request.headers.get('origin');
 if(origin&&origin!==new URL(request.url).origin)return json({error:'Invalid origin.'},403);
 if(!request.headers.get('content-type')?.includes('application/json'))return json({error:'Invalid request.'},400);
 let body;
 try{const raw=await request.text();if(raw.length>1600)throw Error();body=JSON.parse(raw)}catch{return json({error:'Invalid request.'},400)}
 const radius=body?.radius, zip=body?.zip;
 if(!RADII.includes(radius))return json({error:'Choose a valid search radius.'},400);
 const hasZip=typeof zip==='string'&&/^\d{5}$/.test(zip),hasCoords=finite(body.lat,-90,90)&&finite(body.lon,-180,180);
 if(!hasZip&&!hasCoords)return json({error:'Enter a five-digit ZIP code or use your location.'},400);
 if(!env.GEOAPIFY_API_KEY)return json({error:'Nearby store search is not connected yet. Enter your store manually.'},503);
 const ip=request.headers.get('x-forwarded-for')?.split(',')[0].trim()||'local';
 if(!allowed(ip))return json({error:'Too many searches. Try again in a minute.'},429);
 async function api(path,params){
  const u=new URL('https://api.geoapify.com/'+path);
  for(const [k,v] of Object.entries({...params,apiKey:env.GEOAPIFY_API_KEY}))u.searchParams.set(k,String(v));
  const res=await fetcher(u,{signal:AbortSignal.timeout(9000),headers:{Accept:'application/json'}});
  if(!res.ok)throw Error('directory unavailable');
  return res.json();
 }
 try{
  let lat=body.lat,lon=body.lon;
  if(hasZip){
   const g=await api('v1/geocode/search',{postcode:zip,filter:'countrycode:us',type:'postcode',limit:1,format:'json'});
   const p=g.results?.[0];
   if(!p||!finite(p.lat,-90,90)||!finite(p.lon,-180,180))return json({error:'ZIP code not found. Check it and try again.'},404);
   lat=p.lat;lon=p.lon;
  }
  lat=Math.round(lat*10000)/10000;lon=Math.round(lon*10000)/10000;
  const data=await api('v2/places',{categories:CATEGORY,filter:'circle:'+lon+','+lat+','+Math.round(radius*MILE),bias:'proximity:'+lon+','+lat,limit:LIMIT,lang:'en'});
  if(!Array.isArray(data.features))throw Error('invalid directory response');
  return json({stores:normalizeStores(data.features,lat,lon,radius),limited:data.features.length>=LIMIT,zip:hasZip?zip:null});
 }catch{return json({error:'Nearby stores are temporarily unavailable. Try again or enter a store manually.'},502)}
}
