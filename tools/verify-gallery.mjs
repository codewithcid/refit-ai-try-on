// Run npm run practice with source-data/gallery.zip, then in a second shell:
// node tools/verify-gallery.mjs [http://127.0.0.1:4173/] [--detail]
// --detail requires prepare-originals.py outputs on the same local server.
// The baseline measures extraction coverage only. Only counts are printed.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'

const args=process.argv.slice(2),detailed=args.includes('--detail')
const expected=detailed
  ?{count:448,direct:442,recovered:4,backdropRemoved:1,detailRejected:1,previewFallbacks:0,extracted:447,rejected:1}
  :{count:448,direct:438,recovered:8,backdropRemoved:1,extracted:447,rejected:1}
const url=new URL(args.find(arg=>arg!=='--detail')||'http://127.0.0.1:4173/')
assert.ok(url.protocol==='http:'&&['127.0.0.1','localhost'].includes(url.hostname)&&
  !url.username&&!url.password&&url.href===url.origin+'/', 'Use a local HTTP origin only.')
const browser=await chromium.launch({channel:'chrome'})
try{
  const page=await browser.newPage({serviceWorkers:'block'})
  // Use a blank same-origin document. Load only production modules and the
  // practice archive, without running the rest of the interface.
  await page.route('**/*',route=>{
    const request=route.request(),target=new URL(request.url())
    if(target.origin!==url.origin||request.method()!=='GET')return route.abort()
    if(target.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html>'})
    return route.continue()
  })
  await page.goto(url.href)
  const totals=await page.evaluate(async detailed=>{
    const response=await fetch('/practice.zip',{redirect:'error'})
    if(!response.ok)throw Error('Run npm run practice with source-data/gallery.zip.')
    const {gallery,checkedImage}=await import('./collection.js')
    const {detail}=await import('./detail.js')
    const {read,extract}=await import('./try-render.js')
    const {frames}=await gallery(await response.blob())
    if(new Set(frames.map(file=>file.name)).size!==frames.length)throw Error('Duplicate gallery products.')
    async function inspect(file){
      const source=await read(await checkedImage(file))
      try{
        const rim=extract(source)
        rim.width=0
        return rim.rectified?'recovered':source.analysis.backdropRemoved?'backdrop':'direct'
      }catch(error){
        if(error.constructor.name!=='UnclearFrame')throw Error('Unexpected frame extraction failure.')
        return 'rejected'
      }finally{source.width=0}
    }
    let direct=0,recovered=0,backdropRemoved=0,rejected=0,previewFallbacks=0
    for(const preview of frames){
      const file=detailed?await detail(preview,'pid'):preview
      if(detailed&&(file===preview||file.name!==preview.name.replace(/\.jpg$/i,'.png')))
        throw Error('Missing matching local original. Run prepare-originals.py first.')
      const result=await inspect(file)
      if(result==='direct')direct++
      else if(result==='recovered')recovered++
      else if(result==='backdrop')backdropRemoved++
      else if(detailed&&await inspect(preview)!=='rejected')previewFallbacks++
      else rejected++
    }
    const extra=detailed?{detailRejected:rejected+previewFallbacks,previewFallbacks}:{}
    return {count:frames.length,direct,recovered,backdropRemoved,...extra,
      extracted:direct+recovered+backdropRemoved+previewFallbacks,rejected}
  },detailed)
  console.log('Product extraction counts only. No visual quality assessment.')
  console.log(JSON.stringify(totals))
  assert.deepEqual(totals,expected,'Product extraction counts changed.')
}finally{await browser.close()}
