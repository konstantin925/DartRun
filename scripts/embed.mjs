import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {extname} from 'node:path';
const mime={'.css':'text/css','.html':'text/html','.js':'text/javascript','.webp':'image/webp','.woff':'font/woff','.txt':'text/plain'};
const files={};
for(const f of readdirSync('public',{recursive:true,withFileTypes:true})){
 if(!f.isFile())continue;
 const file=f.parentPath+'/'+f.name;
 const type=mime[extname(file)];
 if(!type)throw new Error('Unexpected public file '+file);
 files[file.slice('public'.length)]=[type,readFileSync(file).toString('base64')];
}
const driver=readFileSync('worker/driver.js','utf-8').replace('export async function driverRequest','async function driverRequest');
const main=readFileSync('worker/index.js','utf-8').replace("import {driverRequest} from './driver.js';",()=>`const driverRequest=(()=>{${driver}\nreturn driverRequest})();`);
writeFileSync('dist/server/index.js',main+'\nconst assets='+JSON.stringify(files)+';\n')
