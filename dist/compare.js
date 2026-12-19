import {show,icon,esc} from './ui.js'
import {cutout,poseDecision,rules} from './compare-engine.js'
import {record,receipt} from './pilot.js'
import {startRun} from './trace.js'
let task
async function landmarker(){
 const {FaceLandmarker,FilesetResolver}=await import('./vision/vision_bundle.mjs')
 return FaceLandmarker.createFromOptions(await FilesetResolver.forVisionTasks('./vision/wasm'),{baseOptions:{modelAssetPath:'./vision/face_landmarker.task'},runningMode:'IMAGE',numFaces:2,outputFacialTransformationMatrixes:true})
}
const prepare=()=>task??=landmarker().catch(e=>{task=null;throw e})
const canvas=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h})
async function read(file){
 if(!file||!['image/png','image/webp','image/jpeg'].includes(file.type)||file.size>12*1024**2)
   throw Error('Use a JPEG, WebP or PNG under 12 MB.')
 let image
 try{image=await createImageBitmap(file)}catch{throw Error('Could not decode that image. Try another JPEG, WebP or PNG.')}
 const k=Math.min(1,1600/Math.max(image.width,image.height)),c=canvas(Math.round(image.width*k),Math.round(image.height*k))
 c.getContext('2d').drawImage(image,0,0,c.width,c.height);image.close()
 return c
}
function extract(image){
 const g=image.getContext('2d'),pixels=g.getImageData(0,0,image.width,image.height)
 const b=cutout(pixels),out=canvas(b.width,b.height)
 out.getContext('2d').putImageData(pixels,-b.left,-b.top)
 return out
}
function render(source,pose,rim,size,offset,original){
 const side=920,out=canvas(side,side),g=out.getContext('2d')
 const crop=Math.min(source.width,source.height,pose.width*1.98)
 const x=Math.max(0,Math.min(source.width-crop,pose.x-crop*.5)),y=Math.max(0,Math.min(source.height-crop,pose.y-crop*.43))
 g.drawImage(source,x,y,crop,crop,0,0,side,side)
 if(original)return out
 const scale=side/crop,w=pose.width*scale*size/100,h=w*rim.height/rim.width
 g.translate((pose.x-x)*scale,(pose.y-y)*scale)
 g.rotate(-pose.roll)
 g.translate(0,w*offset/100)
 g.shadowColor='rgba(47,24,15,.43)';g.shadowBlur=w*.016;g.shadowOffsetY=w*.012
 g.drawImage(rim,-w/2,-h/2,w,h)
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
 ctx.cleanup=()=>{closed=true;ticket++;source=pose=null;cache.clear()}
 show(`<div class="portrait"><div class="intro"><div><h1>Compare frames<em>.</em></h1><p>Two styles, one photo. Tap either look to change its frame.</p></div></div>
 <input type="file" id="selfie" accept="image/png,image/webp,image/jpeg" hidden>
 <input type="file" id="product" accept="image/png,image/webp,image/jpeg" hidden>
 <div class="photoStart"><img src="assets/duet.png" alt="Two eyewear looks"><div><div class="micro">Photo try-on</div><h2>Find your pair.</h2>
 <p>Choose a bright, front-facing photo of yourself without glasses. Keep both eyes visible.</p>
 <button class="primary" id="chooseFace">${icon('upload',18)} Choose a photo</button>
 <p class="small">Processed in this tab. Photos stay on your device.</p>
 <a href="#studio">Prefer live AR? Open Studio →</a></div></div>
 <div class="looks" hidden>
 <div class="portraits">${['A','B'].map((label,i)=>`<button class="look" id="look${i}"><div class="portraitSlot"></div><span><b>${label}</b> <strong></strong></span></button>`).join('')}</div>
 <div class="compareSide"><div class="micro" id="editing"></div><h2 id="frameTitle"></h2>
 <div class="lookPicker"></div>
 <button class="outline" id="chooseFrame">${icon('upload',17)} Use a frame image</button>
 <p class="small">Straight-on, white or transparent background. Use a clear view of the bridge and both rims.</p>
 <label>Frame size <input type="range" id="fitSize" min="84" max="116" value="100"></label>
 <label>Bridge height <input type="range" id="bridge" min="-7" max="7" step=".5" value="0"></label>
 <div class="row"><button class="primary" id="downloadLook">${icon('download',17)} Save comparison</button>
 <button class="under" id="bare">Original</button><button class="under" id="changeFace">New photo</button></div>
 <p class="small">Visual preview only. Check scale and alignment before saving. No physical sizing or prescription advice.</p></div></div>
 <div class="receipt" role="status"><span id="photoStatus"></span><a href="#pilot">Review results →</a></div></div>`)
 function say(text){$('#photoStatus').textContent=text}
 function tabs(){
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
   $('#downloadLook').disabled=true
   if(kind){original=false;$('#bare').textContent='Original'}
   try{
     const rims=await Promise.all(next.map(i=>load(frames[i])))
     if(closed||token!==ticket)return
     const outputs=rims.map(rim=>render(source,pose,rim,+$('#fitSize').value,+$('#bridge').value,original))
     selected=next
     outputs.forEach((c,i)=>$('#look'+i+' .portraitSlot').replaceChildren(c))
     tabs();$('.photoStart').hidden=true;$('.looks').hidden=false
     $('#downloadLook').disabled=original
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
   source=pose=null;last=null;manual=false;$('#fitSize').value=incoming&&captured?incoming.size:100;$('#bridge').value=0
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
     await paint(selected,captured?'Camera still':'Photo upload',at,run)
   }catch(e){
     if(closed||token!==ticket)return
     const message=code==='model'?'Could not start face detection. Reload the page and retry.':e.message
     run.step('Portrait check',at,code,'blocked');run.finish('Retake','pose')
     record(captured?'Camera still':'Photo upload',code,at);say(message)
   }
 }
 $('#chooseFace').onclick=$('#changeFace').onclick=()=>$('#selfie').click()
 $('#selfie').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)portrait(f)}
 $('#chooseFrame').onclick=()=>$('#product').click()
 $('#product').onchange=async e=>{
   const file=e.target.files[0];e.target.value='';if(!file)return
   const token=++ticket,at=performance.now(),run=startRun('Photo · frame image')
   const target=active
   try{
     const image=await read(file)
     if(closed||token!==ticket)return
     const rim=extract(image)
     run.step('Remove light background',at,'Product outline accepted')
     const idx=selected[1-target]===15?16:15
     frames[idx]={name:'Upload '+(idx-14),id:'upload-'+idx,rim,url:rim.toDataURL('image/png')}
     picker()
     const next=selected.slice();next[target]=idx
     await paint(next,'Frame upload',at,run)
   }catch(e){
     if(closed||token!==ticket)return
     run.step('Frame check',at,'Product image rejected','blocked');run.finish('Retake')
     record('Frame upload','frame',at);say(e.message)
   }
 }
 for(let i=0;i<2;i++)$('#look'+i).onclick=()=>{active=i;tabs()}
 for(const k of ['#fitSize','#bridge'])$(k).oninput=()=>{manual=true;if(last)last.manual=true;paint(selected,null)}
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
