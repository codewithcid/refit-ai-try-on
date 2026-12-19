import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {createHandler} from '../aws/handler.mjs'
import {life} from '../dist/store-pass.js'

const example = {ids:['sienna','p12345'],goal:1,fit:2,budget:2}
const counts = {attempted:10,ready:9,under20s:7,elapsedMs:300000}
const secret = 'ab'.repeat(32)
const hash = text => createHash('sha256').update(text).digest('hex')
const event = (path, data, extra = {}) => ({
  version:'2.0', rawPath:path, requestContext:{http:{method:'POST',path}},
  headers:{'content-type':'application/json'}, body:JSON.stringify(data), ...extra
})
function setup(overrides = {}) {
  const table = new Map(), metrics = []
  let time = 1700000000123
  const handle = createHandler({
    put:async row => table.set(row.id,row), get:async id => table.get(id),
    remove:async id => table.delete(id), metric:(...args) => metrics.push(args),
    now:() => time, random:() => secret, ...overrides
  })
  const call = (path,data,extra) => handle(event(path,data,extra))
  return {table,metrics,call,advance:ms => { time += ms }}
}

test('v2 pass issuance, read projection and expiry independent of database cleanup',async () => {
  const {table,metrics,call,advance} = setup()
  const issued = await call('/passes',example)
  const expires = 1700000000123 + life, token = hash('pass:'+secret)
  assert.equal(life,7*86400000)
  assert.equal(issued.statusCode,201)
  assert.equal(issued.headers['cache-control'],'no-store')
  assert.deepEqual(JSON.parse(issued.body),{token,revokeToken:secret,expires})
  const item = table.get(hash(token))
  assert.deepEqual(item,{...example,id:hash(token),expires,ttl:Math.floor(expires/1000)})
  item.internal = 'never return extra fields'
  advance(life-1)
  const read = await call('/redeem',{token})
  assert.equal(read.statusCode,200)
  assert.deepEqual(JSON.parse(read.body),{...example,expires})
  advance(1)
  const expired = await call('/redeem',{token})
  assert.equal(expired.statusCode,404)
  assert.deepEqual(expired,await call('/redeem',{token:secret}))
  assert.equal(table.size,1)
  assert.deepEqual(metrics,[
    ['PassCreated',1,'Count'],['PassRedeemed',1,'Count'],
    ['PassUnavailable',1,'Count'],['PassUnavailable',1,'Count']
  ])
})

test('a read token cannot revoke and repeated revocation is indistinguishable', async () => {
  const {call,table} = setup()
  const {token,revokeToken} = JSON.parse((await call('/passes',example)).body)
  const wrong = await call('/revoke',{revokeToken:token})
  assert.equal(wrong.statusCode,204)
  assert.equal(wrong.body,'')
  assert.equal((await call('/redeem',{token})).statusCode,200)
  assert.deepEqual(await call('/revoke',{revokeToken}),wrong)
  assert.equal(table.size,0)
  assert.deepEqual(await call('/revoke',{revokeToken}),wrong)
  assert.equal((await call('/redeem',{token})).statusCode,404)
})

test('strict JSON media type, bounded UTF-8 bytes and canonical Gateway base64',async () => {
  const {call} = setup()
  const body = JSON.stringify(example).padEnd(1024)
  const encoded = s => ({body:Buffer.from(s).toString('base64'),isBase64Encoded:true})
  const headers = {'Content-Type':'Application/JSON; charset=UTF-8'}
  assert.equal((await call('/passes',null,{body,headers})).statusCode,201)
  assert.equal((await call('/passes',null,encoded(body))).statusCode,201)
  for (const [options,expected] of [
    [{body:body+' '},413], [encoded(body+' '),413], [{body:'₹'.repeat(342)},413],
    [{isBase64Encoded:true,body:'%%%'},400], [{isBase64Encoded:true,body:'/w=='},400],
    [{headers:{}},415], [{headers:{'content-type':'text/plain'}},415],
    [{headers:{...headers,'content-type':'application/json'}},415],
    [{headers:{'content-type':'application/json; charset=utf-16'}},415],
    [{requestContext:{http:{method:'GET'}}},405], [{rawPath:'/anything'},404]
  ]) {
    const result = await call('/passes',example,options)
    assert.equal(result.statusCode,expected)
    assert.equal(result.headers['cache-control'],'no-store')
    assert.ok(!('access-control-allow-origin' in result.headers))
  }
})

