import {chromium} from 'playwright-core'
const browser=await chromium.launch({channel:'chrome'})
const page=await browser.newPage({viewport:{width:1366,height:768}})
page.setDefaultTimeout(16000)
page.on('pageerror',err=>console.log('ERROR',err.message))
page.on('console',m=>console.log(m.text().slice(0,250)))
async function click(action){await page.locator('[data-action="'+action+'"]').first().click()}
try{
await page.goto('http://127.0.0.1:4173/#fit')
await page.evaluate(async()=>{
 const cv=document.createElement('canvas'),img=new Image()
 img.src='assets/fit.png';await img.decode()
 cv.width=940;cv.height=400
 const g=cv.getContext('2d')
 window.shift=0
 setInterval(()=>{
 g.drawImage(img,0,0,940,400)
 for(const x of [180,760]){g.fillStyle='#fa009b';g.beginPath();g.arc(x,173+shift,11,0,7);g.fill()}
 },40)
 navigator.mediaDevices.getUserMedia=async()=>cv.captureStream(20)
})
await click('live');await page.waitForTimeout(2500);console.log(await page.locator('#status').innerText())
await page.screenshot({path:'camera.png'})
await click('begin');await page.waitForTimeout(3400);await page.evaluate(()=>window.shift=20)
await page.waitForTimeout(5600);console.log(await page.locator('main').innerText());await page.screenshot({path:'camera2.png'})
await click('save');await page.reload();await click('link0')
const file=await page.evaluate(()=>{
 const c=document.createElement('canvas');c.width=640;c.height=480;const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,640,480);g.lineWidth=6;g.beginPath();g.ellipse(320,240,235,180,0,0,Math.PI*2);g.stroke();return c.toDataURL().split(',')[1]
})
await page.locator('#file').setInputFiles({name:'outline.png',mimeType:'image/png',buffer:Buffer.from(file,'base64')})
await page.fill('#width','55');await click('compare')
console.log((await page.locator('main').innerText()).slice(0,380))
}finally{await browser.close()}
