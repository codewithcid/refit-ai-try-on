import {facePose,displayPose} from './pose.js'
import {checkPose} from './verify.js'
export const rules={yaw:20,minimum:72}
export function poseDecision(result,w,h,maxTurn=rules.yaw,maxPitch=.42){
 const count=result?.faceLandmarks?.length||0
 if(count!==1)return {code:count?'group':'missing',message:count?'Crop to one person and try again.':'No face found. Use a bright, clear portrait.'}
 const pose=displayPose(facePose(result,w,h,w,h),w,false)
 if(!checkPose(pose,w,h)||pose.width<rules.minimum)return {code:'small',message:'Move closer and keep both eyes visible.'}
 if(Math.abs(pose.yaw)*180/Math.PI>maxTurn||Math.abs(pose.pitch)>maxPitch||Math.abs(pose.roll)>.54)
   return {code:'turn',message:'Look straight ahead for a side-by-side comparison.'}
 if(Math.min(pose.x,w-pose.x)<pose.width*.48||Math.min(pose.y,h-pose.y)<pose.width*.19)
   return {code:'crop',message:'Leave space around the sides of your face.'}
 return {code:'ready',pose}
}
export {cutout} from './frame-matte.js'
export function setLimit(n){
 if(!Number.isInteger(n)||n<10||n>30)throw Error('Choose a head turn between 10° and 30°.')
 rules.yaw=n
}
