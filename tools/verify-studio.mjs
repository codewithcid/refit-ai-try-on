import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'

const origin=new URL(process.argv[2]||'http://127.0.0.1:4173/')
const local=origin.protocol==='http:'&&['127.0.0.1','localhost'].includes(origin.hostname)
if(process.argv.includes('--detail'))assert.ok(local)
const b=await chromium.launch({channel:'chrome'})
try{
 const p=await b.newPage({serviceWorkers:'block',viewport:{width:1366,height:890}})
 const errors=[],network=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.on('request',r=>network.push(new URL(r.url())))
 await p.goto(origin.href+'#picks')
 const done=()=>p.waitForFunction(()=>document.querySelector('#editNotice')?.textContent.startsWith('10 of 10 ready')&&!document.querySelector('#renderAll').disabled,null,{timeout:24000})
 const capture=async name=>{if(local&&process.env.CAPTURE)await p.screenshot({path:'../source-data/'+name+'.png'})}
 const checkWidths=async()=>{
  for(const [width,height] of [[320,568],[390,844],[870,740],[1366,890]]){
   await p.setViewportSize({width,height})
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width)
   if(await p.locator('#trySet').isVisible()){
    const action=await p.locator('#trySet').boundingBox()
    assert.ok(action.y+action.height<=height,'Try action clipped at '+width+'px')
   }
   if(width===320)await capture('sample-'+(await p.locator('dialog').isVisible()?'library':'start'))
  }
 }
 await p.waitForSelector('#useDemo')
 await p.evaluate(()=>document.fonts.ready)
 await checkWidths()
 await capture('model-intro')
 await p.click('#useDemo')
 await done()
 assert.equal(await p.locator('#sheet canvas').count(),10)
 assert.equal(await p.locator('#useDemo').isVisible(),false)
 console.log('Studio portrait',await p.textContent('#editNotice'))
 await p.waitForTimeout(500)
 await capture('model-results')
 await p.click('#measurements')
 const opt=p.locator('#irisSize')
 if(await opt.count()){
   await opt.check()
   await p.locator('.widthForm input[type=number]').first().fill('64')
   assert.ok(await opt.isDisabled())
   assert.equal(await opt.isChecked(),false)
   console.log('Pupil distance superseded the optional iris estimate.')
 }
 await p.keyboard.press('Escape')
 if(process.argv.includes('--detail')){
   await p.click('#localSet')
   await p.waitForSelector('#useDetail')
   assert.ok(await p.isChecked('#useDetail'))
   await checkWidths()
   await p.click('#trySet')
   await p.waitForSelector('dialog',{state:'hidden'})
   await p.waitForFunction(()=>document.querySelector('#editNotice')?.textContent.startsWith('Loading')||document.querySelector('#chooseProducts strong').textContent.includes('Change'))
   await done()
   assert.equal(network.filter(u=>u.pathname.startsWith('/detail/pid/')).length,10)
   assert.equal(network.filter(u=>u.pathname.startsWith('/detail/chars/')).length,1)
   console.log('High detail',await p.textContent('#editNotice'))
   await p.waitForTimeout(500)
   await capture('high-results')
 }else assert.equal(network.filter(u=>u.pathname.startsWith('/detail/')).length,0)
 await p.click('footer a[href="#pilot"]')
 await p.waitForSelector('.reviewRow')
 assert.equal(await p.locator('[data-judge]').count(),0)
 assert.match(await p.textContent('#summary'),/0 judge cases/)
 assert.deepEqual(errors,[])
 assert.deepEqual(network.filter(u=>u.protocol.startsWith('http')&&u.origin!==origin.origin).map(u=>u.origin),[])
 console.log('No off-site HTTP requests, no uncaught browser errors.')
}finally{await b.close()}
