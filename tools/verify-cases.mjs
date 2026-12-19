import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

const b=await chromium.launch({channel:'chrome'})
try{
 const p=await b.newPage({viewport:{width:320,height:570},reducedMotion:'reduce'})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 const click=s=>p.locator(s).click()
 const done=async n=>p.waitForFunction(n=>document.querySelector('#editNotice')?.textContent.startsWith(n+' of 1 ready')&&!document.querySelector('#renderAll').disabled,n)
 await p.goto((process.argv[2]||'http://127.0.0.1:4173/')+'#picks')
 await p.setInputFiles('#pickProducts',{name:'bad.jpg',mimeType:'image/jpeg',buffer:Buffer.from('bad')})
 await click('#useDemo')
 await done(0)
 await p.waitForFunction(()=>{const rect=document.querySelector('#editNotice').getBoundingClientRect();return rect.top>0&&rect.bottom<innerHeight})
 await click('#clearPicks')
 assert.equal(new URL(p.url()).hash,'#picks')
 assert.ok(await p.locator('#useDemo').isVisible())
 const data=readFileSync('fixtures/ar-test.png')
 for(const name of ['one.png','two.png','three.png']){
   await p.setInputFiles('#pickProducts','../dist/assets/front/RF-101.webp')
   await p.setInputFiles('#pickSelfie',{name,mimeType:'image/png',buffer:data})
   await done(1)
   await click('#clearPicks')
 }
 await click('footer a[href="#pilot"]')
 await p.waitForSelector('[data-judge]')
 assert.equal(await p.locator('[data-judge]').count(),3)
 for(const item of await p.locator('[data-judge]').all())await item.check()
 assert.match(await p.textContent('#summary'),/1 judge case/)
 const dl=p.waitForEvent('download')
 await click('#exportEval')
 const text=readFileSync(await (await dl).path(),'utf8')
 assert.doesNotMatch(text,/one\.png|two\.png|three\.png|digest|data:image/)
 assert.equal(new Set(JSON.parse(text).attempts.filter(row=>row.judge).map(row=>row.portraitId)).size,1)
 assert.deepEqual(errors,[])
 console.log('Single-frame error in view, Clear resets, three renamed copies counted once and anonymous export passed.')
}finally{await b.close()}
