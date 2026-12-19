// From the project root, use an isolated build folder outside the repository:
// npm install --prefix <folder> qrcode@1.5.4 dijkstrajs@1.0.3 esbuild@0.28.1
// node tools/build-qr.mjs <folder>
// Only the QR matrix encoder runs in the browser. No runtime dependencies.
import {createRequire} from 'node:module'
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'

const require=createRequire(resolve(process.argv[2]||'.','package.json'))
const esbuild=require('esbuild')
const assets=new URL('../dist/assets/',import.meta.url)
for(const [module,version] of Object.entries({qrcode:'1.5.4',dijkstrajs:'1.0.3',esbuild:'0.28.1'})){
 assert.equal(require(module+'/package.json').version,version)
}
const core=await esbuild.build({
 entryPoints:[require.resolve('qrcode/lib/core/qrcode.js')],
 platform:'browser',format:'iife',globalName:'matrixCore',
 minify:true,bundle:true,write:false,target:'es2020'
})
const source=`// Built by tools/build-qr.mjs. QR encoder and dependencies licensed under MIT. See QR-LICENSE.txt.
${core.outputFiles[0].text}
// Leave a four-module white border on every side. Only integer module
// coordinates are interpolated, never the payload or caller-supplied markup.
export function qrSvg(url){
 if(typeof url!=='string'||!url.length)throw new TypeError('A store link is required.')
 if(url.length>2331||new TextEncoder().encode(url).length>2331)throw new RangeError('Store link too long.')
 const {modules}=matrixCore.create([{data:url,mode:'byte'}],{errorCorrectionLevel:'M'})
 const n=modules.size,side=n+8
 let path=''
 for(let row=0;row<n;row++){
   for(let col=0;col<n;){
     if(!modules.get(row,col)){col++;continue}
     const start=col++
     while(col<n&&modules.get(row,col))col++
     path+='M'+(start+4)+' '+(row+4)+'h'+(col-start)+'v1H'+(start+4)+'z'
   }
 }
 return '<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Store pass QR code" viewBox="0 0 '+side+' '+side+'" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path fill="#000" d="'+path+'"/></svg>'
}
`
writeFileSync(new URL('qr.js',assets),source)
const license=file=>readFileSync(require.resolve(file),'utf8').trim()
writeFileSync(new URL('QR-LICENSE.txt',assets),`qrcode 1.5.4 (node-qrcode)
https://github.com/soldair/node-qrcode
Based on QRCode for JavaScript, Copyright (c) 2009 Kazuhiko Arase.
Modified for Node.js, Copyright (c) 2011 Ryan Day.
QR Code is a registered trademark of DENSO WAVE INCORPORATED.

${license('qrcode/LICENSE')}

dijkstrajs 1.0.3
https://github.com/tcort/dijkstrajs

${license('dijkstrajs/LICENSE.md')}
`)
