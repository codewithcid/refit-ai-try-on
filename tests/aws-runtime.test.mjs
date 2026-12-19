import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash,randomBytes} from 'node:crypto'
import {createRuntime} from '../aws/runtime.mjs'
import {template} from '../aws/stack.mjs'

const serviceKey = randomBytes(32).toString('hex')
const digest = createHash('sha256').update(serviceKey).digest('hex')
const choices = {ids:['sienna','p12345'],goal:1,fit:0,budget:3}
function request(rawPath,body,key=serviceKey) {
  return {rawPath,headers:{'x-refit-key':key,'content-type':'application/json'},
    requestContext:{http:{method:'POST'}},body:JSON.stringify(body)}
}

test('missing or incorrect proxy credentials fail before storage and logging',async () => {
  let calls=0
  const spy=()=>{calls++}
  for (const [stored,key] of [[undefined,serviceKey],['',serviceKey],[digest,null],
    [digest,'broken'],[digest,randomBytes(32).toString('hex')]]) {
    const main=createRuntime({digest:stored,db:{put:spy},write:spy})
    const result=await main(request('/passes',choices,key))
    assert.equal(result.statusCode,403)
    assert.equal(result.body,'')
    assert.equal(result.headers['cache-control'],'no-store')
  }
  assert.equal(calls,0)
})

test('EMF uses one fixed dimension without tokens, request data or cross-request counters',async () => {
  const lines=[]
  const main=createRuntime({digest,db:{put:async()=>{}},write:s=>lines.push(JSON.parse(s))})
  assert.equal((await main(request('/passes',choices))).statusCode,201)
  const summary={attempted:10,ready:9,under20s:8,elapsedMs:4321}
  assert.equal((await main(request('/metrics',summary))).statusCode,204)
  assert.equal(lines.length,2)
  for (const [i,values] of [{PassCreated:1},
    {ClientAttempts:10,ClientReady:9,ClientUnder20s:8,ClientElapsedMs:4321}].entries()) {
    const {_aws,...other}=lines[i]
    assert.deepEqual(other,{Service:'RE-FIT',...values})
    assert.ok(Number.isSafeInteger(_aws.Timestamp))
    assert.deepEqual(_aws.CloudWatchMetrics,[{Namespace:'REFIT/Passport',Dimensions:[['Service']],
      Metrics:Object.keys(values).map(Name=>({Name,Unit:Name==='ClientElapsedMs'?'Milliseconds':'Count'}))}])
  }
})

test('failure to write an operational metric cannot lose a newly issued revoke token',async () => {
  const main=createRuntime({digest,db:{put:async()=>{}},write(){throw Error('stream closed')}})
  const result=await main(request('/passes',choices))
  assert.equal(result.statusCode,201)
  assert.match(JSON.parse(result.body).revokeToken,/^[a-f0-9]{64}$/)
})

test('the stack limits routes, storage access, retention and request bursts',() => {
  assert.throws(()=>template(' '))
  const {Resources:r}=template('exports.handler = async () => {}')
  assert.deepEqual(r.Passes.Properties.TimeToLiveSpecification,{AttributeName:'ttl',Enabled:true})
  assert.equal(r.Logs.Properties.RetentionInDays,3)
  assert.deepEqual(Object.values(r).filter(x=>x.Type.endsWith('::Route')).map(x=>x.Properties.RouteKey).sort(),
    ['POST /metrics','POST /passes','POST /redeem','POST /revoke'])
  assert.equal(r.Stage.Properties.DefaultRouteSettings.ThrottlingRateLimit,3)
  assert.equal(r.Stage.Properties.DefaultRouteSettings.ThrottlingBurstLimit,8)
  const [storage,logging]=r.ExecutionRole.Properties.Policies[0].PolicyDocument.Statement
  assert.deepEqual(storage.Action.sort(),['dynamodb:DeleteItem','dynamodb:GetItem','dynamodb:PutItem'])
  assert.deepEqual(storage.Resource,{'Fn::GetAtt':['Passes','Arn']})
  assert.deepEqual(logging.Resource,{'Fn::GetAtt':['Logs','Arn']})
  assert.equal(r.Passport.Properties.Environment.Variables.PROXY_DIGEST.Ref,'ProxyDigest')
})

test('dashboard uses the same namespace, region and aggregate dimensions as the handler',()=>{
  const dashboard=JSON.parse(readFileSync(new URL('../aws/dashboard.json',import.meta.url),'utf8'))
  const names=[]
  for (const {properties} of dashboard.widgets) {
    assert.equal(properties.region,'us-east-1')
    for (const [namespace,metric,...dimensions] of properties.metrics) {
      assert.equal(namespace,'REFIT/Passport')
      assert.deepEqual(dimensions,['Service','RE-FIT'])
      assert.equal(properties.stat,metric==='ClientElapsedMs'?'p95':'Sum')
      names.push(metric)
    }
  }
  assert.deepEqual(names.sort(),['PassCreated','PassRedeemed','RevokeRequests','PassUnavailable',
    'InvalidRequests','ServerErrors','ClientAttempts','ClientReady','ClientUnder20s','ClientElapsedMs'].sort())
})
