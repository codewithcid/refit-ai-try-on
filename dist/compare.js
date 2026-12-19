import {show,icon,esc,modal} from './ui.js'
import {rules} from './compare-engine.js'
import {read,extract,measurePortrait,withHinges} from './try-render.js'
import {canvas,defaults,render} from './optics.js'
import {record,receipt,newCase} from './pilot.js'
import {fileCase} from './review-input.js'
import {startRun} from './trace.js'
import {loadStyle,styles} from './wardrobe.js'
import {mountFrame,disposeFrame} from './viewer.js'
import {openMirror} from './mirror.js'
import {warmTracker} from './tracker.js'
import {openVisit} from './visit.js'
import {flipPortraits} from './flip-portraits.js'
const tick=()=>new Promise(resolve=>requestAnimationFrame(resolve))
// The history entry carries only a number. The portrait remains owned by
// Picks in this tab. Replacing the photo, clearing the list or rendering
// a new batch invalidates the saved comparison, even for identical names.
let nextEntry=0
const previous=new WeakMap()
function resumePair(collection){
 const source=collection?.source
 const prior=previous.get(source)
 if(!prior||history.state?.refitCompare!==prior.entry)return
 previous.delete(source)
 if(prior.chosen.length!==collection.chosen.length||
    !prior.chosen.every((i,j)=>collection.chosen[j]===i)||
    prior.batch.length!==collection.items.length||
    !prior.batch.every((ref,i)=>ref?ref.has(collection.items[i].output):!collection.items[i].output))return
 return prior
}
export function compare(ctx){
 warmTracker().catch(()=>{})
 const $=s=>document.querySelector(s)
 const frameList=ctx.photoFrames
 const frames=[{id:'sienna',name:'Sienna',colour:'Honey tortoiseshell'},...frameList].map(f=>({...f,url:'assets/front/'+f.id+'.webp'}))
 let incoming=ctx.still;ctx.still=null
 const handoff=ctx.pair;ctx.pair=null
 const prior=!incoming&&!handoff?resumePair(ctx.collection):null
 let entry=prior?.entry,review=handoff?.review??prior?.review
 if(handoff){
   try{
     entry=++nextEntry
     history.replaceState({...history.state,refitCompare:entry},'')
   }catch{entry=null}
 }
 const studioCount=frames.length
 const initial=Math.max(0,frames.findIndex(f=>f.id===incoming?.id))
 let selected=[initial,initial===2?0:2],active=1,source,pose,closed=false,ticket=0,original=false,last,manual=false
 const cache=new Map()
 const adjustments=prior?.adjustments??new Map()
 const fit=i=>{
   if(!adjustments.has(i))adjustments.set(i,defaults())
   return adjustments.get(i)
 }
 let closeMirror,dispose,closeFlip,outputs,bare
 ctx.cleanup=()=>{
   const collection=ctx.collection
   if(!closed&&entry&&location.hash==='#picks'&&outputs&&collection?.source===source&&
      collection.chosen?.length===2&&!$('#switchView').disabled){
     previous.set(source,{entry,review,last,manual,selected,active,adjustments,original,
       extras:frames.slice(studioCount),chosen:collection.chosen.slice(),
       batch:collection.items.map(item=>item.output?new WeakSet([item.output]):null)})
   }
   closed=true;ticket++;closeFlip?.();closeMirror?.();dispose?.()
   source=pose=outputs=bare=null;cache.clear()
 }
 show(`<div class="portrait"><div class="intro"><div><h1>Compare frames<em>.</em></h1><p>Two styles, one photo. Tap either look to change its frame.</p></div></div>
 <input type="file" id="selfie" accept="image/png,image/webp,image/jpeg" hidden>
 <input type="file" id="product" accept="image/png,image/webp,image/jpeg" multiple hidden>
 <div class="picksLink"><div><b>One selfie, ten frames</b><span>See your whole shortlist together.</span></div><button class="outline" id="toPicks">${ctx.collection?'Back to my picks':'Try my picks'} →</button></div>
 <div class="photoStart"><img src="assets/duet.webp" alt="Two eyewear looks"><div><div class="micro">Photo try-on</div><h2>Find your pair.</h2>
 <p>Choose a bright, front-facing photo of yourself without glasses. Keep both eyes visible.</p>
 <div class="row"><button class="primary" id="chooseFace">${icon('upload',18)} Choose a photo</button>
 <button class="outline" id="frameFirst">${icon('glasses',18)} Start with a frame</button></div>
 <p class="small">For frames, use a straight-on product photo on a plain background.</p>
 <div class="frameFirstPreview" hidden><img alt="Extracted front of uploaded frame">
 <button id="liveFirst" class="primary passLaunch"><span class="passSource"></span>${icon('camera',17)} Try this frame live</button>
 <small>Front from your photo · estimated sides</small><button class="under cropFrame">Crop frame image</button></div>
 <p class="small">Processed in this tab. Photos stay on your device.</p>
 <a href="#studio">Prefer live AR? Open Studio →</a></div></div>
 <div class="looks" hidden>
 <div class="portraits">${['A','B'].map((label,i)=>`<button class="look" id="look${i}"><div class="portraitSlot"></div><span><b>${label}</b> <strong></strong></span></button>`).join('')}
 <button id="switchView" aria-haspopup="dialog" disabled>
 <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M3 8h17l-4-4M21 16H4l4 4"/></svg>
 Flip between looks</button>
 <button id="pairPass" class="pairPass" aria-haspopup="dialog" disabled>${icon('book-user',20)} Take to store</button></div>
 <div class="compareSide"><div class="micro" id="editing"></div><h2 id="frameTitle"></h2>
 <div class="lookPicker"></div>
 <button class="outline" id="chooseFrame">${icon('upload',17)} Use a frame image</button>
 <p class="small">Select up to 10 front views on a plain light or transparent background.</p>
 <div class="lensOptions" hidden>
 <button class="under cropFrame">Crop frame image</button>
 <label>Lens finish<select id="finish"><option value="auto">Auto</option><option value="clear">Clear</option><option value="tint">Tinted</option><option value="raw">Keep product detail</option></select></label>
 <button id="liveUpload" class="primary passLaunch"><span class="passSource"></span>${icon('camera',17)} Try this frame live</button>
 <small>Front from your photo · estimated sides</small>
 </div>
 <label>Frame size <input type="range" id="fitSize" min="78" max="122" value="100"></label>
 <label>Bridge height <input type="range" id="bridge" min="-10" max="10" step=".25" value="0"></label>
 <details class="fineFit"><summary>Fine-tune placement</summary>
 <label>Left / right <input type="range" id="shift" min="-10" max="10" step=".25" value="0"></label>
 <label>Tilt <input type="range" id="angle" min="-12" max="12" step=".25" value="0"></label>
 <button id="resetFit" class="under">Reset this frame</button></details>
 <div class="row"><button class="outline" id="saveSingle">${icon('download',17)} Save portrait</button><button class="under" id="enlarge">Full view</button></div>
 <div class="row"><button class="primary" id="downloadLook">${icon('download',17)} Save comparison</button>
 <button class="under" id="bare">Original</button><button class="under" id="changeFace">New photo</button></div>
 <p class="small">Visual preview only. Check scale and alignment before saving. No physical sizing or prescription advice.</p></div></div>
 <div class="receipt" role="status"><span id="photoStatus"></span><button class="under" hidden id="retryCrop">Crop frame image</button><a href="#pilot">Review results →</a></div></div>`)
 function say(text){$('#photoStatus').textContent=text;$('#retryCrop').hidden=true;$('#retryCrop').onclick=null}
 const sliders={'#fitSize':'size','#bridge':'height','#shift':'shift','#angle':'angle'}
 function tabs(){
   const item=frames[selected[active]]
   $('.lensOptions').hidden=!item.input
   $('.lensOptions small').textContent=item.rim?.rectified?'Estimated front · one rim mirrored · estimated sides':'Front from your photo · estimated sides'
   $('#finish').value=item.mode||'auto'
   $('#finish').options[0].textContent='Auto · '+((item.input?.analysis?.tinted??item.rim?.tinted)?'tinted':'clear')
   for(const [k,key] of Object.entries(sliders))$(k).value=fit(selected[active])[key]
   $('#editing').textContent='Editing look '+(active?'B':'A')
   $('#frameTitle').textContent=frames[selected[active]].name
   for(let i=0;i<2;i++){
     $('#look'+i).setAttribute('aria-pressed',String(active===i))
     $('#look'+i+' strong').textContent=frames[selected[i]].name
   }
   document.querySelectorAll('[data-rim]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.rim===selected[active])))
 }
 function picker(){
   $('.lookPicker').innerHTML=frames.map((f,i)=>`<button title="${esc(f.name)}" aria-label="${esc(f.name)}" data-rim="${i}"><img alt="" src="${f.url}"></button>`).join('')
   document.querySelectorAll('[data-rim]').forEach(b=>b.onclick=()=>{
     const i=+b.dataset.rim
     if(selected[active]===i)return
     const next=selected.slice();next[active]=i
     if(i===next[1-active])next[1-active]=selected[active]
     paint(next,'Style change')
   })
 }
 async function load(f){
   if(f.rim)return f.rim
   if(!cache.has(f.id)){
     const image=new Image();image.src=f.url
     cache.set(f.id,image.decode().then(()=>withHinges(image)).catch(e=>{cache.delete(f.id);throw e}))
   }
   return cache.get(f.id)
 }
 function plain(){
   return bare??=render(source,pose,null,null,true)
 }
 function display(){
   outputs.forEach((c,i)=>{
     const slot=$('#look'+i+' .portraitSlot')
     if(!original)return slot.replaceChildren(c)
     const copy=canvas(c.width,c.height)
     copy.getContext('2d').drawImage(plain(),0,0)
     slot.replaceChildren(copy)
   })
   $('#bare').textContent=original?'Show frames':'Original'
   $('#saveSingle').disabled=$('#downloadLook').disabled=original
 }
 $('#pairPass').onclick=()=>openVisit(ctx,selected.map(i=>frames[i].ref??(i<studioCount?frames[i].id:'')))
 $('#switchView').onclick=()=>{
   if(!outputs||!pose)return
   closeFlip=flipPortraits([...outputs,plain()],selected.map(i=>frames[i].name),active,original,i=>{
     if(closed)return
     active=i;tabs()
   },()=>{closeFlip=null})
 }
 async function paint(next,kind,started=performance.now(),run=kind?startRun('Photo · '+kind):null){
   const token=++ticket,at=performance.now()
   if(!pose)return
   $('#pairPass').disabled=$('#switchView').disabled=$('#saveSingle').disabled=$('#enlarge').disabled=$('#downloadLook').disabled=true
   if(kind){original=false;$('#bare').textContent='Original'}
   try{
     const rims=await Promise.all(next.map(i=>load(frames[i])))
     if(closed||token!==ticket)return
     outputs=rims.map((rim,i)=>render(source,pose,rim,fit(next[i])))
     selected=next
     display()
     tabs();$('.photoStart').hidden=true;$('.looks').hidden=false
     $('#pairPass').disabled=$('#switchView').disabled=$('#enlarge').disabled=false
     if(!kind)return
     await tick();await tick()
     if(closed||token!==ticket)return
     run.step('Render two styles',at,'Two aligned crops displayed')
     run.finish('Awaiting visual review')
     last=record(kind,'ready',started,{...review,manual,yaw:rules.yaw,styles:selected.map(i=>frames[i].id)})
     say(receipt(last))
   }catch{
     if(closed||token!==ticket)return
     run?.step('Render',at,'Frame unavailable','blocked');run?.finish('Retry')
     if(kind)record(kind,'render',started,review)
     say('A frame could not load. Try another or reload.')
   }
 }
 async function portrait(input,captured=false){
   const token=++ticket,at=performance.now(),run=startRun('Photo · portrait')
   const caseInfo=captured?(incoming?.review??newCase()):await fileCase(input)
   if(closed||token!==ticket)return
   review=caseInfo
   $('.looks').hidden=true;$('.photoStart').hidden=false
   source=pose=bare=outputs=null;last=null;manual=false
   if(!captured)adjustments.clear()
   const capturedIndex=frames.findIndex(f=>f.id===incoming?.id)
   if(incoming&&captured&&capturedIndex>=0)fit(capturedIndex).size=Number(incoming.size)
   $('.frameFirstPreview').hidden=true
   say('Checking your portrait on this device…')
   let code='decode'
   try{
     const image=captured?input:await read(input)
     if(closed||token!==ticket)return
     run.step('Input',at,captured?'Camera still':'Local image decoded')
     const t=performance.now();code='model'
     const result=await measurePortrait(image)
     if(closed||token!==ticket)return
     code=result.code
     if(!result.pose)throw Error(result.message)
     run.step('Face Landmarker',t,'One visible face within '+rules.yaw+'°')
     source=image;pose=result.pose
     await paint(selected,captured?'Camera still':'Photo upload',at,run)
   }catch(e){
     if(closed||token!==ticket)return
     const message=code==='model'?'Could not start face detection. Reload the page and retry.':e.message
     if(frames[selected[active]].input){
       $('.frameFirstPreview img').src=frames[selected[active]].url
       $('.frameFirstPreview').hidden=false
     }
     run.step('Portrait check',at,code,'blocked');run.finish('Retake','pose')
     record(captured?'Camera still':'Photo upload',code,at,review);say(message)
   }
 }
 $('#chooseFace').onclick=$('#changeFace').onclick=()=>$('#selfie').click()
 $('#toPicks').onclick=()=>{
   if(source&&pose&&(!ctx.collection||ctx.collection.source!==source))ctx.collection={source,pose,review}
   location.hash='picks'
 }
 $('#selfie').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)portrait(f)}
 $('#frameFirst').onclick=$('#chooseFrame').onclick=()=>$('#product').click()
 $('#product').onchange=async e=>{
   const files=[...e.target.files],file=files[0];e.target.value='';if(!file)return
   if(files.length>10)return say('Choose up to ten products at once.')
   if(files.length>1){
     ctx.collection={source,pose,files,review}
     location.hash='picks'
     return
   }
   await product(file)
 }
 function cropFrame(photo){
   modal('Crop frame image','<p>Drag a box around both rims. Leave a little plain space on all sides and keep labels outside the box.</p><div class="cropStage"></div><div class="row"><button id="applyCrop" class="primary" disabled>Use crop</button><span role="status" id="cropSize">Select the frame</span></div>')
   const d=$('dialog'),stage=$('.cropStage'),apply=$('#applyCrop')
   const c=canvas(photo.width,photo.height),g=c.getContext('2d')
   d.classList.add('cropDialog')
   stage.append(c);g.drawImage(photo,0,0)
   d.addEventListener('close',()=>{d.classList.remove('cropDialog');c.remove()},{once:true})
   const point=e=>{
     const r=c.getBoundingClientRect()
     const edge=(v,max)=>Math.min(max,Math.max(0,Math.round(v)))
     return [edge((e.clientX-r.left)*c.width/r.width,c.width),edge((e.clientY-r.top)*c.height/r.height,c.height)]
   }
   let anchor,box
   function draw(e){
     if(!anchor||!c.hasPointerCapture(e.pointerId))return
     const [x,y]=point(e),[a,b]=anchor
     const w=Math.abs(a-x),h=Math.abs(b-y)
     box=[Math.min(x,a),Math.min(y,b),w,h]
     g.clearRect(0,0,c.width,c.height);g.drawImage(photo,0,0)
     g.fillStyle='rgba(12,21,30,.62)';g.fillRect(0,0,c.width,c.height)
     g.clearRect(...box)
     if(w&&h)g.drawImage(photo,...box,...box)
     g.strokeStyle='#42dec7';g.lineWidth=2*c.width/c.clientWidth;g.strokeRect(...box)
     apply.disabled=w<110||h<30
     $('#cropSize').textContent=apply.disabled?'Select a larger area':w+' × '+h+' px'
   }
   c.onpointerdown=e=>{if(e.isPrimary){c.setPointerCapture(e.pointerId);anchor=point(e);draw(e)}}
   c.onpointermove=draw
   c.onpointerup=e=>{if(e.isPrimary){draw(e);anchor=null}}
   apply.onclick=()=>{
     const cut=canvas(box[2],box[3])
     cut.getContext('2d').drawImage(photo,...box,0,0,cut.width,cut.height)
     d.close();product(null,cut,photo)
   }
 }
 document.querySelectorAll('.cropFrame').forEach(button=>button.onclick=()=>cropFrame(frames[selected[active]].photo))
 async function product(file,cropped,originalPhoto){
   const token=++ticket,at=performance.now(),run=startRun('Photo · frame image')
   const target=active
   let photo=originalPhoto
   try{
     const image=cropped||await read(file)
     photo??=image
     if(closed||token!==ticket)return
     const rim=extract(image)
     run.step('Isolate product front',at,rim.tinted?'Tint retained':'Clear lenses')
     const idx=selected[1-target]===studioCount?studioCount+1:studioCount
     adjustments.delete(idx)
     frames[idx]={name:'Upload '+(idx-14),id:'upload-'+idx,rim,input:image,photo,mode:'auto',url:rim.toDataURL('image/png')}
     picker()
     const next=selected.slice();next[target]=idx
     if(!pose){
       selected=next
       $('.frameFirstPreview img').src=frames[idx].url
       $('.frameFirstPreview small').textContent=rim.rectified?'Estimated front · one rim mirrored · estimated sides':'Front from your photo · estimated sides'
       $('.frameFirstPreview').hidden=false
       $('#frameFirst').textContent='Change frame'
       say('Frame ready. Choose a portrait or open the live camera.')
       run.finish('Frame prepared')
       return
     }
     if(cropped)manual=true
     await paint(next,'Frame upload',at,run)
   }catch(e){
     if(closed||token!==ticket)return
     run.step('Frame check',at,'Product image rejected','blocked');run.finish('Retake')
     record('Frame upload','frame',at,review);say(e.message)
     if(photo){
       $('#retryCrop').hidden=false
       $('#retryCrop').onclick=()=>cropFrame(photo)
       $('#retryCrop').scrollIntoView({block:'nearest'})
     }
   }
 }
 for(let i=0;i<2;i++)$('#look'+i).onclick=()=>{active=i;tabs()}
 function adjust(){
   manual=true;if(last)last.manual=true
   if(original){original=false;$('#bare').textContent='Original'}
   paint(selected,null)
 }
 let draw=0
 for(const [k,key] of Object.entries(sliders))$(k).oninput=()=>{
   fit(selected[active])[key]=+$(k).value
   cancelAnimationFrame(draw)
   draw=requestAnimationFrame(()=>{if(!closed)adjust()})
 }
 $('#resetFit').onclick=()=>{adjustments.delete(selected[active]);adjust()}
 $('#finish').onchange=()=>{
   const item=frames[selected[active]]
   if(!item.input)return
   item.mode=$('#finish').value
   item.rim=extract(item.input,item.mode)
   item.url=item.rim.toDataURL('image/png')
   picker();adjust()
 }
 $('#liveFirst').onclick=$('#liveUpload').onclick=async e=>{
   const button=e.currentTarget,index=selected[active]
   if(button.disabled||!frames[index].input)return
   const uploads=frames.slice(studioCount).map((f,n)=>({
     name:f.name,key:f.id,colour:'Photo front · estimated sides',front:f.rim,url:f.url,fit:{...fit(n+studioCount)}
   }))
   const items=[...styles(ctx),...uploads],start=items.length-uploads.length+index-studioCount
   const panel=button.closest('.photoStart,.looks')
   button.disabled=true;panel.inert=true
   const release=()=>{dispose?.();dispose=null;closeMirror=null;button.disabled=false;panel.inert=false}
   const capture=shot=>{
     if(closed)return
     const idx=frames.findIndex(f=>f.id===shot.id)
     if(idx>=0){
       if(selected[1-active]===idx)selected.reverse()
       else selected[active]=idx
     }
     incoming=shot;portrait(shot.image,true);incoming=null
   }
   try{
     const frame=await loadStyle(items[start])
     if(closed||selected[active]!==index){disposeFrame(frame.external);release();return}
     dispose=mountFrame(button.querySelector('.passSource'),frame,lift=>{
       if(!lift||closed||selected[active]!==index){
         if(!closed)say('Live preview needs WebGL 2. You can still save this portrait.')
         release();return
       }
       closeMirror=openMirror(lift(),ctx,start,release,{items,capture})
     })
   }catch{release();if(!closed)say('Could not open this frame in live AR. Try another image.')}
 }
 async function single(save){
   const idx=selected[active],rim=await load(frames[idx])
   if(closed||!pose||idx!==selected[active])return
   const out=render(source,pose,rim,fit(idx),original,true)
   if(save){
     if(original)return
     const a=document.createElement('a')
     a.href=out.toDataURL('image/png');a.download='RE-FIT-'+frames[idx].id+'.png';a.click()
     if(last)last.saved=true
     say('Portrait exported to your device.')
   }else{
     const d=$('dialog')
     d.classList.add('photoDetail')
     d.innerHTML='<button aria-label="Close full view">'+icon('x')+'</button>'
     d.append(out);d.querySelector('button').onclick=()=>d.close()
     d.addEventListener('close',()=>{d.classList.remove('photoDetail');out.remove()},{once:true})
     d.showModal()
   }
 }
 $('#saveSingle').onclick=()=>single(true)
 $('#enlarge').onclick=()=>single(false)
 $('#bare').onclick=()=>{if(outputs){original=!original;display()}}
 $('#downloadLook').onclick=()=>{
   if(!pose||original||!source)return
   const c=canvas(1840,1010),g=c.getContext('2d')
   g.fillStyle='#faf8f2';g.fillRect(0,0,c.width,c.height)
   g.fillStyle='#162638';g.font='36px Georgia'
   selected.forEach((v,i)=>{g.drawImage($('#look'+i+' canvas'),920*i,0);g.fillText('RE:FIT   /   '+frames[v].name,35+920*i,977)})
   const a=document.createElement('a');a.download='RE-FIT-comparison.png';a.href=c.toDataURL();a.click()
   if(last)last.saved=true
   say('Comparison exported to your device.')
 }
 if(handoff||prior){
   const back=$('#toPicks')
   $('.picksLink').hidden=true
   back.textContent='← Back to my picks'
   back.classList.add('backToPicks')
   $('.portrait .intro').append(back)
 }
 if(prior){
   source=ctx.collection.source;pose=ctx.collection.pose
   frames.push(...prior.extras)
   ;({selected,active,manual,last,original}=prior)
   picker()
   paint(selected,null)
   say(last?receipt(last):'Comparison restored.')
 }else if(handoff){
   source=handoff.source;pose=handoff.pose
   for(const item of handoff.items){
     const idx=frames.length
     frames.push({...item,id:'upload-'+idx,url:item.rim.toDataURL('image/png')})
     adjustments.set(idx,{...item.fit})
   }
   selected=handoff.indices.map(i=>studioCount+i)
   active=0
   picker()
   paint(selected,'Shortlist')
 }else{
   picker()
   if(incoming){portrait(incoming.image,true);incoming=null}
 }
}
