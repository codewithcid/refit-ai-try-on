import test from 'node:test'
import assert from 'node:assert/strict'
import {displayPose} from '../dist/pose.js'
import {previewMirror} from '../dist/ui.js'
import {evaluate,sampleContour} from '../dist/evals.js'
import {authorise,requestFor} from '../dist/verify.js'
import {match} from '../dist/engine.js'
import {readFileSync} from 'node:fs'

for(const result of evaluate())test(result.label,()=>assert.equal(result.pass,true))
test('display reflection preserves pitch and scale, even after a double flip',()=>{
 const p={x:102,y:98,yaw:.1,pitch:.3,roll:-.13,width:188}
 assert.equal(displayPose(p,390,true),p)
 const q=displayPose(p,390,false)
 assert.deepEqual(q,{...p,x:288,roll:.13,yaw:-.1})
 assert.deepEqual(displayPose(q,390,false),p)
 assert.equal(displayPose(null,390,false),null)
})
test('front and unknown webcams default to a mirror and rear cameras retain separate preferences',()=>{
 const prefs=new Map()
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>prefs.get(k)??null,setItem:(k,v)=>prefs.set(k,v)}})
 const display={dataset:{},setAttribute(){}},button={setAttribute(k,v){this[k]=v}}
 function start(facingMode){
   previewMirror({getVideoTracks:()=>[{getSettings:()=>({facingMode})}]},display,button)
   assert.equal(button['aria-pressed'],display.dataset.mirrored)
   return display.dataset.mirrored
 }
 assert.equal(start(),'true')
 assert.equal(start('user'),'true')
 button.onclick();assert.equal(start('user'),'false')
 assert.equal(start('environment'),'false')
 button.onclick();assert.equal(start('environment'),'true')
 assert.equal(start(),'false')
 delete globalThis.localStorage
})
test('independent gate agrees with the ranker across default styles and scale changes',()=>{
 const frames=JSON.parse(readFileSync(new URL('../dist/catalogue.json',import.meta.url),'utf8'))
 for(const width of [35,46,50,51.9,52,55,60,70]){
   const rad=sampleContour.map(r=>r*width/52)
   for(const f of match(rad,frames)){
     const verdict=authorise(requestFor(f.id,width),rad,frames)
     assert.equal(verdict.allowed,f.kind!==2)
     if(verdict.allowed)assert.equal(verdict.kind,f.kind)
   }
 }
})
