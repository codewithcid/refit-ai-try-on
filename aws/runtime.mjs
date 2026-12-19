import {createHash, timingSafeEqual} from 'node:crypto'
import {createHandler} from './handler.mjs'

// Imported by Lambda, also injectable in tests. Never log the Gateway event,
// SDK errors, headers, token material or the raw client payload.
export function createRuntime({db, digest, write = line => process.stdout.write(line+'\n')}) {
  const expected = /^[a-f0-9]{64}$/.test(digest) ? Buffer.from(digest,'hex') : null
  return async event => {
    const key = event.headers?.['x-refit-key']
    if (!expected || typeof key !== 'string' || !/^[a-f0-9]{64}$/.test(key) ||
        !timingSafeEqual(createHash('sha256').update(key).digest(), expected)) {
      return {statusCode:403, headers:{'cache-control':'no-store'},body:''}
    }
    const counters = {}
    const metrics = []
    const handle = createHandler({...db, metric:(Name,value,Unit) => {
      counters[Name] = value
      metrics.push({Name,Unit})
    }})
    const response = await handle(event)
    if (metrics.length) {
      const metadata = {Timestamp:Date.now(),CloudWatchMetrics:[
        {Namespace:'REFIT/Passport',Dimensions:[['Service']],Metrics:metrics}
      ]}
      try { write(JSON.stringify({_aws:metadata,Service:'RE-FIT',...counters})) }
      catch { /* A completed write must still return its revocation code. */ }
    }
    return response
  }
}
