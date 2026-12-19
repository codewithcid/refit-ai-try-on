import test from 'node:test'
import assert from 'node:assert/strict'
import {products,renderPair,checkedImage} from '../dist/collection.js'
import {read} from '../dist/try-render.js'

// A synthetic header for the pre-decode guard. No sample photographs.
function png(width,height,name='frame.png'){
 const bytes=new Uint8Array(33)
 bytes.set([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82])
 const v=new DataView(bytes.buffer)
 v.setUint32(16,width)
 v.setUint32(20,height)
 return new File([bytes],name,{type:'image/png'})
}

test('a rejected upload keeps its slot, without retaining the bytes or requesting a substitute',async t=>{
 const files=Array.from({length:10},(_,i)=>png(620,280,'item-'+i+'.png'))
 files[3]=new File([],'empty.jpg',{type:'image/jpeg'})
 files[6]=new File(['bad'],'unsupported.gif',{type:'image/gif'})
 files[9]={name:'too-big.jpg',type:'image/jpeg',size:13*1024**2}
 assert.throws(()=>products(files),/12 MB/)
 const slots=products(files,{keepInvalid:true})
 assert.equal(slots.length,10)
 const request=t.mock.method(globalThis,'fetch',()=>{throw Error('unexpected request')})
 for(const [i,item] of slots.entries()){
   if(![3,6,9].includes(i)){
     assert.equal(item.file,files[i])
     continue
   }
   assert.equal(item.file,undefined)
   assert.equal(item.name,files[i].name.split('.')[0])
   await assert.rejects(renderPair(null,null,item),/12 MB/)
 }
 assert.equal(request.mock.callCount(),0)
})

test('partial batches still enforce distinct product names and one to ten slots',()=>{
 const options={keepInvalid:true}
 const inputs=[png(400,200),new File([],'FRAME@140mm.jpg')]
 assert.throws(()=>products(inputs,options),/distinct/)
 assert.throws(()=>products([],options),/one to ten/)
 assert.throws(()=>products(Array(11).fill(inputs[0]),options),/one to ten/)
 const [only]=products([png(400,200,'one@140mm.png')],options)
 assert.equal(only.width,140)
 assert.equal(only.name,'one')
})

test('direct comparison rejects large or invalid inputs before invoking the decoder',async t=>{
 let calls=0
 globalThis.createImageBitmap=()=>{calls++;throw Error('unexpected decode')}
 t.after(()=>{delete globalThis.createImageBitmap})
 for(const [w,h] of [[12000,12000],[16385,100],[500,16385]]){
   await assert.rejects(read(png(w,h)),/megapixels/)
 }
 await assert.rejects(read(png(0,100)),/decode/)
 await assert.rejects(read(new File(['x'],'invalid.webp')),/decode/)
 assert.equal(calls,0)
 const edge=png(10000,5000)
 assert.equal(await checkedImage(edge),edge)
})

test('decode checks the actual bitmap too and releases it on failures and successful thumbnails',async t=>{
 let released=0,width=9000,height=9000
 globalThis.createImageBitmap=async()=>({width,height,close(){released++}})
 globalThis.document={createElement:()=>({getContext:()=>({drawImage(){}})})}
 t.after(()=>{delete globalThis.createImageBitmap;delete globalThis.document})
 const file=png(1200,600)
 await assert.rejects(read(file),/megapixels/)
 width=16384;height=1
 await assert.rejects(read(file),/Crop/)
 width=3200;height=1600
 const preview=await read(file,420)
 assert.deepEqual([preview.width,preview.height],[420,210])
 const full=await read(file)
 assert.deepEqual([full.width,full.height],[1600,800])
 assert.equal(released,4)
})
