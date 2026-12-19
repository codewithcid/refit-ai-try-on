import {validPass, passLink, parsePass, life} from './store-pass.js'

// The default QR and the Windows/local editions never need a network service.
const origin = 'https://refit-vision-hack.vercel.app'
const validToken = v => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v)
export const cloudAvailable = () => globalThis.location?.origin === origin
export const isCloudLink = hash => typeof hash === 'string' && /^#v2\.[a-f0-9]{64}$/.test(hash)

async function send(action, payload, expected) {
  if (!cloudAvailable()) throw Error('Online Passport is unavailable here.')
  const response = await fetch('/api/passport?action=' + action, {
    method:'POST', headers:{'Content-Type':'application/json'},
    cache:'no-store', credentials:'omit', redirect:'error', referrerPolicy:'no-referrer',
    body:JSON.stringify(payload), signal:AbortSignal.timeout(8500)
  })
  if (action === 'redeem' && response.status === 404) return null
  if (response.status !== expected) throw Error('Online service unavailable.')
  if (expected !== 204) return response.json()
}

export async function issuePass(p) {
  if (!validPass(p)) throw Error('Check these choices.')
  // Explicit projection keeps local profile details off the wire.
  const {ids,goal,fit,budget} = p
  const {token,revokeToken,expires} = await send('passes',{ids,goal,fit,budget},201)
  const now = Date.now()
  if (!validToken(token) || !validToken(revokeToken) || token === revokeToken ||
      !Number.isSafeInteger(expires) || expires <= now || expires > now+life+300000) throw Error('Unexpected pass.')
  return {link:origin + '/store.html#v2.' + token,expires,revokeToken}
}

export async function redeemPass(hash) {
  if (!isCloudLink(hash)) return null
  const p = await send('redeem',{token:hash.slice(4)},200)
  if (!p || !validPass(p) || !Number.isSafeInteger(p.expires) || p.expires <= Date.now()) return null
  // Reuse the v1 label mapping without opening or displaying a v1 link.
  return parsePass(new URL(passLink(p)).hash)
}

export async function revokePass(revokeToken) {
  if (!validToken(revokeToken)) throw Error('Invalid revocation code.')
  await send('revoke',{revokeToken},204)
}

// Explicit per-tab consent is checked by the caller. This function cannot
// serialise a review log, product ID, image, name, measurement or link.
export async function reportBatch({attempted, ready, under20s, elapsedMs}) {
  const ms = Math.ceil(elapsedMs)
  if (![attempted,ready,under20s,ms].every(Number.isSafeInteger) || attempted<1 ||
      attempted>10 || under20s<0 || under20s>ready || ready>attempted || ms<0 || ms>300000) {
    throw Error('Invalid timing report.')
  }
  await send('metrics',{attempted,ready,under20s,elapsedMs:ms},204)
}
