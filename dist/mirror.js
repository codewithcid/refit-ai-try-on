import {icon,esc,media,stop,mirrorButton,previewMirror} from './ui.js'
import {loadDetector} from './fit.js'
import {warmTracker} from './tracker.js'
import {facePose,smoothPose,displayPose} from './pose.js'
import {checkPose} from './verify.js'
import {startRun} from './trace.js'
import {record,newCase} from './pilot.js'
import {focus,illumination,canvas as sampler} from './optics.js'
import {styles,wardrobe,heart,switcherMarkup} from './wardrobe.js'

const mix=(a,b,t)=>a+(b-a)*t
const ease=t=>t*t*t*(10+t*(-15+6*t))
const clamp=t=>Math.min(1,Math.max(0,t))

// Keep the same WebGL canvas and mesh through the entire move. Capture the
// current projection of the front of the frame before lifting it out of its card.
export function openMirror(view,ctx,index,onClose,options={}){
 const review=newCase()
 const {T,renderer,canvas,camera,scene,restore}=view
 const items=options.items||styles(ctx),name=items[index].name
 let glasses=view.glasses
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
 const rect=canvas.getBoundingClientRect()
 const anchor=new T.Vector3(0,0,index===0?81*glasses.scale.x/1000:0)
 const sourcePoint=anchor.clone().applyQuaternion(glasses.quaternion)
 const ndc=sourcePoint.clone().project(camera)
 const f0=rect.height*.5/Math.tan(camera.fov*Math.PI/360)
 let frameWidth=index===0?140*glasses.scale.x/1000:140
 const exposure=renderer.toneMappingExposure
 const start={x:rect.left+(1+ndc.x)*rect.width/2,y:rect.top+(1-ndc.y)*rect.height/2,
   focal:f0,width:f0*frameWidth/(camera.position.z-sourcePoint.z),q:glasses.quaternion.clone()}
 const d=document.querySelector('dialog')
 d.classList.add('mirror')
 d.innerHTML=`<video autoplay muted playsinline aria-label="Mirrored camera"></video>
 <div class="mirrorShade"></div><div class="mirrorHeader"><div><span class="mirrorTag">RE:FIT &nbsp; / &nbsp; Live try-on</span>
 <h2 aria-live="polite">${esc(name)}</h2><span class="finishName"></span></div><div class="mirrorTools">${mirrorButton}<button class="keepFrame" hidden>${heart}</button><button class="exitMirror" aria-label="Close camera" autofocus>${icon('x',25)}</button></div></div>
 <div class="frameNotice" role="status"></div>
 <div class="mirrorFooter"><div class="mirrorStatus" role="status"></div>
 ${switcherMarkup(items)}
 <div class="mirrorControls" hidden>
 <button class="compareView" aria-pressed="false">${icon('glasses')}<span>Before</span></button>
 <label>Size<input type="range" min="84" max="116" value="100" aria-label="Frame size"><output>100%</output></label>
 <button class="replayView">${icon('rotate-ccw')}Replay</button>
 <button class="freezeView" title="Capture this view to compare two frames locally">${icon('camera')}Compare</button>
 </div>
 <button class="retryView" hidden>Try again</button>
 <small>Visual preview only &nbsp; · &nbsp; Video stays on this device</small></div>`
 const find=s=>d.querySelector(s)
 const video=find('video'),status=find('.mirrorStatus'),range=find('input')
 if(items[index].front){
   range.min=78;range.max=122
   range.value=String(items[index].fit.size)
   find('output').textContent=range.value+'%'
 }
 const controls=find('.mirrorControls'),compare=find('.compareView'),retry=find('.retryView')
 const abort=new AbortController(),events={signal:abort.signal}
 const picker=wardrobe(view,ctx,items,index,d,reduced,abort.signal)
 const strip=find('.pickRow'),save=find('.keepFrame')
 let w,h,stream,detector,ended=false,failed=false,raf,pose,seen=-Infinity,filteredAt=0,lastVideo=-1
 const enter=performance.now()
 let run,frames,good,elapsed,slow,first,losses,hadLock
 let displayed=false,started=enter,attempt
 const timings=new Float32Array(300)
 let sampledAt=-Infinity,swatch,detail,softness=0
 function summarise(reason){
   if(!run)return
   if(!displayed)record('Live AR',reason?'interrupted':'no lock',started,review)
   const recent=timings.slice(0,Math.min(frames,timings.length)).sort()
   const p95=recent[Math.ceil(recent.length*.95)-1]
   const summary=frames?good+' / '+frames+' valid poses · '+losses+' tracking gaps · '+(elapsed/frames).toFixed(1)+' ms mean · '+p95.toFixed(1)+' ms recent p95 · '+slow+' over 33 ms':'No poses sampled'
   run.step('Tracking window',first??performance.now(),summary,good?'ok':'blocked')
   run.finish(reason||(good?'Preview shown':'No lock'),good&&!reason?null:'pose')
   run=null
 }
 let returning=false,hidden=false,previous=enter,travel=0
 // A depth-only head hides the far temple behind the wearer's face.
 const mask=new T.Mesh(new T.SphereGeometry(1,36,28),new T.MeshStandardMaterial({colorWrite:false}))
 mask.renderOrder=-10
 mask.scale.set(frameWidth*.63,108,78)
 scene.add(mask)
 const rotation=glasses.rotation.clone(),q=start.q.clone(),target=start.q.clone()
 function message(value){
   if(status.textContent!==value)status.textContent=value
 }
 function finish(){
   if(ended)return
   ended=true
   summarise()
   abort.abort()
   cancelAnimationFrame(raf)
   stop(stream);video.srcObject=null
   mask.removeFromParent();mask.geometry.dispose();mask.material.dispose()
   picker.dispose()
   renderer.toneMappingExposure=exposure
   restore()
   d.style.removeProperty('--frame-softness')
   d.close();d.classList.remove('mirror','streaming','tracking')
   d.innerHTML=''
   onClose?.()
 }
 function fail(msg){
   if(ended||failed)return
   failed=true;detector=null;pose=null;travel=0
   run?.step('Camera or tracking',first??enter,msg,'blocked')
   summarise('Interrupted')
   find('.flipPreview').hidden=true
   stop(stream);video.srcObject=null
   d.classList.remove('streaming','tracking')
   controls.hidden=strip.hidden=save.hidden=true;retry.hidden=false;message(msg)
 }
 function resize(){
   w=d.clientWidth;h=d.clientHeight
   renderer.setSize(w,h,false)
   pose=null;filteredAt=0;lastVideo=-1
 }
 function compareMode(original){
   hidden=original
   compare.setAttribute('aria-pressed',String(hidden))
   compare.querySelector('span').textContent=hidden?'After':'Before'
   range.disabled=hidden
 }
 function replay(){
   compareMode(false)
   returning=true
 }
 function track(now){
   if(!detector||video.readyState<2||video.currentTime===lastVideo||now-filteredAt<30)return
   lastVideo=video.currentTime
   const at=performance.now()
   const result=detector.detectForVideo(video,now)
   const sample=facePose(result,video.videoWidth,video.videoHeight,w,h)
   const valid=checkPose(sample,w,h)
   const dt=performance.now()-at
   timings[frames%timings.length]=dt
   frames++;elapsed+=dt;if(dt>33)slow++
   if(valid){
     if(!good)run.step('First verified pose',first,'Landmarks, scale and viewport checked')
     good++;hadLock=true
     pose=smoothPose(pose,sample,now-filteredAt)
     if(now-sampledAt>320){
       const vw=video.videoWidth,vh=video.videoHeight,scale=Math.max(w/vw,h/vh)
       const native={x:vw/2-(pose.x-w/2)/scale,y:vh/2+(pose.y-h/2)/scale,width:pose.width/scale}
       if(glasses.userData.illuminate){
         const light=illumination(video,native,swatch??=sampler(32,16))
         if(video.dataset.mirrored==='true')light.bias*=-1
         glasses.userData.illuminate(light)
       }
       const targetBlur=Math.min(1.8,pose.width*.004,focus(video,native,detail??=sampler(1,1))*scale*.65)
       if(!softness||Math.abs(softness-targetBlur)>.18){
         softness=softness?mix(softness,targetBlur,.35):targetBlur
         d.style.setProperty('--frame-softness',softness.toFixed(2)+'px')
       }
       sampledAt=now
     }
     seen=now
   }else if(hadLock&&now-seen>=320){losses++;hadLock=false}
   filteredAt=now
 }
 function draw(now){
   if(ended)return
   const dt=Math.min(100,now-previous);previous=now
   try{track(now)}catch{fail('Tracking stopped. Restart the camera to continue.')}
   const tracked=pose&&now-seen<320
   const intro=reduced?1:ease(clamp((now-enter)/770))
   // Reverse along the same path on replay or loss, retaining the last
   // measured pose until the frame has moved clear of the face.
   if(returning||!tracked){
     travel=reduced?0:clamp(travel-dt/(returning?640:420))
     if(!travel){returning=false;if(!tracked)pose=null}
   }else if(intro===1)travel=reduced?1:clamp(travel+dt/950)
   const fit=pose?ease(travel):0
   const onFace=!!(tracked&&!returning&&fit>.98)
   if(onFace&&!displayed){
     displayed=true
     requestAnimationFrame(()=>{if(!ended)attempt=record('Live AR','ready',started,{...review,manual:range.value!=='100'})})
   }
   d.classList.toggle('tracking',onFace)
   if(!failed){
     const tooClose=tracked&&pose.width>w*.96
     if(detector)message(!tracked?'Centre your face in the camera':!onFace?'Aligning frame…':
       tooClose?'Move back slightly to see the whole frame':hidden?'Original view':'Live preview')
     controls.hidden=strip.hidden=!onFace
     save.hidden=!onFace||!!picker.item.front
   }
   const previousItem=picker.item,selected=picker.step(now)
   if(selected!==glasses){
     if(previousItem.fit)previousItem.fit.size=Number(range.value)
     if(picker.item.fit||previousItem.fit){
       range.value=String(picker.item.fit?.size??100)
       find('output').textContent=range.value+'%'
     }
     glasses=selected
     anchor.z=picker.sienna?81*glasses.scale.x/1000:0
     frameWidth=picker.sienna?140*glasses.scale.x/1000:140
   }
   const idleYaw=-.46+(reduced?0:Math.sin((now-enter)*.0012)*.17)
   const focal=video.videoWidth?Math.max(w,video.videoWidth*h/video.videoHeight)*1.12:Math.max(w,h)*1.12
   const idleWidth=Math.min(w*.66,h*.77,710)
   const screen=displayPose(pose,w,video.dataset.mirrored==='true')
   const x=mix(start.x,mix(w/2,screen?.x??w/2,fit),intro)
   const y=mix(start.y,mix(h*.49,pose?.y??h/2,fit),intro)
   const width=mix(start.width,mix(idleWidth,pose?pose.width*Number(range.value)/100:idleWidth,fit),intro)
   const f=mix(start.focal,focal,intro)
   q.setFromEuler(rotation.set(.22,idleYaw,0,'YXZ'))
   if(screen)q.slerp(target.setFromEuler(rotation.set(screen.pitch,screen.yaw,screen.roll,'ZXY')),fit)
   glasses.quaternion.copy(start.q).slerp(q,intro)
   const front=anchor.clone().applyQuaternion(glasses.quaternion)
   camera.position.copy(front)
   camera.position.z+=f*frameWidth/width
   camera.fov=2*Math.atan(h/(2*f))*180/Math.PI
   camera.far=10000
   camera.setViewOffset(w,h,w/2-x,h/2-y,w,h)
   mask.position.set(0,-5,anchor.z-90).applyQuaternion(glasses.quaternion)
   mask.quaternion.copy(glasses.quaternion)
   mask.visible=fit>.58
   mask.scale.x=frameWidth*mix(.1,.63-.14*Math.min(1,Math.abs(pose?.yaw||0)*2.2),ease(clamp((fit-.58)/.4)))
   renderer.toneMappingExposure=mix(exposure,.94,fit)
   glasses.visible=!hidden||!tracked
   renderer.render(scene,camera)
   raf=requestAnimationFrame(draw)
 }
 async function begin(){
   warmTracker().catch(()=>{})
   run=startRun('Live try-on')
   frames=good=elapsed=slow=losses=0;hadLock=false;first=null
   const began=started=performance.now()
   displayed=false;attempt=null
   failed=false;retry.hidden=true;compareMode(false)
   message('Allow camera access to try on the frame')
   try{
     if(!navigator.mediaDevices?.getUserMedia)return fail('Open in Chrome or Safari over HTTPS or localhost to use the camera.')
     const next=await media()
     if(ended)return stop(next)
     stream=next
     previewMirror(stream,video,find('.flipPreview'))
     stream.getVideoTracks()[0].addEventListener('ended',()=>fail('Camera disconnected. Check the connection and retry.'),events)
     video.srcObject=stream
     await video.play()
     if(ended||failed)return
     run.step('Camera ready',began,video.dataset.mirrored==='true'?'Mirrored preview':'Original preview')
     d.classList.add('streaming')
     message('Preparing face tracking…')
     // Avoid blocking the opening motion during the first WASM compilation.
     if(!reduced)await new Promise(resolve=>setTimeout(resolve,Math.max(0,enter+780-performance.now())))
     if(ended||failed)return
     const at=performance.now(),model=await loadDetector()
     if(!ended&&!failed){
       run.step('Face Landmarker',at,'Local model ready')
       detector=model;first=performance.now()
     }
   }catch(e){
     fail(/NotAllowed|Security/.test(e.name)?'Allow camera access in your browser, then try again.':
       video.srcObject?'Could not start face tracking. Reload or try again.':'Camera unavailable. Close other camera apps and retry.')
   }
 }
 d.addEventListener('cancel',e=>{e.preventDefault();finish()},events)
 d.addEventListener('close',()=>{if(!d.open)finish()},events)
 window.addEventListener('resize',resize,events)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)finish()},events)
 find('.exitMirror').onclick=finish
 compare.onclick=()=>compareMode(!hidden)
 find('.replayView').onclick=replay
 find('.freezeView').onclick=()=>{
   if(!video.videoWidth||!d.classList.contains('tracking'))return
   const image=document.createElement('canvas')
   image.width=video.videoWidth;image.height=video.videoHeight
   const g=image.getContext('2d')
   if(video.dataset.mirrored==='true'){g.translate(image.width,0);g.scale(-1,1)}
   g.drawImage(video,0,0)
   const current=picker.item
   const capture={image,size:Number(range.value),id:current.front?current.key:current.asset,review}
   if(options.capture){finish();options.capture(capture);return}
   ctx.still=capture;finish();location.hash='compare'
 }
 retry.onclick=begin
 range.oninput=()=>{if(attempt)attempt.manual=true;find('output').textContent=range.value+'%'}
 d.append(canvas);d.showModal()
 renderer.setPixelRatio(Math.min(1.5,devicePixelRatio))
 resize();draw(enter);begin()
 return finish
}
