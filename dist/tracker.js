// Fetch the model and the browser-compatible WASM in parallel. Defer
// creating either detector until an actual portrait or video needs it.
let shared
export function warmTracker(){
 if(!shared){
   const model=fetch('./vision/face_landmarker.task').then(r=>{
     if(!r.ok)throw Error('Face model unavailable')
     return r.arrayBuffer()
   })
   const runtime=import('./vision/vision_bundle.mjs').then(async({FaceLandmarker,FilesetResolver})=>{
     const files=await FilesetResolver.forVisionTasks('./vision/wasm')
     if(!document.querySelector('link[data-tracker]')){
       const link=document.createElement('link')
       link.dataset.tracker=''
       Object.assign(link,{rel:'preload',as:'fetch',crossOrigin:'anonymous',href:files.wasmBinaryPath})
       document.head.append(link)
     }
     return {FaceLandmarker,files}
   })
   shared=Promise.all([runtime,model]).catch(error=>{shared=null;throw error})
 }
 return shared
}
export async function createTracker(runningMode){
 const [{FaceLandmarker,files},model]=await warmTracker()
 return FaceLandmarker.createFromOptions(files,{
   baseOptions:{modelAssetBuffer:new Uint8Array(model.slice(0))},
   runningMode,numFaces:runningMode==='IMAGE'?2:1,outputFacialTransformationMatrixes:true
 })
}
if(typeof location!=='undefined'&&['#compare','#picks'].includes(location.hash))warmTracker().catch(()=>{})
