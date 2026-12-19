// Offline only. Never log input text, exception messages, filenames or IDs.
import {openSync, closeSync, fstatSync, readSync, lstatSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {isDeepStrictEqual as equal} from 'node:util'
import {rules, setLimit} from '../dist/compare-engine.js'
import {cost, duration, eligible, status, uniqueCases} from '../dist/pilot.js'
import {decision, evaluateTryOn} from '../dist/try-cases.js'
import {sessionProof} from '../dist/decision-proof.js'

function check(ok) {
  if (!ok) throw Error('Invalid evaluation export')
}
const number = (n, max) => Number.isFinite(n) && n >= 0 && n <= max
const id = n => Number.isSafeInteger(n) && n > 0
const fields = 'n source code ms mb portraitId sample judge verdict manual saved yaw styles batchId batchSize elapsedFromStartMs estimated preview'.split(' ')
const envelope = 'time decision evidenceLost tests rules price attempts observations illustrative projection session localBlind'.split(' ')
const outcomes = {
  'Photo upload': ['ready','render','decode','model','missing','group','small','turn','crop'],
  'Frame upload': ['ready','frame','render'],
  'Style change': ['ready','render'],
  'Shortlist': ['ready','render'],
  'Shortlist portrait': ['portrait'],
  'Live AR': ['ready','no lock','interrupted']
}
outcomes['Camera still'] = outcomes['Photo upload']

function validateRows(rows) {
  check(Array.isArray(rows) && rows.length > 0 && rows.length <= 60)
  const batches = new Map(), portraits = new Map()
  for (const [i,r] of rows.entries()) {
    check(Object.keys(r).every(k => fields.includes(k)) && r.n === rows.length-i)
    check(number(r.ms,86400000) && number(r.mb,1000000) && typeof r.source === 'string')
    check(id(r.portraitId) && typeof r.sample === 'boolean')
    check(!portraits.has(r.portraitId) || portraits.get(r.portraitId) === r.sample)
    portraits.set(r.portraitId,r.sample)
    for (const k of ['judge','manual','saved','estimated','preview']) {
      check(!(k in r) || typeof r[k] === 'boolean')
    }
    if ('styles' in r) check(Array.isArray(r.styles) && r.styles.length <= 2 &&
      r.styles.every(v => typeof v === 'string' && v.length <= 128))
    if ('yaw' in r) check(Number.isInteger(r.yaw) && number(r.yaw,32))
    check(!(r.judge && r.sample) && [undefined,'','pass','retry','blocker'].includes(r.verdict))
    check(r.verdict !== 'pass' || r.code === 'ready')
    const slot = /^Shortlist ([1-9]|10)$/.exec(r.source)
    if (!slot) {
      check(Object.hasOwn(outcomes,r.source) && outcomes[r.source].includes(r.code))
      check(!('elapsedFromStartMs' in r || 'batchId' in r || 'batchSize' in r))
      continue
    }
    check(id(r.batchId) && id(r.batchSize) && r.batchSize <= 10 && ['ready','frame'].includes(r.code))
    check(equal(r.styles,['pick-'+slot[1]]) && r.yaw === 32)
    // The UI samples cumulative time just before sampling the slot timer.
    check(number(r.elapsedFromStartMs,86400000) && r.elapsedFromStartMs + 1 >= r.ms)
    const group = batches.get(r.batchId) ?? []
    check(!group.some(x => x.source === r.source || !!x.judge !== !!r.judge))
    if (group.length) check(duration(group.at(-1)) >= duration(r))
    group.push(r)
    batches.set(r.batchId,group)
  }
}

export function monitor(data, baseline) {
  check(baseline === undefined || number(baseline,100))
  const {attempts,price} = data
  check(envelope.every(k => Object.hasOwn(data,k)) && Object.keys(data).length === envelope.length)
  check(Array.isArray(data.observations) && Object.keys(price).length === 4)
  check(data.evidenceLost === false && new Date(data.time).toISOString() === data.time)
  check(typeof price.known === 'boolean' && ['perGB','perHour','perTask'].every(k => number(price[k],100000)))
  validateRows(attempts)
  const rows = eligible(attempts)
  check(rows.length > 0)

  // Rebuild the current application's checks, queue costs and decision.
  // An unsigned file can be checked for consistency, never authenticated.
  const previous = rules.yaw
  let tests
  try {
    setLimit(data.rules.yaw)
    check(equal(data.rules,rules))
    tests = evaluateTryOn()
  } finally { setLimit(previous) }
  const session = sessionProof(attempts,tests,price)
  check(equal(data.tests,tests) && equal(data.session,session) && session.batches.every(b => b.complete))
  check(data.decision === decision(tests,attempts,price))

  const count = predicate => rows.filter(predicate).length
  const retakes = count(r => r.code !== 'ready' || r.verdict === 'retry')
  const pct = 100*retakes/rows.length
  const drift = baseline !== undefined && pct >= baseline + 5
  const times = rows.map(duration).sort((a,b) => a-b)
  return {
    MarkedAttempts: rows.length, DistinctCases: uniqueCases(rows),
    Accepted: count(r => r.verdict === 'pass'), Pending: count(r => !r.verdict),
    Blockers: count(r => r.verdict === 'blocker'), Retakes: retakes,
    RetakePercent: Number(pct.toFixed(4)),
    ...(baseline === undefined ? {} : {RetakeDrift: Number(drift)}),
    P95ElapsedMs: Math.ceil(times[Math.ceil(times.length*.95)-1]),
    TimeBreaches: count(r => duration(r) >= 20000),
    QueueBreaches: count(r => r.ms < 20000 && duration(r) >= 20000),
    CostBreaches: count(r => status(0,cost(r.mb,price,duration(r))) === 'Over limit'),
    Unpriced: price.known ? 0 : rows.length,
    FailedChecks: tests.filter(t => !t.pass).length,
    Hold: Number(drift || !decision(tests,rows,price).startsWith('Pilot candidate'))
  }
}

export function cloudwatch(summary) {
  const units = {RetakePercent:'Percent',P95ElapsedMs:'Milliseconds'}
  const names = ['MarkedAttempts','DistinctCases','Accepted','Pending','Blockers','Retakes',
    'RetakePercent','RetakeDrift','P95ElapsedMs','TimeBreaches','QueueBreaches','CostBreaches',
    'Unpriced','FailedChecks','Hold']
  const MetricData = names.filter(k => Object.hasOwn(summary,k)).map(MetricName => {
    const Value = summary[MetricName]
    check(Number.isFinite(Value))
    return {MetricName,Value,Unit:units[MetricName] ?? 'Count'}
  })
  return {Namespace:'REFIT/Review',MetricData}
}

function readExport(file) {
  check(file && !file.startsWith('-') && !/^[/\\]{2}|^[a-z]+:\/\//i.test(file))
  check(lstatSync(file).isFile())
  const fd = openSync(file,'r')
  try {
    const stat = fstatSync(fd)
    check(stat.isFile() && stat.size > 0 && stat.size <= 1024*1024)
    const bytes = Buffer.alloc(stat.size)
    check(readSync(fd,bytes) === stat.size)
    return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))
  } finally { closeSync(fd) }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [file,...options] = process.argv.slice(2)
    let baseline, aws = false
    while (options.length) {
      const flag = options.shift()
      if (flag === '--cloudwatch' && !aws) aws = true
      else {
        check(flag === '--baseline-retake-pct' && baseline === undefined && /^\d+(\.\d+)?$/.test(options[0]))
        baseline = Number(options.shift())
      }
    }
    const result = monitor(readExport(file),baseline)
    console.log(JSON.stringify(aws ? cloudwatch(result) : result))
  } catch {
    console.error('Expected a complete current Evaluation export with marked cases. Optional flags: --baseline-retake-pct 0..100, --cloudwatch')
    process.exitCode = 2
  }
}
