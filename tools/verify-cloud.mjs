// node tools/verify-cloud.mjs         Local dist + Lambda handler + in-memory table.
// node tools/verify-cloud.mjs --live Explicitly send one public demo batch summary
// and create, read and revoke a synthetic pass on the deployed service.
import {chromium} from 'playwright-core'
import jsQR from 'jsqr'
import {PNG} from 'pngjs'
import {fileURLToPath} from 'node:url'
import {isDeepStrictEqual as equal} from 'node:util'
import {createHandler} from '../aws/handler.mjs'

const args=process.argv.slice(2)
const live=args.length===1&&args[0]==='--live'
if(args.length&&!live)throw Error('Usage: node tools/verify-cloud.mjs [--live]')
const origin='https://refit-vision-hack.vercel.app'
const sample={ids:['sienna','RF-102'],goal:1,fit:2,budget:3}
const nickname='Private demo'
const table=new Map(),events=[],responses=[]
const handle=createHandler({
  put:async row=>table.set(row.id,row),
  get:async id=>table.get(id),
  remove:async id=>table.delete(id),
  metric:(name,value)=>events.push([name,value])
})
let stage='browser startup',blocked=false,consent=false,counts,publicToken,browser,outage=false
const check=ok=>{if(!ok)throw Error('Verification failed')}

// Check the exact wire contract before forwarding anything, including in live mode.
function validate(action,body){
  if(action==='passes')return check(equal(body,sample))
  if(action==='redeem')return check(publicToken&&equal(body,{token:publicToken}))
  if(action==='revoke')return check(equal(Object.keys(body),['revokeToken'])&&typeof body.revokeToken==='string'&&
    /^[a-f0-9]{64}$/.test(body.revokeToken)&&body.revokeToken!==publicToken)
  check(action==='metrics'&&consent&&!counts)
  const {attempted,ready,under20s,elapsedMs}=body
  check(equal(body,{attempted:10,ready:10,under20s,elapsedMs})&&
    [attempted,ready,under20s,elapsedMs].every(Number.isSafeInteger)&&
    under20s>=0&&under20s<=10&&elapsedMs>0&&elapsedMs<=300000)
  counts=body
}

async function intercept(route){
  const req=route.request(),url=new URL(req.url())
  try{
    check(url.origin===origin)
    if(url.pathname==='/api/passport'){
      const action=url.searchParams.get('action')
      const headers=await req.allHeaders(),body=req.postData()
      check(req.method()==='POST'&&url.search==='?action='+action&&headers.origin===origin&&
        headers['content-type']==='application/json'&&!headers.cookie&&!headers.referer&&!headers.authorization)
      const payload=JSON.parse(body)
      check(body===JSON.stringify(payload))
      validate(action,payload)
      if(live)return await route.continue()
      if(outage)return await route.fulfill({status:503,body:'{}',contentType:'application/json'})
      const path='/'+action
      const result=await handle({version:'2.0',rawPath:path,requestContext:{http:{method:req.method(),path}},headers,body})
      return await route.fulfill({status:result.statusCode,headers:result.headers,body:result.body})
    }
    check(['HEAD','GET'].includes(req.method())&&!url.search&&!url.pathname.includes('..')&&
      /^\/[\w./-]*$/.test(url.pathname))
    if(live)return await route.continue()
    const asset=url.pathname==='/'?'index.html':url.pathname.slice(1)
    await route.fulfill({path:fileURLToPath(new URL('../dist/'+asset,import.meta.url))})
  }catch{
    blocked=true
    await route.abort().catch(()=>{})
  }
}

async function freshPage(mobile=false){
  const ctx=await browser.newContext({serviceWorkers:'block',reducedMotion:'reduce',
    ...(mobile?{isMobile:true,hasTouch:true,viewport:{width:360,height:760}}:{})})
  await ctx.route('**/*',intercept)
  ctx.on('response',r=>{
    const url=new URL(r.url())
    if(url.pathname==='/api/passport')responses.push([url.searchParams.get('action'),r.status()])
  })
  const page=await ctx.newPage()
  page.on('pageerror',()=>{blocked=true})
  page.setDefaultTimeout(15000)
  return page
}

async function batch(p,button){
  await p.click(button)
  await p.waitForFunction(()=>!document.querySelector('#sheet').inert&&
    document.querySelectorAll('#sheet [data-select]').length===10,null,{timeout:60000})
}
async function revoke(p){
  p.once('dialog',d=>d.accept())
  await p.click('#revokeCloud')
  await p.waitForSelector('#issueCloud')
}

// Decode actual on-screen pixels with an independent QR reader. The screenshot
// and capability stay in memory and never appear in a console message.
async function scan(p,version){
  const {data,width,height}=PNG.sync.read(await p.locator('#visitQr svg').screenshot({animations:'disabled'}))
  const link=jsQR(new Uint8ClampedArray(data),width,height)?.data
  check(link?.startsWith(origin+'/store.html#'+version+'.'))
  await p.click('#copyVisit')
  check(link===await p.evaluate(()=>window.copiedLink))
  return link
}

