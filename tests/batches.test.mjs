import test from 'node:test'
import assert from 'node:assert/strict'
import {batchProof} from '../dist/batch-proof.js'
import {sensitivity, sessionProof} from '../dist/decision-proof.js'
import {decision, evaluateTryOn} from '../dist/try-cases.js'

const rates = {known:true, perGB:8, perHour:360, perTask:.02}
const checks = evaluateTryOn()
function batch(size=10) {
  return Array.from({length:size}, (_,index) => ({
    batchId:1, batchSize:size, portraitId:9, n:index+1, code:'ready', mb:10,
    judge:true, verdict:'pass', ms:100, elapsedFromStartMs:(index+1)*100
  }))
}

test('shared transfer and time count once and fixed fees include failed slots', () => {
  const rows = batch()
  rows.at(-1).code = 'frame'
  const [result] = batchProof(rows.reverse(), rates)
  assert.equal(result.complete, true)
  assert.equal(result.ready, 9)
  assert.deepEqual(result.charges, {network:.08, machine:.1, fixed:.2, total:.38})
  assert.equal(result.perReady, .38/9)
  // The shared amount cannot rescue an individual limit violation.
  assert.equal(sessionProof(rows, checks, rates).priced[0].result, 'Over limit')
  assert.match(decision(checks, rows, rates), /limit exceeded/)
})

test('truncated or malformed batches cannot be priced as complete', () => {
  const rows = batch(3)
  const retry = {...batch(1)[0], batchId:2, n:4}
  const [first, second] = batchProof([retry,...rows.slice(1)], rates)
  assert.equal(first.charges.total, .11)
  assert.equal(second.complete, false)
  assert.equal(second.charges, null)
  assert.equal(batchProof([rows[0], rows[0], rows[1]], rates)[0].complete, false)
  rows[0].mb = -1
  assert.equal(batchProof(rows, rates)[0].perReady, null)
})

test('unknown rates, empty output, and a legitimate free run remain distinct', () => {
  assert.equal(batchProof(batch(), {known:false})[0].charges, null)
  assert.equal(batchProof(batch(), {known:true, perGB:0, perHour:0, perTask:0})[0].perReady, 0)
  const failed = batch(1)
  failed[0].code = 'frame'
  const [proof] = batchProof(failed,rates)
  assert.equal(proof.charges.total,.11)
  assert.equal(proof.perReady,null)
})

test('partial selection, missing fixtures and unreviewed items hold a pilot', () => {
  const rows = [...batch(2), ...[10,11].map(portraitId => ({
    portraitId, judge:true, code:'ready', verdict:'pass', ms:1, mb:1
  }))]
  assert.match(decision(checks, rows, rates), /^Pilot candidate/)
  assert.match(decision([], rows, rates), /incomplete evidence/)
  rows[1].judge=false
  assert.match(decision(checks, rows, rates), /full shortlist/)
  rows[1].judge=true
  delete rows[1].verdict
  assert.match(decision(checks, rows, rates), /review failed/)
})

test('ten-frame delivery can meet the contest limit and still lose money', () => {
  const model={volume:10000,baseline:4,target:4.4,margin:500,fee:1.9,review:2,minutes:2,wage:180}
  assert.equal(sensitivity(model).breakEvenPerImage, .188)
  assert.equal(sensitivity(model).net,-200)
  assert.equal(sensitivity({...model,fee:1.88}).net,0)
})
