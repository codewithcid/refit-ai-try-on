// Run from tools/ with npm run practice in the project root. Output is
// aggregate-only. Strides permute products and cycle portraits after 321.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const args=process.argv.slice(2)
const origin=new URL(args.find(arg=>!arg.startsWith('--'))||'http://127.0.0.1:4173/')
const offset=args.includes('--holdout')?40:0
const all=args.includes('--all')
assert.ok(!(offset&&all),'Use --all or --holdout separately.')
assert.ok(origin.protocol==='http:'&&['localhost','127.0.0.1'].includes(origin.hostname)&&origin.href===origin.origin+'/')
const b=await chromium.launch({channel:'chrome'})
try{
 const p=await b.newPage({serviceWorkers:'block'})
 await p.route('**/*',route=>{
   const req=route.request()
   if(new URL(req.url()).origin!==origin.origin||!['GET','HEAD'].includes(req.method()))return route.abort()
   return route.continue()
 })
 await p.goto(origin.href+'#picks')
 const result=await p.evaluate(async ({start,details,all})=>{
  const {gallery,analyseSelfie,products,renderPair,png}=await import('./collection.js')
  const {hasDetails,detail,detailedItems}=await import('./detail.js')
  if(details&&!(await hasDetails()))throw Error('No local detailed files.')
  const t=performance.now()
  const file=await fetch('/practice.zip')
  if(!file.ok)throw Error('Use npm run practice with source-data/gallery.zip')
  const {faces,frames}=await gallery(await file.blob())
  faces.sort((a,b)=>a.name<b.name?-1:1);frames.sort((a,b)=>a.name<b.name?-1:1)
  if(faces.length!==321||frames.length!==448)throw Error('Unexpected gallery version')
  const preparationMs=Math.round(performance.now()-t)
  const results=[],found=new Set()
  let missing=0,retried=0
  for(let i=start;i<start+(all?frames.length:40);i++){
    const at=performance.now()
    let stage='portrait',input,front,result,bin
    try{
      const portrait=faces[(17+47*i)%faces.length],item=products([frames[(23+53*i)%frames.length]])[0]
      let imageFile=portrait
      if(details){
        ;[imageFile]=await Promise.all([detail(portrait,'chars'),detailedItems([item])])
        if(imageFile===portrait||item.usedPreview)missing++
      }
      const {source,pose}=await analyseSelfie(imageFile)
      input=source
      found.add(portrait)
      // Keep downstream failures in the pose and light counts. A rejected
      // portrait has no reliable pose to classify and is reported separately.
      const angle=Math.round(pose.yaw*180/Math.PI)
      bin={yaw:angle<-10?'left':angle>10?'right':'front',light:pose.light.brightness<.93?'darker':'brighter'}
      stage='product'
      const {output,usedPreview,rim}=await renderPair(source,pose,item)
      front=rim;result=output
      if(usedPreview)retried++
      stage='export'
      const image=await png(output)
      if(image.size<100)throw Error('Empty portrait')
      results.push({...bin,code:'rendered',ms:performance.now()-at})
    }catch{results.push({...bin,code:stage,ms:performance.now()-at})}
    finally{for(const c of [input,front,result])if(c)c.width=0}
  }
  const ok=results.filter(r=>r.code==='rendered')
  const ms=ok.map(r=>Math.ceil(r.ms)).sort((a,b)=>a-b)
  const byPoseAndLight=[]
  for(const yaw of ['left','front','right'])for(const light of ['darker','brighter']){
    const group=results.filter(r=>r.yaw===yaw&&r.light===light)
    const rendered=group.filter(r=>r.code==='rendered')
    byPoseAndLight.push({yaw,light,attempted:group.length,rendered:rendered.length,under20s:rendered.filter(r=>r.ms<20000).length})
  }
  return {details,missing,retried,preparationMs,attempted:results.length,rendered:ok.length,under20s:ok.filter(x=>x.ms<20000).length,
   failedAt:results.filter(r=>r.code!=='rendered').map(r=>r.code),
   uniqueFacesLocated:found.size,medianMs:ms[Math.floor(ms.length/2)],p95Ms:ms[Math.ceil(ms.length*.95)-1],maxMs:ms.at(-1),
   left:ok.filter(x=>x.yaw==='left').length,front:ok.filter(x=>x.yaw==='front').length,right:ok.filter(x=>x.yaw==='right').length,
   darker:ok.filter(x=>x.light==='darker').length,brighter:ok.filter(x=>x.light==='brighter').length,
   unclassified:results.filter(x=>!x.yaw).length,byPoseAndLight}
 },{start:offset,details:args.includes('--detail'),all})
 const sum=key=>result.byPoseAndLight.reduce((n,g)=>n+g[key],0)
 assert.equal(sum('attempted')+result.unclassified,result.attempted)
 assert.equal(sum('rendered'),result.rendered)
 assert.equal(sum('under20s'),result.under20s)
 console.log(all?'Full practice pass (one pair per product, portraits repeat after 321)':offset?'Second practice split (disjoint faces and products)':'Development practice split')
 console.log('Practice only. Page startup excluded. Gallery preparation reported separately. Each pair includes any local detail fetch, decoding, detection, rendering and PNG encoding. No visual grading or cost estimate.')
 console.log('Front is rounded yaw within ±10 degrees. Darker is the renderer brightness estimate below 0.93. Portrait failures are unclassified.')
 console.log('Headless Chrome '+b.version())
 console.log(JSON.stringify(result))
}finally{await b.close()}
