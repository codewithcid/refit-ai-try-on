// Front product shots don't contain the temple dimensions. Approximate a
// shallow wrap and infer a hinge at each edge of the processed alpha mask.
export function hinge(data,w,h,right){
 let score=0,level=.3,r=0,g=0,b=0
 const reach=Math.max(4,Math.round(w*.072))
 for(let y=Math.floor(h*.09);y<h*.52;y++){
   let weight=0,red=0,green=0,blue=0
   for(let x=0;x<reach;x++){
     const i=(y*w+(right?w-1-x:x))*4
     const a=(data[i+3]/255)**2*(1-x/reach)
     weight+=a;red+=a*data[i];green+=a*data[i+1];blue+=a*data[i+2]
   }
   const strength=weight*(1-Math.abs(y/h-.28))
   if(strength>score){
     score=strength;level=y/h;r=red/weight;g=green/weight;b=blue/weight
   }
 }
 return {level,colour:(Math.round(r)<<16)+(Math.round(g)<<8)+Math.round(b)}
}
export function uploadModel(T,item){
 const group=new T.Group(),rim=item.front,fit=item.fit
 const h=140*rim.height/rim.width
 const bridge=Math.max(-.026,Math.min(.026,(.305-rim.bridge)*h/140*.58))
 const texture=new T.CanvasTexture(rim)
 texture.colorSpace=T.SRGBColorSpace
 texture.anisotropy=4
 const geometry=new T.PlaneGeometry(140,h,64,4)
 const pos=geometry.attributes.position
 for(let i=0;i<pos.count;i++)pos.setZ(i,-.18*pos.getX(i)**2/140)
 geometry.computeVertexNormals()
 const front=new T.MeshBasicMaterial({map:texture,transparent:true,alphaTest:.008,depthWrite:false,toneMapped:false})
 const lightBias={value:0},exposure={value:1}
 group.userData.illuminate=({brightness,bias})=>{
   // Smooth changes in webcam exposure so skin highlights don't flicker on the rim.
   lightBias.value+=.35*(bias-lightBias.value)
   exposure.value+=.35*(brightness**2.2-exposure.value)
 }
 // Very small change in reflection as the wearer turns. Keep the source
 // texture dominant so pattern and lens tint survive the transition.
 front.onBeforeCompile=shader=>{
   shader.vertexShader='varying vec3 vGlare;\n'+shader.vertexShader.replace('#include <project_vertex>',`
     #include <project_vertex>
     vGlare=reflect(normalize(mvPosition.xyz),normalize(normalMatrix*normal));
   `)
   Object.assign(shader.uniforms,{lightBias,frameExposure:exposure})
   shader.fragmentShader='varying vec3 vGlare; uniform float lightBias,frameExposure;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
     outgoingLight*=frameExposure*max(.6,1.-(vMapUv.x-.5)*lightBias*.65);
     float light=1.0-smoothstep(0.0,.23,abs(vGlare.y+vGlare.x*.36-.2));
     outgoingLight=mix(outgoingLight,vec3(.82,.92,1.),.025*light*frameExposure);
     diffuseColor.a+=.026*light*(1.-diffuseColor.a);
     #include <opaque_fragment>
   `)
 }
 const face=new T.Mesh(geometry,front)
 face.renderOrder=2
 const frame=new T.Group()
 frame.add(face)
 // Layer only the opaque frame behind its silhouette for visible edge depth.
 const side=new T.MeshBasicMaterial({map:texture,color:0xaaa5a2,side:T.DoubleSide,alphaTest:.91,toneMapped:false})
 for(const z of [-.72,-1.45,-2.18]){
   const back=new T.Mesh(geometry,side)
   back.position.z=z;frame.add(back)
 }
 const pixels=rim.getContext('2d').getImageData(0,0,rim.width,rim.height)
 const thickness=rim.rimDepth>.092?1.64:.9
 for(const sign of [-1,1]){
   const {level,colour}=hinge(pixels.data,rim.width,rim.height,sign>0)
   const y=(.5-level)*h
   const rail=new T.CatmullRomCurve3([[67,y,-6.1],[69,y,-13],[69,y,-57],[68,y-3,-95],[65,y-25,-133]].map(([x,y,z])=>new T.Vector3(sign*x,y,z)))
   const arm=new T.Mesh(new T.TubeGeometry(rail,40,thickness,10,false),new T.MeshStandardMaterial({color:colour,roughness:.3,metalness:thickness<1?.72:.1}))
   frame.add(arm)
 }
 frame.position.set(fit.shift*1.4,-fit.height*1.4-bridge*140,0)
 frame.rotation.z=-fit.angle*Math.PI/180
 group.add(frame)
 return group
}
