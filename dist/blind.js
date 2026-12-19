import {checkedImage} from './collection.js'
import {read} from './try-render.js'

// The only review data retained across routes is a set of session counters.
const empty=()=>({total:0,refit:0,reference:0,tie:0,noMatch:0,reject:0})
let counts=empty(),resetActive,session=0
export const blindSummary=()=>({...counts})
export function clearBlind(){
 counts=empty()
 session++
 resetActive?.()
}

const choices={a:'Look A',b:'Look B',tie:'Tie',noMatch:'No match',reject:'Reject both'}
// Give each pair one ballot, independent of the order of past trials.
export function blindBallot(first=crypto.getRandomValues(new Uint8Array(1))[0]&1){
 const epoch=session
 const order=Object.freeze(first?[1,0]:[0,1])
 let voted=false
 return {
   order,
   vote(choice){
     if(epoch!==session||voted||typeof choice!=='string'||!Object.hasOwn(choices,choice))return false
     voted=true
     const winner=choice==='a'?order[0]:choice==='b'?order[1]:null
     counts[winner===null?choice:winner?'reference':'refit']++
     counts.total++
     return true
   }
 }
}

// Paint to identically sized, anonymous canvases. File names, metadata,
// original dimensions and source-specific URLs never appear in the ballot.
function paint(canvas,image,full,close=false){
 const {width:w,height:h}=image
 const side=canvas.width,g=canvas.getContext('2d')
 const scale=(close?1.65:1)*side/(full?Math.max(w,h):Math.min(w,h))
 g.fillStyle='#edeae4';g.fillRect(0,0,side,side)
 g.imageSmoothingQuality='high'
 g.drawImage(image,(side-w*scale)/2,(side-h*scale)*(full?.5:.36),w*scale,h*scale)
}

