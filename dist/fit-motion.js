import {assess,compareMotion,holdStats,quantile} from './engine.js'

const durations=[2200,3600,2200]
const median=(list,key)=>quantile(list.map(p=>p[key]),.5)
const poseKeys=['yaw','pitch','width']
const centre=rows=>Object.fromEntries(poseKeys.map(k=>[k,median(rows,k)]))

// Pose is measured in the eye coordinate system, so translating the head,
// uniform scale and in-plane roll don't look like changes in viewing angle.
export function observation(l,r,nose,pair){
 const dx=r.x-l.x,dy=r.y-l.y,d2=dx*dx+dy*dy
 const x=nose.x-l.x,y=nose.y-l.y
 return {...pair?.value,yaw:(dx*x+dy*y)/d2,pitch:(dx*y-dy*x)/d2}
}
const matched=(v,p)=>Math.abs(v.yaw-p.yaw)<.038&&Math.abs(v.pitch-p.pitch)<.033&&Math.abs(v.width-p.width)<.06
const coherent=(rows,p)=>rows.filter(v=>matched(v,p)).length>=rows.length*.8
export function motionLabel(m){
 if(!m)return 'Waiting for tracking'
 if(m.vertical)return m.vertical>0?'Shifted down':'Shifted up'
 return m.tilt?'Tilt changed':'Steady'
}

// State contains only normalised measurements. An invalid frame must never
// inherit the last valid number. A sustained loss requires a new reference.
export class FitSession{
 constructor(){this.clear()}
 clear(){
  this.phase=-1
  this.baseline=null
  this.pose=null
  this.recent=[]
  this.holds=[[],[]]
  this.last=null
  this.started=0
  this.since=0
  this.ready=false
 }
 begin(now){
  if(!this.ready||this.last===null||now-this.last>300)return false
  this.phase=0
  this.since=this.started=now
  this.ready=false
  this.recent=[]
  return true
 }
 fail(reason){
  const active=this.phase>=0
  this.clear()
  return {error:active?reason:null}
 }
 step(value,now){
  this.ready=false
  if(this.last!==null&&now-this.last>(this.phase===1?950:450)){
   const old=this.fail('Tracking was interrupted. Hold still to set a new starting position.')
   if(old.error)return old
  }
  if(!value){
   this.recent=[]
   return {}
  }
  this.last=now
  this.recent.push({...value,now})
  this.recent=this.recent.filter(p=>now-p.now<1100).slice(-22)
  if(!this.baseline){
   if(this.recent.length<8||now-this.recent[0].now<650)return {locking:true}
   const ref=holdStats(this.recent),pose=centre(this.recent)
   if(!ref.stable||!coherent(this.recent,pose))return {locking:true}
   this.baseline=ref
   this.pose=pose
  }

  const elapsed=now-this.since
  const aligned=matched(value,this.pose)
  const holding=this.phase===0||this.phase===2
  if(holding&&elapsed>350&&aligned)this.holds[this.phase/2].push(value)
  if(this.phase>=0&&elapsed>=durations[this.phase]){
   if(holding){
    const rows=this.holds[this.phase/2]
    if(rows.length<6)return this.fail('Too few matching readings. Return to your starting pose and try again.')
    const stats=holdStats(rows)
    if(!stats.stable||!coherent(rows,centre(rows)))return this.fail('The hold was unsteady. Face forward in even light and try again.')
    if(this.phase===0){
     this.baseline=stats
     this.pose=centre(rows)
    }else{
     if(!matched(centre(rows),this.pose)||!aligned)return this.fail('The final pose changed. Face forward and repeat.')
     const result=assess(...this.holds)
     const finalCount=rows.length
     this.clear()
     return {result,finalCount}
    }
   }
   this.phase++
   this.since=now
   this.recent=[]
  }
  if(!aligned||this.phase===1){
   this.recent=[]
   return {offPose:!aligned}
  }
  const window=this.recent.slice(-5)
  if(window.length<5)return {locking:true}
  const current=holdStats(window)
  if(!current.stable)return {locking:true}
  this.ready=this.phase<0
  const motion=compareMotion(this.baseline,current)
  // At least four of the last five readings must agree on the direction.
  for(const [field,band,metric] of [['vertical','verticalBand','y'],['tilt','tiltBand','roll']]){
    const sign=Math.sign(motion[field])
    if(sign&&window.filter(v=>sign*(v[metric]-this.baseline[metric])>motion[band]).length<4)motion[field]=0
  }
  motion.flagged=Math.abs(motion.vertical)>=2.2||Math.abs(motion.tilt)>=1.8
  return {motion}
 }
}
