import {parsePass,readFrames} from './store-pass.js'

const visit=document.getElementById('visit')
const icon=path=>`<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`
const check=icon('<circle cx="12" cy="12" r="9.5"/><path class="tick" d="m7.5 12 3 3 6-6"/>')
const heart=icon('<path d="M12 21 3.6 12.4C-2 6.2 6.5-.5 12 5.7 17.5-.5 26 6.2 20.4 12.4Z"/>')
const reset=icon('<path d="M3 4v6h6M3.6 10a8.6 8.6 0 1 1 1.3 7"/>')
const tag=icon('<path d="M3 4h9l9 9-8 8L3 11Z"/><circle cx="8" cy="8" r="1"/>')
let revision=0,expiry,expiresAt=0
function message(title,body,retry=false){
 visit.innerHTML='<section class="message"><small>Fitting pass</small><h1></h1><p></p></section>'
 visit.querySelector('h1').textContent=title
 visit.querySelector('p').textContent=body
 if(retry){
   const button=document.createElement('button')
   button.textContent='Try again'
   button.onclick=openPass
   visit.querySelector('section').append(button)
 }
}
function card(item,i){
 const article=document.createElement('article')
 article.className='storeFrame'
 article.setAttribute('aria-labelledby','frame'+i)
 article.innerHTML=`
   <div class="product">
     <div class="picture"></div>
     <div class="description">
       <small>${i?'Alternative':'First choice'}</small>
       <h2 id="frame${i}"></h2><p></p><span></span>
     </div>
   </div>
   <div class="steps">
     <button data-step="bring">${check}Brought</button>
     <button data-step="try">${check}Tried on</button>
     <button data-step="favourite">${heart}Favourite</button>
   </div>`
 const pic=article.querySelector('.picture')
 pic.innerHTML=tag
 if(item.studio&&item.image){
   const img=new Image()
   img.alt='';img.src=item.image
   img.onerror=()=>{pic.innerHTML=tag}
   pic.replaceChildren(img)
 }
 article.querySelector('h2').textContent=item.name
 article.querySelector('p').textContent=item.colour
 article.querySelector('.description span').textContent=item.studio?'Studio · '+item.id:'Manually entered ID'
 return article
}
function fitting(pass,frames,cloud){
 visit.innerHTML=`
   <section class="request">
     <div class="goal"><small>${cloud?'Cloud pass · Read only':'Shopper request'}</small><h1></h1></div>
     <dl><div><dt>Preferred fit</dt><dd></dd></div><div><dt>Budget</dt><dd></dd></div></dl>
   </section>
   <div class="session">
     <strong role="status"></strong>
     <button id="resetVisit">${reset}Reset</button>
   </div>
   <section class="shortlist" aria-label="Requested frames"></section>
   <aside><p>Unverified preferences. Confirm the details and frame availability with the shopper.</p><time></time></aside>`
 visit.querySelector('h1').textContent=pass.goal
 const values=visit.querySelectorAll('dd')
 values[0].textContent=pass.fit;values[1].textContent=pass.budget
 const until=new Date(pass.expires)
 const time=visit.querySelector('time')
 time.dateTime=until.toISOString()
 time.textContent='Expires '+until.toLocaleString('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})
 const status=visit.querySelector('[role=status]')
 const cards=frames.map(card)
 visit.querySelector('.shortlist').append(...cards)
 const states=frames.map(()=>0)
 let favourite=-1
 const clear=visit.querySelector('#resetVisit')
 function update(){
   const tried=states.filter(n=>n===2).length
   status.textContent=favourite<0?tried+' of '+cards.length+' tried on':'Favourite · '+frames[favourite].name
   clear.disabled=!states.some(Boolean)
   cards.forEach((el,i)=>{
     const [bring,wear,star]=el.querySelectorAll('button')
     bring.setAttribute('aria-pressed',String(states[i]>0))
     wear.setAttribute('aria-pressed',String(states[i]===2))
     star.setAttribute('aria-pressed',String(favourite===i))
     star.disabled=states[i]!==2
     el.classList.toggle('chosen',favourite===i)
   })
 }
 cards.forEach((el,i)=>{
   const [bring,wear,star]=el.querySelectorAll('button')
   function set(stage){
     states[i]=stage
     if(stage<2&&i===favourite)favourite=-1
     update()
   }
   bring.onclick=()=>set(states[i]?0:1)
   wear.onclick=()=>set(states[i]===2?1:2)
   star.onclick=()=>{favourite=favourite===i?-1:i;update()}
 })
 clear.onclick=()=>{states.fill(0);favourite=-1;update()}
 update()
}
async function openPass(){
 const token=++revision
 const hash=location.hash
 clearTimeout(expiry)
 expiresAt=0
 visit.replaceChildren()
 let pass=parsePass(hash)
 const cloud=hash.startsWith('#v2.')
 const expired=()=>{
   revision++
   expiresAt=0
   message('This pass has expired','Ask the shopper to refresh their pass in Passport, then scan the new QR code.')
 }
 const inactive=()=>message('Cloud link unavailable','This link may be invalid, revoked or expired. Ask the shopper to show a current QR code.')
 if(cloud){
   message('Opening the cloud pass…','Checking the shared link for this visit.')
   try{
     const api=await import('./passport-cloud.js')
     if(token!==revision)return
     if(!api.isCloudLink(hash))return inactive()
     if(!api.cloudAvailable())return message('Open this link online','Scan the cloud QR with a phone camera or ask the shopper for a standard QR.')
     pass=await api.redeemPass(hash)
     if(token!==revision)return
     if(!pass)return inactive()
   }catch{
     if(token===revision)message('Couldn’t check this link','Check your connection and try again. The shopper can also open Staff preview on their device.',true)
     return
   }
 }
 if(!pass)return message('Scan a fitting pass','Ask the shopper to open Passport and show their in-store QR code. Scan the entire code to see their frames.')
 if(pass.expired||pass.expires<=Date.now())return expired()
 expiresAt=pass.expires
 expiry=setTimeout(()=>{if(token===revision)expired()},Math.max(0,pass.expires-Date.now()))
 const pending=setTimeout(()=>{if(token===revision)message('Opening the pass…','Looking up the requested frames.')},450)
 try{
   const frames=await readFrames(pass.ids)
   if(token!==revision)return
   if(Date.now()>=pass.expires)return expired()
   fitting(pass,frames,cloud)
 }catch{
   if(token===revision)message('Frames couldn’t load','Check your connection and try again. You can also check the frame IDs in the shopper’s Passport.',true)
 }finally{clearTimeout(pending)}
}
window.addEventListener('hashchange',openPass)
window.addEventListener('pageshow',e=>{if(e.persisted)openPass()})
document.addEventListener('visibilitychange',()=>{
 if(!document.hidden&&expiresAt&&Date.now()>=expiresAt)openPass()
})
openPass()
