import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { request } from 'node:http'
import { gunzipSync } from 'node:zlib'
import { copyFile,mkdir,mkdtemp,realpath,rm,symlink,unlink,utimes,writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename,dirname,join } from 'node:path'

// Exercise the CLI in isolation. The fixture has no access to real practice
// files, and the OS assigns an unused local port to each server.
async function fixture(t,practice=true){
  const parent=await realpath(tmpdir())
  const root=await mkdtemp(join(parent,'refit-server-'))
  let child
  t.after(async()=>{
    if(child&&child.exitCode===null&&child.signalCode===null){
      const done=once(child,'exit')
      child.kill()
      await done
    }
    const target=await realpath(root)
    assert.equal(dirname(target),parent)
    assert.ok(basename(target).startsWith('refit-server-'))
    await rm(target,{recursive:true,force:true})
  })
  const put=async(path,data)=>{
    const file=join(root,path)
    await mkdir(dirname(file),{recursive:true})
    await writeFile(file,data)
  }
  await copyFile(new URL('../server.mjs',import.meta.url),join(root,'server.mjs'))
  await put('dist/index.html','Studio')
  await put('source-data/gallery.zip','gallery')
  child=spawn(process.execPath,['server.mjs',...(practice?['--practice']:[])],{
    cwd:root,env:{...process.env,PORT:'0'},windowsHide:true,stdio:['ignore','pipe','inherit']
  })
  const [line]=await once(child.stdout,'data',{signal:AbortSignal.timeout(10000)})
  const port=Number(String(line).match(/http:\/\/127\.0\.0\.1:(\d+)/)?.[1])
  assert.ok(port>0)
  const get=(path,method='GET',site='same-origin',host='127.0.0.1:'+port,extra={})=>new Promise((resolve,reject)=>{
    const headers={Host:host,...extra}
    if(site)headers['Sec-Fetch-Site']=site
    request({host:'127.0.0.1',port,path,method,headers,agent:false},res=>{
      const chunks=[]
      res.on('data',chunk=>chunks.push(chunk))
      res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:Buffer.concat(chunks)}))
      res.on('error',reject)
    }).on('error',reject).end()
  })
  return {root,get,put,port}
}

test('WASM transfer negotiates gzip, handles opt-out and revalidates both variants',async t=>{
  const {put,get}=await fixture(t,false)
  const file='/vision/runtime.wasm',bytes=Buffer.alloc(130000,29)
  await put('dist'+file,bytes)
  const load=(coding,method='GET',extra={})=>get(file,method,undefined,undefined,{'Accept-Encoding':coding,...extra})
  const compressed=await load('gzip, deflate, br')
  assert.equal(compressed.headers.vary,'Accept-Encoding')
  assert.equal(compressed.headers['content-encoding'],'gzip')
  assert.ok(compressed.body.length<bytes.length)
  assert.deepEqual(gunzipSync(compressed.body),bytes)
  const head=await load('gzip;q=0.8','HEAD')
  assert.equal(head.headers['content-encoding'],'gzip')
  assert.equal(head.body.length,0)
  assert.deepEqual((await load('gzip;q=0, identity')).body,bytes)
  assert.equal((await load('gzip','GET',{'If-None-Match':compressed.headers.etag})).status,304)
})

test('static GET and HEAD agree on byte lengths and asset types',async t=>{
  const {put,get}=await fixture(t,false)
  for(const [file,type] of [['app.js','text/javascript'],['vision/runtime.mjs','text/javascript'],
    ['vision/model.task','application/octet-stream'],['assets/frame.glb','model/gltf-binary'],
    ['assets/front/RF-101.webp','image/webp'],['vision/wasm/runtime.wasm','application/wasm']]){
    const bytes=Buffer.alloc(file.endsWith('.wasm')?2**20+13:137,0xf1)
    await put('dist/'+file,bytes)
    for(const method of ['GET','HEAD']){
      const result=await get('/'+file+'?v=2',method)
      assert.equal(result.status,200)
      assert.equal(result.headers['content-type'],type)
      assert.equal(+result.headers['content-length'],bytes.length)
      assert.equal(result.headers['permissions-policy'],'camera=(self), microphone=()')
      assert.deepEqual(result.body,method==='HEAD'?Buffer.alloc(0):bytes)
    }
  }
})