export function mountBlind(container){
 const host=document.createElement('div')
 host.className='rfBlind'
 container.replaceChildren(host)
 let images=[null,null],stage,closed=false,revision=0
 const origin=['RE:FIT','Reference']
 const find=s=>host.querySelector(s)
 function release(){
   revision++
   for(const image of images)if(image)image.width=0
   images=[null,null]
   if(stage){
     stage.close()
     stage.remove()
     stage=null
   }
   host.replaceChildren()
 }
 function setup(focus=false){
   if(closed)return
   release()
   const version=revision
   const pending=[0,0]
   host.innerHTML=`<div class="blindSetup">
     <div class="blindKicker">Local review · Setup</div>
     <h2 tabindex="-1">Blind realism check</h2>
     <p>Choose two single portraits with the same framing. Remove labels and watermarks that could give away the source.</p>
     <div class="blindPair">${origin.map((name,i)=>`<div>
       <input hidden type="file" accept="image/jpeg,image/png,image/webp" aria-label="${name} result">
       <button type="button" class="blindUpload" aria-label="Choose ${name} result">
         <span class="blindSample" aria-hidden="true">+</span>
         <b>${name} result</b><span>Choose image</span>
       </button></div>`).join('')}</div>
     <p class="blindNote">JPEG, PNG or WebP · Up to 12 MB each. Images stay in this tab and are discarded when you finish or leave.</p>
     <div class="blindError" role="alert"></div>
     <label class="blindCheck"><input type="checkbox"> Both results use the same portrait and frame SKU. I have permission to show them.</label>
     <div class="blindActions"><button type="button" class="blindMain" disabled>Prepare handoff →</button>
       <button type="button" class="blindLink" hidden>Remove images</button></div>
     <details class="blindStats"><summary>Session votes · ${counts.total}</summary>
       <p>RE:FIT ${counts.refit} &nbsp; Reference ${counts.reference} &nbsp; Ties ${counts.tie} &nbsp; No match ${counts.noMatch} &nbsp; Both rejected ${counts.reject}</p>
       <p>Only anonymous totals enter the evidence export. These are local reviews, separate from the pilot decision.</p>
     </details>
   </div>`
   const check=find('.blindCheck input'),start=find('.blindMain'),remove=find('.blindLink')
   function sync(){
     start.disabled=!images.every(Boolean)||!check.checked
     remove.hidden=!images.some(Boolean)&&!pending.some(Boolean)
   }
   check.onchange=sync
   remove.onclick=()=>setup(true)
   host.querySelectorAll('.blindUpload').forEach((button,i)=>{
     const picker=button.previousElementSibling
     button.onclick=()=>picker.click()
     picker.onchange=async()=>{
       const file=picker.files[0]
       picker.value=''
       if(!file)return
       const ticket=++pending[i]
       const preview=button.querySelector('.blindSample'),label=button.lastElementChild
       if(images[i])images[i].width=0
       images[i]=null
       check.checked=false
       preview.textContent='…';label.textContent='Checking image'
       find('.blindError').textContent=''
       sync()
       try{
         const image=await read(await checkedImage(file))
         if(version!==revision||ticket!==pending[i]){image.width=0;return}
         images[i]=image
         const thumb=document.createElement('canvas')
         thumb.width=thumb.height=280
         paint(thumb,image,false)
         preview.replaceChildren(thumb)
         label.textContent='Replace image'
         button.setAttribute('aria-label','Replace '+origin[i]+' result')
       }catch{
         if(version!==revision||ticket!==pending[i])return
         preview.textContent='+';label.textContent='Choose image'
         button.setAttribute('aria-label','Choose '+origin[i]+' result')
         find('.blindError').textContent='Could not open the '+origin[i]+' result. Try a smaller, valid JPEG, PNG or WebP.'
       }
       sync()
     }
   })
   start.onclick=()=>{
     if(!closed&&version===revision&&check.checked&&images.every(Boolean))handoff()
   }
   if(focus)find('h2').focus()
 }
 function handoff(){
   revision++
   host.replaceChildren()
   const dialog=stage=document.createElement('dialog')
   dialog.className='rfBlind blindStage'
   dialog.setAttribute('aria-labelledby','blindTitle')
   document.body.append(dialog)
   const $=s=>dialog.querySelector(s)
   const finish=()=>{if(stage===dialog)setup(true)}
   dialog.oncancel=e=>{e.preventDefault();finish()}
   dialog.onclose=finish
   dialog.innerHTML=`<div class="blindWelcome">
     <div class="blindKicker">Blind realism check</div>
     <h2 id="blindTitle" tabindex="-1" autofocus>Pass to the reviewer</h2>
     <p>The two sources are hidden. View the pair in random order and record one decision. You can reveal the sources afterwards.</p>
     <div class="blindActions"><button type="button" class="blindMain">Begin review →</button>
       <button type="button" class="blindLink">Cancel and discard</button></div></div>`
   $('.blindLink').onclick=finish
   $('.blindMain').onclick=()=>{
     if(stage!==dialog)return
     const ballot=blindBallot()
     dialog.innerHTML=`<div class="blindReview">
       <div class="blindTools"><div class="blindKicker">Blind realism check</div><button class="blindLink" type="button">Exit and discard</button></div>
       <h2 id="blindTitle" tabindex="-1">Which looks more realistic?</h2>
       <p>Compare where the frames sit, how the light falls and whether the face looks natural.</p>
       <div class="blindPair">${['A','B'].map(letter=>`<figure>
         <canvas width="1024" height="1024" role="img" aria-label="Look ${letter}"></canvas>
         <figcaption>${letter}</figcaption></figure>`).join('')}</div>
       <div class="blindZoom"><button type="button" aria-pressed="false">Show full images</button><button type="button" aria-pressed="false">Closer look</button></div>
       <form><fieldset><legend>Choose one outcome</legend>
         <div class="blindOptions">${Object.entries(choices).map(([key,name])=>`<label><input type="radio" name="vote" value="${key}" required><span>${name}</span></label>`).join('')}</div>
         <p class="blindNote">Tie means both look equally convincing. Choose No match for different people or frames. Reject both if neither looks realistic.</p>
       </fieldset><button class="blindMain" disabled>Record decision</button></form>
     </div>`
     $('.blindTools button').onclick=finish
     const views=dialog.querySelectorAll('canvas'),zooms=dialog.querySelectorAll('.blindZoom button')
     let mode=-1
     const draw=()=>views.forEach((c,i)=>paint(c,images[ballot.order[i]],mode===0,mode===1))
     draw()
     zooms.forEach((button,index)=>button.onclick=()=>{
       mode=mode===index?-1:index
       draw()
       zooms.forEach((b,i)=>b.setAttribute('aria-pressed',String(mode===i)))
     })
     const form=$('form')
     form.onchange=()=>{form.querySelector('button').disabled=false}
     form.onsubmit=e=>{
       e.preventDefault()
       const choice=form.elements.vote.value
       if(stage!==dialog||!ballot.vote(choice))return
       $('.blindTools button').textContent='Finish'
       const done=document.createElement('div')
       done.innerHTML=`<p tabindex="-1" role="status">Decision recorded · ${choices[choice]}</p>
         <div class="blindActions"><button type="button" class="blindMain">Reveal sources</button>
           <button type="button" class="blindLink">Finish without revealing</button></div>`
       form.replaceWith(done)
       done.querySelector('p').focus()
       done.querySelector('.blindLink').onclick=finish
       done.querySelector('.blindMain').onclick=()=>{
         const names=ballot.order.map(i=>origin[i])
         dialog.querySelectorAll('figcaption').forEach((cap,i)=>cap.textContent+=' · '+names[i])
         done.querySelector('p').textContent+=' · A is '+names[0]+' and B is '+names[1]+'.'
         done.querySelector('.blindLink').remove()
         const end=done.querySelector('.blindMain')
         end.textContent='Finish review';end.onclick=finish
       }
     }
     $('#blindTitle').focus()
   }
   dialog.showModal()
 }
 const reset=()=>setup()
 resetActive=reset
 setup()
 return ()=>{
   if(closed)return
   closed=true
   if(resetActive===reset)resetActive=null
   release()
   host.remove()
 }
}
