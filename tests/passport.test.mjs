import {test} from 'node:test'
import assert from 'node:assert/strict'
import {passLink,parsePass,isRef,validPass,life,fits,budgets,goals} from '../dist/store-pass.js'

const now=Date.UTC(2026,11,19,8)
const base={ids:['sienna','RF-102'],goal:1,fit:2,budget:3,expires:now+life}
const hash=p=>new URL(passLink(p,now)).hash
test('only the ordered frames, coarse preferences and expiry cross the store handoff',()=>{
 const p={...base,nickname:'Private',selfie:'data:fake',notes:'Sensitive',rawInput:'do-not-include'}
 const url=new URL(passLink(p,now))
 assert.equal(url.origin,'https://refit-vision-hack.vercel.app')
 assert.equal(url.pathname,'/store.html')
 assert.equal(url.search,'')
 assert.equal(url.hash,hash(base))
 assert.deepEqual(parsePass(url.hash,now),{ids:p.ids,goal:goals[1],fit:fits[2],budget:budgets[3],expires:p.expires,expired:false})
 assert.equal(parsePass(url.hash,p.expires).expired,true)
})
test('store requests accept only known studio frames or explicit product references',()=>{
 for(const id of ['RF-100','RF-115','null',null,'RF-102/','RF-102\n','p1234.a','p123','p1234567890','p0000','<img>','http://example.com','sienna?photo','%3C','+91'])assert.equal(isRef(id),false)
 for(const id of ['RF-114','p1234','p123456789','RF-101','sienna'])assert.deepEqual(parsePass(hash({...base,ids:[id]}),now).ids,[id])
})
test('invalid, oversized, expired, repeated and extra choices are rejected',()=>{
 for(const change of [{ids:[]},{ids:['sienna','sienna']},{ids:['sienna','RF-103','RF-101']},{goal:-1},{goal:1.1},{fit:400},{budget:5},{fit:'2'}])assert.equal(validPass({...base,...change}),false)
 for(const v of [0,now,now+life*2,NaN])assert.throws(()=>passLink({...base,expires:v},now))
 const h=hash(base)
 for(const s of ['#v2',h+'.extra',h+'.',h.replace('v1','v2'),h+'?q=h',h.replace('sienna','sienna%0A'),'#'.repeat(300),h.replace('RF-102','sienna')])assert.equal(parsePass(s,now),null)
})
