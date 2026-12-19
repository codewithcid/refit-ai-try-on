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
// A low-resolution light probe from the background on either side.
// Mirror the surroundings across each lens, using the same horizon for both.
function lightProbe(source,p){
 const sample=canvas(48,16),g=sample.getContext('2d',{willReadFrequently:true})
 // Exclude the face itself. In close-ups fall back to a soft studio light.
 const h=Math.min(source.height,Math.max(p.y+p.width*.55,p.width*.65))
 const left=p.x-p.width*.72,right=p.x+p.width*.72
 const sky=g.createLinearGradient(0,0,0,16)
 sky.addColorStop(0,'#dceafb');sky.addColorStop(1,'#282b30')
 g.fillStyle=sky;g.fillRect(0,0,48,16)
 g.imageSmoothingQuality='high'
 if(left>p.width*.1)g.drawImage(source,0,0,left,h,0,0,24,16)
 if(source.width-right>p.width*.1)g.drawImage(source,right,0,source.width-right,h,24,0,24,16)
 const data=g.getImageData(0,0,48,16).data
 // Blend the two light samples through the centre of the reflection.
 for(let row=0;row<16;row++)for(let col=19;col<29;col++)for(let c=0;c<3;c++){
   const start=(row*48+18)*4+c
   const t=(col-18)/11
   data[(row*48+col)*4+c]=data[start]*(1-t)+data[start+44]*t
 }
 const cs=Math.cos(p.roll),sn=Math.sin(p.roll)
 return (u,v,rgb)=>{
   const a=u-Math.sign(u)*.25
   const x=clamp(23.5-76*(a*cs+v*sn+p.yaw*.22+u*.105),0,46.99)
   const y=clamp(9+48*(v*cs-a*sn+a*a*.94+p.pitch*.12),0,14.99)
   const dx=x-(x|0),dy=y-(y|0),i=((y|0)*48+(x|0))*4
   for(let c=0;c<3;c++){
     const k=i+c
     rgb[c]=(data[k]*(1-dx)+data[k+4]*dx)*(1-dy)+(data[k+192]*(1-dx)+data[k+196]*dx)*dy
   }
   return clamp((14-y)/8,0,1)
 }
}
function surface(image,size,p,light,probe){
 const w=Math.ceil(size),h=Math.round(w*image.height/image.width)
 const flat=canvas(w,h),g=flat.getContext('2d',{willReadFrequently:true})
 g.imageSmoothingQuality='high'
 g.drawImage(image,0,0,w,h)
 const input=g.getImageData(0,0,w,h).data
 const pad=Math.ceil(.09*w),result=canvas(w+2*pad,h+2*pad),ctx=result.getContext('2d')
 const dst=ctx.createImageData(result.width,result.height),out=dst.data
 const unproject=projection(p.yaw,p.pitch*.68,clamp(p.focal/p.width,2.4,9))
 const uv=[0,0],rgb=[0,0,0],tint=image.tinted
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
     // Only the translucent glass takes the environment reflection.
     // Feather the transition so opaque acetate and metal keep their finish.
     const glass=tint?clamp((alpha-95)/35,0,1)*clamp((255-alpha)/25,0,1)
                     :clamp((alpha-3)/5,0,1)*clamp((60-alpha)/18,0,1)
     const sky=glass?probe(uv[0],uv[1],rgb):0
     const reflection=glass*(tint?.028+.21*sky:.005+.052*sky)
     const opacity=alpha/255
     const base=tint?opacity+(1-opacity)*glass*.34:opacity
     const total=base+(1-base)*reflection
     for(let c=0;c<3;c++){
       const value=(input[k+c]*tl+input[k+4+c]*tr+input[l+c]*bl+input[l+4+c]*br)/alpha
       // Studio product photos are backlit by white. The face behind a
       // tinted lens returns considerably less light.
       const colour=value*shade*(1-(tint?.51:.19)*glass)
       out[pos+c]=(colour*base*(1-reflection)+rgb[c]*reflection)/total
     }
     out[pos+3]=total*255
   }
 }
 ctx.putImageData(dst,0,0)
 return result
}

