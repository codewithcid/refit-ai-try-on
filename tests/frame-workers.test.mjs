import test from 'node:test'
import assert from 'node:assert/strict'
import {frameWorkers} from '../dist/frame-workers.js'

function setup(t){
 const workers=[]
 const stub=(name,value)=>{
   const old=Object.getOwnPropertyDescriptor(globalThis,name)
   Object.defineProperty(globalThis,name,{configurable:true,value})
   t.after(()=>{if(old)Object.defineProperty(globalThis,name,old);else delete globalThis[name]})
 }
 stub('navigator',{hardwareConcurrency:8})
 stub('createImageBitmap',async()=>({width:16,height:8,close(){}}))
 stub('document',{createElement:()=>({getContext:()=>({
   drawImage(){},getImageData(){return {data:new Uint8ClampedArray(512)}}
 })})})
 stub('Worker',class {
   constructor(){workers.push(this)}
   postMessage(){this.active=true}
   terminate(){this.stopped=true}
 })
 const bytes=new Uint8Array(30)
 bytes.set([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82,0,0,0,16,0,0,0,8])
 const items=Array.from({length:10},(_,i)=>({
   uploaded:true,file:new File([bytes],i+'.png',{type:'image/png'})
 }))
 return {workers,items}
}

test('small, cached, built-in and gallery selections use the serial path',t=>{
 const {workers,items}=setup(t)
 assert.equal(frameWorkers(items.slice(0,2)),undefined)
 assert.equal(frameWorkers([{url:'studio'},...items.map(({file})=>({file}))]),undefined)
 assert.equal(frameWorkers(items.map(i=>({...i,rim:{}}))),undefined)
 navigator.hardwareConcurrency=2
 assert.equal(frameWorkers(items),undefined)
 assert.equal(workers.length,0)
})

test('abandoning a batch settles every queued job and stops all workers exactly once',async t=>{
 const {workers,items}=setup(t)
 const pool=frameWorkers(items)
 assert.equal(workers.length,3)
 assert.deepEqual([...pool.jobs.keys()],items)
 pool.close();pool.close()
 assert.ok(workers.every(w=>w.stopped&&!w.active))
 assert.deepEqual(await Promise.all(items.map(item=>pool.jobs.get(item).ready)),Array(10).fill(null))
})

test('a failed worker releases queued slots to the ordinary renderer',async t=>{
 const {workers,items}=setup(t)
 navigator.hardwareConcurrency=4
 const pool=frameWorkers(items)
 assert.equal(workers.length,2)
 await new Promise(resolve=>setImmediate(resolve))
 assert.ok(workers[0].active)
 workers[0].onerror({preventDefault(){}})
 assert.ok(workers.every(w=>w.stopped))
 assert.deepEqual(await Promise.all(items.map(item=>pool.jobs.get(item).ready)),Array(10).fill(null))
})
