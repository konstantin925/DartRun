import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
export function memoryDB(){
 const db=new DatabaseSync(':memory:');
 db.exec(readFileSync('drizzle/0001_driver_runs.sql','utf8'));
 db.exec(readFileSync('drizzle/0000_gps.sql','utf8'));
 return {prepare(sql){const q=db.prepare(sql);return {bind(...v){return {first:()=>q.get(...v),run:()=>({meta:q.run(...v)})}}}},batch:arr=>arr.map(x=>x.run())}
}
