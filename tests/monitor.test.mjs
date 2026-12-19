import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {mkdtempSync, writeFileSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {monitor, cloudwatch} from '../tools/monitor.mjs'
import {setLimit} from '../dist/compare-engine.js'
import {decision, evaluateTryOn} from '../dist/try-cases.js'
import {sessionProof} from '../dist/decision-proof.js'

const photo = n => ({n,source:'Photo upload',code:'ready',ms:50,mb:3,portraitId:n,
  sample:false,judge:true,verdict:'pass',styles:['PRIVATE_STYLE','sienna'],manual:false,yaw:20})
function fixture(rows=[photo(3),photo(2),photo(1)], rates={},yaw=20) {
  const price={known:true,perGB:0,perHour:0,perTask:0,...rates}
  setLimit(yaw)
  const tests=evaluateTryOn()
  setLimit(20)
  return {time:new Date().toISOString(),evidenceLost:false,tests,rules:{yaw,minimum:72},price,
    attempts:rows,observations:[],illustrative:null,projection:null,localBlind:null,
    decision:decision(tests,rows,price),session:sessionProof(rows,tests,price)}
}
const slot = n => ({...photo(n),source:'Shortlist '+n,styles:['pick-'+n],yaw:32,
  portraitId:1,batchId:1,batchSize:2,elapsedFromStartMs:n*100,estimated:false,preview:false})

test('counts only marked non-demo attempts and never returns row fields', () => {
  const sample={...photo(5),sample:true,judge:false,verdict:'retry'}
  const report=monitor(fixture([sample,{...photo(4),judge:false},photo(3),photo(2),photo(1)]))
  assert.equal(report.Hold,0)
  assert.equal(report.MarkedAttempts,3)
  assert.equal(report.DistinctCases,3)
  assert.equal(report.Accepted,3)
  assert.equal(report.Retakes,0)
  assert.ok(!('RetakeDrift' in report))
  assert.ok(Object.values(report).every(Number.isFinite))
})

test('queue-inclusive timing and machine pricing both reject equality', () => {
  const rows=[{...slot(2),elapsedFromStartMs:20000},slot(1)]
  const r=monitor(fixture(rows,{perHour:36}))
  assert.equal(r.P95ElapsedMs,20000)
  assert.equal(r.TimeBreaches,1)
  assert.equal(r.QueueBreaches,1)
  assert.equal(r.CostBreaches,1)
  assert.equal(r.DistinctCases,1)
  assert.equal(r.Hold,1)
  const slow=monitor(fixture([{...photo(1),ms:20000}]))
  assert.equal(slow.QueueBreaches,0)
  assert.equal(slow.TimeBreaches,1)
})

test('retakes count failed renders and visual retries once, drift uses percentage points', () => {
  const rows=[{...photo(4),code:'turn',verdict:'retry'}, {...photo(3),verdict:'retry'},
    {...photo(2),verdict:'blocker'}, {...photo(1),verdict:''}]
  const data=fixture(rows,{known:false},30)
  const r=monitor(data,45)
  assert.equal(r.Retakes,2)
  assert.equal(r.RetakePercent,50)
  assert.equal(r.RetakeDrift,1)
  assert.equal(monitor(data,45.01).RetakeDrift,0)
  assert.equal(r.FailedChecks,2)
  assert.equal(r.Unpriced,4)
  assert.equal(r.Blockers,1)
  assert.equal(r.Pending,1)
  assert.equal(r.Hold,1)
  assert.equal(monitor(fixture()).FailedChecks,0)
})

test('reject stale, forged, partial or unmarked evidence even with plausible totals', () => {
  for (const change of [
    d=>{d.evidenceLost=true}, d=>{d.attempts[0].judge='false'}, d=>{delete d.attempts[0].portraitId},
    d=>{d.attempts[0].sample=true}, d=>{d.attempts[0].ms=-10}, d=>{d.attempts[0].code='other'},
    d=>{d.attempts[0].n=2}, d=>{d.session.judgeAccepted=999}, d=>{d.tests.pop()},
    d=>{d.decision='invented'}, d=>{delete d.price.perHour}, d=>{d.rules.yaw=30}
  ]) {
    const data=fixture()
    change(data)
    assert.throws(()=>monitor(data))
  }
  for(const rows of [[slot(1)], [slot(2),{...slot(1),judge:false}],
    [{...slot(2),elapsedFromStartMs:undefined},slot(1)], [{...photo(1),judge:false}]]) {
    assert.throws(()=>monitor(fixture(rows)))
  }
  assert.throws(()=>monitor({attempts:[]}))
  assert.throws(()=>monitor(fixture(),101))
})

test('CLI emits only allowlisted metrics and suppresses paths and bad JSON on failure',t=>{
  const folder=mkdtempSync(join(tmpdir(),'refit-monitor-'))
  t.after(()=>rmSync(folder,{recursive:true,force:true}))
  const file=join(folder,'PRIVATE_PATH.json')
  const cli=fileURLToPath(new URL('../tools/monitor.mjs',import.meta.url))
  const run=(...args)=>spawnSync(process.execPath,[cli,file,...args],{encoding:'utf8',windowsHide:true})
  const data=fixture()
  writeFileSync(file,JSON.stringify(data))
  const ok=run('--baseline-retake-pct','2.5','--cloudwatch')
  assert.equal(ok.status,0)
  const payload=JSON.parse(ok.stdout)
  assert.equal(payload.Namespace,'REFIT/Review')
  assert.deepEqual(payload,cloudwatch({...monitor(data,2.5),PRIVATE_FIELD:42}))
  assert.ok(payload.MetricData.every(m=>Number.isFinite(m.Value)&&['Count','Percent','Milliseconds'].includes(m.Unit)))
  assert.doesNotMatch(ok.stdout+ok.stderr,/PRIVATE|portraitId|timestamp/i)
  assert.equal(run('--baseline-retake-pct','').status,2)
  writeFileSync(file,'{"PRIVATE_DATA":')
  const bad=run('--cloudwatch')
  assert.equal(bad.status,2)
  assert.equal(bad.stdout,'')
  assert.doesNotMatch(bad.stderr,/PRIVATE/)
})
