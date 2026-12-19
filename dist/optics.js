const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
export const canvas=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h})

// Estimate the camera's edge spread at native resolution. Compare first
// and second differences near the eyes, avoiding the flat background.
export function edgeSpread(data,w,h){
 let contrast=0,bend=0
 for(let y=0;y<h;y++)for(let x=1;x<w-1;x++){
   const i=4*(y*w+x)+1
   const before=data[i]-data[i-4],after=data[i+4]-data[i]
   contrast+=before*before+after*after
   bend+=(after-before)**2
 }
 if(contrast<w*h*10||!bend)return .65
 return clamp(.5*Math.sqrt(contrast/bend),.35,2.4)
}
export function focus(source,p,c){
 const w=clamp(Math.round(p.width*.68),32,460),h=Math.ceil(w/5)
 if(c.width!==w||c.height!==h){c.width=w;c.height=h}
 const g=c.getContext('2d',{willReadFrequently:true})
 g.drawImage(source,Math.round(p.x-w/2),Math.round(p.y-h*.65),w,h,0,0,w,h)
 return edgeSpread(g.getImageData(0,0,w,h).data,w,h)
}

// Sample the cheeks, not the background, to approximate the direction and
// intensity of the key light. No face samples leave the renderer.
export function illumination(source,p,tiny=canvas(32,16)){
 const g=tiny.getContext('2d',{willReadFrequently:true})
 g.drawImage(source,p.x-p.width*.42,p.y-p.width*.07,p.width*.84,p.width*.32,0,0,32,16)
 const data=g.getImageData(0,0,32,16).data
 function mean(x){
   let sum=0
   for(let i=0;i<9;i++)for(let j=7;j<15;j++){
     const k=((i+x)+j*32)*4
     sum+=data[k]*.22+data[k+1]*.69+data[k+2]*.09
   }
   return sum/72
 }
 const l=mean(2),r=mean(21)
 return {bias:clamp((l-r)/85,-1,1),brightness:clamp(.68+(l+r)/940,.72,1.08)}
}

// Invert a perspective projection on a shallow curved front. Work in units
// of frame width. The bridge stays fixed at (0,0) through yaw and pitch.
export function projection(yaw,pitch,depth){
 const sy=Math.sin(yaw),cy=Math.cos(yaw),sp=Math.sin(pitch),cp=Math.cos(pitch)
 return (x,y,out)=>{
   const z=-.18*x*x
   const denom=1-((sy/cy)*x+y*sp)/(depth*cp)
   const k=(1-z/(cy*cp*depth))/denom
   out[0]=(x*k-z*sy)/cy
   out[1]=(y*k+sp*(out[0]*sy-z*cy))/cp
   return out
 }
}
function surface(image,size,p,light){
 const w=Math.ceil(size),h=Math.round(w*image.height/image.width)
 const flat=canvas(w,h),g=flat.getContext('2d',{willReadFrequently:true})
 g.imageSmoothingQuality='high'
 g.drawImage(image,0,0,w,h)
 const input=g.getImageData(0,0,w,h).data
 const pad=Math.ceil(.09*w),result=canvas(w+2*pad,h+2*pad),ctx=result.getContext('2d')
 const dst=ctx.createImageData(result.width,result.height),out=dst.data
 const unproject=projection(p.yaw,p.pitch*.68,clamp(p.focal/p.width,2.4,9))
 const uv=[0,0]
 for(let y=0;y<result.height;y++){
   const v=(y-pad+.5-h*.5)/w
   for(let x=0;x<result.width;x++){
     const u=(x-pad+.5)/w-.5
     unproject(u,v,uv)
     const sx=(uv[0]+.5)*w-.5,sy=uv[1]*w+.5*h-.5
     if(sx<0||sy<0||sx>=w-1||sy>=h-1)continue
     const ix=sx|0,iy=sy|0,a=sx-ix,b=sy-iy
     const k=(iy*w+ix)*4,l=k+4*w
     const tl=input[k+3]*(1-a)*(1-b),tr=input[k+7]*a*(1-b)
     const bl=input[l+3]*(1-a)*b,br=input[l+7]*a*b
     const alpha=tl+tr+bl+br
     if(alpha<.5)continue
     const pos=(y*result.width+x)*4
     const shade=light.brightness*(1-u*light.bias*.36)
     for(let c=0;c<3;c++){
       const value=(input[k+c]*tl+input[k+4+c]*tr+input[l+c]*bl+input[l+4+c]*br)/alpha
       out[pos+c]=value*shade
     }
     out[pos+3]=alpha
   }
 }
 ctx.putImageData(dst,0,0)
 return result
}

export const defaults=()=>({size:100,height:0,shift:0,angle:0})
export function render(source,pose,rim,adjust,original=false,full=false){
 const crop=full?source.width:Math.min(source.width,source.height,pose.width*1.98)
 const x=full?0:clamp(pose.x-crop*.5,0,source.width-crop)
 const y=full?0:clamp(pose.y-crop*.43,0,source.height-crop)
 const side=full?source.width:920
 const out=canvas(side,full?source.height:side),g=out.getContext('2d')
 g.imageSmoothingQuality='high'
 g.drawImage(source,x,y,crop,full?source.height:crop,0,0,out.width,out.height)
 if(original)return out
 const scale=side/crop,w=pose.width*scale*adjust.size/100
 const {light}=pose
 const layer=surface(rim,w,pose,light)
 const elevation=rim.bridge?clamp((.305-rim.bridge)*rim.height/rim.width*.58,-.026,.026):0
 g.translate((pose.x-x)*scale,(pose.y-y)*scale)
 g.rotate(-pose.roll+adjust.angle*Math.PI/180)
 g.translate(w*adjust.shift/100,w*(adjust.height/100+elevation))
 const left=-layer.width/2,top=-layer.height/2
 // Soft cast shadow separate from the tighter contact at the pads.
 const shadow=canvas(layer.width,layer.height),s=shadow.getContext('2d')
 s.drawImage(layer,0,0)
 s.globalCompositeOperation='source-in'
 s.fillStyle='rgba(42,23,18,.32)'
 s.fillRect(0,0,shadow.width,shadow.height)
 g.save()
 if('filter' in g){
   g.filter='blur('+Math.max(.8,w*.011)+'px)'
   g.drawImage(shadow,left+w*light.bias*.016,top+w*.019)
 }
 g.restore()
 g.shadowColor='rgba(34,18,14,.32)'
 g.shadowBlur=Math.max(.5,w*.005)
 g.shadowOffsetX=w*light.bias*.004
 g.shadowOffsetY=w*.004
 // Match the optical edges to the amount of portrait upscaling.
 const blur=clamp(Math.hypot((scale-1)*.26,(pose.focus||.4)*scale*.65),.18,Math.min(2.5,w*.005))
 if(blur>.3)g.filter='blur('+blur+'px)'
 g.drawImage(layer,left,top)
 return out
}
