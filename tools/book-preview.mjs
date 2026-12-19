import {chromium} from 'playwright-core'
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
const page=await browser.newPage({viewport:{width:1440,height:900}})
page.on('pageerror',e=>console.log(e.message))
try{
 await page.goto('http://127.0.0.1:4173/#passport')
 await page.waitForSelector('.passTile')
 await page.evaluate(()=>document.fonts.ready)
 for(const width of [1440,390,760,320,1024]){
   await page.setViewportSize({width,height:850})
   await page.waitForTimeout(width===1440?1400:400)
   await page.screenshot({path:'book'+width+'.png',fullPage:true})
   console.log(width,await page.evaluate(()=>[document.body.scrollWidth,document.querySelector('.passTabs').scrollWidth]))
 }
 await page.locator('[data-group="2"]').click()
 await page.locator('[data-action="fit"]').first().click()
 await page.waitForSelector('[data-action="study"]')
 console.log('passed')
}finally{await browser.close()}
