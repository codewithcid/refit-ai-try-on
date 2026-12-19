// node tools/verify-flip.mjs. Uses only the bundled studio demo in an
// isolated browser and an ephemeral loopback server. Writes no portraits.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {fileURLToPath} from 'node:url'

const root=fileURLToPath(new URL('../',import.meta.url))
const server=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:'0'},windowsHide:true})
let browser
try{
 const [line]=await once(server.stdout,'data')
 const origin=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0]+'/'
 browser=await chromium.launch({channel:'chrome'})
 for(const mobile of [false,true]){
   const viewport=mobile?{width:375,height:812}:{width:1366,height:768}
   const p=await browser.newPage({viewport,isMobile:mobile,hasTouch:mobile,reducedMotion:mobile?'reduce':'no-preference'})
   const errors=[]
   p.on('pageerror',e=>errors.push(e.message))
   await p.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort())
   const click=s=>mobile?p.tap(s):p.click(s)
   const attempts=()=>p.evaluate(async()=>(await import('./pilot.js')).attempts.length)
   const selected=()=>p.getAttribute('[data-flip][aria-pressed=true]','data-flip')
   const matches=selector=>p.evaluate(s=>{
     const pixels=sel=>document.querySelector(sel).getContext('2d').getImageData(0,0,920,920).data
     const one=pixels('#flipStage canvas'),other=pixels(s)
     return one.every((v,i)=>v===other[i])
   },selector)
   await p.goto(origin+'#picks')
   await click('#useDemo')
   await p.waitForFunction(()=>document.querySelector('#editNotice')?.textContent.startsWith('10 of 10'))
   await click('[data-select="0"]')
   await click('[data-select="1"]')
   await click('#comparePicks')
   await p.waitForSelector('#switchView:enabled')
   await p.waitForFunction(()=>document.querySelector('#photoStatus')?.textContent)
   const before=await attempts()
   await click('#switchView')
   assert.equal(await selected(),'a')
   assert.ok(await matches('#look0 canvas'))
   await click('#flipStage')
   assert.equal(await selected(),'b')
   assert.ok(await matches('#look1 canvas'))
   await click('[data-flip="original"]')
   assert.equal(await selected(),'original')
   assert.equal(await matches('#look1 canvas'),false)
   if(mobile){
     await click('[data-flip="a"]')
     const box=await p.locator('#flipStage').boundingBox()
     const touch=await p.context().newCDPSession(p)
     const move=(type,x)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x,y:box.y+95}]:[]})
     await move('touchStart',270);await move('touchMove',210);await move('touchMove',90)
     // End the gesture at rest. Chrome consumes the next tap to stop a fling.
     await p.waitForTimeout(150);await move('touchEnd')
     assert.equal(await selected(),'b')
     for(const [width,height] of [[320,568],[812,375],[375,812]]){
       await p.setViewportSize({width,height})
       assert.ok(await p.evaluate(()=>{
         const dialog=document.querySelector('dialog')
         const box=dialog.getBoundingClientRect()
         return document.documentElement.scrollWidth<=innerWidth&&box.bottom<=innerHeight&&
           dialog.scrollHeight<=dialog.clientHeight+1&&dialog.scrollWidth<=dialog.clientWidth+1
       }),width+'px overflow')
     }
     await click('#closeFlip')
   }else{
     for(const [key,next] of [['a','a'],['b','b'],['o','original'],['ArrowLeft','a'],['ArrowRight','b']]){
       await p.keyboard.press(key)
       assert.equal(await selected(),next)
     }
     await p.keyboard.press('Escape')
   }
   await p.waitForSelector('#flipStage',{state:'detached'})
   assert.equal(await p.getAttribute('#look1','aria-pressed'),'true')
   await p.locator('#fitSize').fill('112')
   await p.waitForTimeout(90)
   await click('#switchView')
   assert.ok(await matches('#look1 canvas'))
   await click('#closeFlip')
   await click('#bare')
   await click('#switchView')
   assert.equal(await selected(),'original')
   assert.ok(await matches('#look0 canvas'))
   await click('#closeFlip')
   await click('#bare')
   await p.goBack()
   await p.waitForSelector('#comparePicks')
   await p.goForward()
   await p.waitForSelector('#switchView:enabled')
   assert.equal(await p.inputValue('#fitSize'),'112')
   assert.equal(await attempts(),before)
   for(const selector of ['#saveSingle','#downloadLook']){
     const downloaded=p.waitForEvent('download')
     await click(selector)
     const file=await downloaded
     assert.equal(await file.failure(),null)
     assert.match(file.suggestedFilename(),/\.png$/)
   }
   // Changing a shortlist or clearing its photo invalidates the history entry.
   await click('#switchView')
   await p.goBack()
   await p.waitForSelector('#comparePicks')
   await click(mobile?'#clearPicks':'[data-select="2"]')
   await p.goForward()
   await p.waitForSelector('.photoStart:visible')
   assert.equal(await p.locator('.portraitSlot canvas').count(),0)
   assert.equal(await attempts(),before)
   assert.deepEqual(errors,[])
   await p.close()
   console.log((mobile?'Mobile touch':'Desktop keyboard')+' passed. Matched pixels, original, adjustment, history, exports and stale-state checks.')
 }
}finally{
 await browser?.close()
 server.kill()
}
