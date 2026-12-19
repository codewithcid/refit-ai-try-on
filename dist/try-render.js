import {createTracker} from './tracker.js'
import {poseDecision,rules} from './compare-engine.js'
import {analyseFrame,isolateFrame} from './frame-matte.js'
import {canvas,focus,illumination} from './optics.js'
import {hinge} from './upload-model.js'
import {checkedImage,checkDimensions} from './pick-input.js'
let task
export const prepare=()=>task??=createTracker('IMAGE').catch(e=>{task=null;throw e})
// Optional adult preview reference, never used for prescriptions.
// https://research.google/blog/mediapipe-iris-real-time-iris-tracking-depth-estimation/
export function irisReference(points,w,h,pose){
 if(Math.abs(pose.yaw)>.31||Math.abs(pose.pitch)>.31||!pose.irisSpan)return null
 const distance=(i,j)=>Math.hypot((points[i].x-points[j].x)*w,(points[i].y-points[j].y)*h)
 if(![469,471,474,476].every(i=>points[i]))return null
 const a=distance(469,471),b=distance(474,476)
 if(Math.min(a,b)<14||Math.abs(a-b)>.12*Math.max(a,b))return null
 const pxPerMm=(a+b)/(2*11.7)
 const span=pose.irisSpan/pxPerMm,reference=pose.width/pxPerMm
 return span>=48&&span<=79&&reference>=110&&reference<=168?pxPerMm:null
}
export async function read(input,maxEdge=1600){
 const file=await checkedImage(input)
 let image
 try{image=await createImageBitmap(file)}catch{throw Error('Could not decode that image. Try another JPEG, WebP or PNG.')}
 try{
   checkDimensions(image.width,image.height)
   const k=Math.min(1,maxEdge/Math.max(image.width,image.height))
   const w=Math.round(image.width*k),h=Math.round(image.height*k)
   if(!w||!h)throw Error('Crop to a single portrait or frame and try again.')
   const c=canvas(w,h)
   c.getContext('2d').drawImage(image,0,0,w,h)
   return c
 }finally{image.close()}
}
export function extract(image,mode='auto'){
 const g=image.getContext('2d',{willReadFrequently:true}),pixels=g.getImageData(0,0,image.width,image.height)
 image.analysis??=analyseFrame(pixels)
 const b=isolateFrame(pixels,image.analysis,mode)
 return finishFrame(pixels,b,!!image.analysis.rectified,image.analysis.lenses[0].typical)
}
export function finishFrame(pixels,b,rectified,rimDepth){
 const out=canvas(b.width,b.height)
 out.getContext('2d').putImageData(pixels,-b.left,-b.top)
 out.bridge=b.bridge
 out.tinted=b.tinted
 out.rectified=rectified
 out.rimDepth=rimDepth
 return withHinges(out,false)
}
// Studio fronts have a consistent transparent margin. Measure the hinge
// just inside its outer edge to centre the arm and distinguish wire frames.
function studioHinge(data,w,h,right,estimate){
 const inset=Math.round(w*.02),x=right?w-1-inset:inset
 const solid=y=>data[(y*w+x)*4+3]>162
 let top=Math.round(estimate.level*h),bottom=top
 if(!solid(top))return null
 while(top>0&&solid(top-1))top--
 while(bottom<h-1&&solid(bottom+1))bottom++
 const depth=(bottom-top+1)/w
 if(depth<.01||depth>.08)return null
 return {...estimate,level:(top+bottom+1)/(2*h),depth}
}
export function withHinges(out,studio=true){
 const {width:w,height:h}=out
 // Compare caches decoded images. Picks already has a canvas.
 const sample=out.getContext?out:canvas(w,h)
 const g=sample.getContext('2d')
 if(sample!==out)g.drawImage(out,0,0)
 const {data}=g.getImageData(0,0,w,h)
 out.hinges=[false,true].map(right=>{
   const estimate=hinge(data,w,h,right)
   return studio?studioHinge(data,w,h,right,estimate):estimate
 })
 return out
}

export async function measurePortrait(image,limit=rules.yaw,extended=false){
 const model=await prepare()
 let detection=model.detect(image)
 // Full-length portraits can place a small face outside the detector's
 // effective range. Recheck the upper part, then map back to original pixels.
 // Never use a crop to discard an extra detected person.
 if(extended&&!detection.faceLandmarks.length){
   for(const scale of [.8,.58]){
     const crop=canvas(Math.round(image.width*scale),Math.round(image.height*scale))
     const left=Math.round((image.width-crop.width)/2)
     crop.getContext('2d').drawImage(image,-left,0)
     const retry=model.detect(crop)
     if(!retry.faceLandmarks.length)continue
     detection={...retry,faceLandmarks:retry.faceLandmarks.map(face=>face.map(pt=>({
       ...pt,x:(pt.x*crop.width+left)/image.width,y:pt.y*crop.height/image.height,z:pt.z*crop.width/image.width
     })))}
     break
   }
 }
 const outcome=poseDecision(detection,image.width,image.height,limit,extended?.54:.42)
 if(!outcome.pose)return outcome
 const p=outcome.pose,lm=detection.faceLandmarks[0]
 if(lm[127]&&lm[356]){
   const cs=Math.cos(p.roll),sn=Math.sin(p.roll)
   p.temples=[127,356].map(i=>{
     const dx=lm[i].x*image.width-p.x,dy=lm[i].y*image.height-p.y
     return [(dx*cs-dy*sn)/p.width,(dy*cs+dx*sn)/p.width]
   })
 }
 p.focal=Math.max(image.width,image.height)*1.12
 p.light=illumination(image,p)
 p.focus=focus(image,p,canvas(1,1))
 if(lm[468]&&lm[473]){
   const a=lm[468],b=lm[473]
   const span=Math.hypot((a.x-b.x)*image.width,(a.y-b.y)*image.height,(a.z-b.z)*image.width)
   if(span>p.width*.31&&span<p.width*.6)p.irisSpan=span
   p.irisReference=irisReference(lm,image.width,image.height,p)
 }
 return outcome
}
