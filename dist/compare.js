import {show,icon,esc,modal} from './ui.js'
import {poseDecision,rules} from './compare-engine.js'
import {analyseFrame,isolateFrame} from './frame-matte.js'
import {canvas,defaults,focus,illumination,render} from './optics.js'
import {record,receipt} from './pilot.js'
import {startRun} from './trace.js'
import {loadStyle,styles} from './wardrobe.js'
import {mountFrame,disposeFrame} from './viewer.js'
import {openMirror} from './mirror.js'
let task
async function landmarker(){
 const {FaceLandmarker,FilesetResolver}=await import('./vision/vision_bundle.mjs')
 return FaceLandmarker.createFromOptions(await FilesetResolver.forVisionTasks('./vision/wasm'),{baseOptions:{modelAssetPath:'./vision/face_landmarker.task'},runningMode:'IMAGE',numFaces:2,outputFacialTransformationMatrixes:true})
}
const prepare=()=>task??=landmarker().catch(e=>{task=null;throw e})
async function read(file){
 if(!file||!['image/png','image/webp','image/jpeg'].includes(file.type)||file.size>12*1024**2)
   throw Error('Use a JPEG, WebP or PNG under 12 MB.')
 let image
 try{image=await createImageBitmap(file)}catch{throw Error('Could not decode that image. Try another JPEG, WebP or PNG.')}
 const k=Math.min(1,1600/Math.max(image.width,image.height)),c=canvas(Math.round(image.width*k),Math.round(image.height*k))
 c.getContext('2d').drawImage(image,0,0,c.width,c.height);image.close()
 return c
}
function extract(image,mode='auto'){
 const g=image.getContext('2d',{willReadFrequently:true}),pixels=g.getImageData(0,0,image.width,image.height)
 image.analysis??=analyseFrame(pixels)
 const b=isolateFrame(pixels,image.analysis,mode),out=canvas(b.width,b.height)
 out.getContext('2d').putImageData(pixels,-b.left,-b.top)
 out.bridge=b.bridge
 out.tinted=b.tinted
 out.rimDepth=image.analysis.lenses[0].typical
 return out
}
const tick=()=>new Promise(resolve=>requestAnimationFrame(resolve))
export function compare(ctx){
 const $=s=>document.querySelector(s)
 const frameList=ctx.photoFrames
 const frames=[{id:'sienna',name:'Sienna',colour:'Honey tortoiseshell'},...frameList].map(f=>({...f,url:'assets/front/'+f.id+'.webp'}))
 let incoming=ctx.still;ctx.still=null
 const initial=Math.max(0,frames.findIndex(f=>f.id===incoming?.id))
 let selected=[initial,initial===2?0:2],active=1,source,pose,closed=false,ticket=0,original=false,last,manual=false
 const cache=new Map()
 const adjustments=new Map()
 const fit=i=>{
   if(!adjustments.has(i))adjustments.set(i,defaults())
   return adjustments.get(i)
 }
 let closeMirror,dispose
 ctx.cleanup=()=>{closed=true;ticket++;closeMirror?.();dispose?.();source=pose=null;cache.clear()}
 show(`<div class="portrait"><div class="intro"><div><h1>Compare frames<em>.</em></h1><p>Two styles, one photo. Tap either look to change its frame.</p></div></div>
 <input type="file" id="selfie" accept="image/png,image/webp,image/jpeg" hidden>
 <input type="file" id="product" accept="image/png,image/webp,image/jpeg" hidden>
 <div class="photoStart"><img src="assets/duet.png" alt="Two eyewear looks"><div><div class="micro">Photo try-on</div><h2>Find your pair.</h2>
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
 <div class="portraits">${['A','B'].map((label,i)=>`<button class="look" id="look${i}"><div class="portraitSlot"></div><span><b>${label}</b> <strong></strong></span></button>`).join('')}</div>
 <div class="compareSide"><div class="micro" id="editing"></div><h2 id="frameTitle"></h2>
 <div class="lookPicker"></div>
 <button class="outline" id="chooseFrame">${icon('upload',17)} Use a frame image</button>
 <p class="small">Use a front view on a plain, light or transparent background.</p>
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
   $('#finish').value=item.mode||'auto'
   $('#finish').options[0].textContent='Auto · '+(item.input?.analysis.tinted?'tinted':'clear')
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
     cache.set(f.id,image.decode().then(()=>image).catch(e=>{cache.delete(f.id);throw e}))
   }
   return cache.get(f.id)
 }
 async function paint(next,kind,started=performance.now(),run=startRun('Photo · '+kind)){
   const token=++ticket,at=performance.now()
   if(!pose)return
   $('#saveSingle').disabled=$('#enlarge').disabled=$('#downloadLook').disabled=true
   if(kind){original=false;$('#bare').textContent='Original'}
   try{
     const rims=await Promise.all(next.map(i=>load(frames[i])))
     if(closed||token!==ticket)return
     const outputs=rims.map((rim,i)=>render(source,pose,rim,fit(next[i]),original))
     selected=next
     outputs.forEach((c,i)=>$('#look'+i+' .portraitSlot').replaceChildren(c))
     tabs();$('.photoStart').hidden=true;$('.looks').hidden=false
     $('#saveSingle').disabled=$('#downloadLook').disabled=original
     $('#enlarge').disabled=false
     if(!kind)return
     await tick();await tick()
     if(closed||token!==ticket)return
     run.step('Render two styles',at,'Two aligned crops displayed')
     run.finish('Awaiting visual review')
     last=record(kind,'ready',started,{manual,yaw:rules.yaw,styles:selected.map(i=>frames[i].id)})
     say(receipt(last))
   }catch{
     if(closed||token!==ticket)return
     run.step('Render',at,'Frame unavailable','blocked');run.finish('Retry')
     record(kind,'render',started);say('A frame could not load. Try another or reload.')
   }
 }
 async function portrait(input,captured=false){
   const token=++ticket,at=performance.now(),run=startRun('Photo · portrait')
   $('.looks').hidden=true;$('.photoStart').hidden=false
   source=pose=null;last=null;manual=false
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
     const model=await prepare()
     if(closed||token!==ticket)return
     const result=poseDecision(model.detect(image),image.width,image.height)
     code=result.code
     if(!result.pose)throw Error(result.message)
     run.step('Face Landmarker',t,'One visible face within '+rules.yaw+'°')
     source=image;pose=result.pose
     pose.focal=Math.max(source.width,source.height)*1.12
     pose.light=illumination(source,pose)
     pose.focus=focus(source,pose,canvas(1,1))
     await paint(selected,captured?'Camera still':'Photo upload',at,run)
   }catch(e){
     if(closed||token!==ticket)return
     const message=code==='model'?'Could not start face detection. Reload the page and retry.':e.message
     if(frames[selected[active]].input){
       $('.frameFirstPreview img').src=frames[selected[active]].url
       $('.frameFirstPreview').hidden=false
     }
     run.step('Portrait check',at,code,'blocked');run.finish('Retake','pose')
     record(captured?'Camera still':'Photo upload',code,at);say(message)
   }
 }
 $('#chooseFace').onclick=$('#changeFace').onclick=()=>$('#selfie').click()
 $('#selfie').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)portrait(f)}
 $('#frameFirst').onclick=$('#chooseFrame').onclick=()=>$('#product').click()
 $('#product').onchange=async e=>{
   const file=e.target.files[0];e.target.value='';if(!file)return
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
     const idx=selected[1-target]===15?16:15
     adjustments.delete(idx)
     frames[idx]={name:'Upload '+(idx-14),id:'upload-'+idx,rim,input:image,photo,mode:'auto',url:rim.toDataURL('image/png')}
     picker()
     const next=selected.slice();next[target]=idx
     if(!pose){
       selected=next
       $('.frameFirstPreview img').src=frames[idx].url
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
     record('Frame upload','frame',at);say(e.message)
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
   const uploads=frames.slice(15).map((f,n)=>({
     name:f.name,key:f.id,colour:'Photo front · estimated sides',front:f.rim,url:f.url,fit:{...fit(n+15)}
   }))
   const items=[...styles(ctx),...uploads],start=items.length-uploads.length+index-15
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
 $('#bare').onclick=()=>{original=!original;$('#bare').textContent=original?'Show frames':'Original';paint(selected,null)}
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
 picker()
 if(incoming){portrait(incoming.image,true);incoming=null}
}
