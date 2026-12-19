// Run with node tools/verify-fit.mjs [stable|shift|drop] [--mobile] [--shots].
// Only the camera is simulated. The web app, timings and MediaPipe run as shipped.
import {chromium} from 'playwright-core'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'

const root=fileURLToPath(new URL('../',import.meta.url))
const server=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:'0'},windowsHide:true})
const problems=[],requests=[],errors=[]
const check=(ok,description)=>{if(!ok)problems.push(description)}
const selected=process.argv.slice(2).filter(a=>!a.startsWith('--'))
const mobile=process.argv.includes('--mobile'),shots=process.argv.includes('--shots')
const viewport=mobile?{width:390,height:844}:{width:1366,height:768}
const capture=async name=>{
  check(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+' horizontal overflow')
  if(shots)await p.screenshot({fullPage:true,path:fileURLToPath(new URL('./'+(mobile?'mobile-':'desktop-')+name+'.png',import.meta.url))})
}
const button='[data-action="begin"]'
let browser,p
const state=()=>p.evaluate(()=>({
  status:document.querySelector('#status')?.innerText,
  guide:document.querySelector('#guide')?.innerText,
  hint:document.querySelector('#hint')?.innerText,
  disabled:document.querySelector('[data-action="begin"]')?.disabled,
  progress:document.querySelector('progress')?.value,
  shift:document.querySelector('#fitShift')?.textContent,
  tilt:document.querySelector('#fitTilt')?.textContent,
  verdict:document.querySelector('#fitVerdict')?.textContent,
  error:document.querySelector('#error')?.innerText,
  cameras:window.cam.streams.map(s=>s.getVideoTracks()[0].readyState)
}))
const mode=async value=>p.evaluate(value=>{window.cam.mode=value},value)
const pause=ms=>p.waitForTimeout(ms)
const empty=s=>s.disabled&&s.shift==='—'&&s.tilt==='—'&&!/Steady|Shifted|Tilt changed/i.test(s.verdict)
const steady=s=>parseFloat(s.shift)===0&&parseFloat(s.tilt)===0&&/steady/i.test(s.verdict)

async function install(){
  const info=await p.evaluate(async()=>{
    const image=new Image()
    image.src='/assets/studio-model.webp'
    await image.decode()
    const canvas=document.createElement('canvas'),w=canvas.width=960,h=canvas.height=720
    const g=canvas.getContext('2d',{alpha:false})
    const width=668,height=width*image.height/image.width
    function base(){
      g.fillStyle='#d6c5ad'
      g.fillRect(0,0,w,h)
      if(window.cam?.mode!=='blank')g.drawImage(image,(w-width)/2,(h-height)/2,width,height)
    }
    base()
    // An independent still-mode pass locates the eyes for placement of the test props.
    const {FaceLandmarker,FilesetResolver}=await import('/vision/vision_bundle.mjs')
    const files=await FilesetResolver.forVisionTasks('/vision/wasm')
    const model=await FaceLandmarker.createFromOptions(files,{
      baseOptions:{modelAssetPath:'/vision/face_landmarker.task'},runningMode:'IMAGE',numFaces:1
    })
    const f=model.detect(canvas).faceLandmarks[0]
    model.close()
    if(!f)throw Error('Fixture face missing')
    const left=f[33],right=f[263],dx=(right.x-left.x)*w,dy=(right.y-left.y)*h
    const d=Math.hypot(dx,dy),angle=Math.atan2(dy,dx)
    const camera=window.cam={mode:'bare',streams:[],frames:0}
    function draw(){
      const {mode}=camera
      const t=(performance.now()-camera.nod)/3000
      // A small 2D bob for the nod phase. This does not validate real head pose.
      const bob=t>=0&&t<1?Math.sin(Math.PI*t)**2:0
      const slide=mode==='shift'?Math.max(0,Math.min(1,(t-.32)/.22))*.055:mode==='rimsDown'?.055:0
      g.save()
      g.translate(0,bob*22)
      g.scale(1,1-.029*bob)
      base()
      if(!['blank','bare'].includes(mode)){
        g.translate(left.x*w,left.y*h)
        g.rotate(angle)
        g.scale(d,d)
        g.translate(0,slide)
        g.lineWidth=.018
        g.strokeStyle='#362820'
        for(const cx of [.165,.835]){
          g.beginPath()
          g.roundRect(cx-.298,-.206,.596,.431,.136)
          g.stroke()
        }
        g.beginPath()
        g.moveTo(-.178,0);g.lineTo(-.132,0)
        g.moveTo(.46,-.06);g.quadraticCurveTo(.5,-.09,.54,-.06)
        g.moveTo(1.132,0);g.lineTo(1.178,0)
        g.stroke()
        g.fillStyle='#ff00cb'
        for(const x of ['drop','rimsDown'].includes(mode)?[]:mode==='single'?[-.16]:[-.16,1.16]){
          g.beginPath();g.arc(x,0,.03,0,Math.PI*2);g.fill()
        }
      }
      g.restore()
      camera.frames++
    }
    setInterval(draw,40)
    navigator.mediaDevices.getUserMedia=async()=>{
      draw()
      const stream=canvas.captureStream(24)
      camera.streams.push(stream)
      return stream
    }
    return {eyeSpan:d.toFixed(2),shiftPixels:(d*.055).toFixed(2)}
  })
  console.log('Calibration',info)
}

