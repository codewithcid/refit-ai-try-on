// Only the opt-in loopback practice server has detailed sample images.
// Do not send gallery file names, user photos or product IDs to a web host.
const local=()=>location.protocol==='http:'&&['127.0.0.1','localhost'].includes(location.hostname)
export async function hasDetails(){
 if(!local())return false
 try{return (await fetch('/detail/ready',{method:'HEAD',redirect:'error'})).status===204}
 catch{return false}
}
export async function detail(file,kind){
 if(!local())return file
 const product=kind==='pid'
 if(product?!/^\d{1,45}\.jpg$/i.test(file.name):!/^[-\w]{1,128}\.jpg$/i.test(file.name))return file
 const name=product?file.name.replace(/\.jpg$/i,'.png'):file.name
 try{
   const res=await fetch('/detail/'+(product?'pid':'chars')+'/'+name,{redirect:'error',signal:AbortSignal.timeout(6000)})
   if(!res.ok)return file
   const image=await res.blob()
   if(image.size===0||image.size>12*1024**2||image.type!==(product?'image/png':'image/jpeg'))return file
   return new File([image],name,{type:image.type})
 }catch{return file}
}
export async function detailedItems(items){
 await Promise.all(items.map(async item=>{
   const file=await detail(item.file,'pid')
   if(file!==item.file){
     item.preview=item.file
     item.file=file
   }else item.usedPreview=true
 }))
}