test('bad types, extra fields, unknown IDs and duplicate keys never reach storage',async () => {
  let calls = 0
  const touch = () => { calls++ }
  const {call,metrics} = setup({put:touch,get:touch,remove:touch})
  const invalid = [null,[],{},false, {ids:['sienna']}, {...example,ids:[]},
    {...example,ids:['sienna','sienna']}, {...example,ids:['unknown']},
    {...example,fit:1.1}, {...example,goal:'1'}, {...example,budget:20},
    {...example,nickname:'PRIVATE'}, {...example,expires:1}, {...example,photo:'PRIVATE'}]
  for (const data of invalid) assert.equal((await call('/passes',data)).statusCode,400)
  for (const body of ['{','{"token":"PRIVATE","\\u0074oken":"'+secret+'"}',
    '{"__proto__":null,"token":"'+secret+'"}']) {
    assert.equal((await call('/redeem',null,{body})).statusCode,400)
  }
  for (const token of [secret+'0',secret.slice(1),[secret],null,'x'.repeat(64)]) {
    assert.equal((await call('/redeem',{token})).statusCode,400)
    assert.equal((await call('/revoke',{revokeToken:token})).statusCode,400)
  }
  assert.equal((await call('/revoke',{revokeToken:secret,extra:'PRIVATE'})).statusCode,400)
  assert.equal(calls,0)
  for (const emitted of metrics) assert.deepEqual(emitted,['InvalidRequests',1,'Count'])
})

test('client telemetry is bounded and counts all-failed batches',async () => {
  const {call,metrics} = setup()
  for (const data of [counts,{attempted:1,ready:0,under20s:0,elapsedMs:0}]) {
    const result = await call('/metrics',data)
    assert.equal(result.statusCode,204)
    assert.equal(result.body,'')
    assert.deepEqual(metrics.splice(0),[
      ['ClientAttempts',data.attempted,'Count'],['ClientReady',data.ready,'Count'],
      ['ClientUnder20s',data.under20s,'Count'],['ClientElapsedMs',data.elapsedMs,'Milliseconds']
    ])
  }
  for (const patch of [{attempted:0},{attempted:11},{ready:11},{under20s:10},{under20s:-1},
    {ready:'9'},{elapsedMs:-1},{elapsedMs:300001},{elapsedMs:.5},{elapsedMs:undefined},{id:'PRIVATE'}]) {
    assert.equal((await call('/metrics',{...counts,...patch})).statusCode,400)
  }
  assert.ok(metrics.every(([name]) => name === 'InvalidRequests'))
})

test('independent random tokens, opaque backend errors and best-effort metrics',async () => {
  const {call} = setup({random:undefined,metric:() => {throw Error('PRIVATE')}})
  const first = JSON.parse((await call('/passes',example)).body)
  const next = JSON.parse((await call('/passes',example)).body)
  assert.match(first.revokeToken,/^[a-f0-9]{64}$/)
  assert.notEqual(first.token,next.token)
  const fail = async () => {throw Error('PRIVATE '+secret)}
  const backend = setup({put:fail,get:fail,remove:fail})
  for (const [path,data] of [['/passes',example],['/redeem',{token:secret}],['/revoke',{revokeToken:secret}]]) {
    const res = await backend.call(path,data)
    assert.equal(res.statusCode,500)
    assert.deepEqual(JSON.parse(res.body),{error:'Service unavailable'})
  }
  assert.deepEqual(backend.metrics,Array(3).fill(['ServerErrors',1,'Count']))
})
