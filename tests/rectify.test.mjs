import test from 'node:test'
import assert from 'node:assert/strict'
import {analyseFrame,isolateFrame} from '../dist/frame-matte.js'
import {rectify} from '../dist/rectify.js'

// A blue near rim, a brown foreshortened far rim and an open temple.
function pair({flip=false,connected=true,far=true}={}){
 const width=600,height=320,data=new Uint8ClampedArray(width*height*4).fill(255)
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const near=Math.hypot((x-290)/78,(y-170)/65)
   const small=Math.hypot((x-100)/56,(y-145)/60)
   const bridge=connected&&x>=148&&x<=230&&y>=133&&y<145
   const arm=x>=360&&x<584&&y>=150&&y<158
   const p=(y*width+(flip?width-1-x:x))*4
   if(near>=.90&&near<=1||bridge||arm)data.set([17,60,169],p)
   if(far&&small>=.9&&small<=1)data.set([124,79,48],p)
 }
 return {width,height,data}
}
test('Oblique clear frames use the near rim and preserve it across modes',()=>{
 const image=pair(),input=image.data.slice()
 const analysis=analyseFrame(image)
 assert.ok(analysis.rectified)
 assert.deepEqual(image.data,input)
 assert.deepEqual(analysis.rectified,rectify(pair({flip:true})).data)
 const box=isolateFrame(image,analysis)
 assert.ok(box.width<500&&box.width>370)
 const first=image.data.slice()
 assert.ok(isolateFrame(image,analysis,'tint').tinted)
 isolateFrame(image,analysis)
 assert.deepEqual(image.data,first)
})
test('Rectification requires two enclosed openings and a connected bridge',()=>{
 assert.equal(rectify(pair({far:false})),undefined)
 assert.equal(rectify(pair({connected:false})),undefined)
 const dirty=pair()
 dirty.data[0]=5
 assert.equal(rectify(dirty),undefined)
})
