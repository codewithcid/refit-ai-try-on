import {poseDecision,cutout} from './compare-engine.js'
import {status,cost,eligible,uniqueCases,duration} from './pilot.js'
function face({x=.5,y=.5,yaw=0,span=.2,count=1}={}){
 const p=[]
 p[33]={x:x-span/2,y,z:0};p[263]={x:x+span/2,y,z:0}
 p[168]=p[6]={x,y,z:0}
 const angle=-yaw*Math.PI/135,m=Array(16).fill(0)
 m[2]=Math.sin(angle);m[10]=Math.cos(angle);m[5]=1
 return {faceLandmarks:Array(count).fill(p),facialTransformationMatrixes:[{data:m}]}
}
const pose=(label,args,expected,severity='Major')=>[label,expected,severity,()=>poseDecision(face(args),1000,800).code]
function product(type){
 const width=300,height=120,data=new Uint8ClampedArray(width*height*4).fill(255)
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const r=((Math.abs(x-150)-70)/64)**2+((y-60)/43)**2
   if(type==='filled'||(type==='rim'&&(r>.77&&r<1||Math.abs(x-150)<9&&Math.abs(y-45)<5)))data.fill(0,(y*width+x)*4,(y*width+x)*4+3)
 }
 try{cutout({width,height,data});return 'accept'}catch{return 'reject'}
}
const cases=[
 pose('Frontal portrait',{},'ready'),
 pose('Off-centre face',{x:.35},'ready'),
 pose('No face',{count:0},'missing','Blocker'),
 pose('Two faces',{count:2},'group','Blocker'),
 pose('Tiny face',{span:.045},'small'),
 pose('Left temple cropped',{x:.05},'crop'),
 pose('Right temple cropped',{x:.97},'crop'),
 pose('Eyes at top edge',{y:.012},'crop'),
 pose('Missing coordinates',{x:NaN},'small','Blocker'),
 pose('Mild left turn',{yaw:-12},'ready'),
 pose('Moderate turn',{yaw:18},'ready'),
 pose('Strong right turn',{yaw:24},'turn'),
 pose('Strong left turn',{yaw:-26},'turn'),
 ['White product photo','accept','Major',()=>product('rim')],
 ['Empty product photo','reject','Major',()=>product('empty')],
 ['Solid block','reject','Major',()=>product('filled')],
 ['19.99 seconds and 19.9p','Within estimate','Blocker',()=>status(19990,.199)],
 ['Exactly 20 seconds','Over limit','Blocker',()=>status(20000,.01)],
 ['Exactly 20 paise','Over limit','Blocker',()=>status(30,.2)],
 ['Unknown delivery cost','Cost unverified','Blocker',()=>status(30,null)],
 ['Cold transfer, 25 MB at ₹10/GB','Over limit','Blocker',()=>status(4000,cost(25,{known:true,perGB:10,perTask:0}))]
]
export function evaluateTryOn(){
 return cases.map(([label,expected,severity,test])=>{
   let observed
   try{observed=test()}catch{observed='exception'}
   return {label,expected,observed,severity,pass:observed===expected}
 })
}
export function decision(tests,rows,rate){
 const blockers=tests.filter(t=>!t.pass&&t.severity==='Blocker')
 if(blockers.length||rows.some(r=>r.verdict==='blocker'))return 'Hold · blocker'
 if(rows.evidenceLost||!tests.length)return 'Hold · incomplete evidence'
 if(tests.filter(t=>t.pass).length/tests.length<.95)return 'Hold · below 95%'
 const reviewed=eligible(rows)
 if(reviewed.some(r=>r.batchId!=null&&reviewed.filter(other=>other.batchId===r.batchId).length!==r.batchSize))
   return 'Hold · review the full shortlist'
 const checks=reviewed.map(r=>status(duration(r),cost(r.mb,rate,duration(r))))
 if(checks.includes('Over limit'))return 'Hold · limit exceeded'
 if(uniqueCases(reviewed)<3)return 'Hold · need 3 judge cases'
 if(!rate.known||checks.includes('Cost unverified'))return 'Hold · cost unverified'
 if(reviewed.some(r=>r.verdict!=='pass'||r.code!=='ready'))return 'Hold · review failed cases'
 return 'Pilot candidate · confirm actual costs'
}
export function business({volume,baseline,target,margin,fee,review,minutes,wage}){
 const decimal=n=>Number(n.toFixed(10))
 const value=decimal((target-baseline)/100*margin)
 const unit=decimal(fee+review/100*minutes*wage/60)
 return {value,unit,net:decimal((value-unit)*volume),breakEven:margin?decimal(100*unit/margin):null}
}
