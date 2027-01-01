'use strict';
// Stripe-hosted test checkout; card details never touch DartRun.
const stripeStorage='dartrun-stripe-tests-v1';
function paymentTests(){try{return JSON.parse(localStorage.getItem(stripeStorage)||'[]').filter(x=>x&&typeof x.token==='string')}catch{return []}}
function savePaymentTests(items){localStorage.setItem(stripeStorage,JSON.stringify(items.slice(0,30)))}
function newPaymentToken(){return Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('')}
async function stripeCall(body){
 const r=await fetch('/api/payments',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'});
 const j=await r.json().catch(()=>({error:'Stripe test service is not available on this deployment.'}));
 if(!r.ok)throw Error(j.error||'Unable to reach test checkout.');return j
}
async function paymentCustomer(){return (await customerIdentity())?.id||null}
async function customerIdentity(){
 const r=await fetch('/api/accounts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({act:'identity'}),cache:'no-store'});
 const j=await r.json().catch(()=>({error:'Customer account service unavailable.'}));
 if(!r.ok)throw Error(j.error||'Please sign in again.');
 return j.customer||null;
}
function stripeOrder(r){return {type:r.type,load:r.load,shop:!!r.shop,asap:r.when==='ASAP',parts:r.parts?.map(p=>({sku:p.product?.sku||'',qty:p.qty}))||[],details:{returnType:r.returnType,correctItem:r.correctItem,exchangeRef:r.exchangeRef,pickup:r.pickup,site:r.site,notes:r.notes,instructions:r.instructions,contactName:r.contactName,contactPhone:r.contactPhone,contactEmail:r.contactEmail,when:r.when,deliverBy:r.deliverBy,ticket:r.ticket,items:r.items,...(r.returnPhoto?{returnPhoto:r.returnPhoto}:{}),parts:r.parts?.map(p=>({name:partDescription(p)}))||[]}}}
async function startStripe(kind,order,confirmedTotal,button,expectedAccount=null){
 button.disabled=true;
 try{
  const account=await paymentCustomer();
  if(expectedAccount&&account!==expectedAccount)throw Error('Your sign-in changed. Sign in again and review your order.');
  const key=kind==='pro'?'pro':Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(order)))),x=>x.toString(16).padStart(2,'0')).join('');
  const records=paymentTests();
  // Reuse the token on retries, including a network failure after Stripe created the session.
  let record=records.find(x=>(x.account??null)===account&&x.key===key&&['creating','open'].includes(x.state));
  if(!record){record={kind,key,account,token:newPaymentToken(),state:'creating',at:Date.now()};records.unshift(record);savePaymentTests(records)}
  const s=await stripeCall({act:'create',fromAccount:!!expectedAccount,kind,order,confirmedTotal,token:record.token});
  Object.assign(record,{id:s.id,state:'open'});savePaymentTests(records);
  location.assign(s.url)
 }catch(e){notify(e.message);button.disabled=false}
}
async function attachStripeCheckout(r){
 const root=$('#stripeCheckout');if(!root)return;
 const o=stripeOrder(r);
 const missing=o.shop?o.parts.map((p,i)=>p.sku?null:i).filter(i=>i!==null):[];
 if(!missing.length)return quoteStripe(r,o,root);
 root.innerHTML='<div class="rule"><b>Estimate unlisted items</b><p>Enter the price of one item before tax. We’ll multiply by quantity and include a 15% allowance for tax and price changes.</p>'+
 missing.map(i=>'<label>'+esc(o.details.parts[i].name)+' × '+o.parts[i].qty+' · Price each ($)<input inputmode="decimal" type="text" maxlength="7" placeholder="0.00" autocomplete="off"></label>').join('')+
 '</div><div role="status"></div>';
 const inputs=Array.from(root.querySelectorAll('input')),status=root.querySelector('[role=status]');
 let pending;
 function update(){
  clearTimeout(pending);
  status.innerHTML='<button type="button" class="primary wide" disabled>Authorize payment</button>';
  const values=inputs.map(input=>input.value.trim());
  if(values.some(v=>!/^[0-9]{1,4}(?:[.][0-9]{1,2})?$/.test(v)||Number(v)<=0)){
   status.insertAdjacentHTML('afterbegin','<small>Enter a positive price for each item to see your authorization total.</small>');return;
  }
  missing.forEach((i,j)=>o.parts[i].unitEstimate=Math.round(Number(values[j])*100));
  const box=document.createElement('div');box.textContent='Calculating authorization…';status.replaceChildren(box);
  pending=setTimeout(()=>quoteStripe(r,o,box),300);
 }
 root.oninput=update;
 root.onkeydown=e=>{if(e.key==='Enter'&&inputs.includes(e.target))e.preventDefault()};
 update();
}
async function quoteStripe(r,o,section){
 try{
  const q=await stripeCall({act:'quote',order:{type:o.type,load:o.load,shop:o.shop,asap:o.asap,parts:o.parts}});
  if(!section.isConnected)return;
  if(q.tier!==r.type||q.service!==r.fee*100||q.load.count!==r.load.count)throw Error('Your delivery tier or price has changed. Edit the order and review the corrected total before authorizing.');
  section.innerHTML='<div class="rule"><b>Secure checkout · Test mode</b><p>Authorize to submit the order to DartRun dispatch. No real charges or deliveries. '+(r.returnType?'One delivery fee. Any merchandise refund or difference is settled with the store.':q.materials?'Material estimate '+dollars(q.materials)+'; 15% allowance for supplier tax and price changes.':'Store order is paid separately.')+'</p><div class="row"><span>Maximum temporary authorization</span><strong>'+dollars(q.total)+'</strong></div><small>Final charge is the delivery fee plus the actual receipt (if applicable), up to this amount. The unused hold is released.</small></div><button type="button" class="primary wide" id="stripePay">Authorize '+dollars(q.total)+' (test)</button>';
  section.querySelector('button').onclick=e=>{if(r.deliverBy&&r.deliverBy<=Date.now()){notify('Choose a new delivery time.');return}startStripe('order',o,q.total,e.currentTarget,typeof runOwner!=='undefined'?runOwner:null)}
 }catch(e){if(section.isConnected)section.textContent=e.message+' No order has been submitted. Edit the order and try again.'}
}
async function refreshStripe(record){
 if(!record.id)return;
 const account=await paymentCustomer();if((record.account??null)!==account)throw Error('Sign in to the account that placed this order.');
 const status=await stripeCall({act:'status',id:record.id,token:record.token});
 const items=paymentTests(),entry=items.find(x=>x.token===record.token);
 if(entry){entry.state=status.status;entry.result=status;savePaymentTests(items)}
 return status
}
function stripeDescription(r){
 const s=r.result;
 if(!s)return 'Checkout not yet verified';
 if(s.kind==='pro')return 'Subscription status: '+s.status+' · $49.99/month (test)';
 if(s.status==='requires_capture')return 'Authorized '+dollars(s.authorized)+' · waiting for capture';
 if(s.status==='succeeded')return 'Captured '+dollars(s.captured)+' (test)';
 return 'Payment status: '+s.status
}
async function showStripeTests(){
 let account;try{account=await paymentCustomer()}catch(e){notify(e.message);return}
 const records=paymentTests().filter(r=>(r.account??null)===account);
 popup('Stripe test payments', '<p class="muted">Stripe test activity only. Test orders may notify the driver when dispatch is configured. No real deliveries or Pro benefits are activated. Use the Stripe test dashboard to verify receipts, capture or cancel authorizations.</p>'+
 records.filter(r=>r.id).map((r,i)=>'<div class="rule"><b>'+ (r.kind==='pro'?'DartRun Pro':'Delivery authorization')+'</b><p>'+esc(stripeDescription(r))+'</p><button class="text" type="button" data-stripe-refresh="'+i+'">Refresh status</button></div>').join('')+
 '<button type="button" class="primary wide" id="stripePro">Try Pro · $49.99/month</button>');
 $('#stripePro').onclick=e=>startStripe('pro',null,null,e.currentTarget);
 all('[data-stripe-refresh]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{await refreshStripe(records.filter(r=>r.id)[Number(b.dataset.stripeRefresh)]);showStripeTests()}catch(e){notify(e.message);b.disabled=false}})
}
async function stripeReturn(){
 const params=new URLSearchParams(location.search),id=params.get('stripe_session');
 if(!id&&!params.has('stripe_cancel'))return;
 history.replaceState(null,'',location.pathname+location.hash);
 if(params.has('stripe_cancel')){notify('Stripe checkout canceled. No payment confirmed.');showStripeTests();return}
 const record=paymentTests().find(x=>x.id===id);
 if(!record){notify('Checkout reference not found in this browser. Verify in Stripe.');return}
 try{
  const result=await refreshStripe(record);
  if(record.kind==='order'&&['requires_capture','succeeded'].includes(result.status)){
   if(record.account){location.replace('/account.html?next=tracking&ordered='+encodeURIComponent(result.orderRef||''));return}
   popup('Order submitted','<p>Your test authorization succeeded. The order has been sent to dispatch. Guest orders are not saved to an account.</p><button class="primary wide" data-act="close">Done</button>');return;
  }
  showStripeTests();
 }catch(e){notify(e.message);showStripeTests()}
}


