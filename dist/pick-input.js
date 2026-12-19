// Some mobile file pickers omit the MIME type. Keep the browser decoder as
// the final check, but avoid handing it oversized files or giant bitmaps.
const imageTypes={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp'}
export function imageFile(file){
 if(file?.type===''&&file.name){
   const type=imageTypes[file.name.split('.').pop().toLowerCase()]
   if(type)file=new File([file],file.name,{type})
 }
 if(!file||file.size===0||file.size>12*1024**2||
    (file.type!==undefined&&!Object.values(imageTypes).includes(file.type)))
   throw Error('Use a JPEG, WebP or PNG under 12 MB.')
 return file
}
export function jpegSize(bytes){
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
export function checkDimensions(w,h){
 if(!w||!h)throw Error('Could not decode that image. Try another JPEG, WebP or PNG.')
 if(w*h>50e6||Math.max(w,h)>16384)
   throw Error('Choose a smaller photo, up to 50 megapixels and 16384 pixels per side.')
}
export async function checkedImage(input){
 const file=imageFile(input)
 const header=file.type==='image/jpeg'?file:file.slice(0,30)
 const [w,h]=dimensions(new Uint8Array(await header.arrayBuffer()),file.type)||[]
 checkDimensions(w,h)
 return file
}
