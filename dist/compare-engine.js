import {facePose,displayPose} from './pose.js'
import {checkPose} from './verify.js'
export const rules={yaw:20,minimum:72}
export function poseDecision(result,w,h,maxTurn=rules.yaw){
 const count=result?.faceLandmarks?.length||0
 if(count!==1)return {code:count?'group':'missing',message:count?'Crop to one person and try again.':'No face found. Use a bright, clear portrait.'}
 const pose=displayPose(facePose(result,w,h,w,h),w,false)
 if(!checkPose(pose,w,h)||pose.width<rules.minimum)return {code:'small',message:'Move closer and keep both eyes visible.'}
 if(Math.abs(pose.yaw)*180/Math.PI>maxTurn||Math.abs(pose.pitch)>.42||Math.abs(pose.roll)>.54)
   return {code:'turn',message:'Look straight ahead for a side-by-side comparison.'}
 if(Math.min(pose.x,w-pose.x)<pose.width*.48||Math.min(pose.y,h-pose.y)<pose.width*.19)
   return {code:'crop',message:'Leave space around the sides of your face.'}
 return {code:'ready',pose}
}
// Keep the colour of the rim while removing neutral studio whites.
// Product shots need a straight view and a clean, light or transparent background.
export function cutout({data,width:w,height:h}){
 let left=w,top=h,right=0,bottom=0,n=0
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const i=4*(y*w+x),low=Math.min(data[i],data[i+1],data[i+2])
   data[i+3]*=Math.max(0,Math.min(1,(245-low)/51))
   if(data[i+3]<85)continue
   left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=Math.max(bottom,y);n++
 }
 const width=right-left+1,height=bottom-top+1,density=n/(width*height)
 if(width<110||height<30||width/height<1.75||width/height>4.8||density<.025||density>.87)
   throw Error('Use one front-facing frame on a clean white or transparent background. Crop away text and shadows.')
 const sides=[0,0,0]
 for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
   if(data[(y*w+x)*4+3]>84)sides[Math.min(2,Math.floor((x-left)/width*3))]++
 }
 if(Math.min(...sides)<.035*n||Math.max(sides[0],sides[2])>2.6*Math.min(sides[0],sides[2]))
   throw Error('Keep both rims and the bridge in view. Try a level product shot.')
 return {left,top,width,height}
}
export function setLimit(n){
 if(!Number.isInteger(n)||n<10||n>30)throw Error('Choose a head turn between 10° and 30°.')
 rules.yaw=n
}
