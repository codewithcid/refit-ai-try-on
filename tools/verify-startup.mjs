// Run with the local studio listening on 4173 or 4189. No server is started
// or stopped here, and no check opens the hosted studio.
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'

const entry=new URL('../dist/index.html#picks',import.meta.url).href
const hosted='https://refit-vision-hack.vercel.app/#picks'
const local=url=>url.protocol==='http:'&&['127.0.0.1','localhost'].includes(url.hostname)&&['4173','4189'].includes(url.port)
const browser=await chromium.launch({channel:'chrome',headless:true})
async function check(mode,start=entry){
  const context=await browser.newContext({serviceWorkers:'block'})
  const external=[],blocked=new Set()
  let appRequests=0
  try{
    await context.route(/^https?:\/\//i,route=>{
      const url=new URL(route.request().url())
      if(!local(url)){
        external.push(url.href)
        return route.abort('blockedbyclient')
      }
      if(mode==='recovery'&&url.pathname==='/app.js'&&++appRequests===1)
        return route.abort('failed')
      if(mode!=='offline')return route.continue()
      blocked.add(url.port)
      return route.abort('connectionrefused')
    })
    const page=await context.newPage()
    page.setDefaultTimeout(15000)
    await page.goto(start,{waitUntil:'commit'})
    if(mode==='offline'){
      await page.locator('#startupNotice').waitFor({state:'visible'})
      for(const id of ['openStudio','openLocalStudio'])
        await page.locator('#'+id).waitFor({state:'visible'})
      await page.waitForLoadState('networkidle')
      assert.equal(page.url(),entry,'The offline launcher must stay on the local file')
      assert.deepEqual([...blocked].sort(),['4173','4189'],'Both local ports should be checked')
      assert.equal(await page.locator('#openStudio').getAttribute('href'),hosted)
      const link=new URL(await page.locator('#openLocalStudio').getAttribute('href'))
      assert.ok(local(link)&&link.hash==='#picks','Local launch link should preserve #picks')
      await page.locator('#startMessage').getByText('Start Practice.cmd').waitFor({state:'visible'})
      console.log('Offline launch help visible, links verified, no external requests')
    }else{
      if(mode==='recovery'){
        await page.locator('#startupNotice').waitFor({state:'visible'})
        assert.equal(appRequests,1)
        assert.match(await page.locator('#startTitle').innerText(),/could not start/i)
        const reload=page.getByRole('link',{name:'Reload studio'})
        assert.equal(await reload.getAttribute('href'),start)
        await reload.click()
      }
      await page.waitForURL(url=>local(url)&&url.hash==='#picks',{waitUntil:'domcontentloaded'})
      await page.locator('#useDemo').waitFor({state:'visible'})
      assert.equal(await page.locator('#startupNotice').isVisible(),false)
      if(mode==='recovery'){
        assert.equal(page.url(),start)
        assert.equal(appRequests,2,'Reload should fetch app.js again')
        console.log('HTTP recovery succeeded after the first app.js request failed')
      }else console.log('Local launch succeeded at '+page.url())
    }
    assert.deepEqual(external,[],'Startup attempted to contact an external host')
    return page.url()
  }finally{await context.close()}
}
try{
  const studio=await check('local')
  await check('offline')
  await check('recovery',studio)
}finally{await browser.close()}
