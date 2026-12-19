import {chromium} from 'playwright-core'
import {mkdirSync,writeFileSync} from 'node:fs'
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
const page=await browser.newPage({viewport:{width:1040,height:650}})
const dest='../dist/assets/frames'
mkdirSync(dest,{recursive:true})
try{
 await page.goto('http://127.0.0.1:4173/')
 await page.evaluate(async()=>{
   const T=await import('./assets/three.js')
   const {model,readModel}=await import('./viewer.js')
   const r=new T.WebGLRenderer({alpha:true,antialias:true})
   r.setSize(560,250,false)
   r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1.05
   const s=new T.Scene(),cam=new T.PerspectiveCamera(20,560/250,1,1500)
   const env=new T.PMREMGenerator(r).fromScene(new T.RoomEnvironment(),.02)
   s.environment=env.texture
   const a=new T.DirectionalLight(0xffeee1,2.2),b=new T.DirectionalLight(0xeaefff,1.25)
   a.position.set(90,110,130);b.position.set(-70,48,-70)
   s.add(a,b,new T.HemisphereLight(0xffffff,0xa79988,1.2))
   const items=await fetch('catalogue.json').then(r=>r.json())
   const sienna=await readModel(await fetch('assets/sienna.glb').then(r=>r.arrayBuffer()),true)
   window.renderFrame=i=>{
     const mesh=i===0?sienna:model(T,items[i-1])
     mesh.rotation.set(.20,-.31,0,'YXZ')
     s.add(mesh)
     const box=new T.Box3().setFromObject(mesh,true),center=box.getCenter(new T.Vector3()),size=box.getSize(new T.Vector3())
     cam.position.copy(center);cam.position.z+=size.x*1.28+size.z*.45
     cam.lookAt(center)
     r.render(s,cam)
     s.remove(mesh)
     return [i===0?'sienna':items[i-1].id,r.domElement.toDataURL('image/webp',.96).split(',')[1]]
   }
 })
 for(let i=0;i<15;i++){
   const [id,data]=await page.evaluate(i=>window.renderFrame(i),i)
   writeFileSync(dest+'/'+id+'.webp',Buffer.from(data,'base64'))
 }
 await page.evaluate(()=>{
   document.body.innerHTML='<div style="display:grid;grid-template-columns:1fr 1fr;background:#e8e6df">'+['profile','still','duet','muse'].map(n=>'<img src="assets/'+n+'.png" style="width:100%;height:240px;object-fit:cover">').join('')+'</div><div style="display:flex;background:#f5f2ed">'+['sienna','RF-101','RF-102','RF-103','RF-104'].map(n=>'<img style="width:20%" src="assets/frames/'+n+'.webp">').join('')+'</div>'
 })
 await page.waitForTimeout(400)
 await page.screenshot({path:'frame-preview.png'})
}finally{await browser.close()}
