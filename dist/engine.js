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
// Learn a repeatability band from quiet samples. Never claim sub-pixel
// precision or let an unstable hold expand the band enough to mask a slip.
export function holdStats(set){
  const stats=key=>{
    const v=set.map(p=>p[key]),center=quantile(v,.5)
    const mad=quantile(v.map(x=>Math.abs(x-center)),.5)
    return {center,spread:quantile(v,.9)-quantile(v,.1),mad}
  }
  const y=stats('y'),roll=stats('roll')
  const span=quantile(set.map(p=>p.span).filter(Number.isFinite),.5)??150
  const verticalBand=Math.max(1.1,135/span,3*y.mad),tiltBand=Math.max(.85,85/span,3*roll.mad)
  return {y:y.center,roll:roll.center,verticalBand,tiltBand,
    stable:y.spread<=2.6&&roll.spread<=2&&verticalBand<2.2&&tiltBand<1.8}
}
export function compareMotion(base,end){
  const verticalBand=Math.max(base.verticalBand,end.verticalBand)
  const tiltBand=Math.max(base.tiltBand,end.tiltBand)
  const rawY=end.y-base.y,rawRoll=end.roll-base.roll
  const vertical=Math.abs(rawY)<=verticalBand?0:rawY
  const tilt=Math.abs(rawRoll)<=tiltBand?0:rawRoll
  return {vertical,tilt,verticalBand,tiltBand,rawY,rawRoll,
    flagged:Math.abs(vertical)>=2.2||Math.abs(tilt)>=1.8}
}
export function assess(start,end){
  if([start,end].some(set=>set.some(p=>!Number.isFinite(p?.y)||!Number.isFinite(p?.roll))))throw Error('Invalid readings. Repeat both holds.')
  if([start,end].some(set=>set.length<6))throw Error('Too few readings. Keep both markers visible and look straight into the camera.')
  const first=holdStats(start),last=holdStats(end)
  if(!first.stable||!last.stable)throw Error('Tracking varied too much. Move closer and hold still at the start and end.')
  const all=start.concat(end)
  return {...compareMotion(first,last),trace:all.map(p=>+(p.y-first.y).toFixed(3)),
    tiltTrace:all.map(p=>+(p.roll-first.roll).toFixed(3)),split:start.length}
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
// Inspect only the two hinge neighbourhoods. Reject competing pairs rather
// than letting a pink object in the background replace one of the dots.
export function hingePair(image,L,R){
  const {data,width:w,height:h}=image
  const d=Math.hypot(R.x-L.x,R.y-L.y)
  const missing={count:0,pair:null}
  if(!Number.isFinite(d)||d<62||R.x-L.x<.8*d)return missing
  function candidates(eye,side){
    const x0=Math.max(0,Math.floor(eye.x-(side<0 ? .57 : .14)*d))
    const x1=Math.min(w,Math.ceil(eye.x+(side<0 ? .14 : .57)*d))
    const y0=Math.max(0,Math.floor(eye.y-.49*d)),y1=Math.min(h,Math.ceil(eye.y+.49*d))
    const width=x1-x0,height=y1-y0
    if(width<=0||height<=0)return []
    const mask=new Uint8Array(width*height)
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      const i=((y+y0)*w+x+x0)*4,r=data[i],g=data[i+1],b=data[i+2]
      if(r>115&&r-g>55&&b-g>25&&b>r*.45)mask[y*width+x]=1
    }
    return blobs(mask,width,height,Math.max(5,d*d*.00032)).filter(m=>{
      const a=m.x1-m.x0+1,b=m.y1-m.y0+1
      return m.n<=d*d*.016&&m.n>=.38*a*b&&Math.max(a,b)<=.15*d&&
        (Math.max(a,b)<=6||Math.max(a,b)<=2.6*Math.min(a,b))
    }).map(m=>({x:m.x+x0,y:m.y+y0,n:m.n}))
  }
  const a=candidates(L,-1),b=candidates(R,1)
  const count=Number(!!a.length)+Number(!!b.length)
  if(count<2)return {count,pair:null}
  let pair=null
  for(const left of a)for(const right of b){
    const width=Math.hypot(left.x-right.x,left.y-right.y)/d
    if(width<.98||width>1.94||Math.max(left.n,right.n)>3.2*Math.min(left.n,right.n))continue
    const value=measure(L,R,left,right)
    if(!value||Math.abs(value.roll)>13)continue
    if(pair)return {count,pair:null}
    pair={left,right,value:{...value,span:d,width}}
  }
  return {count,pair}
}
export const markers=(image,L,R)=>hingePair(image,L,R).pair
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
