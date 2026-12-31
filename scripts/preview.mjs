import {createServer} from 'node:http';
import {readFileSync,existsSync,statSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {handlePayments} from '../server/payments.js';
import api from '../worker/index.js';
import {memoryDB} from './local-db.mjs';
const env={DB:memoryDB()};
const args=process.argv,port=Number(process.env.PORT||(args.includes('--port')&&args[args.indexOf('--port')+1])||4173);
createServer(async(req,res)=>{
 const u=new URL(req.url,'http://localhost');
 if(u.pathname==='/driver')u.pathname='/driver.html';
 if(u.pathname==='/api/payments'){
  const parts=[];for await(const chunk of req)parts.push(chunk);
  const r=await handlePayments(new Request('http://localhost:'+port+u.pathname,{method:req.method,headers:req.headers,...(req.method==='POST'?{body:Buffer.concat(parts)}:{})}));
  res.writeHead(r.status,Object.fromEntries(r.headers));res.end(await r.text());return
 }
 if(['/api/gps','/api/driver'].includes(u.pathname)){
  const parts=[];for await(const chunk of req)parts.push(chunk);
  const r=await api.fetch(new Request(u,{method:'POST',headers:{...req.headers,'oai-authenticated-user-id':'local-test'},body:Buffer.concat(parts)}),env);
  res.writeHead(r.status,Object.fromEntries(r.headers));res.end(await r.text());return
 }
 const path=resolve('public','.'+(u.pathname==='/'?'/index.html':u.pathname));
 if(!path.startsWith(resolve('public')+'/')||!existsSync(path)||!statSync(path).isFile()){res.writeHead(404);res.end();return}
 res.setHeader('Content-Type',({'.html':'text/html','.css':'text/css','.js':'text/javascript','.webp':'image/webp','.woff':'font/woff'})[extname(path)]||'text/plain');
 res.end(readFileSync(path))
}).listen(port,'0.0.0.0');