async function run(test,first){
  console.log('CASE',test)
  await p.evaluate(()=>{Object.assign(cam,{mode:'bare',nod:undefined})})
  await p.click('[data-action="live"]')
  await p.waitForSelector('#feed')
  await p.waitForFunction(()=>!/Opening|Preparing|Find face/i.test(document.querySelector('#status')?.innerText||'Opening'))
  await pause(600)
  if(first){
    const start=await state()
    console.log('Bare',start)
    await capture('bare')
    check(empty(start) && /No glasses detected/i.test(start.status),'Bare face warning, unknown measurements and disabled Begin')
    await mode('blank')
    await pause(750)
    const absent=await state()
    console.log('No face',absent)
    check(empty(absent)&&/No face detected/i.test(absent.status),'Missing face warning, unknown measurements and disabled Begin')
    await mode('drop')
    await pause(1950)
    const rims=await state()
    console.log('Glasses without markers',rims)
    await capture('rims')
    check(rims.disabled&&steady(rims)&&/^Glasses detected/i.test(rims.status)&&/rim preview/i.test(rims.hint),'Expected markerless preview with Begin disabled')
    await mode('rimsDown')
    await pause(1150)
    const rimSlide=await state()
    console.log('Markerless movement',rimSlide)
    await capture('rims-down')
    check(rimSlide.disabled&&/shifted down/i.test(rimSlide.verdict),'Markerless preview did not register a down shift, or enabled Begin')
    await p.click('[data-action="quickCompare"]')
    const comparison=p.locator('dialog[open]')
    await comparison.locator('.holdViewer button').last().click()
    check(await comparison.locator('#fitStrip canvas').isVisible() && /Shifted down/i.test(await comparison.innerText()),'Missing aligned rim comparison')
    await capture('quick')
    await comparison.locator('[data-action="close"]').click()
    await p.waitForSelector('dialog #fitStrip',{state:'detached'})
    await mode('single')
    await pause(700)
    const one=await state()
    console.log('Single marker',one)
    check(empty(one),'One hinge alone allowed Begin or stale data')
  }
  await mode('stable')
  await pause(240)
  check((await state()).disabled,'Begin available before a stable baseline')
  await p.waitForSelector(button+':enabled')
  await pause(950)
  const before=await state()
  console.log('Ready',before)
  if(first)await capture('ready')
  check(!before.disabled&&steady(before),'Both markers failed to unlock steady baseline')
  await p.locator('.fitNumbers button').last().click()
  check((await p.locator('#fitBand').textContent()).includes('Tilt'),'Live tilt graph missing')
  await p.locator('.fitNumbers button').first().click()
  const started=Date.now()
  await p.click(button)
  await p.waitForFunction(()=>/nod/i.test(document.querySelector('#guide')?.textContent || ''))
  await p.evaluate(test=>{cam.nod=performance.now();cam.mode=test==='stable'?'stable':'shift'},test)
  await p.waitForFunction(()=>/again|final|return/i.test(document.querySelector('#guide')?.textContent || ''))
  await pause(test==='drop'?1150:860)
  const live=await state()
  console.log('Final hold',live)
  if(test==='shift')await capture('shift')
  if(test!=='stable'){
    check(parseFloat(live.shift)>=5&&parseFloat(live.shift)<=6&&/shifted down/i.test(live.verdict),'Expected live 5–6% down shift')
  }else check(steady(live),'Stable frame showed live movement')
  if(test==='drop'){
    await mode('rimsDown')
    await pause(315)
    const lost=await state()
    console.log('Tracking lost',lost)
    check(empty(lost),'Tracking dropped yet Begin enabled or stale readout')
    await pause(1880)
    const reset=await state()
    console.log('After deadline',reset)
    check(!(await p.locator('[data-action="save"]').count()),'Markers lost during final hold yet report produced')
    // The independent rim preview may relock at zero after a fresh baseline.
    const relocked=reset.disabled&&steady(reset)&&/rim preview/i.test(reset.hint)
    check((empty(reset)||relocked)&&reset.progress===0&&reset.error,'Lost tracking did not return to disabled start')
    if(await p.locator('[data-action="cancel"]').count())await p.click('[data-action="cancel"]')
    return
  }
  await p.waitForSelector('[data-action="save"]',{timeout:4200})
  const elapsed=Date.now()-started
  await capture(test+'-report')
  const values=await p.locator('.metrics b').allTextContents()
  const shift=parseFloat(values[0]),tilt=parseFloat(values[1])
  const text=await p.locator('main').innerText()
  const evidence=await p.locator('#fitEvidence').isVisible()
  check(evidence,'Missing evidence visual')
  if(evidence){
    const strip=p.locator('#fitStrip canvas')
    check(await strip.isVisible(),'Missing aligned camera view')
    await p.locator('.holdViewer button').last().click()
    check(await strip.isVisible()&&await p.locator('.holdViewer button').last().getAttribute('aria-pressed')==='true','Final view unavailable')
    await p.locator('#fitAxis button').last().click()
    check((await p.locator('#fitDetails').innerText()).includes('°')&&await p.locator('#fitHistory svg').isVisible(),'Tilt plot unavailable')
  }
  console.log('Report',{elapsed,values,guidance:text.match(/steady|shifted down/i)?.[0],evidence})
  check(elapsed>=7950&&elapsed<=11500,'Unexpected test duration: '+elapsed)
  check(Math.abs(tilt)<1.8,'Unexpected tilt: '+tilt)
  if(test==='stable'){
    check(shift===0 && tilt===0 && /Steady/i.test(text),'Expected unflagged stable report')
  }else{
    check(shift>=5&&shift<=6 && /Shifted down/i.test(text) && /exceeds the review threshold/i.test(text),'Expected 5–6% shift and flagged report')
  }
  check((await state()).cameras.every(s=>s==='ended'),'Stream remained active after report')
  if(test==='shift'){
    await p.click('[data-action="save"]')
    await p.waitForURL(/#passport$/)
    const entry=await p.evaluate(()=>JSON.parse(localStorage.getItem('refit.sessions'))[0])
    check(entry.rawY>5&&entry.tiltTrace.length===entry.trace.length,'Missing measured evidence in Passport')
    check(!/image\/|photo|canvas|landmark|profile|base64/i.test(JSON.stringify(entry)),'Unexpected image or biometric field saved')
    await p.evaluate(id=>location.hash='passport/'+id,entry.id)
    await p.waitForSelector('#fitEvidence')
    check(!(await p.locator('#fitStrip').count()),'Private reference view persisted after leaving the report')
    await p.evaluate(()=>location.hash='fit')
    await p.waitForSelector('[data-action="live"]')
  }else await p.click('[data-action="again"]')
}

try{
  const log=String((await once(server.stdout,'data'))[0])
  const origin=log.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0]
  assert.ok(origin)
  console.log('Local test',origin)
  browser=await chromium.launch({headless:true,channel:'chrome',
    args:['--enable-unsafe-swiftshader','--disable-background-networking','--disable-notifications']})
  p=await browser.newPage({viewport,isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce',permissions:[],serviceWorkers:'block'})
  p.setDefaultTimeout(13000)
  p.on('pageerror',e=>errors.push(e.message))
  await p.route('**/*',r=>{
    const url=new URL(r.request().url())
    if(url.origin===origin)return r.continue()
    requests.push(url.origin)
    return r.abort()
  })
  await p.goto(origin+'/#fit')
  await p.waitForSelector('[data-action="live"]')
  await install()
  const tests=selected.length?selected:['stable','shift','drop']
  for(const [i,test] of tests.entries())await run(test,!i)
  check((await state()).cameras.every(s=>s==='ended'),'Stream remained active after teardown')
  check(!errors.length,'Browser errors '+errors.join(', '))
  check(!requests.length,'External request attempted')
  console.log('Checks',problems.length?problems:'passed')
  process.exitCode=problems.length?1:0
}catch(e){
  console.error('Failed',e.message,await state().catch(()=>null),errors)
  process.exitCode=1
}finally{
  await browser?.close()
  server.kill()
}
