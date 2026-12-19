import {test} from 'node:test'
import assert from 'node:assert/strict'
import {approximateFit,bands,products,productName,gallery,analyseSelfie,renderPair} from '../dist/collection.js'
import {zipSync} from '../dist/assets/archive.js'
import {irisReference} from '../dist/try-render.js'

test('optional scale needs a resolved, consistent iris pair in a frontal photo',()=>{
 const pts=[]
 for(const [i,x] of [[469,.30],[471,.34],[474,.51],[476,.55]])pts[i]={x,y:.4}
 const p={irisSpan:210,yaw:.06,pitch:0,width:480}
 p.irisReference=irisReference(pts,1000,1000,p)
 assert.ok(Math.abs(p.irisReference-40/11.7)<.01)
 assert.equal(approximateFit(p,140,'iris').size,100)
 assert.equal(approximateFit(p,140,null).size,103)
 assert.equal(approximateFit(p,140,65).size,94)
 assert.equal(irisReference(pts,1000,1000,{...p,yaw:.45}),null)
 assert.equal(irisReference(pts,300,300,p),null)
 pts[476].x=.57
 assert.equal(irisReference(pts,1000,1000,p),null)
})

test('preserve ten unique product IDs and recognise optional outside width',()=>{
 const input=Array.from({length:10},(_,i)=>({name:(123450+i)+'@138.5mm.jpg'}))
 assert.deepEqual(products(input).map(i=>i.name),input.map((_,i)=>String(123450+i)))
 assert.equal(products(input)[0].width,138.5)
 assert.equal(productName('A@52mm.jpg').width,null)
 assert.throws(()=>products([...input,input[0]]),/ten/)
 assert.throws(()=>products([input[0],{name:'123450.png'}]),/distinct/)
 assert.throws(()=>products([]),/ten/)
})
test('five illustrative widths preserve relative scale, optional PD is applied',()=>{
 const pose={width:272,irisSpan:126}
 const sizes=Object.values(bands).map(w=>approximateFit(pose,w,63).size)
 assert.deepEqual(sizes,[93,97,100,103,107])
 assert.ok(approximateFit(pose,136,58).size>approximateFit(pose,136,70).size)
 assert.equal(approximateFit(pose,null,64).size,100)
 assert.equal(approximateFit({},136,63).size,100)
 assert.equal(approximateFit(pose,185,40).size,122)
})
// Minimal JPEG markers for header validation. Browser tests use actual photos.
const preview=(w=600,h=600)=>Uint8Array.of(255,216,255,224,0,4,1,2,
 255,192,0,11,8,h>>8,h,w>>8,w,1,1,17,0,255,217)
const sample=(photo=preview(),extra={})=>({
 'assets/thumbs/pid/123.jpg':preview(),'assets/thumbs/chars/Face.jpg':photo,...extra
})
test('gallery import accepts only the preview image paths inside a ZIP',async()=>{
 const bytes=preview()
 const zip=zipSync({'folder/assets/thumbs/pid/1234.jpg':bytes,
   'folder/assets/thumbs/chars/Sample_001.jpg':bytes,
   'folder/assets/pdf/page.jpg':bytes,'readme.html':bytes})
 const {faces,frames}=await gallery(new Blob([zip]))
 assert.deepEqual(faces.map(i=>i.name),['Sample_001.jpg'])
 assert.deepEqual(frames.map(i=>i.name),['1234.jpg'])
 await assert.rejects(()=>gallery(new Blob([bytes])),/ZIP/)
 await assert.rejects(()=>gallery({size:101*1024**2}),/100 MB/)
})
test('the bundled gallery avoids disk-backed blobs and enforces the declared size',async()=>{
 const zip=zipSync(sample())
 const response=(size=zip.length)=>new Response(zip,{headers:{'Content-Type':'application/zip','Content-Length':String(size)}})
 const source=response()
 source.blob=()=>assert.fail('The bundled archive should stay in memory')
 const {faces,frames}=await gallery(source)
 assert.equal(faces[0].name,'Face.jpg')
 assert.equal(frames[0].name,'123.jpg')
 for(const size of [0,zip.length-1,zip.length+1,101*1024**2]){
   await assert.rejects(gallery(response(size)),/ZIP/)
 }
 await assert.rejects(gallery(new Response('unavailable',{status:404})),/ZIP/)
})
test('stored and compressed archives classify case-insensitive paths and reject duplicate IDs',async()=>{
 for(const level of [0,6]){
   const zip=zipSync({'Assets/Thumbs/CHARS/Face.JPG':preview(),'Assets/Thumbs/PID/7.jpg':preview()},{level})
   const {faces,frames}=await gallery(new Blob([zip]))
   assert.equal(faces[0].name,'Face.JPG')
   assert.equal(frames[0].name,'7.jpg')
 }
 const duplicate=sample(preview(),{'another/assets/thumbs/pid/123.JPG':preview()})
 await assert.rejects(gallery(new Blob([zipSync(duplicate)])),/ZIP/)
})
test('gallery rejects broken JPEG headers, truncated files, and outsized previews',async()=>{
 for(const bad of [new Uint8Array(),Uint8Array.of(1,2,3),preview().slice(0,-2),preview(0,10),preview(3000,3000)]){
   await assert.rejects(gallery(new Blob([zipSync(sample(bad))])),/ZIP/)
 }
})
test('rejects inconsistent ZIP counts, entry lengths and invalid directory offsets',async()=>{
 for(const mutate of [
   (v,end)=>v.setUint16(end+8,5000,true),
   (v,end)=>v.setUint32(end+16,0xffffffff,true),
   (v,end,entry)=>v.setUint32(entry+24,1,true),
   (v,end,entry)=>v.setUint32(entry+24,4000001,true),
   (v,end,entry)=>v.setUint32(entry+42,end,true)
 ]){
   const zip=zipSync(sample(),{level:0}),v=new DataView(zip.buffer),end=zip.length-22
   mutate(v,end,v.getUint32(end+16,true))
   await assert.rejects(gallery(new Blob([zip])),/ZIP/)
 }
})
test('uploads handle missing mobile MIME types and reject invalid files before decoding',async()=>{
 const [item]=products([new File([preview()],'A.JPG')])
 assert.equal(item.file.type,'image/jpeg')
 assert.throws(()=>products([new File([],'empty.png')]),/12 MB/)
 assert.throws(()=>products([new File(['x'],'x.gif',{type:'image/gif'})]),/JPEG/)
 assert.throws(()=>products([{name:'large.jpg',size:13*1024**2}]),/12 MB/)
 await assert.rejects(analyseSelfie(new File(['bad'],'a.png')),/decode/)
 const huge=new File([preview(9600,7200)],'a.jpg')
 await assert.rejects(analyseSelfie(huge),/megapixels/)
 await assert.rejects(renderPair(null,null,{file:huge}),/megapixels/)
})
