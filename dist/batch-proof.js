import {breakdown, duration} from './pilot.js'

// A batch is a single click, even for a replacement on the same portrait.
// Each row contains cumulative time since click and page transfer so far.
// Never sum those cumulative readings, or amortise a truncated log.
export function batchProof(rows, rate) {
  const groups = new Map()
  for (const row of rows) {
    if (!Number.isSafeInteger(row.batchId)) continue
    if (!groups.has(row.batchId)) groups.set(row.batchId, [])
    groups.get(row.batchId).push(row)
  }
  return Array.from(groups, ([id, group]) => {
    const expected = group[0].batchSize
    const ready = group.filter(row => row.code === 'ready').length
    const complete = group.length === expected && expected >= 1 && expected <= 10 &&
      group.every(row => row.batchSize === expected && row.portraitId === group[0].portraitId) &&
      new Set(group.map(row => row.n)).size === expected
    const result = {id, expected, attempted: group.length, ready, complete, charges: null, perReady: null}
    if (!complete) return result

    const times = group.map(duration)
    const sizes = group.map(row => row.mb)
    if (![...times, ...sizes].every(value => Number.isFinite(value) && value >= 0)) return result
    const ms = Math.max(...times)
    const pageMB = Math.max(...sizes)
    // Charge other fees on each attempt, including failed slots. This is a
    // sensitivity check alongside the unmodified strict per-attempt test.
    const charges = breakdown(pageMB, {...rate, perTask: rate?.perTask == null ? NaN : rate.perTask * expected}, ms)
    return {...result, ms, pageMB, charges, perReady: ready && charges ? charges.total / ready : null}
  })
}
