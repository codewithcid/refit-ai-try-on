import {grid,threshold} from './eyewear.js'
import {quantile} from './engine.js'

const {W,X,Y}=grid
// Match the vertical contrast profile along each lower rim, away from
// blinking eyelids. Only a distinct peak on BOTH rims can produce a number.
function displacement(base,frame,x,y){
 const a=base.profile,b=frame.profile
 const patch=(Y+y)*W+X+x
 let best=-1,shift=0
 const scores=[]
 for(let offset=-9;offset<=9;offset++){
  let aa=0,ab=0,bb=0
  for(let row=-5;row<=5;row++)for(let col=-11;col<=11;col++){
   const i=patch+row*W+col,j=i+offset*W
   if(j-2*W<0||j+2*W>=b.length)continue
   const da=a[i+2*W]-a[i-2*W],db=b[j+2*W]-b[j-2*W]
   aa+=da*da;bb+=db*db;ab+=da*db
  }
  const score=aa>40000&&bb>40000?ab/Math.sqrt(aa*bb):0
  scores.push(score)
  if(score>best){best=score;shift=offset}
 }
 if(best<.72||Math.abs(shift)===9||scores.some((s,i)=>Math.abs(i-9-shift)>2&&s>best-.08))return null
 return shift
}

export class RimPreview{
 clear(){
  this.first=null
  this.start=null
  this.last=null
  this.series=[]
 }
 constructor(){this.clear()}
 read(frame,pose,now){
  if(this.last!=null&&now-this.last>400)this.clear()
  if(!frame||frame.score<threshold){
   this.series=[]
   return null
  }
  this.last=now
  if(!this.first){
   this.first={frame,pose}
   this.start=now
  }
  const {frame:base,pose:ref}=this.first
  if(Math.abs(ref.yaw-pose.yaw)>.025||Math.abs(ref.pitch-pose.pitch)>.024){
   this.series=[]
   return null
  }
  const a=displacement(base,frame,-34,base.leftY),b=displacement(base,frame,34,base.rightY)
  if(a===null||b===null||Math.abs(a-b)>8||Math.abs(frame.leftY-base.leftY-a)>4||Math.abs(frame.rightY-base.rightY-b)>4){
   this.series=[]
   return null
  }
  this.series.push([a,b])
  if(this.series.length>7)this.series.shift()
  if(this.series.length<7||now-this.start<700)return null
  const left=quantile(this.series.map(p=>p[0]),.5),right=quantile(this.series.map(p=>p[1]),.5)
  if(this.series.filter(([l,r])=>Math.abs(l-left)<=1&&Math.abs(r-right)<=1).length<6)return null
  const rawY=(left+right)/2,rawRoll=Math.atan2(right-left,68)*180/Math.PI
  // A large inferred slide also needs independent evidence at the bridge.
  if(Math.abs(rawY)>2&&Math.abs(frame.bridgeY-base.bridgeY-rawY)>2)return null
  return {rawY,rawRoll,verticalBand:2,tiltBand:2,
   vertical:Math.abs(rawY)>2?rawY:0,tilt:Math.abs(rawRoll)>2?rawRoll:0,
   reference:[base.leftY,base.rightY],anchors:[base.leftY+left,base.rightY+right]}
 }
}
