'use strict';
let returnPhotoUrl='';
async function prepareReturnDraft(r){
 if(!r.returnType)return r;
 const file=document.getElementById('returnPhoto').files[0];if(!file)return r;
 if(!/^image\/(jpeg|png|webp)$/.test(file.type)||file.size>5*1024*1024)throw Error('Choose a JPG, PNG or WebP photo under 5 MB.');
 const raw=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onerror=()=>reject(Error('Could not read that photo.'));reader.onload=()=>resolve(reader.result);reader.readAsDataURL(file)});
 const img=await new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(Error('Could not process that photo.'));image.src=raw});
 let scale=Math.min(1,900/img.width,900/img.height),canvas=document.createElement('canvas');
 const ctx=canvas.getContext('2d');let data='';
 for(let attempt=0;attempt<8;attempt++){
  canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));ctx.drawImage(img,0,0,canvas.width,canvas.height);
  data=canvas.toDataURL('image/jpeg',attempt<3?.58:.46);
  if(data.length<=43000)break;
  scale*=.78;
 }
 if(data.length>43000)throw Error('That photo could not be compressed small enough. Please choose a simpler image.');
 return {...r,returnPhoto:{type:'image/jpeg',data}};
}
