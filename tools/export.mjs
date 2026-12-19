import * as Three from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {GLTFExporter} from 'three/examples/jsm/exporters/GLTFExporter.js'
import {model} from '../dist/viewer.js'
import fs from 'node:fs'
globalThis.FileReader=class{readAsArrayBuffer(blob){blob.arrayBuffer().then(result=>{this.result=result;this.onloadend?.({target:this})})}}
const f=JSON.parse(fs.readFileSync('../dist/catalogue.json','utf8').replace(/^\uFEFF/,''))[0]
const mesh=model({...Three,RoundedBoxGeometry},f)
mesh.name='Orion Ink'
mesh.scale.setScalar(.001)
const box=new Three.Box3().setFromObject(mesh,true),center=box.getCenter(new Three.Vector3())
mesh.position.set(-center.x,-box.min.y,-center.z)
const glb=await new GLTFExporter().parseAsync(mesh,{binary:true})
fs.mkdirSync('generated',{recursive:true})
fs.writeFileSync('generated/Orion-Ink.glb',Buffer.from(glb))
console.log('dimensions mm',box.getSize(new Three.Vector3()).multiplyScalar(1000))
