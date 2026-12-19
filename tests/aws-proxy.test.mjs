import test from 'node:test'
import assert from 'node:assert/strict'
import {Readable} from 'node:stream'
import passport from '../api/passport.mjs'

const origin = 'https://refit-vision-hack.vercel.app'
const base = 'https://a123456789.execute-api.us-east-1.amazonaws.com'
const key = 'ab'.repeat(32)
const prefs = {ids:['sienna','RF-102'],goal:1,fit:2,budget:2}
const token = 'c'.repeat(64), revokeToken = 'd'.repeat(64)
const expires = Date.now() + 86400000
const report = {attempted:10,ready:8,under20s:7,elapsedMs:1000}

function setup(t, upstream) {
  const saved = process.env
  process.env = {REFIT_AWS_ORIGIN:base+'/', REFIT_PROXY_KEY:key}
  t.after(()=>{ process.env = saved })
  const fake = t.mock.method(globalThis,'fetch',upstream ?? (()=>new Response(null,{status:204})))
  async function send(action, body, {headers={},stream,...options} = {}) {
    const req = Object.assign(stream ?? {},{url:'/api/passport?action='+action,method:'POST',
      headers:{origin,host:'refit-vision-hack.vercel.app','sec-fetch-site':'same-origin',
        'content-type':'application/json',cookie:'PRIVATE',authorization:'PRIVATE','x-refit-key':'PRIVATE',...headers},
      body,...options})
    const out = {headers:{},setHeader(k,v){this.headers[k.toLowerCase()]=v},end(text=''){this.text=text}}
    await passport(req,out)
    assert.equal(out.headers['cache-control'],'no-store')
    assert.doesNotMatch(JSON.stringify(out),/PRIVATE/)
    assert.ok(!JSON.stringify(out).includes(key))
    return out
  }
  return {send,fake}
}

test('fixed destination and credentials with only validated request and response fields',async t=>{
  const {send,fake} = setup(t,url=>{
    const headers = {'set-cookie':'PRIVATE','x-debug':'PRIVATE'}
    if(url === base+'/passes') return Response.json({token,revokeToken,expires,extra:'PRIVATE'},{status:201,headers})
    if(url === base+'/redeem') return Response.json({...prefs,expires,internal:'PRIVATE'},{headers})
    return new Response(null,{status:204,headers})
  })
  const created = await send('passes',prefs)
  assert.equal(created.statusCode,201)
  assert.deepEqual(JSON.parse(created.text),{token,revokeToken,expires})
  const read = await send('redeem',JSON.stringify({token}))
  assert.equal(read.statusCode,200)
  assert.deepEqual(JSON.parse(read.text),{...prefs,expires})
  assert.equal((await send('revoke',Buffer.from(JSON.stringify({revokeToken})))).statusCode,204)
  const stream = Readable.from([JSON.stringify(report)])
  const written = await send('metrics',undefined,{stream})
  assert.equal(written.statusCode,204)
  assert.equal(written.text,'')
  const expected = {passes:prefs,redeem:{token},revoke:{revokeToken},metrics:report}
  assert.equal(fake.mock.callCount(),4)
  for (const [i,call] of fake.mock.calls.entries()) {
    const [url,options] = call.arguments
    const [action,data] = Object.entries(expected)[i]
    assert.equal(url,base+'/'+action)
    assert.equal(options.method,'POST')
    assert.equal(options.redirect,'error')
    assert.equal(options.credentials,'omit')
    assert.equal(options.cache,'no-store')
    assert.ok(options.signal instanceof AbortSignal)
    assert.deepEqual(options.headers,{'x-refit-key':key,'content-type':'application/json'})
    assert.deepEqual(JSON.parse(options.body),data)
  }
})

