// Run inside tools after npm install. Exports illustrative GLBs and standalone SVGs.
import * as Three from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {GLTFExporter} from 'three/examples/jsm/exporters/GLTFExporter.js'
import {model} from '../dist/viewer.js'
import {glyph,chip,flight,stamp,securityLines} from '../dist/insignia.js'
import icons from '../dist/icons.js'
import {icon} from '../dist/ui.js'
import fs from 'node:fs'
globalThis.FileReader=class{readAsArrayBuffer(blob){blob.arrayBuffer().then(result=>{this.result=result;this.onloadend?.({target:this})})}}
const root='../design/'
for(const name of ['frames','icons','icons/passport','icons/utility'])fs.mkdirSync(root+name,{recursive:true})
const frames=JSON.parse(fs.readFileSync('../dist/catalogue.json','utf8').replace(/^\uFEFF/,''))
for(const f of frames){
 const mesh=model({...Three,RoundedBoxGeometry},f)
 mesh.name=f.name+' · '+f.colour
 mesh.scale.setScalar(.001)
 const box=new Three.Box3().setFromObject(mesh,true),center=box.getCenter(new Three.Vector3())
 mesh.position.set(-center.x,-box.min.y,-center.z)
 const glb=await new GLTFExporter().parseAsync(mesh,{binary:true})
 fs.writeFileSync(root+'frames/'+f.id+'-'+f.name.replace(/[^A-Za-z0-9]+/g,'-')+'.glb',Buffer.from(glb))
}
fs.copyFileSync('../dist/assets/sienna.glb',root+'frames/Sienna.glb')
function svg(name,data,colour='#142638'){
 const s=data.replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" color="'+colour+'" ').replaceAll('<text ','<text font-size="13" font-family="Arial,sans-serif" font-weight="700" letter-spacing="2" stroke="none" fill="currentColor" ')
 fs.writeFileSync(root+'icons/'+name+'.svg',s)
}
for(const k of ['all','fav','fit','lens','stack','export','arrow','camera'])svg('passport/'+k,glyph(k,72))
for(const [k,v] of Object.entries({chip,flight,securityLines}))svg('passport/'+k,v)
for(const [i,k] of ['favourite','fitcheck','reframe'].entries())svg('passport/stamp-'+k,stamp(i),['#a33b28','#1f6280','#21705d'][i])
for(const k of Object.keys(icons))svg('utility/'+k,icon(k,72))
fs.copyFileSync('../dist/assets/Lucide-LICENSE.txt',root+'icons/utility/Lucide-LICENSE.txt')
fs.copyFileSync('../dist/assets/mark.svg',root+'icons/mark.svg')
console.log('GLBs',frames.length+1,'utility icons',Object.keys(icons).length)
