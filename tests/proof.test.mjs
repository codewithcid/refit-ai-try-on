import {test} from 'node:test'
import assert from 'node:assert/strict'
import {sensitivity,sessionProof,exampleCharges} from '../dist/decision-proof.js'
test('break-even and downside are per shortlist session and separate from image cost',()=>{
 const scenario={volume:10000,baseline:4,target:4.4,margin:500,fee:.1,review:2,minutes:2,wage:180}
 const r=sensitivity(scenario)
 assert.equal(r.unit,.22)
 assert.equal(Math.round(r.net),17800)
 assert.equal(Math.round(r.extraOrders),40)
 assert.equal(r.zeroLiftNet,-2200)
 assert.equal(Math.round(r.halfwayNet),7800)
 assert.equal(sensitivity({...scenario,volume:0}),null)
 assert.equal(sensitivity({...scenario,volume:.7}),null)
 assert.equal(sensitivity({...scenario,target:101}),null)
 assert.equal(sensitivity({...scenario,margin:0}).breakEven,null)
 assert.deepEqual(exampleCharges(),{network:.08,machine:.02,fixed:.02,total:.12})
})
test('the run report includes waits and failed attempts without raw input or demo votes',()=>{
 const rows=[{n:1,ms:1,elapsedFromStartMs:20000,mb:10,code:'ready',judge:true,portraitId:1,sample:true,selfie:'private'},
 {n:2,ms:60,mb:1,code:'frame',verdict:'retry',portraitId:2,judge:true},{n:3,ms:32,mb:1,code:'ready',verdict:'pass',portraitId:2,judge:true}]
 const r=sessionProof(rows,[{pass:true}],{known:false})
 assert.equal(r.distinctJudges,1)
 assert.equal(r.judgeAccepted,1)
 assert.equal(r.underTime,1)
 assert.equal(r.p95Ms,20000)
 assert.equal(r.flags[0].attempt,2)
 assert.equal(r.priced[0].result,'Over limit')
 assert.equal(r.priced[2].charges,null)
 assert.ok(!JSON.stringify(r).includes('private'))
})
