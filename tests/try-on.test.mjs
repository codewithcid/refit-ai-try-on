import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {business,decision,evaluateTryOn} from '../dist/try-cases.js'
import {setLimit} from '../dist/compare-engine.js'
import {cost,status} from '../dist/pilot.js'

const tests=evaluateTryOn()
for(const t of tests)test('Try-on · '+t.label,()=>assert.equal(t.observed,t.expected))
test('Threshold edits change production behaviour without changing the test labels',()=>{
 try{
   setLimit(30)
   const next=evaluateTryOn()
   assert.deepEqual(next.map(t=>t.expected),tests.map(t=>t.expected))
   assert.equal(next.filter(t=>!t.pass).length,2)
   assert.throws(()=>setLimit(40))
 }finally{setLimit(20)}
})
test('Prototype launch decision stays on hold for incomplete evidence',()=>{
 const three=Array.from({length:3},()=>({judge:true,ms:250,mb:18,verdict:'pass',code:'ready'}))
 const rate={known:true,perGB:8,perTask:.02}
 assert.match(decision(tests,[],rate),/^Hold/)
 assert.match(decision(tests,three,{known:false}),/unverified/)
 assert.match(decision(tests,three,rate),/^Pilot candidate/)
 assert.match(decision(tests,three,{...rate,perGB:10}),/^Hold/)
 assert.match(decision(tests,three.concat({verdict:'blocker'}),rate),/^Hold/)
 three[0].code='missing'
 assert.match(decision(tests,three,rate),/^Hold/)
})
test('Illustrative economics include staff costs and separate them from API charges',()=>{
 const r=business({volume:10000,baseline:4,target:4.4,margin:500,fee:.1,review:2,minutes:2,wage:180})
 assert.equal(Math.round(r.net),17800)
 assert.ok(Math.abs(r.unit-.22)<1e-9)
 assert.equal(status(90,cost(12,{known:false})),'Cost unverified')
})
test('Every default portrait frame has a corresponding WebP',()=>{
 const frames=JSON.parse(readFileSync(new URL('../dist/catalogue.json',import.meta.url),'utf8'))
 for(const id of ['sienna',...frames.map(f=>f.id)]){
   const data=readFileSync(new URL('../dist/assets/front/'+id+'.webp',import.meta.url))
   assert.equal(data.subarray(8,12).toString(),'WEBP')
 }
})
