import {esc,icon} from './ui.js'
import {goals,fits,budgets,isRef,studioId,life,passLink,validPass} from './store-pass.js'
import {chip,securityLines} from './insignia.js'
const slot='refit.visit.v1'
const trim=v=>typeof v==='string'?v.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,24):''
export function storedProfile(ctx){
 let p=ctx.visit
 if(!p)try{p=JSON.parse(localStorage.getItem(slot))}catch{}
 if(!validPass(p)||!Number.isSafeInteger(p.expires)||p.expires>Date.now()+life+300000)return null
 return {...p,nickname:trim(p.nickname)}
}
const options=(items,n)=>items.map((v,i)=>`<option value="${i}" ${i===n?'selected':''}>${esc(v)}</option>`).join('')
export function openVisit(ctx,requested,refresh){
 const dlg=document.querySelector('dialog'),$=s=>dlg.querySelector(s)
 if(dlg.open)return
 const catalogue=[{id:'sienna',name:'Sienna',colour:'Honey tortoiseshell'},...ctx.photoFrames]
 const favourites=ctx.favourites.map(x=>x.key).filter(studioId)
 const current=()=>storedProfile(ctx)
 const before=current()
 let ids=[...(requested||before?.ids||[...new Set(favourites)].slice(0,2))]
 if(ids.length===0)ids=['']
 if(ids.length===1)ids.push('-')
 let state={nickname:before?.nickname||'',goal:before?.goal??0,fit:before?.fit??0,budget:before?.budget??0}
 const frame=id=>catalogue.find(f=>f.id===id)
 const refName=id=>frame(id)?.name||('Product '+id.slice(1))
 const mini=id=>{
   const f=frame(id)
   return f?`<img alt="" src="assets/front/${f.id}.webp">`:`<span class="visitPid">${isRef(id)?'PID':'+'}</span>`
 }
 dlg.classList.add('visitDialog')
 const close=()=>dlg.close()
 dlg.addEventListener('close',()=>{
   if(!dlg.classList.contains('visitDialog'))return
   dlg.classList.remove('visitDialog');dlg.replaceChildren()
   if(document.querySelector('#visitCaption'))refresh?.()
 },{once:true})
 const shell=(caption,body)=>{
   dlg.innerHTML=`<div class="visitHead"><span>${chip} RE:FIT &nbsp; / &nbsp; ${caption}</span><button type="button" id="endVisit" aria-label="Close Passport">${icon('x')}</button></div>${body}`
   $('#endVisit').onclick=close
   if(!dlg.open)dlg.showModal()
   dlg.scrollTop=0
   const h=$('h2');if(h){h.tabIndex=-1;h.focus({preventScroll:true})}
 }
 function line(id,i){
   const f=frame(id),other=!f&&id!=='-'
   return `<div class="visitChoice">
    <div class="visitMini">${mini(id)}</div>
    <div><label for="visitFrame${i}">${i?'Alternative':'First choice'}</label>
    <select id="visitFrame${i}">${i?'<option value="-" '+(id==='-'?'selected':'')+'>No second frame</option>':''}
    ${other&&!id?'<option value="" selected>Choose a frame or enter a PID</option>':''}
    ${catalogue.map(o=>`<option value="${o.id}" ${id===o.id?'selected':''}>${esc(o.name)} · ${esc(o.colour)}</option>`).join('')}
    <option value="pid" ${other&&id?'selected':''}>Enter a product ID</option></select>
    <input id="visitPid${i}" type="text" inputmode="numeric" autocomplete="off" maxlength="9" pattern="[1-9][0-9]{3,8}" placeholder="4–9 digit product ID" aria-label="Product ID ${i+1}" ${other?'':'hidden'} value="${isRef(id)&&!f?id.slice(1):''}"></div></div>`
 }
 function edit(){
  shell('Store visit',`<form id="visitForm">
    <h2>Take your picks to store.</h2>
    <p>Tell the team what you want to try. The first frame gets priority.</p>
    <div class="visitFields"><label>Profile nickname · local only<input id="visitName" maxlength="24" placeholder="Optional" autocomplete="off" value="${esc(state.nickname)}"></label>
    <label>Visit goal<select id="visitGoal">${options(goals,state.goal)}</select></label></div>
    <div class="visitChoices"></div>
    <div class="visitFields"><label>Fit preference<select id="visitFit">${options(fits,state.fit)}</select></label>
    <label>Budget<select id="visitBudget">${options(budgets,state.budget)}</select></label></div>
    <label class="visitRemember"><input id="visitRemember" type="checkbox" ${before&&!ctx.visit?'checked':''}> Remember this profile and shortlist on this device</label>
    <p class="visitPrivacy">Anyone with the code can see the choices, goal, fit and budget. Your name, photos and prescription stay out of the QR. Valid for seven days.</p>
    <div class="visitError" role="alert"></div>
    <div class="visitActions"><button class="primary" id="makePass">Create store QR →</button>${current()?'<button id="deleteVisit" type="button" class="under">Delete profile</button>':''}</div>
  </form>`)
  function choices(){
    $('.visitChoices').innerHTML=`${line(ids[0],0)}<button type="button" id="swapVisit" aria-label="Swap frame priority" title="Swap first choice" ${ids[1]==='-'?'disabled':''}>⇅</button>${line(ids[1],1)}`
    $('#swapVisit').onclick=()=>{ids.reverse();choices();$('#swapVisit').focus()}
    for(const i of [0,1]){
      const select=$('#visitFrame'+i),pid=$('#visitPid'+i)
      select.onchange=()=>{
        const isPid=['','pid'].includes(select.value)
        ids[i]=isPid?'':select.value;pid.value='';pid.hidden=!isPid
        select.closest('.visitChoice').querySelector('.visitMini').innerHTML=mini(ids[i])
        $('#swapVisit').disabled=ids[1]==='-'
        if(isPid)pid.focus()
      }
      pid.oninput=()=>ids[i]=pid.value?'p'+pid.value:''
    }
  }
  choices()
  if($('#deleteVisit'))$('#deleteVisit').onclick=()=>{
    if(!confirm('Remove the profile and saved shortlist from this device? Shared codes remain readable until expiry.'))return
    try{localStorage.removeItem(slot)}catch{$('.visitError').textContent='Could not clear saved data. Check your storage settings.';return}
    ctx.visit=null;close()
  }
  $('#visitForm').onsubmit=e=>{
    e.preventDefault()
    state={nickname:trim($('#visitName').value),goal:+$('#visitGoal').value,fit:+$('#visitFit').value,budget:+$('#visitBudget').value}
    const p={...state,ids:ids.filter(id=>id!=='-'),expires:Date.now()+life}
    if(!validPass(p)){$('.visitError').textContent='Choose one or two distinct frames. For an upload, enter its product ID or select a catalogue frame.';return}
    const remember=$('#visitRemember').checked
    ctx.visit=p
    try{
      if(remember){localStorage.setItem(slot,JSON.stringify(p));ctx.visit=null}
      else localStorage.removeItem(slot)
    }catch{pass(p,'Storage unavailable. This pass is only in this tab. Older saved data may remain.');return}
    pass(p)
  }
 }
 async function pass(p,warning=''){
   if(p.expires<=Date.now()){edit();$('.visitError').textContent='Your pass expired. Confirm these choices to issue a new one.';return}
   const url=passLink(p),until=new Date(p.expires).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})
   const lines=p.ids.map((id,i)=>`<div class="visitItem">${mini(id)}<div><small>${i?'Alternative':'First choice'}</small><strong>${esc(refName(id))}</strong><span>${esc(frame(id)?.colour||'Confirm in store')}</span></div></div>`).join('')
   shell('Eyewear Passport',`<div class="visitTicket">
   <div class="visitStub">${securityLines}<div class="visitKicker">IN-STORE SHORTLIST</div><h2>${p.nickname?esc(p.nickname)+'’s picks':'Your picks'}</h2>
   ${lines}<div class="visitAsk"><b>${goals[p.goal]}</b><span>${fits[p.fit]} · ${budgets[p.budget]}</span></div></div>
   <div class="visitCode"><div id="visitQr" aria-live="polite">Preparing code…</div><b>Scan at the store</b><span>Valid until ${until}</span></div></div>
   <p class="visitPrivacy">${warning||(ctx.visit?'This tab only.':'Profile saved on this device.')} Ask staff to scan with a phone camera. Opens online. Anyone with the code can view these choices. Stock and fit need confirmation.</p>
   <div class="visitActions"><button class="primary" id="viewStaff">Staff preview →</button><button class="outline" id="copyVisit">Copy link</button><button class="under" id="editVisit">Edit profile</button></div><div class="visitStatus" role="status"></div>`)
   $('#editVisit').onclick=()=>{state=p;ids=[...p.ids];if(ids.length===1)ids.push('-');edit();$('#visitRemember').checked=!ctx.visit}
   $('#viewStaff').onclick=()=>{
    shell('Staff preview',`<div class="visitPreview"><button class="under" id="backPass">← Back to QR</button><iframe title="Staff view of your frame choices" src="store.html${new URL(url).hash}"></iframe></div>`)
    $('#backPass').onclick=()=>pass(p,warning)
   }
   $('#copyVisit').onclick=async()=>{
     const status=$('.visitStatus')
     try{await navigator.clipboard.writeText(url);status.textContent='Store link copied.'}
     catch{status.innerHTML='<input aria-label="Store link" readonly>';const field=status.firstChild;field.value=url;field.select()}
   }
   const box=$('#visitQr')
   try{const {qrSvg}=await import('./assets/qr.js');if(box.isConnected)box.innerHTML=qrSvg(url)}
   catch{box.textContent='QR unavailable. Use Copy link or Staff preview.'}
 }
 if(!requested&&before)pass(before)
 else edit()
}
