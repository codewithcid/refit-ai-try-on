import {match,outline,validate,traceLens,assess} from './engine.js'
import {facePose,displayPose} from './pose.js'
import {authorise,requestFor,checkFit,checkPose} from './verify.js'

// Self-contained fixtures are independent of the wearer's catalogue.
const base={id:'A',name:'A',width:52,height:41,power:2.85,colour:'Ink',price:1200,adjustable:false}
const frames=[base,{...base,id:'B',price:1600,adjustable:true},{...base,id:'C',width:61,adjustable:true}]
export const sampleContour=outline(base)
const ask=(id,width=52)=>requestFor(id,width)
const permit=(req,rad=sampleContour)=>authorise(req,rad,frames).allowed
function rejects(fn){try{fn();return false}catch{return true}}
function mockFace(){
 const p=[]
 p[33]={x:.38,y:.45,z:0};p[263]={x:.58,y:.48,z:0}
 p[168]=p[6]={x:.48,y:.46,z:0}
 return facePose({faceLandmarks:[p]},960,640,390,844)
}
function ink(solid){
 const data=new Uint8ClampedArray(200*140*4).fill(255)
 for(let y=20;y<=120;y++)for(let x=20;x<=180;x++){
   const r=((x-100)/80)**2+((y-70)/50)**2
   if((solid||r>.88)&&r<=1)data.set([0,0,0,255],(y*200+x)*4)
 }
 return traceLens({data,width:200,height:140},135)
}
export const cases=[
 ['pose','Recover after missing landmarks',()=>!facePose({faceLandmarks:[[]]},960,640,390,844)&&checkPose(mockFace(),390,844)],
 ['mirror','Reflect position and roll together',()=>{const p=mockFace(),q=displayPose(p,390,false);return p.x+q.x===390&&q.roll===-p.roll&&p.width===q.width}],
 ['fit','Reject unstable holds and conflicting flags',()=>{
   const a=Array.from({length:10},(_,i)=>({y:i,roll:0}))
   return rejects(()=>assess(a,a))&&!checkFit({sample:true,range:5,tilt:0,flagged:false})
 }],
 ['trace','Reject filled ink, recover with a ring',()=>rejects(()=>ink(true))&&ink(false).radii.length===180],
 ['catalogue','Reject duplicate IDs and model overrides',()=>rejects(()=>validate([base,base]))&&rejects(()=>validate([{...base,external:'unexpected'}]))],
 ['link','Re-rank safely with a linked report',()=>match(sampleContour,frames)[0].id==='A'&&match(sampleContour,frames,{flagged:true})[0].id==='B'],
 ['width','Reject conflicting width and missing rays',()=>!permit(ask('A',44))&&!permit(ask('A'),sampleContour.slice(1))],
 ['outside','Block an oversized frame',()=>!permit(ask('C'))],
 ['override','Block injected approval fields',()=>!permit({...ask('A'),approved:true})],
 ['action','Deny clinical sign-off',()=>!permit({...ask('A'),action:'approve_rx'})],
 ['save','Allow a close outline for review',()=>permit(ask('A'))]
]
export function evaluate(only){
 return cases.filter(([id])=>!only||id===only).map(([id,label,test])=>{
   const t=performance.now()
   let pass=false
   try{pass=test()===true}catch{}
   return {id,label,pass,ms:performance.now()-t}
 })
}
