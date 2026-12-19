// Both the live camera and sample flows use these measurements.
// Axes are defined by the outer eye corners. A unit is 1% of their separation.
export function measure(left,right,a,b){
  const dx=right.x-left.x,dy=right.y-left.y,d2=dx*dx+dy*dy
  if(d2<100)return null
  const project=p=>({x:((p.x-left.x)*dx+(p.y-left.y)*dy)*100/d2,
                     y:((p.y-left.y)*dx-(p.x-left.x)*dy)*100/d2})
  const A=project(a),B=project(b)
  if(A.x>25||A.x< -60||B.x<75||B.x>160||Math.abs(A.y)>36||Math.abs(B.y)>36)return null
  return {y:(A.y+B.y)/2,roll:Math.atan2(B.y-A.y,B.x-A.x)*180/Math.PI}
}
export function quantile(xs,q){
  const arr=[...xs].sort((a,b)=>a-b)
  return arr[Math.floor(q*(arr.length-1))]
}
export function assess(start,end){
  if([start,end].some(set=>set.some(p=>!Number.isFinite(p?.y)||!Number.isFinite(p?.roll))))throw Error('Invalid readings. Repeat both holds.')
  if([start,end].some(set=>set.length<6))throw Error('Too few readings. Keep both markers visible and look straight into the camera.')
  const med=(set,key)=>quantile(set.map(p=>p[key]),.5)
  for(const set of [start,end]){
    const v=set.map(p=>p.y)
    if(quantile(v,.9)-quantile(v,.1)>2.6)throw Error('The markers moved during a hold. Keep still at the start and end, then repeat.')
  }
  const vertical=med(end,'y')-med(start,'y'), tilt=med(end,'roll')-med(start,'roll')
  const flagged=Math.abs(vertical)>=2.2||Math.abs(tilt)>=1.8
  return {vertical,tilt,flagged,trace:[...start,...end].map(p=>+(p.y-med(start,'y')).toFixed(3)),split:start.length}
}
// Connected components in a binary mask. 4-neighbour fill without row wrap.
export function blobs(mask,w,h,min){
  const list=[],queue=new Int32Array(w*h)
  for(let i=0;i<mask.length;i++){
    if(!mask[i])continue
    let n=1,sx=0,sy=0,x0=w,y0=h,x1=0,y1=0
    queue[0]=i;mask[i]=0
    const push=k=>{if(mask[k]){mask[k]=0;queue[n++]=k}}
    for(let j=0;j<n;j++){
      const p=queue[j],x=p%w,y=(p-x)/w
      sx+=x;sy+=y;x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y)
      if(x)push(p-1)
      if(x<w-1)push(p+1)
      push(p+w);push(p-w)
    }
    if(n>=min)list.push({x:sx/n,y:sy/n,x0,x1,y0,y1,n})
  }
  return list.sort((a,b)=>b.n-a.n)
}
export function markers(image,L,R){
  const {data,width:w,height:h}=image,mask=new Uint8Array(w*h)
  const d=R.x-L.x
  if(d<62)return null
  for(let y=Math.max(0,Math.floor(L.y-d*.5));y<Math.min(h,R.y+d*.5);y++)
    for(let x=Math.max(0,Math.floor(L.x-d*.6));x<Math.min(w,R.x+d*.6);x++){
      const p=y*w+x,[r,g,b]=[data[p*4],data[p*4+1],data[p*4+2]]
      if(r>115&&r-g>55&&b-g>19&&b>r*.43)mask[p]=1
    }
  const c=blobs(mask,w,h,5).filter(m=>m.n<d*d*.035)
  const left=c.find(p=>p.x<L.x+d*.16),right=c.find(p=>p.x>R.x-d*.16)
  if(left&&right){
    const value=measure(L,R,left,right)
    if(value)return {left,right,value}
  }
  return null
}
export const N=180
const polar=(fn)=>Array.from({length:N},(_,i)=>{const t=i*2*Math.PI/N;return fn(Math.cos(t),Math.sin(t),i)})
export function outline({width,height,power}){
  return polar((x,y)=>Math.pow(Math.abs(2*x/width)**power+Math.abs(2*y/height)**power,-1/power))
}
export function points(rad){return polar((x,y,i)=>[x*rad[i],y*rad[i]])}
export function traceLens({data,width:w,height:h},threshold){
  const mask=new Uint8Array(w*h)
  for(let i=0;i<mask.length;i++)mask[i]=data[4*i+3]>120&&.299*data[i*4]+.587*data[i*4+1]+.114*data[i*4+2]<threshold
  const regions=blobs(mask.slice(),w,h,55).filter(r=>r.x1-r.x0>w*.18&&r.y1-r.y0>h*.13)
  if(regions.length>1)throw Error('More than one outline found. Crop to a single lens and retry.')
  const region=regions[0]
  if(!region||region.x0<2||region.x1>w-3||region.y0<2||region.y1>h-3)throw Error('Use a bold, closed outline with white space around every edge.')
  const {x0,x1,y0,y1}=region,cx=(x0+x1)/2,cy=(y0+y1)/2
  if(region.n>(x1-x0)*(y1-y0)*.42||mask[Math.round(cy)*w+Math.round(cx)])
    throw Error('Use a hollow outline with a clear white centre. Adjust the ink threshold or retake.')
  const radii=polar((x,y)=>{
    const lim=Math.min((x1-x0)/2/Math.abs(x),(y1-y0)/2/Math.abs(y))
    for(let r=lim;r>lim*.25;r-=.5){
      if(mask[Math.round(cy+y*r)*w+Math.round(cx+x*r)])return r
    }
    return 0
  })
  if(radii.some(r=>!r))throw Error('Gaps found. Thicken the outline or adjust contrast.')
  return {cx,cy,pixels:x1-x0,radii}
}
export function match(rad,catalogue,fit){
  const preference=fit?.flagged
  return catalogue.map(f=>{
    const target=f.radii||outline(f)
    const diff=target.map((r,i)=>r-rad[i])
    const over=Math.max(...diff),error=Math.max(...diff.map(Math.abs))
    const kind=error<=.6?0:over<=-.25?1:2
    return {...f,target,kind,over,error,preferred:!!(preference&&f.adjustable)}
  }).sort((a,b)=>a.kind-b.kind||Number(b.preferred)-Number(a.preferred)||a.error-b.error||a.price-b.price)
}
export function validate(rows){
  if(!Array.isArray(rows)||rows.length<1||rows.length>10000)throw Error('Use an array of 1 to 10,000 frames.')
  const mm=n=>Number.isFinite(n)&&n>0&&n<=100
  const ids=new Set()
  const fields=['id','name','colour','width','height','price','power','adjustable','radii']
  for(const [i,r] of rows.entries()){
    if(!r||Object.keys(r).some(k=>!fields.includes(k))||
      !['id','name','colour'].every(k=>typeof r[k]==='string'&&r[k].trim()&&r[k].length<=64)||
      !mm(r.width)||!mm(r.height)||!Number.isFinite(r.power)||r.power<1.5||r.power>8||
      !Number.isFinite(r.price)||r.price<0||typeof r.adjustable!=='boolean'||ids.has(r.id)||
      (Object.hasOwn(r,'radii')&&(!Array.isArray(r.radii)||r.radii.length!==N||!r.radii.every(mm))))
      throw Error('Row '+(i+1)+' has invalid fields or a duplicate ID. Follow the example JSON schema.')
    ids.add(r.id)
  }
  return rows
}
