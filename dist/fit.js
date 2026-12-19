import {measure,markers,assess,quantile} from './engine.js'
import {startRun} from './trace.js'
import {checkFit} from './verify.js'
import {$,icon,btn,intro,media,stop,sourceTag,activate,error,show,cameraError,mirrorButton,previewMirror} from './ui.js'
let detector
async function createDetector(){
   const {FaceLandmarker,FilesetResolver}=await import('./vision/vision_bundle.mjs')
   return FaceLandmarker.createFromOptions(await FilesetResolver.forVisionTasks('./vision/wasm'),{baseOptions:{modelAssetPath:'./vision/face_landmarker.task'},runningMode:'VIDEO',numFaces:1,outputFacialTransformationMatrixes:true})
}
export function loadDetector(){
 return detector??=createDetector().catch(e=>{detector=null;throw e})
}
const title=intro('FitCheck','Measure how the frame moves relative to the face.')
const info='<p class="small">Experimental screening only. Confirm the fit with the wearer.</p>'
export function fit(ctx){
 show(title+`<div class="split"><div class="hero photo"><img src="assets/fit.png" alt="Navy frames showing where to place two pink markers"><div class="pin a"></div><div class="pin b"></div></div>
 <section class="panel"><h2>Prepare the frame</h2><ol>
 <li>Place a bright magenta sticker, about 5 mm wide, on each outer hinge as shown.</li>
 <li>Face the camera in even light. Keep your eyes and both dots visible.</li>
 <li>Hold still, nod gently, then return to your starting position.</li></ol>
 <div class="row">${btn('Open camera','camera','live')}${btn('Study replay','play','study','outline')}</div>
 <p class="small">Processed on this device. No images are saved.</p><p id="error" role="alert"></p></section></div>`)
 activate({live:()=>live(ctx),study:()=>location.hash='study'})
}
function graph(trace,split=0){
 const min=Math.min(-.5,...trace),max=Math.max(.5,...trace)
 const project=(v,i)=>[i*600/(trace.length-1),22+(v-min)/(max-min)*150].join(',')
 const path=(t,offset)=>'<polyline pathLength="1" fill="none" stroke="#058f86" stroke-width="3" stroke-linejoin="round" points="'+t.map((v,i)=>project(v,i+offset)).join(' ')+'"/>'
 return `<svg class="graph" viewBox="0 0 600 200" role="img" aria-label="Vertical movement, downward is positive">
 <path d="M0 22H600M0 97H600M0 172H600" stroke="#c4d7e2" stroke-dasharray="4 6"/>
 ${split?path(trace.slice(0,split),0)+path(trace.slice(split),split):path(trace,0)}
 </svg>`
}
export function study(ctx,i=0){
 const row=ctx.study.tasks[i],trace=row.data.map(p=>p.y),range=quantile(trace,.95)-quantile(trace,.05)
 const tilt=row.data.map(p=>p.roll)
 const result={sample:true,flagged:range>=4,range,tilt:quantile(tilt,.95)-quantile(tilt,.05),trace,task:row.name}
 show(intro('Motion replay','Explore a real ten-second recording from the glasses slippage study.')+
 `<div class="split"><section class="panel"><div class="between"><h2>Vertical movement</h2><span class="tag">Motion capture · mm</span></div>
 <div class="tabs">${ctx.study.tasks.map((t,n)=>btn(t.name,null,'task'+n,n===i?'smallBtn primary':'smallBtn outline')).join('')}</div>
 <div class="chart">${graph(trace)}</div>
 <div class="playbar">${btn('Play','play','playback','smallBtn primary')}<input type="range" min="0" max="99" value="0" id="position" aria-label="Replay time"><output></output></div>
 <div class="between small"><span>0 s</span><span>Down is positive</span><span>10 s</span></div>
 <p class="small">Participant 01 · Ray-Ban Meta Wayfarer · 10 Hz medians<br>Niehorster et al. (2026) · <a href="https://doi.org/10.1145/3803534" target="_blank" rel="noreferrer">Source</a> · <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noreferrer">CC BY-NC-SA 4.0</a></p></section>
 <section class="panel"><div class="eyebrow">Study sample</div><h2>${row.name}</h2>
 ${metrics(result)}<p>Central 90% range of movement. The 4 mm review threshold is a demo setting, not a validated fit criterion.</p>
 ${btn('View fit report','activity','report')}</section></div>`)
 const svg=$('.chart svg'), line=svg.querySelector('polyline'),slider=$('#position'),play=$('[data-action="playback"]')
 svg.insertAdjacentHTML('beforeend','<path id="cursor" stroke="#15174b" stroke-dasharray="4 4"/><circle id="dot" r="6" fill="#15174b" stroke="white" stroke-width="2"/>')
 let timer=null
 const draw=()=>{
   const n=+slider.value, {x,y}=line.points.getItem(n)
   $('#dot').setAttribute('cx',x);$('#dot').setAttribute('cy',y)
   $('#cursor').setAttribute('d','M'+x+' 10V190')
   $('output').textContent=(n/10).toFixed(1)+' s · '+trace[n].toFixed(2)+' mm'
 }
 const pause=ctx.cleanup=()=>{
   clearInterval(timer);timer=null;play.innerHTML=icon('play',15)+'Play'
 }
 slider.oninput=()=>{pause();draw()}
 draw()
 ctx.study.tasks.forEach((_,n)=>activate({['task'+n]:()=>{pause();study(ctx,n)}}))
 activate({report:()=>{pause();report(ctx,result)},playback:()=>{
   if(timer)return pause()
   if(slider.value==='99')slider.value=0
   play.textContent='Pause'
   timer=setInterval(()=>{slider.value=Number(slider.value)+1;draw();if(slider.value==='99')pause()},100)
 }})
}
function metrics(r){
 const sample=r.sample
 return `<div class="metrics"><div><small>${sample?'Vertical range':'Vertical shift'}</small><b>${sample?r.range.toFixed(2)+' mm':r.vertical.toFixed(2)+'%'}</b></div><div><small>${sample?'Roll range':'Tilt change'}</small><b>${r.tilt.toFixed(2)}°</b></div></div>`
}
export function report(ctx,r){
 const run=startRun(r.sample?'FitCheck · study':'FitCheck · live'),at=performance.now()
 const valid=checkFit(r)
 run.step('Review rule',at,valid?(r.flagged?'Prefer adjustable pads':'Standard ranking'):'Conflicting review flag',valid?'ok':'blocked')
 run.finish(valid?'Report verified':'Retest',valid?null:'fit')
 if(!valid){fit(ctx);error('Inconsistent report. Repeat FitCheck.');return}
 const choice=r.flagged?'Check frame stability':'Review with wearer'
 show(intro('Fit report',r.sample?r.task+' · Study recording':'Camera · Neutral holds before and after movement')+
 `<div class="split"><section class="panel"><div class="between"><h2>Movement profile</h2>${sourceTag(r.sample)}</div>
 ${graph(r.trace,r.split)}<div class="between small"><span>${r.sample?'0 s':'First hold'}</span>Down is positive<span>${r.sample?'10 s':'Final hold'}</span></div>
 ${metrics(r)}<p class="small">${r.sample?'Central 90% ranges. Niehorster et al. (2026), participant 01. <a href="https://doi.org/10.1145/3803534" target="_blank" rel="noreferrer">Study</a> · CC BY-NC-SA 4.0.':'Shift is a percentage of the distance between the outer eye corners. The gap separates two holds. No millimetre scale is inferred.'}</p></section>
 <section class="panel"><div class="eyebrow">Staff guidance</div><h2>${choice}</h2>
 <p>${r.flagged?'Inspect the bridge contact and temple alignment, then repeat the test. ReFrame will prioritise adjustable pads within each candidate group.':'Ask about pressure and comfort before handover. Retest if the wearer reports movement.'}</p>
 <p class="small">Review rule · ${r.sample?'vertical range ≥ 4 mm':'absolute shift ≥ 2.2% or tilt change ≥ 1.8°'}. These thresholds are provisional.</p>
 <div class="row">${btn('Find frames','glasses','link')}${btn(r.id?'Open passport':'Save report','book-user','save','outline')}${btn('Retest','refresh-cw','again','text')}</div>${info}</section></div>`)
 activate({link:()=>{ctx.linked=r;location.hash='lens'},save:()=>{if(r.id||ctx.save('fit',r))location.hash='passport'},again:()=>r.sample?study(ctx):fit(ctx)})
}
async function live(ctx){
 let stream,disposed=false,tick,phase=-1,since=0,last=-1,readings=[[],[]],pose=[],previous=0
 const dispose=()=>{disposed=true;cancelAnimationFrame(tick);stop(stream)}
 ctx.cleanup=dispose
 show(title+`<div class="split"><div class="video"><video muted playsinline hidden></video><canvas id="feed"></canvas>${mirrorButton}<span class="badge" id="status">Opening camera…</span></div>
 <section class="panel"><div class="eyebrow">Live fitting</div><h2 id="guide">Face forward</h2><progress max="100" value="0"></progress><p id="hint">Allow camera access and wait for two pink markers and both eyes to be tracked.</p>
 <div class="row">${btn('Begin test','scan-face','begin')}${btn('Close camera','x','cancel','outline')}</div><p id="error" role="alert"></p>
 ${btn('Use study replay','play','study','text')}</section></div>`)
 const v=$('video'),cv=$('#feed'),g=cv.getContext('2d',{willReadFrequently:true}),begin=$('[data-action="begin"]')
 begin.disabled=true
 function reset(msg){
  const run=startRun('FitCheck · live')
  run.step('Hold quality',since,'Insufficient or unstable tracking','blocked');run.finish('Retest','fit')
  phase=-1;readings=[[],[]];pose=[];begin.hidden=false;$('#guide').textContent='Face forward';$('#hint').textContent='Keep your face and both dots in view.';error(msg);$('progress').value=0
 }
 activate({cancel:()=>{dispose();fit(ctx)},begin:()=>{error('');begin.hidden=true;phase=0;since=performance.now()}})
 try{
   stream=await media()
   if(disposed)return stop(stream)
   previewMirror(stream,cv,$('.flipPreview'))
   v.srcObject=stream;await v.play()
   if(disposed)return
   $('#status').textContent='Preparing face model…'
   const model=await loadDetector()
   if(disposed)return
   const w=cv.width=800,h=cv.height=Math.round(w*v.videoHeight/v.videoWidth)
   function loop(now){
    if(disposed)return
    tick=requestAnimationFrame(loop)
    if(v.currentTime===last||now-previous<50)return
    previous=now;last=v.currentTime
    g.drawImage(v,0,0,w,h)
    const f=model.detectForVideo(v,now).faceLandmarks[0]
    let m,angles
    if(f){
      const point=i=>({x:f[i].x*w,y:f[i].y*h})
      const l=point(33),r=point(263),nose=point(1)
      m=markers(g.getImageData(0,0,w,h),l,r)
      angles=[(nose.x-l.x)/(r.x-l.x),(nose.y-l.y)/(r.x-l.x)]
      for(const p of [l,r,m?.left,m?.right].filter(Boolean)){
       g.beginPath();g.arc(p.x,p.y,p.n?11:4,0,Math.PI*2);g.strokeStyle=p.n?'#cfff62':'white';g.lineWidth=2;g.stroke()
      }
    }
    begin.disabled=!m
    $('#status').textContent=!f?'Find face':!m?'Find both pink markers':'Tracking locked'
    if(phase<0)return
    const delta=now-since,duration=[2200,3600,2200][phase]
    $('#guide').textContent=['Hold still','Nod gently','Hold still again'][phase]
    $('#hint').textContent=['Look straight at the camera.','Nod once, then look straight ahead again.','Match your starting position.'][phase]
    $('progress').value=100*(phase+Math.min(delta/duration,1))/3
    if(m&&phase!==1&&delta>350){
      if(phase===0){pose.push(angles);readings[0].push(m.value)}
      else if(angles.every((a,i)=>Math.abs(a-quantile(pose.map(p=>p[i]),.5))<.05))readings[1].push(m.value)
    }
    if(delta>=duration){
      if(phase===0&&pose.length<6)return reset('Lost tracking. Check marker colour and lighting, then retry.')
      phase++;since=now
      if(phase===3){
        try{const result=assess(...readings);dispose();report(ctx,{...result,sample:false})}
        catch(e){reset(e)}
      }
    }
   }
   tick=requestAnimationFrame(loop)
 }catch(e){dispose();if(cv.isConnected){$('#status').textContent='Camera paused';error(stream?'Could not load the face model. Reload the page or try the study replay.':cameraError(e))}}
}
