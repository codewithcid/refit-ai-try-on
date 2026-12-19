import {chromium} from 'playwright-core'
import {readFileSync} from 'node:fs'
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
const page=await browser.newPage({viewport:{width:1440,height:900}})
page.setDefaultTimeout(15000)
page.on('pageerror',err=>console.log('ERROR',err.message))
page.on('console',m=>{if(['log','error'].includes(m.type()))console.log(m.text().slice(0,250))})
async function shot(n,ms=300){await page.waitForTimeout(ms);await page.screenshot({path:'ar-'+n+'.png'})}
const tracked=()=>page.waitForSelector('.mirror.tracking')
const click=s=>page.locator(s).click()
try{
await page.goto('http://127.0.0.1:4173/')
await page.evaluate(async src=>{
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

const select=async i=>{
  await click('[data-style="'+i+'"]')
  await page.waitForSelector('[data-style="'+i+'"][aria-pressed=true]',{timeout:4500})
  await page.waitForTimeout(320)
}
const go=async name=>{await page.evaluate(n=>location.hash=n,name);await page.waitForTimeout(600)}

await page.setViewportSize({width:844,height:390})
await page.emulateMedia({reducedMotion:'reduce'})
await click('.tryDock')
await tracked()
await page.locator('input[type=range]').focus();await page.keyboard.press('End')
for(let i=1;i<=15;i++){
 await click('.next')
 await page.waitForSelector('[data-style="'+(i%15)+'"][aria-pressed=true]',{timeout:3500})
 if(i===10)await shot('landscape',350)
}
console.log('loop passed',await page.evaluate(()=>[count,stream.active,document.querySelector('.mirror output').textContent]))
await click('.keepFrame')
await click('.exitMirror')
await go('passport')
await page.reload()
await page.waitForSelector('.passCard')
const exported=page.waitForEvent('download')
await click('[data-action=export]')
const file=await exported
const json=JSON.parse(readFileSync(await file.path(),'utf8'))
console.log('export',json.favourites.map(f=>f.name))
await click('[data-action=unheart0]')
await page.waitForSelector('.startHeading')
console.log('emptied')
} catch(e){console.log(e.message.slice(0,500));process.exitCode=1}
finally{await browser.close()}
