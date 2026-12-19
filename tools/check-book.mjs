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

await installCamera()
const select=async i=>{
  await click('[data-style="'+i+'"]')
  await page.waitForSelector('[data-style="'+i+'"][aria-pressed=true]',{timeout:4500})
  await page.waitForTimeout(320)
}
const go=async name=>{await page.evaluate(n=>location.hash=n,name);await page.waitForTimeout(600)}

await go('study')
await click('[data-action=report]')
await click('[data-action=save]')
await page.waitForSelector('.passCard')
await click('.quickTry')
await tracked()
await select(7)
await click('.keepFrame')
await click('.exitMirror')
await page.waitForSelector('[data-action=try7]')
await click('[data-action=read0]')
await page.waitForSelector('.metrics')
console.log('opened report',await page.locator('h1').textContent())
await page.reload(); await installCamera()
await page.waitForSelector('.metrics')
await click('[data-action=save]')
await page.waitForSelector('.passHero')
await click('[data-action=link0]')
await click('[data-action=sample]')
await click('[data-action=save]')
await page.waitForSelector('[data-action=read1]')
await page.waitForTimeout(1000)
await page.screenshot({path:'passport-mixed.png',fullPage:true})
await click('[data-action=read0]')
await page.waitForSelector('.overlay')
console.log('opened lens',await page.locator('h1').textContent())
await page.goBack()
await page.waitForSelector('.passHero')
for(const width of [320,390,601,742,830,930,1024,1200]){
 await page.setViewportSize({width,height:820})
 await page.waitForTimeout(120)
 console.log(width,await page.evaluate(()=>[document.body.scrollWidth,document.querySelector('.journalBar').scrollWidth-document.querySelector('.journalBar').clientWidth]))
}
await click('[data-group="1"]')
await click('[data-action=try7]')
await tracked()
await select(0)
await click('.exitMirror')
console.log('pass')
}catch(e){console.log(e.message.slice(0,700));process.exitCode=1}
finally{await browser.close()}
