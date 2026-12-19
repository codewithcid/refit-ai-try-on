// With the local practice server running, invoke
// node tools/verify-matrix.mjs [http://127.0.0.1:4173/]
// The only saved image is a private contact sheet in ignored source-data/.
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright-core'

const origin=new URL(process.argv[2]||'http://127.0.0.1:4173/')
assert.ok(origin.protocol==='http:'&&['127.0.0.1','localhost'].includes(origin.hostname)&&
  origin.href===origin.origin+'/', 'Use a local HTTP origin only.')
const sheet=fileURLToPath(new URL('../source-data/matrix.jpg',import.meta.url))
const browser=await chromium.launch({channel:'chrome'})
try{
 const page=await browser.newPage({serviceWorkers:'block'})
 await page.route('**/*',route=>{
   const request=route.request(),url=new URL(request.url())
   if(url.origin!==origin.origin||request.method()!=='GET')return route.abort()
   if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html>'})
   return route.continue()
 })
 await page.goto(origin.href)
 const result=await page.evaluate(async()=>{
   const {gallery,analyseSelfie,products,renderPair,png}=await import('./collection.js')
   const response=await fetch('/practice.zip',{redirect:'error'})
   if(!response.ok)throw Error('Run npm run practice with source-data/gallery.zip.')
   const {faces,frames}=await gallery(await response.blob())
   if(faces.length!==321||frames.length!==448)throw Error('Unexpected gallery version.')
   const byName=(a,b)=>a.name<b.name?-1:a.name>b.name?1:0
   const samples=products(frames.sort(byName).slice(0,10))
   // Assign each input to exactly one bin. Prefer yaw near 0 or ±20°
   // and brightness near .92 or 1.02. Favour level, well-resolved faces
   // to limit variation in tilt and crop. Selection uses input data only.
   const bins=[]
   for(const turn of [-1,0,1])for(const bright of [true,false])bins.push({turn,bright,count:0})
   const yaw=pose=>pose.yaw*180/Math.PI
   const turnOf=angle=>Math.abs(angle)<11?0:Math.sign(angle)
   for(const file of faces.sort(byName)){
     let portrait
     try{portrait=await analyseSelfie(file)}catch{continue}
     const {pose,source}=portrait
     source.width=0
     const angle=yaw(pose),light=pose.light.brightness
     const bin=bins.find(b=>b.turn===turnOf(angle)&&b.bright===(light>=.96))
     const distance=Math.hypot((angle-bin.turn*20)/10,(light-(bin.bright?1.02:.92))/.06,
       pose.roll/.24,pose.pitch/.36,Math.max(0,180-pose.width)/90)
     bin.count++
     if(!bin.file||distance<bin.distance)Object.assign(bin,{file,distance})
   }
   if(bins.some(b=>!b.file)||new Set(bins.map(b=>b.file)).size!==6)throw Error('Need six distinct pose and lighting examples.')

   const examples=[1,2,4],tile=240,gap=6,caption=30
   const sheet=document.createElement('canvas')
   sheet.width=4*(tile+gap)+gap
   sheet.height=6*(tile+caption)+gap
   const g=sheet.getContext('2d')
   g.fillStyle='#142130';g.fillRect(0,0,sheet.width,sheet.height)
   g.fillStyle='white';g.font='14px sans-serif';g.imageSmoothingQuality='high'
   const rows=[]
   for(const [row,bin] of bins.entries()){
     const start=performance.now()
     const {source,pose}=await analyseSelfie(bin.file)
     const angle=yaw(pose),brightness=pose.light.brightness
     if(turnOf(angle)!==bin.turn||(brightness>=.96)!==bin.bright)throw Error('Portrait changed bins on repeat analysis.')
     const previews=[source]
     let rendered=0
     for(const [index,item] of samples.entries()){
       try{
         const {output,rim}=await renderPair(source,pose,item)
         if(output.width!==source.width||output.height!==source.height||(await png(output)).size<100)
           throw Error('Invalid output')
         rendered++
         rim.width=0
         if(examples.includes(index))previews[1+examples.indexOf(index)]=output
         else output.width=0
       }catch{/* Record the shortfall and finish all six batches before failing. */}
     }
     const batchMs=Math.ceil(performance.now()-start)
     const light=bin.bright?'brighter':'dimmer'
     rows.push({pose:['negative','front','positive'][bin.turn+1],light,candidates:bin.count,
       yawDeg:+angle.toFixed(2),brightness:+brightness.toFixed(4),rendered,attempts:samples.length,batchMs})
     const size=Math.min(source.width,source.height,pose.width*1.75)
     const left=Math.max(0,Math.min(source.width-size,pose.x-size*.5))
     const top=Math.max(0,Math.min(source.height-size,pose.y-size*.43))
     const y=row*(tile+caption)
     for(let col=0;col<4;col++){
       const x=gap+col*(tile+gap),image=previews[col]
       const label=col?'Frame '+(examples[col-1]+1):'Original  ·  '+angle.toFixed(1)+'°  ·  '+brightness.toFixed(3)
       g.fillText(label,x,y+20)
       if(!image)continue
       g.drawImage(image,left,top,size,size,x,y+caption,tile,tile)
       image.width=0
     }
   }
   document.body.append(sheet)
   return rows
 })
 await page.locator('canvas').screenshot({path:sheet,quality:90})
 console.log('Practice regression only. Brightness is the renderer estimate. No visual scoring.')
 console.log('Batch time includes portrait analysis, ten product renders and PNG encoding. Gallery loading and sample selection are excluded.')
 console.table(result)
 const total=result.reduce((n,r)=>n+r.rendered,0)
 console.log(total+'/60 rendered. Private contact sheet saved in source-data/matrix.jpg.')
 assert.equal(total,60,'One or more products failed to render or encode.')
}finally{await browser.close()}