test('revalidation follows file changes while private and missing files stay uncached',async t=>{
  const {get,put,root}=await fixture(t)
  const check=(path,tag,method='GET')=>get(path,method,undefined,undefined,{'If-None-Match':tag})
  const first=await get('/'),tag=first.headers.etag
  assert.equal(first.headers['cache-control'],'no-cache')
  assert.ok(tag)
  for(const testTag of [tag,'*','"other", '+tag.replace(/^W\//,'')]){
    const hit=await check('/index.html',testTag)
    assert.equal(hit.status,304)
    assert.equal(hit.headers.etag,tag)
    assert.equal(hit.headers['cache-control'],'no-cache')
    assert.equal(hit.body.length,0)
  }
  assert.equal((await check('/',tag,'HEAD')).status,304)
  await put('dist/index.html','Update')
  await utimes(join(root,'dist/index.html'),1000,1000)
  const changed=await check('/',tag)
  assert.equal(changed.status,200)
  assert.notEqual(changed.headers.etag,tag)
  assert.equal(changed.body.toString(),'Update')
  for(const [path,status] of [['/missing.js',404],['/practice.zip',200]]){
    const result=await check(path,'*')
    assert.equal(result.status,status)
    assert.equal(result.headers['cache-control'],'no-store')
    assert.equal(result.headers.etag,undefined)
  }
})

test('static paths reject aliases, hidden entries and unsupported methods',async t=>{
  const {get,put}=await fixture(t,false)
  await put('dist/.hidden','hidden')
  await put('dist/assets/image.png','image')
  for(const path of ['/.hidden','//index.html','/./index.html','/assets//image.png',
    '/assets/./image.png','/assets','/assets/','/index.html/','/%69ndex.html','/assets/../index.html']){
    const result=await get(path)
    assert.equal(result.status,404,path)
    assert.equal(result.headers['cache-control'],'no-store')
  }
  for(const method of ['POST','PUT','DELETE']){
    const result=await get('/index.html',method)
    assert.equal(result.status,405)
    assert.equal(result.headers.allow,'GET, HEAD')
    assert.equal(result.headers['cache-control'],'no-store')
  }
})

test('a cancelled model load leaves concurrent requests usable',async t=>{
  const {get,put,port}=await fixture(t,false)
  const path='/vision/runtime.wasm',bytes=Buffer.alloc(2**21+1,0x42)
  await put('dist'+path,bytes)
  await put('dist/empty.css','')
  const cancel=new Promise((resolve,reject)=>{
    request({host:'127.0.0.1',port,path,agent:false},res=>{
      res.once('data',()=>{res.destroy();resolve()})
      res.on('error',reject)
    }).on('error',reject).end()
  })
  const [,model,empty]=await Promise.all([cancel,get(path),get('/empty.css')])
  assert.deepEqual(model.body,bytes)
  assert.equal(empty.status,200)
  assert.equal(empty.headers['content-length'],'0')
  assert.equal((await get('/')).body.toString(),'Studio')
})

const pid='/detail/pid/123456.png',face='/detail/chars/Face_1-A.jpg',ready='/detail/ready'
const samples=[[pid,'image/png','frame'],[face,'image/jpeg','portrait'],['/practice.zip','application/zip','gallery']]
async function populate(put){
  for(const [path,,body] of samples.slice(0,2))await put('source-data'+path,body)
}

test('practice serves only local GET and HEAD requests with private response headers',async t=>{
  const {put,get,port}=await fixture(t)
  await populate(put)
  for(const [path,type,body] of samples){
    for(const method of ['GET','HEAD']){
      const result=await get(path,method)
      assert.equal(result.status,200)
      assert.equal(result.headers['content-type'],type)
      assert.equal(+result.headers['content-length'],body.length)
      assert.equal(result.headers['cache-control'],'no-store')
      assert.equal(result.headers['cross-origin-resource-policy'],'same-origin')
      assert.equal(result.body.toString(),method==='GET'?body:'')
    }
    assert.equal((await get(path,'GET','same-origin','localhost:'+port)).status,200)
  }
  for(const path of [pid,face,ready,'/practice.zip']){
    for(const site of [null,'none','same-site','cross-site'])
      assert.equal((await get(path,'HEAD',site)).status,404)
    for(const host of ['localhost:0','other.test:'+port,'127.0.0.2:'+port])
      assert.equal((await get(path,'HEAD','same-origin',host)).status,404)
    assert.equal((await get(path,'POST')).status,404)
  }
})

test('readiness requires both image folders, and only accepts HEAD',async t=>{
  const {root,get,put}=await fixture(t)
  const status=async()=> (await get(ready,'HEAD')).status
  assert.equal(await status(),404)
  await put('source-data'+pid,'frame')
  await mkdir(join(root,'source-data/detail/chars'))
  assert.equal(await status(),404)
  await put('source-data/detail/chars/notes.txt','notes')
  assert.equal(await status(),404)
  await put('source-data'+face,'portrait')
  const result=await get(ready,'HEAD')
  assert.equal(result.status,204)
  assert.equal(result.headers['cache-control'],'no-store')
  assert.equal((await get(ready)).status,404)
})

test('malformed paths and non-image filenames never serve private files',async t=>{
  const {put,get}=await fixture(t)
  await populate(put)
  for(const name of ['pid/abc.png','pid/123.jpg','pid/123.PNG','chars/face.png','chars/.hidden.jpg','other/123.png'])
    await put('source-data/detail/'+name,'private')
  for(const path of ['pid/abc.png','pid/123.jpg','pid/123.PNG','chars/face.png','chars/.hidden.jpg',
    'other/123.png','pid/../chars/Face_1-A.jpg','pid/%2e%2e/chars/Face_1-A.jpg',
    'pid/..\\chars\\Face_1-A.jpg','pid/%31%32%33%34%35%36.png','pid//123456.png','../gallery.zip']){
    const result=await get('/detail/'+path)
    assert.equal(result.status,404,path)
    assert.equal(result.headers['cache-control'],'no-store')
  }
})

test('normal mode never serves practice data even when present',async t=>{
  const {put,get}=await fixture(t,false)
  await populate(put)
  assert.equal((await get('/')).body.toString(),'Studio')
  for(const path of [pid,face,ready,'/practice.zip','/source-data/gallery.zip','/source-data'+pid])
    assert.equal((await get(path,'HEAD')).status,404)
})

test('linked directories cannot expose files through practice or static paths',async t=>{
  const {root,get,put}=await fixture(t)
  await put('source-data'+face,'portrait')
  await put('outside/123456.png','private')
  for(const alias of ['source-data/detail/pid','dist/alias']){
    const target=join(root,alias)
    await symlink(join(root,'outside'),target,process.platform==='win32'?'junction':'dir')
    try{
      assert.equal((await get(alias==='dist/alias'?'/alias/123456.png':pid)).status,404)
      assert.equal((await get(ready,'HEAD')).status,404)
    }finally{await unlink(target)}
  }
})
