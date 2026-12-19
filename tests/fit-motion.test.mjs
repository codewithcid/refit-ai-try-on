import test from 'node:test'
import assert from 'node:assert/strict'
import {assess,hingePair} from '../dist/engine.js'
import {FitSession,observation,motionLabel} from '../dist/fit-motion.js'
import {checkFit} from '../dist/verify.js'
import {eyewear,frameFeatures,threshold} from '../dist/eyewear.js'
import {RimPreview} from '../dist/rim-preview.js'

const point=(y=0,roll=0)=>({y,roll,span:140,width:1.32,yaw:.5,pitch:.34})
const hold=(y,roll=0)=>Array.from({length:12},()=>point(y,roll))
function locked(){
 const s=new FitSession()
 for(let t=0;t<=1000;t+=50)s.step(point(),t)
 assert.equal(s.ready,true)
 return s
}

test('small vertical and rotational jitter stays visible in evidence but does not count as movement',()=>{
 const r=assess(hold(.2,-.12),hold(.65,.33))
 assert.equal(r.vertical,0)
 assert.equal(r.tilt,0)
 assert.equal(motionLabel(r),'Steady')
 assert.equal(r.trace.at(-1),.45)
 assert.equal(r.tiltTrace.at(-1),.45)
 assert.equal(r.flagged,false)
 assert.equal(checkFit({...r,sample:false}),true)
})

test('shift and tilt are independent, signed and checked against review limits',()=>{
 for(const [y,a,flagged,label] of [[-1.6,0,false,'Shifted up'],[2.2,0,true,'Shifted down'],[0,-1.8,true,'Tilt changed'],[0,1.2,false,'Tilt changed']]){
  const r=assess(hold(0),hold(y,a))
  assert.equal(r.vertical,y)
  assert.equal(r.tilt,a)
  assert.equal(r.flagged,flagged)
  assert.equal(motionLabel(r),label)
 }
})

test('reports reject unstable tilt, missing evidence and manipulated signal bands',()=>{
 const noisy=hold(0).map((p,i)=>({...p,roll:i%2?2:-2}))
 assert.throws(()=>assess(hold(0),noisy),/varied/)
 const r={...assess(hold(0),hold(4)),sample:false}
 const legacy={sample:false,vertical:4,tilt:0,trace:r.trace,flagged:true,split:r.split}
 assert.ok(checkFit(legacy))
 assert.ok(checkFit(r))
 for(const change of [{tiltTrace:[]},{trace:[]},{split:0},{rawY:0},{verticalBand:5},{tilt:1.3},{flagged:false}]){
  assert.equal(checkFit({...r,...change}),false)
 }
})

test('pose gate ignores camera roll, scale and translation',()=>{
 const base=[{x:80,y:30},{x:220,y:30},{x:150,y:72}]
 const rotated=base.map(({x,y})=>({x:200-2*y,y:2*x+8}))
 assert.deepEqual(observation(...base),observation(...rotated))
})

test('one outlier never reports slippage, sustained change does, missing tracking clears instantly',()=>{
 const s=locked()
 assert.equal(s.step(point(5),1050).motion.vertical,0)
 for(let t=1100;t<=1350;t+=50)s.step(point(4),t)
 assert.equal(s.step(point(4),1400).motion.vertical,4)
 assert.equal(s.step(null,1450).motion,undefined)
 assert.equal(s.ready,false)
 assert.equal(s.begin(1500),false)
 s.step(null,1950)
 assert.equal(s.baseline,null)
 assert.equal(s.step(point(4),2000).motion,undefined)
})

test('head turn, stale button and camera freeze cannot generate a reading',()=>{
 const s=locked()
 assert.ok(s.step({...point(8),yaw:.7},1050).offPose)
 assert.equal(s.ready,false)
 assert.equal(locked().begin(1550),false)
 const other=locked()
 assert.ok(other.begin(1050))
 assert.ok(other.step(point(),2000).error)
 assert.equal(other.phase,-1)
})

function exercise(kind){
 const s=locked()
 s.begin(1000)
 for(let now=1050;now<=9800;now+=50){
  const final=now>6800
  const reading=kind==='lost'&&now>8150?null:
   final?{...point(5.5),pitch:kind==='turned' ? .45 : .34}:point(now>3200?12:0)
  const state=s.step(reading,now)
  if(state.error||state.result)return state
 }
 throw Error('Session failed to resolve')
}
test('only matching holds count, the nod and incomplete final holds never become evidence',()=>{
 const {result}=exercise('shift')
 assert.equal(result.vertical,5.5)
 assert.ok(result.flagged)
 assert.ok(result.trace.every(y=>y===0||y===5.5))
 assert.ok(exercise('lost').error)
 assert.ok(exercise('turned').error)
})

const left={x:100,y:100},right={x:200,y:100}
function portrait(shift=0,glasses=true){
 const width=300,height=200
 const data=new Uint8ClampedArray(width*height*4).fill(180)
 function mark(x,y,size,color){
  for(let i=0;i<size;i++)for(let j=0;j<size;j++)data.set(color,4*((y+j)*width+x+i))
 }
 if(glasses){
  for(const cx of [116,184])for(let dx=-16;dx<=16;dx++){
   mark(cx+dx,128+shift-Math.round(dx*dx*.018),3,[20,25,23,255])
  }
  for(let dx=-8;dx<=8;dx++)mark(150+dx,94+shift+Math.round(dx*dx*.036),3,[20,25,23,255])
 }
 return {width,height,data,mark}
}
test('bare and clipped crops do not count as eyewear, both rims and bridge allow preview',()=>{
 assert.ok(eyewear(portrait(0,false),left,right)<threshold)
 assert.equal(eyewear(portrait(),{x:0,y:0},right),0)
 const features=frameFeatures(portrait(),left,right)
 assert.ok(features.score>=threshold)
 const preview=new RimPreview()
 let motion
 for(let t=0;t<=800;t+=80)motion=preview.read(features,point(),t)
 assert.equal(motion.vertical,0)
 const moved=frameFeatures(portrait(5),left,right)
 for(let t=880;t<=1680;t+=80)motion=preview.read(moved,point(),t)
 assert.equal(motion.vertical,5)
 assert.equal(preview.read(moved,{...point(),pitch:.5},1760),null)
 assert.equal(preview.read(null,point(),1840),null)
})

test('one, implausible, and competing hinge markers never form a locked pair',()=>{
 const image=portrait()
 const read=()=>hingePair(image,left,right)
 const dot=(x,y)=>image.mark(x,y,6,[240,30,160,255])
 dot(80,98)
 assert.deepEqual(read(),{count:1,pair:null})
 dot(215,65)
 assert.equal(read().pair,null)
 dot(215,98)
 assert.equal(read().pair.value.y,.5)
 dot(227,107)
 assert.equal(read().pair,null)
})
