import {hingePair,quantile} from './engine.js'
import {FitSession,observation,motionLabel} from './fit-motion.js'
import {RimPreview} from './rim-preview.js'
import {frameFeatures,threshold} from './eyewear.js'
import {startRun} from './trace.js'
import {checkFit} from './verify.js'
import {$,icon,btn,intro,media,stop,sourceTag,activate,error,show,modal,cameraError,mirrorButton,previewMirror} from './ui.js'
import {createTracker} from './tracker.js'
let detector
export function loadDetector(){
 return detector??=createTracker('VIDEO').catch(e=>{detector=null;throw e})
}
const title=intro('FitCheck','Measure how the frame moves relative to the face.')
const info='<p class="small">Experimental screening only. Confirm the fit with the wearer.</p>'
export function fit(ctx){
 show(title+`<div class="split"><div class="hero photo"><img src="assets/fit.png" alt="Navy frames showing where to place two pink markers"><div class="pin a"></div><div class="pin b"></div></div>
 <section class="panel"><h2>Prepare the frame</h2><ol>
 <li>Wear your glasses for a live preview. For the eight-second test, place a bright pink dot about 5 mm wide on each outer hinge.</li>
 <li>Face the camera in even light. Keep your eyes and both dots visible.</li>
 <li>Hold still, nod gently, then return to your starting position.</li></ol>
 <div class="row">${btn('Open camera','camera','live')}${btn('Study replay','play','study','outline')}</div>
 <p class="small">Compare two aligned views after the test. Images stay in memory until you leave the report.</p><p id="error" role="alert"></p></section></div>`)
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
export function report(ctx,r,photos){
 const run=startRun(r.sample?'FitCheck · study':'FitCheck · live'),at=performance.now()
 const valid=checkFit(r)
 run.step('Review rule',at,valid?(r.flagged?'Prefer adjustable pads':'Standard ranking'):'Conflicting review flag',valid?'ok':'blocked')
 run.finish(valid?'Report verified':'Retest',valid?null:'fit')
 if(!valid){fit(ctx);error('Inconsistent report. Repeat FitCheck.');return}
 const choice=r.flagged?'Check frame stability':'Review with wearer'
 const measured=!r.sample&&r.tiltTrace
 show(intro('Fit report',r.sample?r.task+' · Study recording':'Camera · Neutral holds before and after movement')+
 `<div class="split ${measured?'fitResult':''}"><section class="panel"><div class="between"><h2>Movement profile</h2>${sourceTag(r.sample)}</div>
 ${measured?reportEvidence(r,photos):graph(r.trace,r.split)}<div class="between small" ${measured?'hidden':''}><span>${r.sample?'0 s':'First hold'}</span>Down is positive<span>${r.sample?'10 s':'Final hold'}</span></div>
 ${measured?'':metrics(r)}<p class="small">${r.sample?'Central 90% ranges. Niehorster et al. (2026), participant 01. <a href="https://doi.org/10.1145/3803534" target="_blank" rel="noreferrer">Study</a> · CC BY-NC-SA 4.0.':'Shift is a percentage of the distance between the outer eye corners. The gap separates the two holds.'}</p></section>
 <section class="panel"><div class="eyebrow">${measured?'FitCheck result':'Staff guidance'}</div><h2>${measured?motionLabel(r):choice}</h2>
 ${measured?metrics(r):''}
 ${measured?`<p>${r.flagged?'Change exceeds the review threshold.':r.vertical||r.tilt?'A small change was detected below the review threshold.':'Both readings are within camera noise. No clear shift or tilt was measured.'}</p>`:''}
 <p>${r.flagged?'Inspect the bridge contact and temple alignment, then repeat the test. ReFrame will prioritise adjustable pads within each candidate group.':'Ask about pressure and comfort before handover. Retest if the wearer reports movement.'}</p>
 <p class="small">Review rule · ${r.sample?'vertical range ≥ 4 mm':'absolute shift ≥ 2.2% or tilt change ≥ 1.8°'}. These thresholds are provisional.</p>
 <div class="row">${btn('Find frames','glasses','link')}${btn(r.id?'Open passport':'Save report','book-user','save','outline')}${btn('Retest','refresh-cw','again','text')}</div>${info}</section></div>`)
 if(measured)bindEvidence(r,photos)
 activate({link:()=>{ctx.linked=r;location.hash='lens'},save:()=>{if(r.id||ctx.save('fit',r))location.hash='passport'},again:()=>r.sample?study(ctx):fit(ctx)})
}

// Keep the same vertical scale for small and large signals so tiny jitters
// never fill the chart. Blank stretches are real gaps, not zero readings.
function plot(samples,band,unit,split=0){
 const range=Math.max(unit==='%'?5:4,...samples.map(v=>Math.abs(v??0)))
 const y=v=>50+44*v/range
 const x=i=>split?(i<split?i*212/(split-1):244+(i-split)*212/(samples.length-split-1)):
   456*(i+80-samples.length)/79
 const path=samples.map((v,i)=>v==null?'':(i===split||samples[i-1]==null?'M':'L')+x(i).toFixed(1)+' '+y(v).toFixed(1)).join(' ')
 const last=samples.at(-1)
 return `<svg class="fitPlot" viewBox="0 0 456 100" preserveAspectRatio="none" aria-hidden="true">
  <rect x="0" y="${y(-band)}" width="456" height="${88*band/range}" fill="#e0efe8"/>
  <path d="M0 50H456" stroke="#719787" stroke-dasharray="4 4"/>
  ${split?'<rect x="217" width="22" height="100" fill="white"/>':''}
  <path d="${path}" fill="none" stroke="#096455" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
  ${last==null?'':`<circle cx="456" cy="${y(last)}" r="3.4" fill="#096455"/>`}</svg>`
}
const signed=(n,digits=1)=>Math.abs(n)<.5*10**-digits?(0).toFixed(digits):(n>0?'+':'−')+Math.abs(n).toFixed(digits)
const switchViews=(a,b)=>`<div class="holdViewer"><div id="fitStrip"></div>
 <div class="fitSelect"><button aria-pressed="true">${a}</button><button aria-pressed="false">${b}</button></div></div>`
function reportEvidence(r,photos){
 return `<div id="fitEvidence">
  ${photos?`${switchViews('First hold','Final hold')}
    <p class="small">Switch views to compare the rims. Both images are aligned to your eye corners and disappear when you leave.</p>`:''}
  <div id="fitAxis" class="fitSelect"><button aria-pressed="true">Vertical shift</button><button aria-pressed="false">Tilt</button></div>
  <div id="fitHistory"></div>
  <div class="between small"><span>First · ${r.split} readings</span><span>Final · ${r.trace.length-r.split} readings</span></div>
  <p class="small" id="fitDetails"></p></div>`
}
function fitTabs(selector,draw){
 const buttons=[...$(selector).querySelectorAll('button')]
 buttons.forEach((b,i)=>b.onclick=()=>{buttons.forEach(x=>x.setAttribute('aria-pressed',String(b===x)));draw(i)})
 draw(0)
}
function bindEvidence(r,photos){
 if(photos)fitTabs('.holdViewer .fitSelect',i=>$('#fitStrip').replaceChildren(photos[i]))
 fitTabs('#fitAxis',i=>{
  const [values,band,raw,unit]=i?[r.tiltTrace,r.tiltBand,r.rawRoll,'°']:[r.trace,r.verticalBand,r.rawY,'%']
  $('#fitHistory').innerHTML=plot(values,band,unit,r.split)
  $('#fitDetails').textContent=`Median difference ${signed(raw,2)}${unit}. Green shows the ±${band.toFixed(2)}${unit} noise band. ${Math.abs(raw)<=band?'Inside the band counts as steady.':'The change is outside the band.'}`
 })
}

// Align the eye line to a fixed reference in memory. Nothing is encoded
// or included in the saved report, the run log, or the store handoff.
function eyeStrip(canvas,l,r,strip){
 strip??=document.createElement('canvas')
 if(strip.width!==480){strip.width=480;strip.height=190}
 const ctx=strip.getContext('2d')
 ctx.resetTransform()
 ctx.clearRect(0,0,strip.width,strip.height)
 const dx=r.x-l.x,dy=r.y-l.y,k=240/Math.hypot(dx,dy)
 ctx.translate(240,85);ctx.rotate(-Math.atan2(dy,dx));ctx.scale(k,k)
 ctx.drawImage(canvas,-(l.x+r.x)/2,-(l.y+r.y)/2)
 strip.dataset.mirrored=canvas.dataset.mirrored
 return strip
}
function representative(photos,r){
 return photos.map((list,i)=>{
  const offset=i?r.split:0
  const distance=j=>Math.abs(r.trace[offset+j]-(i?r.rawY:0))+Math.abs(r.tiltTrace[offset+j]-(i?r.rawRoll:0))
  const index=list.reduce((best,_,j)=>distance(j)<distance(best)?j:best,0)
  const strip=list[index]
  strip.setAttribute('aria-label',i?'Glasses at the end of the test':'Glasses at the start of the test')
  return strip
 })
}
function guides(g,l,r,pair,baseline,rim){
 const dx=r.x-l.x,dy=r.y-l.y
 const at=(x,y)=>({x:l.x+(x*dx-y*dy)/100,y:l.y+(y*dx+x*dy)/100})
 const draw=(p,q,color,width=1)=>{
  g.beginPath();g.moveTo(p.x,p.y);g.lineTo(q.x,q.y)
  g.strokeStyle=color;g.lineWidth=width;g.stroke()
 }
 const dot=(p,rad,color)=>{
  g.beginPath();g.arc(p.x,p.y,rad,0,2*Math.PI)
  g.strokeStyle=color;g.lineWidth=2;g.stroke()
 }
 g.save()
 g.shadowBlur=3;g.shadowColor='#0009'
 dot(l,3,'white');dot(r,3,'white')
 if(pair&&baseline){
  const rise=Math.tan(baseline.roll*Math.PI/180)*65
  g.setLineDash([5,5])
  draw(at(-15,baseline.y-rise),at(115,baseline.y+rise),'#ffda89',2)
  g.setLineDash([])
 }
 if(pair){
  draw(pair.left,pair.right,'#74ffdc',1.5)
  for(const p of [pair.left,pair.right])dot(p,Math.max(7,Math.sqrt(p.n/Math.PI)+4),'#74ffdc')
 }
 if(rim){
  g.setLineDash([5,5])
  draw(at(16,rim.reference[0]),at(84,rim.reference[1]),'#ffda89',2)
  g.setLineDash([])
  rim.anchors.forEach((y,i)=>dot(at(i?84:16,y),6,'#74ffdc'))
 }
 g.restore()
}

async function live(ctx){
 let stream,disposed=false,tick,last=-1,previous=0,watchdog
 const session=new FitSession(),rims=new RimPreview()
 let photos=[[],[]],history=[],presence=[],source='',active=false,firstRim,lastRim
 const dispose=()=>{disposed=true;cancelAnimationFrame(tick);clearTimeout(watchdog);stop(stream);photos=[];firstRim=lastRim=null;session.clear();rims.clear()}
 ctx.cleanup=dispose
 show(title+`<div class="split fitLive">
  <div class="fitPreview"><div class="video"><video muted playsinline hidden></video><canvas id="feed"></canvas>${mirrorButton}
   <span class="badge" id="status">Opening camera…</span></div>
   <div class="fitKey"><span>Eye corners</span><span>Frame points</span><span>Starting line</span></div>
   <p class="small">Keep your face level. Watch the frame points against the dashed line. Shift is relative to the distance between your outer eye corners.</p>
  </div>
  <section class="panel" aria-label="Live fitting">
   <div class="between"><div class="eyebrow">Live fitting</div><span id="fitCount">0 / 2 markers</span></div>
   <h2 id="guide" role="status">Face forward</h2>
   <progress max="100" value="0" aria-label="Test progress" hidden></progress>
   <p id="hint">Waiting for the camera. Keep your eyes and both hinges visible.</p>
   <div class="fitReadout">
    <div class="between"><strong id="fitVerdict" role="status">Waiting for tracking</strong>
    <button data-action="zero" disabled>${icon('refresh-cw',14)}Reset zero</button></div>
    <div class="fitNumbers" role="group" aria-label="Choose a live graph">
     <button aria-pressed="true"><span>Vertical shift</span><strong id="fitShift">—</strong></button>
     <button aria-pressed="false"><span>Tilt change</span><strong id="fitTilt">—</strong></button></div>
    <div id="fitSignal" aria-hidden="true"></div>
    <div id="fitBand">Readings appear after a steady hold.</div>
   </div>
   <div class="row">${btn('Begin test','scan-face','begin')}${btn('Compare views','glasses','quickCompare')}${btn('Close camera','x','cancel','outline')}</div>
   <p id="error" role="alert"></p>
   ${btn('Use study replay','play','study','text')}
  </section></div>`)
 const v=$('video'),cv=$('#feed'),g=cv.getContext('2d',{willReadFrequently:true})
 const begin=$('[data-action="begin"]'),zero=$('[data-action="zero"]'),progress=$('progress')
 const compare=$('[data-action="quickCompare"]')
 compare.hidden=true
 const status=$('#status'),guide=$('#guide'),hint=$('#hint'),count=$('#fitCount')
 const verdict=$('#fitVerdict'),shift=$('#fitShift'),tilt=$('#fitTilt'),band=$('#fitBand'),signal=$('#fitSignal')
 const set=(node,text)=>{if(node.textContent!==text)node.textContent=text}
 begin.disabled=true
 let axis=0
 const axes=[...document.querySelectorAll('.fitNumbers button')]
 axes.forEach((button,i)=>button.onclick=()=>{
  axis=i
  axes.forEach((b,k)=>b.setAttribute('aria-pressed',String(k===axis)))
  drawSignal()
 })
 function drawSignal(){
  const m=history.at(-1)
  const unit=axis?'°':'%',limit=axis?m?.tiltBand:m?.verticalBand
  const name=axis?'Tilt':'Vertical shift'
  set(band,m?`${source==='rims'?'Rim estimate':'Hinges'} · ${name} · Green band ±${limit.toFixed(2)}${unit}`:'No current reading')
  signal.innerHTML=m?plot(history.map(h=>h?(axis?h.rawRoll:h.rawY):null),limit,unit):''
 }
 function showMotion(m,mode,waiting){
  if(mode!==source){source=mode;history=[]}
  zero.disabled=active||(!session.baseline&&!rims.first)
  history.push(m??null)
  if(history.length>80)history.shift()
  set(verdict,m?motionLabel(m):waiting)
  verdict.dataset.tone=m?(m.vertical||m.tilt?'change':'steady'):'idle'
  set(shift,m?signed(m.vertical)+'%':'—')
  set(tilt,m?signed(m.tilt)+'°':'—')
  drawSignal()
 }
 function clear(){
  session.clear();photos=[[],[]];rims.clear();history=[];presence=[]
  firstRim=lastRim=null;compare.hidden=true
  set(count,'0 / 2 markers');status.dataset.lock='no'
  active=false;begin.hidden=false;begin.disabled=true;progress.hidden=true;progress.value=0
  showMotion(null,'','Waiting for tracking')
 }
 function cameraFault(message){
  dispose();clear();set(status,'Camera paused');set(guide,'Camera paused')
  set(hint,'Close the camera and try again.');error(message)
 }
 function checkStream(){
  if(disposed)return
  if(performance.now()-previous>850){
   clear();set(status,'Camera paused');set(guide,'No live video');set(hint,'Check your camera connection.');g.clearRect(0,0,cv.width,cv.height)
  }
  watchdog=setTimeout(checkStream,350)
 }
 activate({
  cancel:()=>{dispose();fit(ctx)},
  quickCompare:()=>{
   const motion=history.at(-1)
   if(!firstRim||!lastRim||source!=='rims'||!motion)return
   const stills=[firstRim,lastRim]
   stills[0].setAttribute('aria-label','Starting rim position')
   stills[1].setAttribute('aria-label','Current rim position')
   lastRim=null
   modal('Compare the rims',`${switchViews('Starting position','Current position')}
    <p><strong>${motionLabel(motion)}</strong> · ${signed(motion.vertical)}% shift · ${signed(motion.tilt)}° tilt</p>
    <p class="small">Switch between the two snapshots. The eye corners stay aligned so you can check the rim estimate. Close this view to return to live tracking.</p>`)
   const dialog=$('dialog')
   fitTabs('dialog .fitSelect',i=>dialog.querySelector('#fitStrip').replaceChildren(stills[i]))
   dialog.addEventListener('close',()=>dialog.querySelector('.holdViewer')?.remove(),{once:true})
  },
  zero:()=>{if(!active){clear();error('')}},
  begin:()=>{
   if(!session.begin(performance.now()))return
   error('');begin.hidden=true;active=true;zero.disabled=true;progress.hidden=false
   photos=[[],[]];history=[]
  }
 })
 try{
  stream=await media()
  if(disposed)return stop(stream)
  previewMirror(stream,cv,$('.flipPreview'))
  v.srcObject=stream;await v.play()
  if(disposed)return
  set(status,'Preparing face model…')
  const model=await loadDetector()
  if(disposed)return
  const w=cv.width=800,h=cv.height=Math.round(w*v.videoHeight/v.videoWidth)
  previous=performance.now()
  checkStream()
  function update(now){
   g.drawImage(v,0,0,w,h)
   // Detect landmarks and hinge colours on the very same decoded frame.
   const f=model.detectForVideo(cv,now).faceLandmarks[0]
   const point=i=>({x:f[i].x*w,y:f[i].y*h})
   const l=f&&point(33),r=f&&point(263)
   const span=f?Math.hypot(r.x-l.x,r.y-l.y):0
   const close=f&&span>=78
   const pixels=close?g.getImageData(0,0,w,h):null
   const {pair,count:n}=pixels?hingePair(pixels,l,r):{pair:null,count:0}
   const value=close?observation(l,r,point(1),pair):null
   const phase=session.phase,recorded=session.holds[phase/2]?.length
   const at=session.started
   const state=session.step(pair?value:null,now)
   if(state.error){
    const run=startRun('FitCheck · live')
    run.step('Hold quality',at,'Insufficient or unstable tracking','blocked');run.finish('Retest','fit')
    clear();error(state.error)
   }
   if(state.result){
    if(photos[1].length<state.finalCount)photos[1].push(eyeStrip(cv,l,r))
    const views=representative(photos,state.result)
    dispose();report(ctx,{...state.result,sample:false},views);return
   }
   if(recorded!==undefined&&session.holds[phase/2].length>recorded)photos[phase/2].push(eyeStrip(cv,l,r))
   const features=pixels&&!n?frameFeatures(pixels,l,r):null
   if(features){
    presence.push(features.score)
    if(presence.length>5)presence.shift()
   }else presence=[]
   const seen=features&&presence.length>=3&&quantile(presence,.5)>=threshold
   const previousRim=rims.first
   const rim=seen&&!active?rims.read(features,value,now):null
   if(!seen||active){rims.clear();firstRim=lastRim=null}
   if(rims.first&&rims.first!==previousRim)firstRim=eyeStrip(cv,l,r)
   if(rim)lastRim=eyeStrip(cv,l,r,lastRim)
   begin.disabled=!session.ready
   begin.hidden=active||!!seen
   compare.hidden=active||!seen
   compare.disabled=!rim
   if(f)guides(g,l,r,pair,session.baseline,rim)
   set(count,n+' / 2 markers')
   status.dataset.lock=pair||rim?'yes':'no'
   const ready=session.baseline
   const label=!f?'No face detected':!close?'Move closer':pair?'Glasses tracked':
      n===2?'Check marker positions':n===1?'One marker visible':active?'Markers lost':seen?'Glasses detected':'No glasses detected'
   set(status,label)
   const step=session.phase
   if(active)progress.value=100*Math.min(1,(now-session.started)/8000)
   let heading=label,help='Put on your glasses. Add a bright pink dot to each hinge for the full test.'
   let waiting='Waiting for glasses'
   if(!f||!close){
    help=f?'Move closer so both hinges are clear.':'Face the camera in even light with both eyes visible.'
    waiting='Tracking paused'
   }else if(!pair){
    if(n||active){
     help='Keep one bright pink dot visible at each outer hinge. Remove other pink objects nearby.'
     waiting='Tracking paused'
    }else if(seen){
     heading='Glasses detected'
     help=(rim?'Rim preview · Compare views to check for movement.':'Rim preview · Face forward and hold still.')+' Add two pink hinge markers for a measured test.'
     waiting='Finding both rims'
    }
   }else if(step===1){
    heading='Nod gently';help='Nod once and return to your starting position. Readings pause during the nod.'
    waiting='Nod excluded'
   }else if(state.offPose){
    heading='Face forward';help='Match your starting angle to resume measurement.'
    waiting='Tracking paused'
   }else if(active){
    heading=step===0?'Hold still':'Hold still again'
    help=step===0?'Keep both dots in view while we set your starting line.':'Stay level while we check the final position.'
    waiting='Checking the hold'
   }else{
    heading=session.ready?'Ready to test':'Hold still'
    help=session.ready?'Watch the dots against the starting line, or begin the 8-second test.':'Keep both dots still while we set your starting line.'
    waiting=ready?'Checking movement':'Setting zero'
   }
   set(guide,heading);set(hint,help)
   showMotion(state.motion??rim,pair?'hinges':seen?'rims':'',waiting)
  }
  function loop(now){
   if(disposed)return
   if(v.currentTime!==last&&now-previous>=50){
    previous=now;last=v.currentTime
    try{update(now)}catch{cameraFault('Could not read this frame. Close the camera or try the study replay.')}
   }
   if(!disposed)tick=requestAnimationFrame(loop)
  }
  tick=requestAnimationFrame(loop)
 }catch(e){if(!disposed)cameraFault(stream?'Could not start the face model. Reload or try the study replay.':cameraError(e))}
}
