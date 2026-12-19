import test from 'node:test'
import assert from 'node:assert/strict'
import {removeBackdrop} from '../dist/backdrop.js'
import {analyseFrame,isolateFrame} from '../dist/frame-matte.js'

function photo({bridge=true,fill=false,touch=false,red=false,offset=0,flat=false,cut=false}={}){
 const width=410,height=330,data=new Uint8ClampedArray(width*height*4)
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const l=Math.hypot((x-115)/79,(y-165)/57)
   const r=Math.hypot((x-295)/79,(y-165-offset)/57)
   const rim=(l<1&&l>.86||r<1&&r>.86)&&!(cut&&Math.abs(x-115)<6&&y>165)
   const front=rim||bridge&&x>178&&x<232&&y>=141&&y<152||touch&&x<50&&y===165
   const grey=flat?250:Math.max(16,224-Math.max(0,Math.abs(y-165)-65)*2)
   const v=fill&&r<.9?130:grey
   data.set(front?[red?155:30,24,25,255]:[v,v,v,255],4*(y*width+x))
 }
 return {data,width,height}
}

test('Dark front on a spotlight background keeps both rims and removes the backdrop',()=>{
 const image=photo(),original=image.data.slice()
 const analysis=analyseFrame(image)
 assert.ok(analysis.backdropRemoved)
 assert.equal(analysis.rectified,undefined)
 assert.equal(analysis.tinted,false)
 assert.deepEqual(image.data,original)
 const box=isolateFrame(image,analysis)
 assert.ok(box.width>320&&box.height>100)
 const alpha=(x,y)=>image.data[4*(y*image.width+x)+3]
 assert.ok(alpha(205,146)>230&&alpha(0,0)===0)
 assert.ok(alpha(115,165)<50&&alpha(295,165)<50)
 const first=image.data.slice()
 isolateFrame(image,analysis,'tint')
 isolateFrame(image,analysis)
 assert.deepEqual(image.data,first)
})

for(const [name,settings] of [
 ['unconnected circles',{bridge:false}],['one dark aperture',{fill:true}],
 ['cropped front',{touch:true}],['open rim',{cut:true}],['colored silhouette',{red:true}],
 ['uneven rims',{offset:14}],['plain studio photo',{flat:true}]
])test('Backdrop fallback skips '+name,()=>assert.equal(removeBackdrop(photo(settings)),undefined))
