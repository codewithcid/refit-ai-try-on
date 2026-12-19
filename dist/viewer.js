import {outline,points} from './engine.js'
import {modal,esc,btn} from './ui.js'
const shades={Ink:0x182138,Brushed:0xb48d58,Olive:0x414535,Honey:0x99451a,Carbon:0x1b1b1d,Sky:0x316d87,Crystal:0x887e77,Clay:0x914c38,Gunmetal:0x484750,Cocoa:0x521f12,Jade:0x1e5b4a,Espresso:0x39170c,Gold:0xcd9d55,Sand:0x997557}
export function model(T,frame){
 const group=new T.Group()
 const w=frame.width,h=frame.height,half=w/2+10,side=half+w/2
 const metal=/gold|metal/i.test(frame.colour)
 const acetate=new T.MeshPhysicalMaterial({color:shades[frame.colour.split(' ')[0]]??0x211a16,metalness:metal?.84:.06,roughness:metal?.25:.19,clearcoat:.88,clearcoatRoughness:.13})
 const brass=new T.MeshStandardMaterial({color:0xdfbd79,metalness:.87,roughness:.23})
 const glass=new T.MeshPhysicalMaterial({color:0xb9d1dc,roughness:.09,transparent:true,opacity:.16,side:T.DoubleSide,depthWrite:false,clearcoat:1})
 const pad=new T.MeshPhysicalMaterial({color:0xddddcc,transparent:true,opacity:.8})
 function put(geo,mat,x=0,y=0,z=0){
   const mesh=new T.Mesh(geo,mat);mesh.position.set(x,y,z);group.add(mesh);return mesh
 }
 function wire(coords,rad,mat){
   return put(new T.TubeGeometry(new T.CatmullRomCurve3(coords.map(p=>new T.Vector3(...p))),48,rad,14,false),mat)
 }
 const rad=frame.radii||outline(frame)
 const curve=points(rad).filter((_,i)=>i%2===0)
 for(const s of [-1,1]){
   const pts=curve.map(([x,y])=>new T.Vector2(x*s,-y))
   const outer=pts.map(p=>p.clone().multiplyScalar(1+(metal?1.2:3.4)/p.length()))
   const rim=new T.Shape(outer)
   rim.holes.push(new T.Path([...pts].reverse()))
   const depth=metal?1.8:3.8
   const geo=new T.ExtrudeGeometry(rim,{steps:1,depth,bevelEnabled:true,bevelThickness:metal?.25:.48,bevelSize:metal?.24:.48,bevelSegments:4})
   put(geo,acetate,s*half,0,-depth/2)
   put(new T.ShapeGeometry(new T.Shape(pts)),glass,s*half)
   const hy=h*.21
   const hingeX=side+(metal?2:3.6)
   put(new T.RoundedBoxGeometry(10,metal?3.5:6.6,depth+.5,3,1),acetate,s*(side+.65),hy)
   put(new T.RoundedBoxGeometry(3.3,4.2,8,3,.7),brass,s*hingeX,hy,-4.7)
   for(const off of [0,2.25])put(new T.SphereGeometry(.71,12,10),brass,s*(side+off+.35),hy,depth/2+.25)
   wire([[hingeX*s,hy,-6],[s*(hingeX+1),hy,-39],[s*(hingeX+.5),hy-.5,-86],[s*(hingeX-1),hy-2,-102]],metal?.88:1.8,acetate)
   if(!metal)put(new T.RoundedBoxGeometry(3.8,5.6,30,4,1.8),acetate,s*(hingeX+.55),hy,-23)
   put(new T.RoundedBoxGeometry(4.1,metal?2.4:5.7,1.1,2,.45),brass,s*(hingeX+.4),hy,-13)
   wire([[s*hingeX,hy-.6,-90],[s*(hingeX-1),hy-2,-102],[s*(hingeX-3),hy-8,-117],[s*(hingeX-8),hy-23,-136]],2.05,acetate)
   put(new T.SphereGeometry(2.04,14,10),acetate,s*(hingeX-8),hy-23,-136)
   if(frame.adjustable){
     wire([[s*11,1,0],[s*11,-2,-6],[s*9,-3,-8]],.58,brass)
     put(new T.SphereGeometry(1,16,12),pad,s*9,-4,-9).scale.set(1.6,5,2.4)
   }
 }
 wire([[-12,4,0],[-7,6.5,1],[0,7.5,1.7],[7,6.5,1],[12,4,0]],metal?1.28:2.32,acetate)
 return group
}
// Sienna's polished inner edges describe the two openings in GLB metres.
// Build faintly curved inserts from those contours for the studio lights.
function addLenses(T,scene){
 let edge
 scene.traverse(o=>{if(o.material?.name==='Polished acetate edge')edge=o})
 if(!edge)return
 const points=edge.geometry.attributes.position
 const clear=new T.MeshPhysicalMaterial({color:0xdceaf2,transparent:true,opacity:.035,
    roughness:.13,metalness:0,depthWrite:false,side:T.DoubleSide})
 clear.onBeforeCompile=shader=>{
   shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
     vec3 reflection = reflect(-normalize(vViewPosition),normal);
     float strip = 1.0 - smoothstep(0.05,0.17,abs(reflection.y + 0.32 * reflection.x - 0.28));
     float edgeGlow = pow(1.0 - abs(dot(normal,normalize(vViewPosition))),2.0);
     diffuseColor.a += 0.086 * strip + 0.18 * edgeGlow;
     outgoingLight = mix(outgoingLight, vec3(0.78,0.89,1.0), strip*0.55);
     #include <opaque_fragment>
   `)
 }
 for(const side of [-1,1]){
   const cx=side*.034,cy=.021
   const rim=Array(120).fill(null)
   for(let i=0;i<points.count;i++){
     const x=points.getX(i),y=points.getY(i)
     if(x*side<0)continue
     const angle=Math.atan2(y-cy,x-cx)
     const slot=(Math.round(angle*rim.length/(2*Math.PI))+rim.length)%rim.length
     const error=Math.abs(Math.sin(angle-slot*2*Math.PI/rim.length))
     if(!rim[slot]||error<rim[slot].error)rim[slot]={x,y,error}
   }
   const contour=rim.filter(Boolean).map(({x,y})=>new T.Vector2(x,y))
   if(contour.length<60)continue
   const geometry=new T.ShapeGeometry(new T.Shape(contour))
   const {position,normal}=geometry.attributes
   for(let i=0;i<position.count;i++){
     const x=position.getX(i),y=position.getY(i)
     position.setZ(i,.0816-.9*x*x)
     const n=new T.Vector3(1.8*x+5*(x-cx),6*(y-cy),1).normalize()
     normal.setXYZ(i,n.x,n.y,n.z)
   }
   const lens=new T.Mesh(geometry,clear)
   lens.name='Clear lens'
   edge.add(lens)
 }
}
export async function readModel(bytes,sienna=false){
 const T=await import('./assets/three.js')
 const manager=new T.LoadingManager()
 manager.setURLModifier(url=>{
  if(url.startsWith('blob:')||url.startsWith('data:'))return url
  throw Error('External files are disabled. Embed textures in the GLB.')
 })
 const {scene}=await new T.GLTFLoader(manager).parseAsync(bytes,'')
 if(sienna)addLenses(T,scene)
 const box=new T.Box3().setFromObject(scene,true)
 const size=box.getSize(new T.Vector3()),c=box.getCenter(new T.Vector3())
 const longest=Math.max(size.x,size.y,size.z)
 if(!Number.isFinite(longest)||longest<=0)throw Error('Empty mesh')
 const pivot=new T.Group()
 scene.position.sub(c);pivot.add(scene);pivot.scale.setScalar(142/longest)
 return pivot
}
export function disposeFrame(glasses){
 glasses.removeFromParent()
 const materials=new Set()
 glasses.traverse(o=>{
   o.geometry?.dispose()
   for(const mat of [o.material].flat().filter(Boolean))materials.add(mat)
 })
 for(const mat of materials){
   for(const texture of Object.values(mat))if(texture?.isTexture)texture.dispose()
   mat.dispose()
 }
}
export function mountFrame(host,frame,onReady){
 let ended=false,teardown
 const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches
 const start=async()=>{
   try{
    const T=await import('./assets/three.js')
    if(ended||!host.isConnected)return
    const renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'})
    renderer.setPixelRatio(Math.min(window.devicePixelRatio,2))
    renderer.toneMapping=T.ACESFilmicToneMapping
    renderer.toneMappingExposure=1.26
    const canvas=renderer.domElement,scene=new T.Scene(),camera=new T.PerspectiveCamera(24,1,1,1500)
    const env=new T.RoomEnvironment(),gen=new T.PMREMGenerator(renderer),room=gen.fromScene(env,.02)
    scene.environment=room.texture;env.dispose();gen.dispose()
    const light=new T.DirectionalLight(0xffeee1,2.1);light.position.set(90,120,120)
    const fill=new T.DirectionalLight(0xcadfff,1.45);fill.position.set(-75,52,-75)
    scene.add(light,fill,new T.HemisphereLight(0xffffff,0x9b8476,1.35))
    const glasses=frame.external||model(T,frame)
    scene.add(glasses);host.replaceChildren(canvas)
    let drag=null,raf,yaw=reduce?-.42:-1.14,pitch=.29,goal=-.42,elevation=.29,active=true,lifted=false
    function resize(){
      if(lifted)return
      const w=host.clientWidth,h=host.clientHeight
      if(!w||!h)return
      renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()
      draw()
    }
    function draw(){
      if(ended||!active||lifted)return
      cancelAnimationFrame(raf)
      yaw+=(goal-yaw)*(reduce?1:.12);pitch+=(elevation-pitch)*(reduce?1:.15)
      glasses.rotation.set(pitch,yaw,0,'YXZ')
      const b=new T.Box3().setFromObject(glasses,true),center=b.getCenter(new T.Vector3()),dim=b.getSize(new T.Vector3())
      const dist=Math.max(69,dim.y,dim.x/camera.aspect)*2.85+dim.z*.52
      camera.position.set(center.x,center.y,center.z+dist);camera.lookAt(center)
      renderer.render(scene,camera)
      if(Math.abs(goal-yaw)+Math.abs(elevation-pitch)>.001)raf=requestAnimationFrame(draw)
    }
    if(!host.closest('.tryDock,.passLaunch')){
    host.onpointerdown=e=>{drag=[e.clientX,e.clientY,goal,elevation];host.setPointerCapture(e.pointerId)}
    host.onpointermove=e=>{
      if(!drag)return
      goal=drag[2]+(e.clientX-drag[0])*.011
      elevation=Math.max(-.78,Math.min(.82,drag[3]+(e.clientY-drag[1])*.006))
      draw()
    }
    host.onlostpointercapture=host.onpointerup=host.onpointercancel=()=>{drag=null}
    const reset=()=>{goal=-.42;elevation=.29;draw()}
    host.ondblclick=reset
    host.onkeydown=e=>{
      if(['ArrowLeft','ArrowRight','Home'].includes(e.key)){e.preventDefault();if(e.key==='Home')reset();else{goal+=e.key==='ArrowLeft'?-.32:.32;draw()}}
    }
    host.parentElement.querySelector('.resetModel').onclick=reset
    }
    const ro=new ResizeObserver(resize);ro.observe(host)
    const io=new IntersectionObserver(entries=>{active=entries[0].isIntersecting;if(active)resize()});io.observe(host)
    resize()
    onReady?.(()=>{
      lifted=true
      cancelAnimationFrame(raf)
      const originalCamera=camera.clone(),ratio=renderer.getPixelRatio()
      return {T,renderer,scene,glasses,camera,canvas,restore(){
        if(ended)return
        glasses.visible=true
        host.replaceChildren(canvas)
        camera.copy(originalCamera)
        renderer.setPixelRatio(ratio)
        lifted=false
        resize()
      }}
    })
    teardown=()=>{
      cancelAnimationFrame(raf);ro.disconnect();io.disconnect()
      disposeFrame(glasses)
      room.dispose();renderer.dispose();renderer.forceContextLoss()
      host.onpointerdown=host.onpointermove=host.onpointerup=host.onpointercancel=host.onlostpointercapture=host.ondblclick=host.onkeydown=null
    }
   }catch(e){
    if(ended)return
    host.innerHTML=frame.external?'Enable WebGL to see this model.':'<svg viewBox="-89 -37 178 74" width="88%" aria-label="Front elevation">'+[-1,1].map(s=>'<polygon transform="translate('+s*(frame.width/2+10)+' 0) scale('+s+' 1)" fill="#bdd2de42" stroke="#211d1c" stroke-width="3" points="'+points(frame.radii||outline(frame)).join(' ')+'"/>').join('')+'<path d="M-11 -4 Q0 -11 11 -4" fill="none" stroke="#211d1c" stroke-width="3"/></svg>'
    onReady?.(null)
    const note=host.parentElement.querySelector('.spinNote')
    if(note){
      note.textContent='Front view · 3D unavailable in this browser'
      host.parentElement.querySelector('.resetModel').hidden=true
    }
   }
 }
 const lazy=new IntersectionObserver(([v])=>{if(v.isIntersecting){lazy.disconnect();start()}},{rootMargin:'220px'})
 lazy.observe(host)
 return ()=>{ended=true;lazy.disconnect();teardown?.()}
}
export const stage=()=>'<div class="displayStage"><div class="model" tabindex="0" aria-label="3D frame. Drag or use left and right keys to rotate."><span>Preparing frame…</span></div><div class="modelBar"><span class="spinNote">Drag to rotate</span><button class="resetModel">Reset view</button></div></div>'
export function preview(frame){
 const d=document.querySelector('dialog')
 d.classList.add('frameDialog')
 modal(esc(frame.name),stage()+'<p class="small">'+esc(frame.colour)+' · '+frame.width+' × '+frame.height+' mm opening. Illustrative bridge and temples. Use the outline for comparison.</p>')
 const dispose=mountFrame(d.querySelector('.model'),frame)
 d.addEventListener('close',()=>{dispose();d.classList.remove('frameDialog')},{once:true})
}


