import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fileCase,forgetInputs} from '../dist/review-input.js'

test('exact repeat uploads are one case even after renaming and crossing screens',async()=>{
 const a=new File(['first'],'initial.png'),b=new File(['first'],'renamed.png')
 const c=new File(['other'],'initial.png')
 const first=await fileCase(a)
 assert.deepEqual(Object.keys(first).sort(),['portraitId','sample'])
 assert.equal(first.sample,false)
 assert.equal((await fileCase(a,true)).sample,true)
 assert.equal((await fileCase(b)).portraitId,first.portraitId)
 assert.notEqual((await fileCase(c)).portraitId,first.portraitId)
 forgetInputs()
 assert.notEqual((await fileCase(a)).portraitId,first.portraitId)
})
