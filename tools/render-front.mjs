import {chromium} from 'playwright-core'
import {mkdirSync,writeFileSync} from 'node:fs'
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
const page=await browser.newPage({viewport:{width:1040,height:650}})
const dest='../dist/assets/front'
mkdirSync(dest,{recursive:true})
try{
 await page.goto('http://127.0.0.1:4173/')
 await page.evaluate(async()=>{
   const T=await import('./assets/three.js')
   const {model,readModel}=await import('./viewer.js')
   const r=new T.WebGLRenderer({alpha:true,antialias:true})
   r.setSize(1200,600,false)
   r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1.05
   const s=new T.Scene()
   const env=new T.PMREMGenerator(r).fromScene(new T.RoomEnvironment(),.02)
   s.environment=env.texture
   const a=new T.DirectionalLight(0xffeee1,2.2),b=new T.DirectionalLight(0xeaefff,1.25)
   a.position.set(90,110,130);b.position.set(-70,48,-70)
   s.add(a,b,new T.HemisphereLight(0xffffff,0xa79988,1.2))
   const items=await fetch('catalogue.json').then(r=>r.json())
   const sienna=await readModel(await fetch('assets/sienna.glb').then(r=>r.arrayBuffer()),true)
   window.renderFrame=i=>{
     const mesh=i===0?sienna:model(T,items[i-1])
     // Keep the complete rim, exclude the temples behind the face plane.
     const box=new T.Box3().setFromObject(mesh,true)
     const z=box.max.z,cy=i===0?(box.min.y+box.max.y)/2:0
     const span=(box.max.x-box.min.x)*1.01
     const camera=new T.PerspectiveCamera(360/Math.PI*Math.atan(span/1200),2,1,313)
     camera.position.set(0,cy,z+300)
     s.add(mesh)
     r.render(s,camera)
     s.remove(mesh)
     return [i===0?'sienna':items[i-1].id,r.domElement.toDataURL('image/webp',.98).split(',')[1]]
   }
 })
 for(let i=0;i<15;i++){
   const [id,data]=await page.evaluate(i=>window.renderFrame(i),i)
   writeFileSync(dest+'/'+id+'.webp',Buffer.from(data,'base64'))
 }
}finally{await browser.close()}
