import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
const mime={'.glb':'model/gltf-binary','.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.woff2':'font/woff2','.png':'image/png','.svg':'image/svg+xml','.json':'application/json','.wasm':'application/wasm','.txt':'text/plain'}
mime['.webp']='image/webp'
const port=Number(process.env.PORT||4173)
createServer(async(req,res)=>{
  try{
    const path = req.url.split('?')[0].slice(1)||'index.html'
    if(!/^[\w./-]+$/.test(path)||path.includes('..'))throw Error()
    const file=await readFile(new URL('./dist/'+path,import.meta.url))
    res.writeHead(200,{'Content-Type':mime[extname(path)]||'application/octet-stream','Cache-Control':'no-cache','Permissions-Policy':'camera=(self), microphone=()'})
    res.end(file)
  }catch{res.writeHead(404);res.end('Not found')}
}).listen(port,'127.0.0.1',()=>console.log('RE:FIT  http://127.0.0.1:'+port))

