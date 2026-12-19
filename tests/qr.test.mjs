import test from 'node:test'
import assert from 'node:assert/strict'
import {qrSvg} from '../dist/assets/qr.js'

const link='https://refit-vision-hack.vercel.app/#store/1.0.2.3.5.20300202'
function matrix(svg){
 const [,w,h]=svg.match(/viewBox="0 0 (\d+) (\d+)"/)
 assert.equal(w,h)
 const size=Number(w)
 const cells=Array.from({length:size},()=>new Uint8Array(size))
 const path=svg.match(/<path fill="#000" d="([^"]+)"\/>/)[1]
 const runs=/M(\d+) (\d+)h(\d+)v1H(\d+)z/g
 assert.equal(path.replace(runs,''),'')
 for(const [,left,top,length,end] of path.matchAll(runs)){
   const x=Number(left),y=Number(top),width=Number(length)
   assert.equal(left,end)
   assert.ok(width>0&&x>=4&&x+width<=size-4&&y>=4&&y<size-4)
   cells[y].fill(1,x,x+width)
 }
 return cells
}

test('store QR has four white modules on every side and three intact finders',()=>{
 for(const [url,size] of [[link,41],[link.padEnd(240,'x'),69]]){
   const svg=qrSvg(url),cells=matrix(svg)
   assert.equal(cells.length,size)
   assert.match(svg,/<rect width="100%" height="100%" fill="#fff"\/>/)
   for(const [left,top] of [[4,4],[size-11,4],[4,size-11]]){
     for(let y=0;y<7;y++)for(let x=0;x<7;x++){
       const distance=Math.max(Math.abs(x-3),Math.abs(y-3))
       assert.equal(cells[top+y][left+x],Number(distance!==2))
     }
   }
 }
})
test('only module geometry changes with the payload, even for markup characters',()=>{
 const hostile='"><script>alert("sample")</script><image href="https://example.org">'
 const svg=qrSvg(hostile)
 assert.doesNotMatch(svg,/sample|script|href|image|example\.org/i)
 matrix(svg)
 assert.equal(qrSvg(link),qrSvg(link))
 assert.notEqual(qrSvg(link),qrSvg(link.slice(0,-1)+'3'))
})
test('store QR validates the byte capacity before encoding',()=>{
 for(const input of [null,undefined,[],42,''])assert.throws(()=>qrSvg(input),TypeError)
 assert.throws(()=>qrSvg('x'.repeat(2332)),RangeError)
 assert.throws(()=>qrSvg('₹'.repeat(778)),RangeError)
 assert.equal(matrix(qrSvg('x'.repeat(2331))).length,185)
})
