import {N,outline,quantile} from './engine.js'

// Independent of the ranker's kind, over, preferred and error fields.
// Only the catalogue and measured contour can authorise a shortlist write.
const block=reason=>({allowed:false,reason})
export function authorise(request,rad,catalogue){
 if(!request||request.action!=='save_candidate')return block('Unsupported action. Only saving a candidate is allowed.')
 if(Object.keys(request).some(k=>!['action','frameId','width'].includes(k)))return block('Unexpected fields. Remove overrides or extra instructions.')
 const {width,frameId}=request
 if(!Number.isFinite(width)||width<20||width>90||!Number.isInteger(width*10))return block('Use a measured width of 20–90 mm to one decimal place.')
 const frame=catalogue.find(f=>f.id===frameId)
 if(!frame)return block('Choose a frame from the active catalogue.')
 if(!Array.isArray(rad)||rad.length!==N||!Array.from(rad).every(x=>Number.isFinite(x)&&x>0&&x<=150))
   return block('A complete contour needs 180 finite, positive readings.')
 if(Math.abs(rad[0]+rad[N/2]-width)>Math.max(1,width*.08))return block('Width conflicts with the contour. Check scale and centre the tracing.')
 const opening=frame.radii??outline(frame)
 if(opening.length!==N)return block('Incomplete catalogue geometry.')
 let close=true,inside=true
 for(let i=0;i<N;i++){
   const delta=opening[i]-rad[i]
   if(!Number.isFinite(delta)||opening[i]<=0)return block('Invalid frame geometry.')
   if(Math.abs(delta)>.6)close=false
   if(delta>-.25)inside=false
 }
 if(!close&&!inside)return block('Outside trace. This frame cannot be saved.')
 return {allowed:true,kind:close?0:1,reason:close?'Close outline · optician review required':'Possible recut · lab review required'}
}
export function checkFit(r){
 if(!r||typeof r.sample!=='boolean'||!Number.isFinite(r.tilt)||!Number.isFinite(r.sample?r.range:r.vertical))return false
 if(!Array.isArray(r.trace)||r.trace.length<2||r.trace.length>500||!r.trace.every(Number.isFinite))return false
 if(!r.sample){
  if(!Number.isInteger(r.split)||r.split<6||r.trace.length-r.split<6)return false
  // Validate new two-axis reports while retaining earlier one-trace reports.
  if('tiltTrace' in r||'verticalBand' in r){
   for(const [trace,raw,net,band,min,max] of [
    [r.trace,r.rawY,r.vertical,r.verticalBand,1.1,2.2],
    [r.tiltTrace,r.rawRoll,r.tilt,r.tiltBand,.85,1.8]
   ]){
    if(!Array.isArray(trace)||trace.length!==r.trace.length||!trace.every(Number.isFinite))return false
    if(!Number.isFinite(band)||band<min||band>=max||!Number.isFinite(raw))return false
    if(Math.abs(quantile(trace.slice(0,r.split),.5))>.001||Math.abs(quantile(trace.slice(r.split),.5)-raw)>.001)return false
    if(net!==(Math.abs(raw)<=band?0:raw))return false
   }
  }
 }
 const flag=r.sample?r.range>=4:Math.abs(r.vertical)>=2.2||Math.abs(r.tilt)>=1.8
 return flag===r.flagged
}
export function checkPose(p,w,h){
 return !!p&&['x','y','width','yaw','pitch','roll'].every(k=>Number.isFinite(p[k]))&&
   p.x>=0&&p.x<=w&&p.y>=0&&p.y<=h&&p.width>0&&p.width<2*w&&Math.abs(p.yaw)<=1.06
}
export const requestFor=(frameId,width)=>({action:'save_candidate',frameId,width})
