'use strict';
let returnPhotoUrl='';
async function prepareReturnDraft(r){
 if(!r.returnType)return r;
 const file=document.getElementById('returnPhoto').files[0];if(!file)return r;
 if(!/^image\/(jpeg|png|webp)$/.test(file.type)||file.size>5*1024*1024)throw Error('Choose a JPG, PNG or WebP photo under 5 MB.');
 const raw=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onerror=()=>reject(Error('Could not read that photo.'));reader.onload=()=>resolve(reader.result);reader.readAsDataURL(file)});
 const img=await new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(Error('Could not process that photo.'));image.src=raw});
 const scale=Math.min(1,1400/img.width,1400/img.height),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
 const data=canvas.toDataURL('image/jpeg',.72);if(data.length>850000)throw Error('That photo is too large. Please choose a smaller image.');
 return {...r,returnPhoto:{type:'image/jpeg',data}};
}
