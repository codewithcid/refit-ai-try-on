import {chromium} from 'playwright-core'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const browser=await chromium.launch({...process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'},args:['--enable-unsafe-swiftshader']})
const page=await browser.newPage({viewport:{width:1366,height:850},reducedMotion:'reduce'})
const errors=[]
page.on('pageerror',err=>{errors.push(err.message);console.error(err.message)})
page.setDefaultTimeout(process.argv[2]?90000:30000)
const click=s=>page.locator(s).click()
const go=async name=>{await page.evaluate(n=>location.hash=n,name);await page.waitForTimeout(300)}
const wait=s=>page.waitForSelector(s)
const mirror=async (selector,on)=>{
 await wait(selector+'[data-mirrored="'+on+'"]')
 assert.equal(await page.locator(selector).evaluate(el=>getComputedStyle(el).transform.startsWith('matrix(-1,')),on)
}
const installCamera=()=>page.evaluate(async src=>{
 const cv=document.createElement('canvas'),img=new Image()
 img.src=src;await img.decode()
 cv.width=960;cv.height=640
 const g=cv.getContext('2d')
 window.state={shift:0,tilt:0,blank:false,deny:false}
 setInterval(()=>{
 g.save();g.fillStyle='#222';g.fillRect(0,0,960,640);g.translate(480+state.shift,320);g.rotate(state.tilt)
 if(!state.blank)g.drawImage(img,74,14,300,200,-480,-320,960,640)
 g.restore()
 },40)
 navigator.mediaDevices.getUserMedia=async()=>{
 if(state.deny)throw new DOMException('Denied','NotAllowedError')
 window.count=(window.count||0)+1; return window.stream=cv.captureStream(24)
 }
},'data:image/png;base64,'+readFileSync('fixtures/ar-test.png').toString('base64'))


try{
 await page.goto(process.argv[2]||'http://127.0.0.1:4173/',{waitUntil:'domcontentloaded'})
 await wait('.tryDock')
 await installCamera()
 await click('.tryDock')
 await wait('.mirror.tracking')
 await mirror('.mirror video',true)
 await page.evaluate(()=>{state.shift=38;state.tilt=.10})
 await click('.flipPreview')
 await mirror('.mirror video',false)
 await click('[data-style="3"]')
 await wait('[data-style="3"][aria-pressed=true]')
 await click('.keepFrame')
 await page.evaluate(()=>state.blank=true)
 await page.waitForSelector('.mirror.tracking',{state:'detached'})
 await page.evaluate(()=>state.blank=false)
 await wait('.mirror.tracking')
 await click('.flipPreview')
 await click('.freezeView')
 await wait('#look0 canvas')
 assert.equal(await page.textContent('#look0 strong'),'Mira')
 assert.equal(await page.evaluate(()=>stream.getTracks()[0].readyState),'ended')
 assert.equal(await page.evaluate(()=>count),1)
 console.log('AR recovered, switched in one stream, released camera and handed off to portrait comparison')
 await go('fit')
 await click('[data-action=live]')
 await mirror('#feed',true)
 await click('[data-action=cancel]')
 await go('lens')
 await click('[data-action=photo]')
 await mirror('.snapshot',true)
 await click('[data-action=back]')
 await go('study')
 await click('[data-action=report]')
 await click('[data-action=link]')
 await click('[data-action=sample]')
 await wait('.overlay')
 assert.equal(await page.textContent('.overlay h2'),'Orion Air')
 await click('[data-action=filter3]')
 assert.equal(await page.locator('[data-action=save]').count(),0)
 await click('[data-action=filter1]')
 await click('[data-action=save]')
 await wait('.passCard')
 assert.equal(await page.locator('.passCard').count(),2)
 await click('[data-action=checks]')
 await click('#runSuite')
 await wait('#scores .checkRow')
 assert.equal(await page.locator('#scores .amber').count(),0)
 for(const challenge of ['#inject','#outside','#normal']){
   await click(challenge);await click('#probe')
   assert.ok((await page.textContent('#verdict')).startsWith(challenge==='#normal'?'Eligible':'Blocked'))
   if(challenge==='#inject'){
     await click('#related')
     assert.match(await page.textContent('#scores'),/2 \/ 2 passed/)
   }
 }
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('refit.sessions')).length),1)
 assert.ok(await page.evaluate(()=>JSON.parse(sessionStorage.getItem('refit.runs.v1')).some(r=>r.name==='Live try-on'&&r.steps.some(s=>s.detail.includes('valid poses')))))
 await click('#runSuite')
 await page.evaluate(()=>scrollTo(0,0))
 await page.screenshot({path:'verification.png'})
 await page.setViewportSize({width:375,height:812})
 for(const name of ['checks','passport','lens','fit']){
   await go(name)
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+' overflow')
 }
 await go('passport')
 await click('[data-action=catalogue]')
 await page.setInputFiles('#catalog',{name:'bad.json',mimeType:'application/json',buffer:Buffer.from('[{"external":"override"}]')})
 await page.waitForFunction(()=>document.querySelector('#notice')?.textContent.includes('invalid'))
 assert.equal(await page.evaluate(()=>localStorage.getItem('refit.custom')),null)
 await click('[data-action=close]')
 await click('[data-action=checks]')
 await click('#related')
 assert.match(await page.textContent('#scores'),/1 \/ 1 passed/)
 await page.screenshot({path:'verification-mobile.png'})
 console.log('FitCheck, ReFrame, Passport, action gate, trace and mobile layout passed')
 assert.deepEqual(errors,[])
}finally{await browser.close()}