test('blocks cross-origin, ambiguous routes and other methods before fetch',async t=>{
  const {send,fake} = setup(t)
  for (const headers of [{origin:undefined},{origin:'null'},{origin:origin+'.invalid'},
    {host:'unrelated.invalid'},{'sec-fetch-site':'cross-site'}]) {
    assert.equal((await send('passes',prefs,{headers})).statusCode,403)
  }
  for (const method of ['GET','OPTIONS','PUT','DELETE']) {
    const out = await send('passes',prefs,{method})
    assert.equal(out.statusCode,405)
    assert.equal(out.headers.allow,'POST')
  }
  for (const url of ['/api/passport','/api/passport?action=passes&action=redeem',
    '/api/passport?action=passes&token=PRIVATE','/api/passport?action=unknown','/passes']) {
    assert.equal((await send('passes',prefs,{url})).statusCode,400)
  }
  assert.equal(fake.mock.callCount(),0)
})

test('malformed, excessive and out-of-contract inputs never leave the proxy',async t=>{
  const {send,fake} = setup(t)
  for (const [action,body] of [
    ['passes',{...prefs,photo:'PRIVATE'}],['passes',{...prefs,ids:['unknown']}],['passes',null],
    ['passes','{'],['passes',Buffer.from([255])],['redeem',{token,extra:'PRIVATE'}],
    ['redeem',JSON.stringify({token}).replace('{','{"token":"PRIVATE",')],
    ['redeem',{token:'bad'}],['revoke',{token}],['revoke',{revokeToken,name:'PRIVATE'}],
    ['metrics',{...report,under20s:9}],['metrics',{...report,ids:['PRIVATE']}]
  ]) assert.equal((await send(action,body)).statusCode,400)
  assert.equal((await send('passes',prefs,{headers:{'content-type':'text/plain'}})).statusCode,415)
  assert.equal((await send('passes',prefs,{headers:{'content-length':'1025'}})).statusCode,413)
  assert.equal((await send('passes','₹'.repeat(342))).statusCode,413)
  assert.equal((await send('passes',undefined,{stream:Readable.from([' '.repeat(1024),' '])})).statusCode,413)
  assert.equal(fake.mock.callCount(),0)
})

test('configuration is restricted to one API Gateway region and a lower-case 256-bit key',async t=>{
  const {send,fake} = setup(t)
  for (const url of ['',base+'/stage',base+'?x',base+'#x',base+'.invalid',base.replace('https:','http:'),
    base.replace('us-east-1','us-east-2'),base.replace('a123456789','short')]) {
    process.env.REFIT_AWS_ORIGIN=url
    assert.equal((await send('metrics',report)).statusCode,503)
  }
  process.env.REFIT_AWS_ORIGIN=base
  for(const wrong of ['',key.toUpperCase(),key.slice(1)]) {
    process.env.REFIT_PROXY_KEY=wrong
    assert.equal((await send('metrics',report)).statusCode,503)
  }
  assert.equal(fake.mock.callCount(),0)
})

test('upstream diagnostics, redirects and malformed replies stay private',async t=>{
  const queue = [
    new Response('PRIVATE',{status:404}),new Response('PRIVATE',{status:401}),
    Response.redirect('https://example.invalid/PRIVATE'),new Response('PRIVATE'),
    Response.json({...prefs,expires:1}),new Response('PRIVATE'.repeat(500)),
    new Response('PRIVATE',{status:429})
  ]
  const {send} = setup(t,()=>{
    if(queue.length) return queue.shift()
    throw Error('PRIVATE')
  })
  for(const code of [404,502,502,502,502,502,429,502]) {
    assert.equal((await send('redeem',{token})).statusCode,code)
  }
})

test('timeout uses a 6500 ms abort signal and reports only a generic failure',async t=>{
  const aborted = AbortSignal.abort()
  const timeout = t.mock.method(AbortSignal,'timeout',()=>aborted)
  const {send} = setup(t,(_url,{signal})=>signal.throwIfAborted())
  assert.equal((await send('metrics',report)).statusCode,504)
  assert.deepEqual(timeout.mock.calls[0].arguments,[6500])
})
