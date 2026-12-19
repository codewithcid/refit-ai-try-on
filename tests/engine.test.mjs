import test from 'node:test'
import assert from 'node:assert/strict'
import {measure,assess,markers,traceLens,match,outline,validate,quantile} from '../dist/engine.js'
import {readFileSync} from 'node:fs'
const json=f=>JSON.parse(readFileSync(new URL('../dist/'+f+'.json',import.meta.url),'utf8').replace(/^\uFEFF/,''))
const frames=validate(json('catalogue')),shape=outline(frames[0])
test('relative measurement is invariant to scale, roll and translation',()=>{
 const p=[{x:50,y:70},{x:150,y:70},{x:30,y:60},{x:170,y:60}]
 assert.equal(measure(...p).y,-10)
 assert.equal(measure(...p.map(({x,y})=>({x:315-2*y,y:2*x+60}))).y,-10)
})
test('stable and shifted readings trigger different review recommendations',()=>{
 const hold=y=>Array.from({length:9},()=>({y,roll:0}))
 assert.equal(assess(hold(0),hold(.4)).flagged,false)
 assert.equal(assess(hold(0),hold(3)).flagged,true)
 assert.throws(()=>assess(hold(0),[]))
})
test('marker detector requires both magenta regions',()=>{
 const data=new Uint8ClampedArray(200*100*4),im={data,width:200,height:100}
 const pair=()=>markers(im,{x:50,y:50},{x:150,y:50})
 const put=x=>{for(let i=0;i<6;i++)data.set([254,10,170,255],(200*50+x+i)*4)}
 put(37);assert.equal(pair(),null);put(160);assert.equal(pair().value.y,0)
})
test('trace extracts a closed ellipse and rejects missing edges',()=>{
 const im={data:new Uint8ClampedArray(200*140*4).fill(255),width:200,height:140}
 assert.throws(()=>traceLens(im,120))
 for(let y=0;y<140;y++)for(let x=0;x<200;x++){
  const r=((x-100)/80)**2+((y-70)/50)**2
  if(r>.88&&r<=1)im.data.set([0,0,0,255],(200*y+x)*4)
 }
 assert.equal(traceLens(im,120).pixels,160)
})
test('a linked report reorders close matches but never promotes a rejected frame',()=>{
 assert.equal(match(shape,frames)[0].id,'RF-101')
 const list=match(shape,frames,{flagged:true})
 assert.equal(list[0].id,'RF-102')
 assert.deepEqual([...new Set(list.map(f=>f.kind))],[0,1,2])
 assert.equal(list.find(f=>f.name==='Nova').kind,2)
})
test('catalogue rejects invalid geometry and duplicate IDs',()=>{
 assert.throws(()=>validate([{...frames[0],radii:[1]}]))
 assert.throws(()=>validate([frames[1],frames[1]]))
})
test('research replay uses the labelled resampled tasks',()=>{
 const tasks=json('study').tasks
 assert.ok(tasks.every(t=>t.data.length===100))
 const y=tasks[0].data.map(p=>p.y)
 assert.equal((quantile(y,.95)-quantile(y,.05)).toFixed(2),'5.16')
})
