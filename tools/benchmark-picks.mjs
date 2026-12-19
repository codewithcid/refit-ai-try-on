// Run from tools/ with npm run practice in the project root. Output is
// aggregate-only. Fixed coprime strides traverse each gallery without repeats.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const args=process.argv.slice(2)
const origin=new URL(args.find(arg=>!arg.startsWith('--'))||'http://127.0.0.1:4173/')
const offset=args.includes('--holdout')?40:0
assert.ok(origin.protocol==='http:'&&['localhost','127.0.0.1'].includes(origin.hostname)&&origin.href===origin.origin+'/')
const b=await chromium.launch({channel:'chrome'})
try{
 const p=await b.newPage()
 await p.goto(origin.href+'#picks')
 const result=await p.evaluate(async ({start,details})=>{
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
  const results=[]
  let missing=0,retried=0
  for(let i=start;i<start+40;i++){
    const at=performance.now()
    let stage='portrait'
    try{
      const portrait=faces[(17+47*i)%faces.length],item=products([frames[(23+53*i)%frames.length]])[0]
      let imageFile=portrait
      if(details){
        ;[imageFile]=await Promise.all([detail(portrait,'chars'),detailedItems([item])])
        if(imageFile===portrait||item.usedPreview)missing++
      }
      const {source,pose}=await analyseSelfie(imageFile)
      stage='product'
      const {output,usedPreview}=await renderPair(source,pose,item)
      if(usedPreview)retried++
      stage='export'
      const image=await png(output)
      if(image.size<100)throw Error('Empty portrait')
      results.push({code:'rendered',ms:Math.ceil(performance.now()-at),angle:Math.round(pose.yaw*180/Math.PI),brightness:pose.light.brightness})
    }catch(e){results.push({code:stage,ms:Math.ceil(performance.now()-at)})}
  }
  const ok=results.filter(r=>r.code==='rendered')
  const ms=ok.map(r=>r.ms).sort((a,b)=>a-b)
  return {details,missing,retried,preparationMs,attempted:results.length,rendered:ok.length,under20s:ok.filter(x=>x.ms<20000).length,
   failedAt:results.filter(r=>r.code!=='rendered').map(r=>r.code),
   p95Ms:ms[Math.ceil(ms.length*.95)-1],maxMs:ms.at(-1),
   left:ok.filter(x=>x.angle<-10).length,front:ok.filter(x=>Math.abs(x.angle)<=10).length,right:ok.filter(x=>x.angle>10).length,
   darker:ok.filter(x=>x.brightness<.93).length,brighter:ok.filter(x=>x.brightness>=.93).length}
 },{start:offset,details:args.includes('--detail')})
 console.log(offset?'Second practice split (disjoint faces and products)':'Development practice split')
 console.log('Practice only. Shared gallery load reported separately. Timing includes face and product decode through PNG encoding. No visual grading or cost estimate.')
 console.log(JSON.stringify(result))
}finally{await b.close()}
