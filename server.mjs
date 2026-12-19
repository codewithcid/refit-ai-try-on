import { createServer } from 'node:http'
import { constants } from 'node:fs'
import { lstat,open,readdir,realpath } from 'node:fs/promises'
import { extname,join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { pipeline } from 'node:stream/promises'
import { createGzip } from 'node:zlib'
const mime={'.glb':'model/gltf-binary','.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.woff2':'font/woff2','.png':'image/png','.svg':'image/svg+xml','.json':'application/json','.wasm':'application/wasm','.txt':'text/plain'}
mime['.webp']='image/webp'
mime['.jpg']=mime['.jpeg']='image/jpeg'
const port=Number(process.env.PORT||4173)
const practice=process.argv.includes('--practice')
const root=fileURLToPath(new URL('.',import.meta.url))
const names={pid:/^\d{1,45}\.png$/,chars:/^[\w-]{1,128}\.jpg$/}
// Paths have already passed their route's allowlist. Reject aliases and
// symlinks (including a Windows junction anywhere under the project root).
async function directPath(...parts){
  const file=join(root,...parts)
  if(await realpath(file)!==file)throw Error()
  return file
}
async function hasDetail(kind){
  const dir=await directPath('source-data','detail',kind)
  const entries=await readdir(dir,{withFileTypes:true})
  return entries.some(e=>e.isFile()&&names[kind].test(e.name))
}
async function sendLocal(req,res,path){
  const port=req.socket.localPort
  if(!practice||!['GET','HEAD'].includes(req.method)||
    !['127.0.0.1:'+port,'localhost:'+port].includes(req.headers.host)||
    req.headers['sec-fetch-site']!=='same-origin')throw Error()
  if(path==='detail/ready'){
    if(req.method!=='HEAD'||!(await Promise.all([hasDetail('pid'),hasDetail('chars')])).every(Boolean))throw Error()
    res.writeHead(204)
    return res.end()
  }
  const zip=path==='practice.zip'
  const parts=path.split('/'),[,kind,name]=parts
  if(!zip&&(parts.length!==3||parts[0]!=='detail'||!Object.hasOwn(names,kind)||!names[kind].test(name)))throw Error()
  const file=await directPath('source-data',zip?'gallery.zip':path)
  return sendFile(req,res,file,zip?'application/zip':kind==='pid'?'image/png':'image/jpeg',true)
}

// Stable asset URLs need revalidation after edits or a checkout. The weak
// validator uses filesystem metadata so a cache hit never reads the model.
async function sendFile(req,res,file,type,privateData=false){
  const info=await lstat(file,{bigint:true})
  const size=Number(info.size)
  if(!info.isFile()||!Number.isSafeInteger(size)||(privateData&&type==='application/zip'&&size>100*1024**2))throw Error()
  // Compress the large vision runtime in flight. Private inputs and image
  // assets never pass through this branch. A weak ETag covers both variants.
  const compressible=!privateData&&type==='application/wasm'&&size>65536
  const gzip=compressible&&req.headers['accept-encoding']?.split(',').some(value=>{
    const match=value.trim().match(/^gzip(?:\s*;\s*q\s*=\s*(0(?:\.\d{0,3})?|1(?:\.0{0,3})?))?$/i)
    return match && Number(match[1]??1)>0
  })
  if(compressible)res.setHeader('Vary','Accept-Encoding')
  if(!privateData){
    const tag='"'+[info.ino,info.size,info.mtimeNs,info.ctimeNs].map(n=>n.toString(36)).join('-')+'"'
    res.setHeader('Cache-Control','no-cache')
    res.setHeader('ETag','W/'+tag)
    const match=req.headers['if-none-match']
    if(match==='*'||match?.split(',').some(s=>s.trim().replace(/^W\//,'')===tag)){
      res.writeHead(304)
      return res.end()
    }
  }
  const headers={'Content-Type':type}
  if(gzip)headers['Content-Encoding']='gzip'
  else headers['Content-Length']=size
  const handle=await open(file,constants.O_RDONLY|(constants.O_NOFOLLOW??0))
  try{
    const current=await handle.stat({bigint:true})
    if(current.dev!==info.dev||current.ino!==info.ino||current.size!==info.size||current.mtimeNs!==info.mtimeNs)throw Error()
    if(res.destroyed)return
    if(req.method==='HEAD'||!size){
      res.writeHead(200,headers)
      return res.end()
    }
    // Most JS and CSS modules fit in a single read. Keep allocation bounded
    // and fall through to a stream if the filesystem returns a short read.
    if(size<=64*1024){
      const data=Buffer.allocUnsafe(size)
      if((await handle.read(data,0,size,0)).bytesRead===size){
        res.writeHead(200,headers)
        return res.end(data)
      }
    }
    res.writeHead(200,headers)
    // Stream models and images with backpressure, including concurrent loads.
    const stream=handle.createReadStream({start:0,end:size-1,highWaterMark:256*1024})
    if(gzip)await pipeline(stream,createGzip({level:1,chunkSize:65536}),res)
    else await pipeline(stream,res)
  }finally{await handle.close()}
}
const server=createServer(async(req,res)=>{
  try{
    if(!req.url.startsWith('/'))throw Error()
    const path = req.url.split('?')[0].slice(1)||'index.html'
    res.setHeader('X-Content-Type-Options','nosniff')
    if(path==='practice.zip'||path.startsWith('detail/')){
      res.setHeader('Cache-Control','no-store')
      res.setHeader('Cross-Origin-Resource-Policy','same-origin')
      return await sendLocal(req,res,path)
    }
    if(!['GET','HEAD'].includes(req.method)){
      res.writeHead(405,{'Cache-Control':'no-store',Allow:'GET, HEAD'})
      return res.end()
    }
    if(!path.split('/').every(part=>/^[\w-]+(?:\.[\w-]+)*$/.test(part)))throw Error()
    const file=await directPath('dist',path)
    res.setHeader('Permissions-Policy','camera=(self), microphone=()')
    return await sendFile(req,res,file,mime[extname(path).toLowerCase()]||'application/octet-stream')
  }catch{
    if(res.headersSent||res.destroyed)return res.destroy()
    res.removeHeader('ETag')
    res.writeHead(404,{'Cache-Control':'no-store'});res.end('Not found')
  }
})
server.listen(port,'127.0.0.1',()=>console.log('RE:FIT  http://127.0.0.1:'+server.address().port))

