import {imageFile,jpegSize} from './pick-input.js'
export {checkedImage} from './pick-input.js'
import {read,extract,measurePortrait,withHinges} from './try-render.js'
import {render,defaults} from './optics.js'

// Illustrative total widths, one representative per band. Use a product
// measurement when available. A single uncalibrated image has no mm scale.
export const bands={'Extra narrow':127,Narrow:132,Medium:136,Wide:140,'Extra wide':145}
export function approximateFit(pose,width,pd){
 if(!(width>=95&&width<=185))return defaults()
 const base=pd>=40&&pd<=85&&pose.irisSpan ? pose.irisSpan/pd/pose.width :
   pd==='iris'&&pose.irisReference ? pose.irisReference/pose.width : 1/136
 return {...defaults(),size:Math.min(122,Math.max(78,Math.round(width*base*100)))}
}
export function productName(filename){
 const stem=filename.replace(/\.[a-z]+$/i,'')
 const width=Number(stem.match(/@(\d{2,3}(?:\.\d+)?)mm$/i)?.[1])
 const label=stem.replace(/@\d{2,3}(?:\.\d+)?mm$/i,'').trim()
 return {name:label.slice(0,45)||'Frame',width:width>=95&&width<=185?width:null}
}
export function products(files,{keepInvalid=false}={}){
 if(!files.length||files.length>10)throw Error('Choose one to ten frame images.')
 const seen=new Set()
 return files.map(input=>{
   const meta=productName(input?.name||'Frame')
   const key=meta.name.toLowerCase()
   if(seen.has(key))throw Error('Choose one front view per product, each with a distinct name.')
   seen.add(key)
   try{return {...meta,file:imageFile(input)}}
   catch(e){
     // Keep the failed slot for review and replacement, never the bad bytes.
     if(!keepInvalid)throw e
     return {...meta,inputError:e.message}
   }
 })
}
export async function analyseSelfie(file){
 const source=await read(file)
 // Picks uses the additional temple projection for moderate head turns.
 const result=await measurePortrait(source,32,true)
 if(!result.pose)throw Error(result.message)
 return {source,pose:result.pose}
}
export async function renderPair(source,pose,entry,pd){
 if(entry.inputError)throw Error(entry.inputError)
 let rim=entry.rim,usedPreview=false
 if(!rim){
   let file=entry.file
   if(!file){
     const r=await fetch(entry.url)
     if(!r.ok)throw Error('Frame unavailable')
     file=await r.blob()
   }
   try{
     const frame=await read(file)
     rim=entry.file?extract(frame):withHinges(Object.assign(frame,{bridge:.305,rimDepth:.09}))
   }catch(err){
     // Retry only the matching gallery preview, never a different PID.
     if(!entry.preview||entry.preview===file)throw err
     rim=extract(await read(entry.preview))
     usedPreview=true
   }
 }
 const fit=approximateFit(pose,entry.width,pd)
 return {rim,fit,output:render(source,pose,rim,fit,false,true),...(usedPreview?{file:entry.preview,usedPreview:true}:{})}
}
export const png=canvas=>new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Image export unavailable.')),'image/png'))
// The sample ZIP fits in a single standard ZIP directory. Bound the work
// before the synchronous reader starts, including ignored entries.
function checkDirectory(buffer){
 const v=new DataView(buffer)
 const short=i=>v.getUint16(i,true),long=i=>v.getUint32(i,true)
 let end=buffer.byteLength-22
 const min=Math.max(0,end-65535)
 while(end>=min&&long(end)!==0x06054b50)end--
 if(end<min||end+22+short(end+20)!==buffer.byteLength||long(end+4)!==0)throw Error()
 const count=short(end+8),start=long(end+16)
 if(count>4096||count!==short(end+10)||start+long(end+12)!==end)throw Error()
 let pos=start
 for(let i=0;i<count;i++){
   if(long(pos)!==0x02014b50||short(pos+28)>1024)throw Error()
   const local=long(pos+42)
   if(long(local)!==0x04034b50||local+30+short(local+26)+short(local+28)+long(pos+20)>start)throw Error()
   pos+=46+short(pos+28)+short(pos+30)+short(pos+32)
 }
 if(pos!==end)throw Error()
}
// WebView2 can fail to spool the full local archive as a temporary Blob
// when its profile drive is low on space. Read directly into bounded memory.
async function bundledZip(response){
 const size=Number(response.headers.get('content-length'))
 if(!response.ok||!response.body||response.headers.get('content-type')!=='application/zip'||
    !Number.isSafeInteger(size)||size<=0||size>100*1024**2){
   await response.body?.cancel()
   throw Error('Expected the bundled sample ZIP under 100 MB.')
 }
 const reader=response.body.getReader(),bytes=new Uint8Array(size)
 let offset=0
 try{
   for(;;){
     const {done,value}=await reader.read()
     if(done)break
     if(value.length>size-offset)throw Error('Unexpected ZIP length.')
     bytes.set(value,offset)
     offset+=value.length
   }
   if(offset!==size)throw Error('Incomplete ZIP.')
   return bytes.buffer
 }finally{
   await reader.cancel().catch(()=>{})
   reader.releaseLock()
 }
}
export async function gallery(file){
 if(!file||file.size>100*1024**2)throw Error('Choose the sample gallery ZIP under 100 MB.')
 const {unzipSync}=await import('./assets/archive.js')
 const selected=new Map(),faces=[],frames=[]
 let bytes=0
 try{
   const buffer=file instanceof Response?await bundledZip(file):await file.arrayBuffer()
   checkDirectory(buffer)
   const files=unzipSync(new Uint8Array(buffer),{filter:f=>{
     const match=f.name.match(/(?:^|\/)assets\/thumbs\/(pid\/\d{1,45}|chars\/[\w -]{1,128})\.jpg$/i)
     if(!match)return false
     const key=match[1].toLowerCase()
     bytes+=Math.max(f.originalSize,f.size)
     if(selected.has(key)||selected.size>=1500||!f.originalSize||!f.size||
        Math.max(f.originalSize,f.size)>4e6||bytes>120e6||
        (f.compression===0&&f.size!==f.originalSize))throw Error()
     selected.set(key,{path:f.name,size:f.originalSize})
     return true
   }})
   for(const [key,{path,size}] of selected){
     const data=files[path]
     const [w,h]=jpegSize(data)||[]
     if(data.length!==size||!w||!h||w*h>4e6||Math.max(w,h)>4096||
        data.at(-2)!==255||data.at(-1)!==217)throw Error()
     const item=new File([data],path.split('/').pop(),{type:'image/jpeg'})
     if(key.startsWith('chars/'))faces.push(item)
     else frames.push(item)
     delete files[path]
   }
 }catch{throw Error('Could not open this gallery. Choose the original sample ZIP.')}
 if(!faces.length||!frames.length)throw Error('The ZIP needs portrait and product previews in assets/thumbs.')
 return {faces,frames}
}
