import {createHash, randomBytes} from 'node:crypto'
import {life, validPass} from '../dist/store-pass.js'

const paths = new Set(['/passes', '/redeem', '/revoke', '/metrics'])
const sha256 = value => createHash('sha256').update(value).digest('hex')
const readToken = secret => sha256('pass:' + secret)
const isToken = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value)
const exact = (obj, keys) => Object.keys(obj).length === keys.length && keys.every(k => Object.hasOwn(obj,k))
const json = /^application\/json(?:[ \t]*;[ \t]*charset[ \t]*=[ \t]*(?:utf-8|"utf-8"))?$/i
const maxBytes = 1024

function response(statusCode, payload) {
  const headers = {'cache-control':'no-store', 'x-content-type-options':'nosniff', 'referrer-policy':'no-referrer'}
  if (statusCode === 405) headers.allow = 'POST'
  if (statusCode !== 204) headers['content-type'] = 'application/json; charset=utf-8'
  return {statusCode, headers, body: payload === undefined ? '' : JSON.stringify(payload)}
}

// Gateway's optional base64 envelope is transport overhead. Limit decoded UTF-8 bytes.
function decode(event) {
  const types = Object.entries(event.headers ?? {}).filter(([key]) => key.toLowerCase() === 'content-type')
  if (types.length !== 1 || typeof types[0][1] !== 'string' || !json.test(types[0][1].trim())) return 415
  const {body, isBase64Encoded = false} = event
  if (typeof body !== 'string' || typeof isBase64Encoded !== 'boolean') return 400
  if (body.length > (isBase64Encoded ? Math.ceil(maxBytes/3)*4 : maxBytes)) return 413
  const bytes = Buffer.from(body, isBase64Encoded ? 'base64' : 'utf8')
  if (bytes.length > maxBytes) return 413
  if (isBase64Encoded && bytes.toString('base64') !== body) return 400
  try {
    const text = new TextDecoder('utf-8', {fatal:true}).decode(bytes)
    const value = JSON.parse(text)
    if (!value || typeof value !== 'object' || Array.isArray(value)) return 400
    // All contracts are flat except for an array of strings. JSON.parse alone
    // silently replaces earlier duplicate keys, including escaped spellings.
    if ((text.match(/"(?:[^"\\]|\\.)*"\s*:/g) ?? []).length !== Object.keys(value).length) return 400
    return value
  } catch { return 400 }
}

function batch(values) {
  if (!exact(values, ['attempted','ready','under20s','elapsedMs'])) return false
  const {attempted,ready,under20s,elapsedMs} = values
  return Object.values(values).every(Number.isSafeInteger) &&
    attempted >= 1 && attempted <= 10 && under20s >= 0 && under20s <= ready &&
    ready <= attempted && elapsedMs >= 0 && elapsedMs <= 300000
}

// Shared with the same-origin proxy. Returns the validated object or an HTTP error code.
export function validateRequest(event) {
  const http = event?.requestContext?.http
  const path = event?.rawPath ?? http?.path
  if (!paths.has(path)) return 404
  if (http?.method !== 'POST') return 405
  const body = decode(event)
  if (typeof body === 'number') return body
  if (path === '/passes') return exact(body,['ids','goal','fit','budget']) && validPass(body) ? body : 400
  if (path === '/redeem') return exact(body,['token']) && isToken(body.token) ? body : 400
  if (path === '/revoke') return exact(body,['revokeToken']) && isToken(body.revokeToken) ? body : 400
  return batch(body) ? body : 400
}

// put(item), get(id) and remove(id) are asynchronous. The optional synchronous
// metric callback receives fixed labels and numeric values only. CORS lives at Gateway.
export function createHandler({put, get, remove, metric, now = Date.now,
  random = () => randomBytes(32).toString('hex')}) {
  function emit(name, value = 1, unit = 'Count') {
    // A logging failure must not lose the shopper's only revocation token.
    try { metric?.(name,value,unit) } catch {}
  }
  function reject(status = 400) {
    emit('InvalidRequests')
    return response(status, {error:'Invalid request'})
  }
  return async event => {
    try {
      const body = validateRequest(event)
      if (typeof body === 'number') return reject(body)
      const path = event.rawPath ?? event.requestContext.http.path

      if (path === '/passes') {
        const revokeToken = random()
        if (!isToken(revokeToken)) throw Error()
        const token = readToken(revokeToken)
        const expires = now() + life
        if (!Number.isSafeInteger(expires)) throw Error()
        const {ids,goal,fit,budget} = body
        await put({id:sha256(token),ids,goal,fit,budget,expires,ttl:Math.floor(expires/1000)})
        emit('PassCreated')
        return response(201,{token,revokeToken,expires})
      }
      if (path === '/redeem') {
        const id = sha256(body.token)
        const item = await get(id)
        // DynamoDB TTL cleanup is asynchronous. Enforce expiry at read time.
        const at = now()
        if (!validPass(item) || item.id !== id || !Number.isSafeInteger(item.expires) ||
            !Number.isSafeInteger(at) || item.expires <= at || item.expires > at + life) {
          emit('PassUnavailable')
          return response(404,{error:'Pass unavailable'})
        }
        const {ids,goal,fit,budget,expires} = item
        emit('PassRedeemed')
        return response(200,{ids,goal,fit,budget,expires})
      }
      if (path === '/revoke') {
        await remove(sha256(readToken(body.revokeToken)))
        emit('RevokeRequests')
        return response(204)
      }
      emit('ClientAttempts',body.attempted)
      emit('ClientReady',body.ready)
      emit('ClientUnder20s',body.under20s)
      emit('ClientElapsedMs',body.elapsedMs,'Milliseconds')
      return response(204)
    } catch {
      emit('ServerErrors')
      return response(500,{error:'Service unavailable'})
    }
  }
}
