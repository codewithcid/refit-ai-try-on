import {validateRequest} from '../aws/handler.mjs'
import {life, validPass} from '../dist/store-pass.js'

const site = 'https://refit-vision-hack.vercel.app'
const gateway = /^https:\/\/[a-z0-9]{10}\.execute-api\.us-east-1\.amazonaws\.com\/?$/
const token = s => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s)
const success = {passes:201, redeem:200, revoke:204, metrics:204}
const limit = 1024

function reply(res, status, data) {
  res.statusCode = status
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('X-Content-Type-Options','nosniff')
  if (status === 405) res.setHeader('Allow','POST')
  if (status === 204) return res.end()
  res.setHeader('Content-Type','application/json; charset=utf-8')
  res.end(JSON.stringify(data ?? {error:status >= 500 ? 'Service unavailable' : 'Request unavailable'}))
}

// Accept a Vercel pre-parsed body or a Node request stream. Bound the actual
// bytes independently of the declared size, including chunked requests.
async function bounded(stream) {
  let length = 0
  const chunks = []
  for await (const chunk of stream) {
    const bytes = Buffer.from(chunk)
    length += bytes.length
    if (length > limit) return null
    chunks.push(bytes)
  }
  return Buffer.concat(chunks)
}

async function incoming(req, action) {
  const size = req.headers['content-length']
  if (size !== undefined) {
    if (typeof size !== 'string' || !/^\d+$/.test(size)) return 400
    if (+size > limit) return 413
  }
  if (req.headers['content-encoding'] && req.headers['content-encoding'] !== 'identity') return 415
  let body = req.body
  if (body === undefined && req[Symbol.asyncIterator]) {
    body = await bounded(req)
    if (body === null) return 413
  }
  if (Buffer.isBuffer(body)) {
    if (body.length > limit) return 413
    body = new TextDecoder('utf-8',{fatal:true}).decode(body)
  } else if (typeof body !== 'string') body = JSON.stringify(body)
  return validateRequest({rawPath:'/'+action, requestContext:{http:{method:'POST'}},
    headers:req.headers,body})
}

// Never pass through arbitrary Gateway responses, headers or diagnostic text.
async function project(response, action, key) {
  const bytes = await bounded(response.body)
  if (!bytes) return null
  const data = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))
  const {expires} = data
  const now = Date.now()
  if (!Number.isSafeInteger(expires) || expires <= now || expires > now + life + 300000) return null
  if (action === 'redeem' && validPass(data)) {
    const {ids,goal,fit,budget} = data
    return {ids,goal,fit,budget,expires}
  }
  const {token:read,revokeToken} = data
  if (action === 'passes' && token(read) && token(revokeToken) &&
      read !== revokeToken && read !== key && revokeToken !== key) {
    return {token:read,revokeToken,expires}
  }
  return null
}

export default async function passport(req,res) {
  if (req.method !== 'POST') return reply(res,405)
  const {origin,host,'sec-fetch-site':siteHint} = req.headers ?? {}
  if (origin !== site || (host !== undefined && host !== site.slice(8)) ||
      (siteHint !== undefined && siteHint !== 'same-origin')) return reply(res,403)
  const action = /^\/api\/passport\?action=(passes|redeem|revoke|metrics)$/.exec(req.url)?.[1]
  if (!action) return reply(res,400)
  let data
  try { data = await incoming(req,action) } catch { return reply(res,400) }
  if (typeof data === 'number') return reply(res,data)

  const {REFIT_AWS_ORIGIN:base,REFIT_PROXY_KEY:key} = process.env
  if (!gateway.test(base) || !token(key)) return reply(res,503)
  const signal = AbortSignal.timeout(6500)
  try {
    const upstream = await fetch(new URL('/'+action,base).href,{
      method:'POST', headers:{'content-type':'application/json','x-refit-key':key},
      body:JSON.stringify(data), redirect:'error', credentials:'omit', cache:'no-store', signal
    })
    const status = upstream.status
    if (status !== success[action]) {
      await upstream.body?.cancel()
      if (status === 404 && action === 'redeem') return reply(res,404)
      return reply(res,status === 429 ? 429 : 502)
    }
    if (status === 204) return reply(res,204)
    const result = await project(upstream,action,key)
    return result ? reply(res,status,result) : reply(res,502)
  } catch {
    return reply(res,signal.aborted ? 504 : 502)
  }
}
