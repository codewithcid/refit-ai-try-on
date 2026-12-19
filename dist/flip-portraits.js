import {icon,esc} from './ui.js'

// All three crops have the same pixel coordinates. Keep a single canvas
// and replace its pixels synchronously so the eyes never drift on a flip.
export function flipPortraits(images,names,active,original,choose,release){
 const dialog=document.querySelector('dialog')
 const keys=['a','b','original']
 const labels=[...names,'Original']
 dialog.classList.add('flipPortraits')
 dialog.setAttribute('aria-label','Flip between looks')
 dialog.innerHTML=`
   <button id="flipStage" aria-label="Switch to the other frame" aria-describedby="flipHint">
     <canvas width="${images[0].width}" height="${images[0].height}"></canvas>
   </button>
   <div id="flipLabel" role="status" aria-atomic="true"></div>
   <button id="closeFlip" aria-label="Close comparison">${icon('x',21)}</button>
   <div class="flipDock">
     <div class="flipChoices" role="group" aria-label="Select a portrait">
       ${keys.map((key,i)=>`<button data-flip="${key}" aria-keyshortcuts="${key[0].toUpperCase()}" title="${esc(labels[i])}">
         ${i<2?`<b>${key.toUpperCase()}</b>`:''}<span>${esc(labels[i])}</span>
       </button>`).join('')}
     </div>
     <div id="flipHint"><span>Tap or swipe to switch frames</span><span>Click the portrait to switch · A / B for frames · O for original</span></div>
   </div>`
 const stage=dialog.querySelector('#flipStage')
 const label=dialog.querySelector('#flipLabel')
 const controls=dialog.querySelector('.flipChoices')
 const buttons=Array.from(controls.querySelectorAll('button'))
 const brush=stage.querySelector('canvas').getContext('2d')
 let index=-1,anchor,swiped=false
 function select(i){
   if(index===i)return
   index=i
   brush.globalCompositeOperation='copy'
   brush.drawImage(images[i],0,0)
   controls.style.setProperty('--look',i)
   buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)))
   label.textContent=i===2?'Original photo':keys[i].toUpperCase()+'  /  '+labels[i]
   if(i<2){active=i;choose(i)}
 }
 const flip=()=>select(1-active)
 buttons.forEach((b,i)=>b.onclick=()=>select(i))
 stage.onclick=e=>{if(!swiped||!e.detail)flip();swiped=false}
 stage.onpointerdown=e=>{
   if(!e.isPrimary||e.button!==0)return
   swiped=false;anchor={x:e.clientX,y:e.clientY}
   stage.setPointerCapture(e.pointerId)
 }
 stage.onpointercancel=()=>{anchor=null}
 stage.onpointerup=e=>{
   if(!e.isPrimary||!anchor)return
   const dx=e.clientX-anchor.x,dy=e.clientY-anchor.y
   anchor=null
   swiped=Math.hypot(dx,dy)>20
   if(Math.abs(dx)>30&&Math.abs(dx)>Math.abs(dy))flip()
 }
 const keydown=e=>{
   if(e.altKey||e.ctrlKey||e.metaKey)return
   const i=({a:0,b:1,o:2,arrowleft:0,arrowright:1})[e.key.toLowerCase()]
   if(i!==undefined){e.preventDefault();select(i)}
 }
 function cleanup(){
   dialog.removeEventListener('keydown',keydown)
   dialog.removeEventListener('close',cleanup)
   dialog.classList.remove('flipPortraits')
   dialog.removeAttribute('aria-label')
   if(dialog.contains(stage))dialog.replaceChildren()
   release()
 }
 const close=()=>{dialog.close();cleanup()}
 dialog.querySelector('#closeFlip').onclick=close
 dialog.addEventListener('keydown',keydown)
 dialog.addEventListener('close',cleanup)
 select(original?2:active)
 dialog.showModal()
 return ()=>{if(dialog.contains(stage))close()}
}
