// Project the mirrored camera's object-fit: cover crop into CSS pixels.
// Screen x points right, screen y points down, the Three camera looks along -Z.
export function facePose(result,vw,vh,w,h){
 const p=result?.faceLandmarks?.[0]
 if(!p||!vw||!vh||!w||!h||![33,263,168,6].every(i=>p[i]))return null
 const crop=Math.max(w/vw,h/vh)
 const x=i=>w/2+(.5-p[i].x)*vw*crop
 const y=i=>h/2+(p[i].y-.5)*vh*crop
 const dx=x(33)-x(263),dy=y(33)-y(263)
 const dz=(p[33].z-p[263].z)*vw*crop
 const span=Math.hypot(dx,dy,dz)
 const m=result.facialTransformationMatrixes?.[0]?.data
 // Decompose the mirrored rotation in the renderer's ZXY order. The eye
 // baseline alone picks up some apparent roll when looking down and sideways.
 const matrix=m?.length===16
 const pitch=matrix?Math.atan2(m[6],Math.hypot(m[2],m[10])):0
 const eyeYaw=Math.atan2(dz,Math.hypot(dx,dy)),eyeRoll=-Math.atan2(dy,dx)
 const yaw=matrix ? .75*Math.atan2(m[2],m[10])+.25*eyeYaw : eyeYaw
 const roll=matrix ? .6*Math.atan2(m[4],m[5])+.4*eyeRoll : eyeRoll
 // Combine the nose root and eye line. Rotate the bridge offset with the
 // face, so a tilted frame doesn't slide sideways relative to the nose.
 const lift=span*(.038+.14*Math.sin(pitch))
 const depth=span*Math.sin(yaw)*.06
 const cx=.7*x(168)+.3*x(6)+Math.sin(roll)*lift+Math.cos(roll)*depth
 const cy=.36*(y(33)+y(263))+.14*(y(168)+y(6))+Math.cos(roll)*lift-Math.sin(roll)*depth
 if(![span,cx,cy,pitch,yaw,roll].every(Number.isFinite)||span<48||
    Math.abs(yaw)>1.06||Math.abs(roll)>1.1||cx<0||cy<0||cx>w||cy>h)return null
 // A bounded temple estimate corrects for face shape. Use both sides of
 // the upper cheek and temple to soften contour noise at the hairline.
 const distance=(i,j)=>Math.hypot(x(i)-x(j),y(i)-y(j),(p[i].z-p[j].z)*vw*crop)
 let width=span*1.53
 if([127,356,234,454].every(i=>p[i])){
   const temples=(distance(127,356)+distance(234,454))*.5
   if(Number.isFinite(temples))width=.45*width+.55*Math.min(span*1.68,Math.max(span*1.40,temples*1.055))
 }
 return {x:cx,y:cy,width,yaw,pitch:Math.max(-.65,Math.min(.65,pitch)),roll}
}
// Switch display orientation after smoothing so the overlay and the video
// turn together, without interpolating the frame across the face.
export function displayPose(pose,width,mirrored){
 if(!pose||mirrored)return pose
 return {...pose,x:width-pose.x,yaw:-pose.yaw,roll:-pose.roll}
}
export function smoothPose(last,next,elapsed){
 if(!last)return {...next}
 const movement=Math.hypot(last.x-next.x,last.y-next.y)/next.width
 const tau=movement>.025?19:movement>.010?36:68
 const output={}
 for(const key in next){
   const delta=Math.abs(next[key]-last[key])
   const sizeTau=delta/next.width>.035?31:delta/next.width>.012?72:128
   const k=1-Math.exp(-elapsed/(key==='width'?sizeTau:tau))
   output[key]=last[key]+(next[key]-last[key])*k
 }
 return output
}
