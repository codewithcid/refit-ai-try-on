import test from 'node:test'
import assert from 'node:assert/strict'
import {withHinges} from '../dist/try-render.js'
import {hinge} from '../dist/upload-model.js'

function front(){
 const width=500,height=250,data=new Uint8ClampedArray(width*height*4)
 // Two different hinge sizes and colours, both inset from a clear margin.
 for(let x=8;x<32;x++){
   for(let y=80;y<104;y++)data.set([43,56,79,255],4*(y*width+x))
   for(let y=90;y<102;y++)data.set([181,142,72,255],4*(y*width+width-1-x))
 }
 return {width,height,data,getContext:()=>({getImageData:()=>({data})})}
}
test('studio arms use the midpoint, thickness and colour of their own hinge',()=>{
 const rim=withHinges(front())
 assert.deepEqual(rim.hinges,[
   {level:92/250,depth:24/500,colour:0x2b384f},
   {level:96/250,depth:12/500,colour:0xb58e48}
 ])
})
test('a missing or oversized studio hinge does not create a floating arm',()=>{
 const rim=front()
 rim.data.fill(0)
 for(let y=40;y<120;y++)for(let x=8;x<32;x++)rim.data[(y*rim.width+x)*4+3]=255
 assert.deepEqual(withHinges(rim).hinges,[null,null])
})
test('uploaded frames retain the original hinge estimates',()=>{
 const rim=front()
 const expected=[false,true].map(right=>hinge(rim.data,rim.width,rim.height,right))
 assert.deepEqual(withHinges(rim,false).hinges,expected)
})
