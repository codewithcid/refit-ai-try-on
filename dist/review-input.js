import {newCase} from './pilot.js'

// Match exact file re-uploads within this tab, including renamed copies.
// No face recognition, filenames, persistent storage or exported digests.
const files=new Map()
export function forgetInputs(){files.clear()}
export async function fileCase(file,sample=false){
 if(sample||!(file instanceof Blob)||!file.size||file.size>12*1024**2)return newCase(sample)
 try{
   const bytes=await file.arrayBuffer()
   const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))
   const key=String.fromCharCode(...digest)
   if(!files.has(key))files.set(key,newCase())
   return files.get(key)
 }catch{
   // Without a working file check, don't count multiple loads as distinct.
   if(!files.has('unchecked'))files.set('unchecked',newCase())
   return files.get('unchecked')
 }
}
