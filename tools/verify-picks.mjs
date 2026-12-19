import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {unzipSync} from '../dist/assets/archive.js'

const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const page=await browser.newPage({viewport:{width:1366,height:900},reducedMotion:'reduce'})
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
 const input=(s,f)=>page.setInputFiles(s,f)
 const click=s=>page.locator(s).click()
 const wait=async n=>{
   await page.waitForFunction(n=>document.querySelector('#editNotice')?.textContent.startsWith(n+' of ')&&
     !document.querySelector('#renderAll').disabled,n,{timeout:45000})
   assert.equal(await page.locator('#sheet canvas').count(),n)
   console.log(await page.textContent('#editNotice'))
 }
 await page.goto((process.argv[2]||'http://127.0.0.1:4173/')+'#picks',{waitUntil:'domcontentloaded',timeout:60000})
 if(process.env.GALLERY){
   await input('#pickZip',process.env.GALLERY)
   await page.waitForSelector('#trySet')
   assert.equal(await page.locator('.sampleGrid button').count(),321)
   await click('#products')
   assert.equal(await page.locator('.sampleGrid button').count(),448)
   await click('#trySet')
 }else{
   await input('#pickSelfie','fixtures/ar-test.png')
   await wait(10)
   const frames=Array.from({length:10},(_,i)=>'../dist/assets/front/RF-'+(101+i)+'.webp')
   await input('#pickProducts',[...frames.slice(0,9),{name:'bad.jpg',mimeType:'image/jpeg',buffer:Buffer.from('bad')}].map(f=>typeof f==='string'?{name:f.split('/').pop(),mimeType:'image/webp',buffer:readFileSync(f)}:f))
   await wait(9)
   await click('.badFrame')
   await input('#pickProducts',frames[9])
 }
 await wait(10)
 const names=await page.locator('.pickLabel span').allTextContents()
 assert.equal(new Set(names).size,10)
 await click('#measurements')
 await page.locator('.widthForm select').nth(0).selectOption('127')
 await page.locator('.widthForm select').nth(1).selectOption('145')
 await click('.widthForm button')
 await wait(10)
 await click('[data-slot="0"] .pickImage')
 await click('#inspectBare');await click('#inspectBare')
 await page.keyboard.press('Escape')
 const zip=page.waitForEvent('download')
 await click('#savePicks')
 const dl=await zip
 const archive=unzipSync(new Uint8Array(readFileSync(await dl.path())))
 assert.equal(Object.keys(archive).length,10)
 assert.ok(Object.values(archive).every(a=>a[0]===137&&a[1]===80&&a[2]===78&&a[3]===71))
 for(const width of [320,375,768,1200]){
   await page.setViewportSize({width,height:850})
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width)
 }
 await click('[data-select="0"]');await click('[data-select="1"]')
 await click('#comparePicks')
 await page.waitForSelector('#look0 canvas')
 assert.equal(await page.textContent('#look0 strong'),names[0])
 assert.equal(await page.textContent('#look1 strong'),names[1])
 assert.equal(await page.inputValue('#fitSize'),'93')
 await click('#look1')
 assert.equal(await page.inputValue('#fitSize'),'107')
 await click('#toPicks')
 await page.waitForSelector('[data-select="0"][aria-pressed=true]')
 assert.equal(await page.locator('#sheet canvas').count(),10)
 assert.deepEqual(errors,[])
 console.log('Ten distinct products, sizes, ZIP, comparison handoff, return and mobile widths passed')
}finally{await browser.close()}
