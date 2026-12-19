import test from 'node:test'
import assert from 'node:assert/strict'
import {analyseFrame,isolateFrame} from '../dist/frame-matte.js'
import {projection,defaults,edgeSpread} from '../dist/optics.js'
import {hinge} from '../dist/upload-model.js'

// Generate the test product independently of the extractor. Both arms
// cross the wearer's line of sight and extend past the outer rims.
function product({transparent=false,tint=false,blank=false}={}){
 const width=560,height=240,data=new Uint8ClampedArray(width*height*4)
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const r=Math.hypot((Math.abs(x-280)-120)/102,(y-120)/90)
   let rgba=transparent?[0,0,0,0]:[251,249,245,255]
   if(!blank){
     if(tint&&r<1)rgba=[40+y*.36,25+y*.4,36+y*.53,255]
     if(r>=.89&&r<=1||Math.abs(x-280)<36&&y>=76&&y<88||
       x>45&&x<515&&y>=117&&y<=126||
       Math.abs(x-280)>205&&Math.abs(x-280)<235&&y>68&&y<84)rgba=[30,17,12,255]
   }
   data.set(rgba,(y*width+x)*4)
 }
 return {data,width,height}
}
const alpha=(img,x,y)=>img.data[(y*img.width+x)*4+3]
test('folded arms disappear across both eyes while the bridge and rim survive',()=>{
 for(const transparent of [false,true]){
   const img=product({transparent}),analysis=analyseFrame(img)
   const b=isolateFrame(img,analysis)
   assert.equal(b.tinted,false)
   assert.ok(b.bridge>.22&&b.bridge<.36)
   assert.ok(alpha(img,280,82)>240)
   for(const x of [160,400]){
     assert.ok(alpha(img,x,35)>220)
     assert.ok(alpha(img,x,120)<30)
   }
   assert.equal(alpha(img,10,10),0)
 }
})
test('gradient lenses keep their density, with clear and original detail overrides',()=>{
 const img=product({tint:true}),a=analyseFrame(img)
 assert.equal(isolateFrame(img,a).tinted,true)
 assert.ok(alpha(img,160,80)>alpha(img,160,158))
 const clear=product({tint:true})
 assert.equal(isolateFrame(clear,a,'clear').tinted,false)
 assert.ok(alpha(clear,400,120)<30)
 const raw=product({tint:true})
 isolateFrame(raw,a,'raw')
 assert.equal(alpha(raw,400,120),255)
})
test('a blank product cannot be placed on a face',()=>{
 for(const transparent of [true,false])assert.throws(()=>analyseFrame(product({blank:true,transparent})),/straight-on/)
})
test('projection stays anchored and changes handedness when yaw reverses',()=>{
 for(const yaw of [.31,-.24,0])for(const pitch of [-.38,0,.19]){
   const project=projection(yaw,pitch,2.4)
   const reverse=projection(-yaw,pitch,2.4)
   assert.ok(project(0,0,[]).every(n=>n===0))
   const [x,y]=project(.45,.13,[]),[a,b]=reverse(-.45,.13,[])
   assert.ok(Math.abs(x+a)<1e-8&&Math.abs(y-b)<1e-8)
 }
 const left=defaults(),right=defaults()
 left.size=82
 assert.equal(right.size,100)
})
test('live temple colour comes from the matching hinge',()=>{
 const data=new Uint8ClampedArray(100*50*4)
 for(let x=0;x<7;x++){
   data.set([128,54,10,255],(14*100+x)*4)
   data.set([31,17,88,255],(18*100+99-x)*4)
 }
 assert.deepEqual(hinge(data,100,50,false),{level:.28,colour:0x80360a})
 assert.deepEqual(hinge(data,100,50,true),{level:.36,colour:0x1f1158})
})
test('softly focused eye detail gives a larger edge spread than a hard boundary',()=>{
 const edge=width=>{
   const data=new Uint8ClampedArray(64*4)
   for(let x=0;x<64;x++)data[x*4+1]=128+127*Math.tanh((x-32)/width)
   return edgeSpread(data,64,1)
 }
 assert.ok(edge(3)>edge(.3))
})
