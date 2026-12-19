import { createServer } from 'node:http'
import { constants } from 'node:fs'
import { lstat,open,readFile,readdir,realpath } from 'node:fs/promises'
import { extname,join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { pipeline } from 'node:stream/promises'
const mime={'.glb':'model/gltf-binary','.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.woff2':'font/woff2','.png':'image/png','.svg':'image/svg+xml','.json':'application/json','.wasm':'application/wasm','.txt':'text/plain'}
mime['.webp']='image/webp'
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
    if(req.method!=='HEAD'||!await hasDetail('pid')||!await hasDetail('chars'))throw Error()
    res.writeHead(204)
    return res.end()
  }
  const zip=path==='practice.zip'
  const parts=path.split('/'),[,kind,name]=parts
  if(!zip&&(parts.length!==3||parts[0]!=='detail'||!Object.hasOwn(names,kind)||!names[kind].test(name)))throw Error()
  const file=await directPath('source-data',zip?'gallery.zip':path)
  const info=await lstat(file)
  if(!info.isFile()||(zip&&info.size>100*1024**2))throw Error()
  const handle=await open(file,constants.O_RDONLY|(constants.O_NOFOLLOW??0))
  try{
    const {dev,ino,size}=await handle.stat()
    if(dev!==info.dev||ino!==info.ino||size!==info.size)throw Error()
    const type=zip?'application/zip':kind==='pid'?'image/png':'image/jpeg'
    res.writeHead(200,{'Content-Type':type,'Content-Length':size})
    if(req.method==='HEAD'||!size)return res.end()
    await pipeline(handle.createReadStream({end:size-1}),res)
  }finally{await handle.close()}
}
const server=createServer(async(req,res)=>{
  try{
    const path = req.url.split('?')[0].slice(1)||'index.html'
    if(path==='practice.zip'||path.startsWith('detail/')){
      res.setHeader('Cache-Control','no-store')
      res.setHeader('Cross-Origin-Resource-Policy','same-origin')
      res.setHeader('X-Content-Type-Options','nosniff')
      return await sendLocal(req,res,path)
    }
    if(!/^[\w./-]+$/.test(path)||path.includes('..'))throw Error()
    const file=await readFile(await directPath('dist',path))
    res.writeHead(200,{'Content-Type':mime[extname(path)]||'application/octet-stream','Cache-Control':'no-cache','Permissions-Policy':'camera=(self), microphone=()'})
    res.end(file)
  }catch{
    if(res.headersSent)return res.destroy()
    res.writeHead(404,{'Cache-Control':'no-store'});res.end('Not found')
  }
})
server.listen(port,'127.0.0.1',()=>console.log('RE:FIT  http://127.0.0.1:'+server.address().port))

