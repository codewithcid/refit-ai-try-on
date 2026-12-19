import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {business,decision,evaluateTryOn} from '../dist/try-cases.js'
import {setLimit} from '../dist/compare-engine.js'
import {attempts,clearAttempts,record,breakdown,cost,status,seconds,paise} from '../dist/pilot.js'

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
test('judge readiness excludes demo portraits and repeated looks, and includes batch wait',()=>{
 const rows=[1,1,1,2,3].map(portraitId=>({portraitId,judge:true,ms:100,mb:1,verdict:'pass',code:'ready'}))
 const rate={known:true,perGB:1,perTask:0}
 rows[4].sample=true
 assert.match(decision(tests,rows,rate),/need 3/)
 rows[4].sample=false
 assert.match(decision(tests,rows,rate),/^Pilot candidate/)
 rows[3].elapsedFromStartMs=20001
 assert.match(decision(tests,rows,rate),/limit exceeded/)
})
test('machine costs use elapsed milliseconds and all charges count toward the strict cap',()=>{
 const rate={known:true,perHour:360,perGB:8,perTask:.02}
 assert.equal(cost(0,{...rate,perTask:0},1000),.10)
 assert.deepEqual(breakdown(10,rate,1000),{machine:.1,network:.08,fixed:.02,total:.2})
 assert.equal(status(1000,cost(10,rate,1000)),'Over limit')
 assert.equal(status(999,cost(10,rate,999)),'Within estimate')
 assert.equal(cost(10,{known:true,perGB:8,perTask:.02}),.1)
})
test('incomplete pricing remains unverified and explicit zero rates are valid',()=>{
 const rate={known:true,perHour:360,perGB:0,perTask:0}
 assert.equal(cost(0,{...rate,known:false},1000),null)
 assert.equal(cost(0,{...rate,perHour:null},1000),null)
 assert.equal(cost(0,{...rate,perHour:-1},1000),null)
 assert.equal(cost(0,rate),null)
 assert.equal(cost(0,{...rate,perHour:0},1000),0)
})
test('losing a judge row or verdict holds the decision until the review is cleared',()=>{
 const rate={known:true,perHour:0,perGB:0,perTask:0}
 const add=extra=>record('Test','ready',performance.now(),extra)
 try{
   for(const oldest of [{verdict:'blocker'},{judge:true},{judge:true,verdict:'pass'},{verdict:'retry'},{}]){
     clearAttempts()
     assert.equal(attempts.evidenceLost,false)
     add(oldest)
     for(let i=0;i<56;i++)add({sample:true})
     for(const portraitId of [1,2,3])add({portraitId,judge:true,verdict:'pass'})
     assert.equal(attempts.evidenceLost,false)
     add({sample:true})
     add({sample:true})
     assert.equal(attempts.length,60)
     const marked=!!(oldest.judge||oldest.verdict)
     assert.equal(attempts.evidenceLost,marked)
     assert.match(decision(tests,attempts,rate),marked?/^Hold · incomplete evidence/:/^Pilot candidate/)
   }
 }finally{clearAttempts()}
})
test('displayed time and price distinguish strict limits from just below them',()=>{
 assert.equal(seconds(19999),'<20.00 s')
 assert.equal(seconds(20000),'20.00 s')
 assert.equal(seconds(1234),'1.23 s')
 assert.equal(paise(.199999),'<20.00p')
 assert.equal(paise(.2),'20.00p')
 assert.equal(paise(.01),'1.00p')
})
test('batch wait alone can put a reviewed attempt over the cost limit',()=>{
 const rows=[1,2,3].map(portraitId=>({portraitId,judge:true,ms:100,mb:0,verdict:'pass',code:'ready'}))
 const rate={known:true,perHour:360,perGB:0,perTask:0}
 assert.match(decision(tests,rows,rate),/^Pilot candidate/)
 rows[1].elapsedFromStartMs=2000
 assert.match(decision(tests,rows,rate),/limit exceeded/)
 assert.match(decision(tests,rows,{...rate,known:false}),/cost unverified/)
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
