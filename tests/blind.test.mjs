import test from 'node:test'
import assert from 'node:assert/strict'
import {blindBallot,blindSummary,clearBlind} from '../dist/blind.js'

const zero={total:0,refit:0,reference:0,tie:0,noMatch:0,reject:0}
test.beforeEach(clearBlind)

test('the selected position maps to the correct source in either order',()=>{
 for(const first of [0,1])for(const choice of ['a','b']){
   clearBlind()
   const ballot=blindBallot(first)
   assert.deepEqual(ballot.order,first?[1,0]:[0,1])
   assert.equal(ballot.vote(choice),true)
   const winner=(choice==='a')!==(first===1)?'refit':'reference'
   assert.deepEqual(blindSummary(),{...zero,total:1,[winner]:1})
 }
})
test('invalid or duplicate submissions do not change the totals',()=>{
 const ballot=blindBallot()
 for(const bad of ['',null,{},['a'],'refit','__proto__','constructor'])assert.equal(ballot.vote(bad),false)
 assert.deepEqual(blindSummary(),zero)
 assert.equal(ballot.vote('tie'),true)
 for(const duplicate of ['a','b','tie','reject','noMatch'])assert.equal(ballot.vote(duplicate),false)
 assert.deepEqual(blindSummary(),{...zero,total:1,tie:1})
})
test('a tie, mismatch and rejection stay separate from either source winning',()=>{
 for(const choice of ['tie','noMatch','reject'])blindBallot().vote(choice)
 const snapshot=blindSummary()
 snapshot.refit=57
 assert.deepEqual(blindSummary(),{...zero,total:3,tie:1,noMatch:1,reject:1})
})
test('clearing discards every count and invalidates unfinished trials',()=>{
 const pending=blindBallot()
 blindBallot().vote('a')
 clearBlind()
 assert.equal(pending.vote('a'),false)
 assert.deepEqual(blindSummary(),zero)
 assert.equal(blindBallot().vote('b'),true)
})
