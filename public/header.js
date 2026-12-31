"use strict";
// A native disclosure provides keyboard and touch support without a modal.
(() => {
 const more=document.getElementById('headMore');
 if(!more)return;
 const summary=more.querySelector('summary');
 document.addEventListener('click',e=>{
  if(more.open&&(!more.contains(e.target)||e.target.closest('.head-menu a,.head-menu button')))more.open=false;
 });
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&more.open){more.open=false;summary.focus()}
 });
 window.addEventListener('hashchange',()=>{more.open=false});
})();
