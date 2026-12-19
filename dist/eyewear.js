// A local, roll-normalized test for visible frame edges, not a probability.
// Two eye landmarks must come from the same unmirrored frame as the pixels.
export const threshold=.50
// Sample a fixed grid with 100 units between the eye corners.
const W=125,H=79,X=62,Y=26
export const grid=Object.freeze({W,H,X,Y})
const arcs=(radius,curvatures)=>{
 const out=[]
 for(const slope of [-.25,-.125,0,.125,.25])for(const k of curvatures){
   const path=[]
   for(let x=-radius;x<=radius;x++)path.push(x+W*Math.round(x*(slope+x*k)))
   out.push(path)
 }
 return out
}
const nose=arcs(7,[0,.036]),cheek=arcs(13,[0,-.018,-.03])

// Compare each candidate curve to two parallel bands. Reward features
// supported on both halves, suppress isolated texture and one-sided glare.
function ridge(a,cx,y0,y1,paths){
 let best=0,where=0
 for(const path of paths)for(let y=y0;y<=y1;y++){
   const center=(Y+y)*W+X+cx
   let lo=0,mid=0,hi=0,lo2=0,mid2=0,hi2=0
   for(let j=0;j<path.length;j++){
     const i=center+path[j]
     if(j<path.length/2){
       lo+=a[i-3*W];mid+=a[i];hi+=a[i+3*W]
     }else{
       lo2+=a[i-3*W];mid2+=a[i];hi2+=a[i+3*W]
     }
   }
   const a1=2*mid-lo-hi,a2=2*mid2-lo2-hi2
   const contrast=(Math.abs(a1+a2)-.55*Math.abs(a1-a2))/(2*path.length)
   if(contrast>best){best=contrast;where=y}
 }
 return [best,where]
}

export function frameFeatures(imageData,L,R){
 if(!L||!R||!imageData?.data)return null
 const {width:w,height:h,data}=imageData
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<=0||h<=0||data.length!==w*h*4)return null
 if(![L.x,L.y,R.x,R.y].every(Number.isFinite))return null
 if(L.x>R.x)[L,R]=[R,L]
 const dx=(R.x-L.x)/100,dy=(R.y-L.y)/100
 if(!(Math.hypot(dx,dy)>=.55))return null
 const mx=(L.x+R.x)*.5,my=(L.y+R.y)*.5
 const a=new Float32Array(W*H)
 function luma(i){return data[i]*.25+data[i+1]*.625+data[i+2]*.125}
 let mean=0,squares=0
 for(let y=-Y;y<H-Y;y++)for(let x=-X;x<=X;x++){
   const u=mx+dx*x-dy*y,v=my+dy*x+dx*y
   if(!(u>=0&&v>=0&&u<w-1&&v<h-1))return null
   const i=4*((v|0)*w+(u|0)),fx=u-(u|0),fy=v-(v|0),j=i+4*w
   const gray=(luma(i)*(1-fx)+luma(i+4)*fx)*(1-fy)+(luma(j)*(1-fx)+luma(j+4)*fx)*fy
   a[(y+Y)*W+x+X]=gray
   mean+=gray;squares+=gray*gray
 }
 mean/=a.length
 const dev=Math.sqrt(Math.max(0,squares/a.length-mean*mean))
 const [b,yb]=ridge(a,0,-18,14,nose)
 const [left,yl]=ridge(a,-34,17,43,cheek)
 const [right,yr]=ridge(a,34,17,43,cheek)
 if(!(dev>=7))return null
 // An edge near a single cheek or a crease touching the bridge is weak
 // evidence. Permit some asymmetry for tilt and mild head turns.
 const level=Math.max(.5,1-Math.max(0,Math.abs(yl-yr)-8)/24)
 const gap=Math.min(1,((yl+yr)*.5-yb)/14)
 const signal=Math.sqrt(b*Math.sqrt(left*right))*level*gap
 // A bounded exposure correction helps with dim video. The score is a
 // contrast index with a provisional cutoff, not a calibrated probability.
 const cutoff=16*Math.max(.7,Math.min(1.1,.45+mean/215))
 const score=signal*signal/(signal*signal+cutoff*cutoff)
 return {score,profile:a,bridgeY:yb,leftY:yl,rightY:yr}
}

export function eyewear(imageData,L,R){
 return frameFeatures(imageData,L,R)?.score??0
}
