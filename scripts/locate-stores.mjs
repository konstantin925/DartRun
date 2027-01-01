// Build once per deployment. Send only public business addresses to Census.
import rows from '../server/metro.js';
import {writeFileSync} from 'node:fs';
const csv=rows.map(([,address],i)=>{
 const [street,city,stateZip]=address.split(', ');
 return [i,street.replace(/ (?:#|Suite |Ste |Unit ).*$/i,''),city,'CO',stateZip.slice(-5)].join(',');
}).join('\n');
try {
 const body=new FormData();
 body.set('addressFile',new Blob([csv+'\n'],{type:'text/csv'}),'stores.csv');
 body.set('benchmark','4');
 const response=await fetch('https://geocoding.geo.census.gov/geocoder/locations/addressbatch',{method:'POST',body,signal:AbortSignal.timeout(25000)});
 if(!response.ok)throw Error('Census HTTP '+response.status);
 for(const line of (await response.text()).split(/\r?\n/)){
  const id=line.match(/^"?(\d+)"?,/)?.[1];
  const match=line.match(/"(-10[45]\.\d+),\s*(39\.\d+)"/);
  if(!match||!rows[id]||rows[id].length>2||!line.includes('Match'))continue;
  rows[id].push(Number(match[2]),Number(match[1]));
 }
} catch(err){console.warn('Using bundled store locations.',err.message)}
const mapped=rows.filter(r=>r.length===4);
console.log('Denver metro locations:',mapped.length);
writeFileSync('server/metro.js','export default '+JSON.stringify(mapped)+';\n');