export const defaults=()=>({size:100,height:0,shift:0,angle:0})
// Project the near hinge through the same curved surface as the front.
// The hidden arm lies behind the head. Fade the visible one at the temple.
function temple(g,p,rim,w,fit,elevation){
 if(!p.temples||!rim.hinges||Math.abs(p.yaw)<.055)return
 const sign=p.yaw<0?1:-1,side=sign===1?1:0
 if(!rim.hinges[side]||!p.temples[side])return
 const [tx,ty]=p.temples[side],{level,colour,depth}=rim.hinges[side]
 const cy=Math.cos(p.yaw),sy=Math.sin(p.yaw),sp=Math.sin(p.pitch*.68),cp=Math.cos(p.pitch*.68)
 const x=.484*sign,y=(level-.5)*rim.height/rim.width,z=-.18*x*x
 const f=clamp(p.focal/p.width,2.4,9)
 const k=f/(f+(sy*x-cy*z)*cp+y*sp)
 const start=(x*cy+z*sy)*k
 const top=(y*cp-sp*(sy*x-z*cy))*k
 const angle=fit.angle*Math.PI/180,cs=Math.cos(angle),sn=Math.sin(angle)
 const endU=tx*100/fit.size-fit.shift/100,endV=ty*100/fit.size-fit.height/100-elevation-.018
 const end=endU*cs+endV*sn
 if((end-start)*sign<.018)return
 const target=endV*cs-endU*sn
 // A manual shift can put the projected arm almost vertical. Skip that
 // implausible connection on studio frames instead of crossing the cheek.
 if(depth&&(!Number.isFinite(end+target)||Math.abs(target-top)>Math.abs(end-start)*1.25))return
 const bottom=clamp(target,top-.12,top+.115)
 const mid=(start+end)*.5,center=(top+bottom)*.5-.012
 const t=depth?clamp(depth*.36,.008,.017):rim.rimDepth>.085?.017:.009
 const channels=[colour>>16,(colour>>8)&255,colour&255]
 const paint=(n,a)=>'rgba('+channels.map(c=>Math.round(c*n*p.light.brightness)).join(',')+','+a+')'
 g.save()
 g.scale(w,w)
 const fade=g.createLinearGradient(start,top,end,bottom)
 fade.addColorStop(0,paint(.87,1));fade.addColorStop(.58,paint(.76,.98))
 fade.addColorStop(.88,paint(.6,.83));fade.addColorStop(1,paint(.65,0))
 g.fillStyle=fade
 g.shadowColor='rgba(33,15,8,.4)';g.shadowBlur=w*.009;g.shadowOffsetY=w*.011
 g.beginPath();g.moveTo(start,top-t)
 g.quadraticCurveTo(mid,center-t*.77,end,bottom-t*.48)
 g.lineTo(end,bottom+t*.48)
 g.quadraticCurveTo(mid,center+t*.77,start,top+t);g.closePath();g.fill()
 g.shadowColor='transparent';g.strokeStyle='rgba(255,255,255,.17)';g.lineWidth=.0023
 g.beginPath();g.moveTo(start,top-t*.69);g.quadraticCurveTo(mid,center-t*.54,end,bottom-t*.38);g.stroke()
 g.restore()
}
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
 const layer=surface(rim,w,pose,light,lightProbe(source,pose))
 const elevation=rim.bridge?clamp((.305-rim.bridge)*rim.height/rim.width*.58,-.026,.026):0
 g.translate((pose.x-x)*scale,(pose.y-y)*scale)
 g.rotate(-pose.roll+adjust.angle*Math.PI/180)
 g.translate(w*adjust.shift/100,w*(adjust.height/100+elevation))
 temple(g,pose,rim,w,adjust,elevation)
 const left=-layer.width/2,top=-layer.height/2
 // Soft cast shadow separate from the tighter contact at the pads.
 const shadow=canvas(layer.width,layer.height),s=shadow.getContext('2d')
 s.drawImage(layer,0,0)
 s.globalCompositeOperation='source-in'
 s.fillStyle='rgba(39,18,12,.46)'
 s.fillRect(0,0,shadow.width,shadow.height)
 g.save()
 if('filter' in g){
   g.filter='blur('+Math.max(.8,w*.012)+'px)'
   g.drawImage(shadow,left+w*light.bias*.032,top+w*.028)
 }
 g.restore()
 g.shadowColor='rgba(34,18,14,.44)'
 g.shadowBlur=Math.max(.5,w*.008)
 g.shadowOffsetX=w*light.bias*.004
 g.shadowOffsetY=w*.007
 // Match the optical edges to the amount of portrait upscaling.
 const blur=clamp(Math.hypot((scale-1)*.26,(pose.focus||.4)*scale*.65),.18,Math.min(2.5,w*.005))
 if(blur>.3)g.filter='blur('+blur+'px)'
 g.drawImage(layer,left,top)
 return out
}
