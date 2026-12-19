import test from 'node:test'
import assert from 'node:assert/strict'
import {facePose,smoothPose} from '../dist/pose.js'

function face(){
 const p=[]
 p[33]={x:.4,y:.45,z:0}
 p[263]={x:.6,y:.45,z:0}
 p[168]=p[6]={x:.5,y:.45,z:0}
 return {faceLandmarks:[p]}
}
const near=(a,b)=>assert.ok(Math.abs(a-b)<.001,a+' vs '+b)
test('mirrored camera uses the same centred cover crop as the portrait video',()=>{
 const f=face()
 f.faceLandmarks[0][168].x=.52
 const p=facePose(f,960,640,390,844)
 near(p.x,195-.02*960*844/640)
 near(p.width,.2*960*844/640*1.53)
 near(p.roll,0)
})
test('yaw foreshortens the rims while retaining projected head size',()=>{
 const f=face(),p=f.faceLandmarks[0]
 p[33].x=.42;p[263].x=.58;p[33].z=.12
 const pose=facePose(f,1000,600,1000,600)
 near(pose.width,306)
 near(pose.yaw,Math.atan2(.12,.16))
})
test('left and right eyes give the expected roll for a mirrored face',()=>{
 const f=face()
 f.faceLandmarks[0][33].y=.5
 near(facePose(f,960,640,960,640).roll,-Math.atan2(32,192))
})
test('no tracked face, off-camera bridge and invalid depths are ignored',()=>{
 const project=f=>facePose(f,960,640,390,844)
 assert.equal(project({faceLandmarks:[]}),null)
 const f=face()
 f.faceLandmarks[0][33].z=NaN
 assert.equal(project(f),null)
 const g=face()
 g.faceLandmarks[0][168].x=.95
 assert.equal(project(g),null)
})
test('time-based smoothing follows small changes without overshoot',()=>{
 const p=facePose(face(),960,640,960,640)
 const next={...p,x:p.x+2,width:p.width-3}
 const mid=smoothPose(p,next,16)
 assert.ok(mid.x>p.x&&mid.x<next.x)
 assert.ok(mid.width<p.width&&mid.width>next.width)
 near(smoothPose(mid,next,16).x,smoothPose(p,next,32).x)
})
test('mirroring preserves pitch and reverses the head matrix yaw',()=>{
 const f=face(),c=Math.cos(.32),s=Math.sin(.32)
 f.facialTransformationMatrixes=[{data:[c,0,-s,0,0,1,0,0,s,0,c,0,0,0,0,1]}]
 const turn=facePose(f,960,640,960,640)
 near(turn.yaw,-.32*.75)
 near(turn.pitch,0)
 f.facialTransformationMatrixes[0].data=[1,0,0,0,0,c,s,0,0,-s,c,0,0,0,0,1]
 const nod=facePose(f,960,640,960,640)
 near(nod.pitch,.32)
 assert.ok(nod.y>turn.y)
})
test('width responds to the temples and limits contour outliers',()=>{
 const f=face(),p=f.faceLandmarks[0]
 const width=()=>facePose(f,1000,600,1000,600).width
 const initial=width()
 p[127]=p[234]={x:.34,y:.48,z:0}
 p[356]=p[454]={x:.66,y:.48,z:0}
 assert.ok(width()>initial)
 p[356].x=.97
 assert.ok(width()<initial*1.06)
})
test('a deliberate move receives less smoothing than small position noise',()=>{
 const p=facePose(face(),960,640,960,640)
 const fraction=n=>(smoothPose(p,{...p,x:p.x+n},30).x-p.x)/n
 assert.ok(fraction(24)>fraction(1))
})
test('opposite head turns mirror bridge displacement with equal frame scale',()=>{
 const project=side=>{
   const f=face(),p=f.faceLandmarks[0]
   const a=side*.39,c=Math.cos(a),s=Math.sin(a)
   p[33].z=.10*side
   p[168].x=.5-.024*side
   f.facialTransformationMatrixes=[{data:[c,0,s,0,0,1,0,0,-s,0,c,0,0,0,0,1]}]
   return facePose(f,960,540,1366,768)
 }
 const r=project(1),l=project(-1)
 near(r.x+l.x,1366)
 near(l.y,r.y)
 near(l.yaw,-r.yaw)
 near(l.width,r.width)
 assert.ok(l.x<683&&l.yaw<0)
})