try{
  // Fail closed even if an app request escapes interception in the local run.
  const flags=live?[]:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']
  browser=await chromium.launch({channel:'chrome',args:flags})
  const p=await freshPage()
  // Keep the disposable read link out of the system clipboard.
  await p.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{
    value:{writeText:async text=>{window.copiedLink=text}}
  }))
  stage='default private batch'
  await p.goto(origin+'/#picks')
  check(!await p.isChecked('#shareMetrics'))
  await batch(p,'#useDemo')
  check(!blocked&&!counts&&!responses.length)

  stage='opt-in batch summary'
  await p.check('#shareMetrics')
  consent=true
  await batch(p,'#renderAll')
  await p.waitForSelector('#metricStatus:text("Summary sent")')
  consent=false
  const expected=await p.evaluate(async()=>{
    const {attempts}=await import('./pilot.js')
    const rows=attempts.filter(row=>row.batchId===attempts[0].batchId)
    const ready=rows.filter(row=>row.code==='ready')
    return {attempted:rows.length,ready:ready.length,under20s:ready.filter(r=>r.elapsedFromStartMs<20000).length,
      elapsedMs:Math.ceil(Math.max(...rows.map(r=>r.elapsedFromStartMs)))}
  })
  check(equal(counts,expected)&&equal(responses,[['metrics',204]]))
  if(!live)check(equal(events,[['ClientAttempts',10],['ClientReady',10],
    ['ClientUnder20s',counts.under20s],['ClientElapsedMs',counts.elapsedMs]]))
  console.log('PASS · Private by default, one opted-in summary accepted (204).',counts)

  stage='standard QR'
  await p.click('[data-select="0"]')
  await p.click('[data-select="2"]')
  await p.click('#shortPass')
  await p.fill('#visitName',nickname)
  for(const [id,value] of [['Goal',1],['Fit',2],['Budget',3]])await p.selectOption('#visit'+id,String(value))
  await p.click('#makePass')
  await p.waitForSelector('#visitQr svg')
  const standard=await scan(p,'v1')
  const visitor=await freshPage(true)
  await visitor.goto(standard)
  await visitor.waitForSelector('#frame1')
  check(equal(await visitor.locator('.storeFrame h2').allTextContents(),['Sienna','Orion Air']))
  await visitor.context().close()
  check(!blocked&&responses.length===1)
  console.log('PASS · Standard QR decoded independently. Both choices visible without an API call.')

  stage='cloud issue and QR'
  await p.click('#issueCloud')
  await p.waitForSelector('#revokeCloud')
  try{
    await p.waitForSelector('#visitQr svg')
    const link=await scan(p,'v2')
    const url=new URL(link)
    check(link===origin+'/store.html'+url.hash&&/^#v2\.[a-f0-9]{64}$/.test(url.hash))
    publicToken=url.hash.slice(4)
    check(!link.includes(nickname)&&responses.length===2)
    stage='staff redemption'
    const staff=await freshPage(true)
    await staff.goto(link)
    await staff.waitForSelector('#frame1')
    check(equal(await staff.locator('.storeFrame h2').allTextContents(),['Sienna','Orion Air']))
    check(await staff.textContent('h1')==='Check the bridge fit')
    check(equal(await staff.locator('dd').allTextContents(),['More room at the temples','Up to ₹5,000']))
    check(!(await staff.locator('body').innerText()).includes(nickname))
    stage='owner revocation'
    await revoke(p)
    stage='refusal after revocation'
    await staff.reload()
    await staff.waitForSelector('h1:text("Cloud link unavailable")')
    check(await staff.locator('.storeFrame').count()===0)
    check(equal(responses,[['metrics',204],['passes',201],['redeem',200],['revoke',204],['redeem',404]]))
    check(!blocked&&table.size===0)
  }finally{
    if(await p.isVisible('#revokeCloud'))await revoke(p)
  }
  console.log('PASS · Cloud QR (201), isolated staff view (200), nickname privacy, revocation (204) and refusal (404).')
  if(!live){
    stage='offline fallback'
    outage=true
    await p.click('#issueCloud')
    await p.waitForSelector('.visitCode strong:text("Cloud sharing unavailable")')
    check(await scan(p,'v1')===standard)
    await p.click('#viewStaff')
    await p.frameLocator('iframe').locator('#frame1').waitFor()
    check(!blocked&&equal(responses.at(-1),['passes',503])&&table.size===0)
    console.log('PASS · A simulated outage preserves the standard QR and staff preview.')
  }
  console.log(live?'Verified deployed service.':'Verified local dist and real handler with an in-memory table. No hosted requests.')
}catch{
  // Browser errors and assertions can include full request URLs or credentials.
  console.error('FAIL · '+stage+(blocked?' (blocked request or page error)':''),responses)
  process.exitCode=1
}finally{await browser?.close()}
