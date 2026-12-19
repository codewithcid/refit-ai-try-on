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
// Some mobile file pickers omit the MIME type. Keep the browser decoder as
// the final check, but avoid handing it oversized files or giant bitmaps.
const imageTypes={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp'}
function imageFile(file){
 if(file?.type===''&&file.name){
   const type=imageTypes[file.name.split('.').pop().toLowerCase()]
   if(type)file=new File([file],file.name,{type})
 }
 if(!file||file.size===0||file.size>12*1024**2||
    (file.type!==undefined&&!Object.values(imageTypes).includes(file.type)))
   throw Error('Use a JPEG, WebP or PNG under 12 MB.')
 return file
}
function jpegSize(bytes){
 if(bytes[0]!==255||bytes[1]!==216)return
 for(let i=2;i+8<bytes.length&&bytes[i]===255;){
   while(bytes[i]===255)i++
   const marker=bytes[i++],size=bytes[i]*256+bytes[i+1]
   if(size<2||i+size>bytes.length||marker===218)return
   if(marker>=192&&marker<=195&&size>=8)
     return [bytes[i+5]*256+bytes[i+6],bytes[i+3]*256+bytes[i+4]]
   i+=size
 }
}
function dimensions(bytes,type){
 if(type==='image/jpeg')return jpegSize(bytes)
 if(bytes.length<30)return
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
 if(type==='image/png'&&v.getUint32(0)===0x89504e47&&v.getUint32(12)===0x49484452)
   return [v.getUint32(16),v.getUint32(20)]
 if(type!=='image/webp'||v.getUint32(0)!==0x52494646||v.getUint32(8)!==0x57454250)return
 const chunk=String.fromCharCode(...bytes.subarray(12,16))
 if(chunk==='VP8 ')return [v.getUint16(26,true)&16383,v.getUint16(28,true)&16383]
 if(chunk==='VP8L')return [(v.getUint32(21,true)&16383)+1,((v.getUint32(21,true)>>>14)&16383)+1]
 if(chunk==='VP8X')return [v.getUint32(23,true)>>>8,v.getUint32(26,true)>>>8].map(n=>n+1)
}
export async function checkedImage(input){
 const file=imageFile(input)
 const header=file.type==='image/jpeg'?file:file.slice(0,30)
 const [w,h]=dimensions(new Uint8Array(await header.arrayBuffer()),file.type)||[]
 if(!w||!h)throw Error('Could not decode that image. Try another JPEG, WebP or PNG.')
 if(w*h>50e6||Math.max(w,h)>16384)
   throw Error('Choose a smaller photo, up to 50 megapixels and 16384 pixels per side.')
 return file
}
async function readImage(input){return read(await checkedImage(input))}
export function products(files){
 if(!files.length||files.length>10)throw Error('Choose one to ten frame images.')
 const seen=new Set()
 return files.map(input=>{
   const file=imageFile(input)
   const meta=productName(file.name)
   const key=meta.name.toLowerCase()
   if(seen.has(key))throw Error('Choose one front view per product, each with a distinct name.')
   seen.add(key)
   return {...meta,file}
 })
}
export async function analyseSelfie(file){
 const source=await readImage(file)
 // Picks uses the additional temple projection for moderate head turns.
 const result=await measurePortrait(source,32,true)
 if(!result.pose)throw Error(result.message)
 return {source,pose:result.pose}
}
export async function renderPair(source,pose,entry,pd){
 let rim=entry.rim,usedPreview=false
 if(!rim){
   let file=entry.file
   if(!file){
     const r=await fetch(entry.url)
     if(!r.ok)throw Error('Frame unavailable')
     file=await r.blob()
   }
   try{
     const frame=await readImage(file)
     rim=entry.file?extract(frame):withHinges(Object.assign(frame,{bridge:.305,rimDepth:.09}))
   }catch(err){
     // Retry only the matching gallery preview, never a different PID.
     if(!entry.preview||entry.preview===file)throw err
     rim=extract(await readImage(entry.preview))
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
export async function gallery(file){
 if(!file||file.size>100*1024**2)throw Error('Choose the sample gallery ZIP under 100 MB.')
 const {unzipSync}=await import('./assets/archive.js')
 const selected=new Map(),faces=[],frames=[]
 let bytes=0
 try{
   const buffer=await file.arrayBuffer()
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
