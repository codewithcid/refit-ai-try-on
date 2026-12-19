import {read,finishFrame} from './try-render.js'

// The queue prepares rims only. Its caller publishes them in upload order.
// A null result always means "use the ordinary single-frame path".
export function frameWorkers(entries){
 const pending=entries.filter(t=>t.uploaded&&t.file&&!t.rim)
 if(pending.length<3||typeof Worker==='undefined'||navigator.hardwareConcurrency<4)return
 const jobs=new Map(),workers=new Set()
 for(const entry of pending){
   const job={}
   job.ready=new Promise(resolve=>{job.resolve=resolve})
   jobs.set(entry,job)
 }
 function stop(worker){
   if(!workers.delete(worker))return
   clearTimeout(worker.timer)
   worker.terminate()
 }
 function close(){
   workers.forEach(stop)
   jobs.forEach(job=>job.resolve(null))
 }
 // Decode one file at a time to limit memory on high-resolution photos.
 // The expensive matte analyses still run concurrently.
 let decoding=Promise.resolve()
 function next(worker){
   const entry=pending.shift()
   if(!entry)return stop(worker)
   const job=jobs.get(entry)
   decoding=decoding.then(async()=>{
     if(!workers.has(worker))return
     job.at=performance.now()
     const image=await read(entry.file)
     if(!workers.has(worker))return
     const pixels=image.getContext('2d').getImageData(0,0,image.width,image.height)
     image.width=0
     worker.onmessage=({data})=>{
       if(!workers.has(worker))return
       clearTimeout(worker.timer)
       try{job.resolve(data&&finishFrame(data.pixels,data.bounds,data.rectified,data.rimDepth))}
       catch{job.resolve(null)}
       next(worker)
     }
     worker.timer=setTimeout(close,3000)
     worker.postMessage(pixels,[pixels.data.buffer])
   }).catch(()=>{
     clearTimeout(worker.timer)
     job.resolve(null)
     if(workers.has(worker))next(worker)
   })
 }
 try{
   const count=navigator.hardwareConcurrency>=6?3:2
   for(let i=0;i<count;i++){
     const worker=new Worker(new URL('./frame-worker.js',import.meta.url),{type:'module'})
     workers.add(worker)
     worker.onerror=e=>{e.preventDefault();close()}
     worker.onmessageerror=close
     next(worker)
   }
 }catch{close();return}
 return {jobs,close}
}
