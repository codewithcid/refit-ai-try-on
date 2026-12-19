import {rectify} from './rectify.js'
import {removeBackdrop} from './backdrop.js'

// A photographed pair has three layers: the front, the lenses and often the
// folded temples. Recover the two rim contours before deciding which pixels
// to keep. No product IDs, skin colours or trained catalogue templates.
const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(n,b))
const q=(xs,t=.5)=>xs.sort((a,b)=>a-b)[Math.floor((xs.length-1)*t)]??0
const TAU=Math.PI*2,N=256,R=112
class UnclearFrame extends Error {}
const reject=()=>{throw new UnclearFrame('Use one straight-on frame on a clean white, plain or transparent background. Crop away text and shadows.')}

function background(data,w,h){
 const samples=[[],[],[],[]]
 const step=Math.max(1,Math.floor(Math.min(w,h)/150))
 for(let x=0;x<w;x+=step)for(const y of [0,h-1])for(let c=0;c<4;c++)samples[c].push(data[(y*w+x)*4+c])
 for(let y=0;y<h;y+=step)for(const x of [0,w-1])for(let c=0;c<4;c++)samples[c].push(data[(y*w+x)*4+c])
 const bg=samples.map(v=>q(v))
 if(bg[3]<30)return null
 const noise=Math.max(...samples.slice(0,3).map((v,c)=>q(v.map(n=>Math.abs(n-bg[c])),.8)))
 if(noise>32)reject()
 return {bg,noise:Math.max(4,noise*1.8)}
}
function bounds(count,minimum){
 const indices=[]
 for(let i=0;i<count.length;i++)if(count[i]>=minimum)indices.push(i)
 if(!indices.length)reject()
 // Ignore isolated marks in the margin.
 let a=0,b=0,first=0
 for(let i=1;i<=indices.length;i++){
   if(i===indices.length||indices[i]-indices[i-1]>Math.max(6,.035*count.length)){
     if(indices[i-1]-indices[first]>=indices[b]-indices[a]){a=first;b=i-1}
     first=i
   }
 }
 return [indices[a],indices[b]]
}
function matte({data,width:w,height:h}){
 const bg=background(data,w,h)
 const strength=new Uint8Array(w*h),xs=new Uint32Array(w),ys=new Uint32Array(h)
 for(let p=0;p<w*h;p++){
   const i=p*4,a=data[i+3]/255
   if(a<.015)continue
   let d=data[i+3]
   if(bg){
     const [r,g,b]=bg.bg
     const diff=Math.max(Math.abs(data[i]-r),Math.abs(data[i+1]-g),Math.abs(data[i+2]-b))
     d=Math.max(0,diff-bg.noise)*a
   }
   strength[p]=d
   if(d>10){xs[p%w]++;ys[Math.floor(p/w)]++}
 }
 const [left,right]=bounds(xs,Math.max(2,w*.002))
 const [top,bottom]=bounds(ys,Math.max(3,(right-left)*.016))
 const width=right-left+1,height=bottom-top+1
 if(width<110||height<30||width/height<1.68||width/height>4.9)reject()
 let area=0
 for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++)if(strength[y*w+x]>10)area++
 if(area/(width*height)<.021||area/(width*height)>.87)reject()
 return {strength,bg,left,top,width,height}
}
const wrap=i=>(i+N)%N
const smooth=(a,r)=>a.map((_,i)=>{
 let total=0
 for(let j=-r;j<=r;j++)total+=a[wrap(i+j)]
 return total/(2*r+1)
})
// Circular dynamic programming on an elliptical polar grid. Following a
// continuous edge around the eye avoids jumping to a temple inside a lens.
function contour(sample,b,side){
 const cx=b.left+b.width*(side===0?.255:.745),cy=b.top+b.height*.49
 const rx=b.width*.187,ry=b.height*.48
 const dir=Array.from({length:N},(_,i)=>[Math.cos(i*TAU/N)*rx,Math.sin(i*TAU/N)*ry])
 const radius=j=>.54+j*.008
 const signal=(k,r)=>sample(cx+dir[k][0]*r,cy+dir[k][1]*r)
 const values=new Float32Array(N*R)
 for(let k=0;k<N;k++){
   const t=k*TAU/N
   const prior=1+.18*Math.sin(2*t)**2*.5
   for(let j=0;j<R;j++){
     const r=radius(j)
     const inside=Math.max(signal(k,r-.006),signal(k,r-.018),signal(k,r-.03))
     const outside=Math.min(signal(k,r+.01),signal(k,r+.025))
     const contrast=clamp((inside-outside)/145)
     values[k*R+j]=contrast*2.4+clamp(inside/105)*.95-clamp(outside/110)*.85-6*(r-prior)**2
   }
 }
 const prev=new Uint8Array(N*R)
 let last=new Float32Array(R),next=new Float32Array(R)
 for(let i=0;i<2*N;i++){
   const base=(i%N)*R
   for(let j=0;j<R;j++){
     let best=-Infinity,arg=j
     for(let m=Math.max(j-6,0);m<=Math.min(R-1,j+6);m++){
       const score=last[m]-.12*(j-m)**2
       if(score>best){best=score;arg=m}
     }
     next[j]=best+values[base+j];prev[base+j]=arg
   }
   const swap=last;last=next;next=swap
 }
 const path=new Float32Array(N)
 let arg=last.indexOf(Math.max(...last)),hits=0
 for(let i=N-1;i>=0;i--){
   path[i]=radius(arg)
   if(values[i*R+arg]>.29)hits++
   arg=prev[i*R+arg]
 }
 const outer=smooth(path,2)
 const peak=q(Array.from(outer,(r,i)=>Math.max(signal(i,r-.023),signal(i,r-.04),signal(i,r-.01))))
 // Estimate rim thickness along each ray. Replace atypically thick sections
 // where a folded arm merges into the rim with local neighbouring widths.
 const widths=Array.from(outer,(r,i)=>{
   const peak=Math.max(...[.012,.025,.04,.055].map(d=>signal(i,r-d)))
   const cutoff=clamp(peak*.31,8,67)
   for(let d=.022;d<.265;d+=.008){
     if(signal(i,r-d)<cutoff&&signal(i,r-d-.012)<cutoff)return d
   }
   return .27
 })
 const typical=q([...widths],.48)
 const thick=smooth(widths.map((v,i)=>{
   const local=q(Array.from({length:31},(_,j)=>widths[wrap(i+j-15)]),.37)
   const limit=clamp(typical*1.6,.076,.21)
   if(peak<70)return .165
   if(typical>.235)return .132
   if(v>limit)return clamp(local,typical*.72,typical*1.02)
   return clamp(v+.014,Math.max(typical*.68,local*.8),Math.max(typical,local+.054))
 }),2)
 // A rear arm touching a rim creates a short spur. Clamp the inner edge
 // against its neighbours, without rounding off the corners of the front.
 const inner=outer.map((r,k)=>r-thick[k])
 for(let i=0;i<N;i++){
   const mean=(inner[wrap(i-7)]+inner[wrap(i+7)])*.5
   const corrected=clamp(inner[i],mean-.042,mean+.046)
   thick[i]=clamp(outer[i]-corrected,.045,.245)
 }
 return {cx,cy,rx,ry,outer,thick,hits:hits/N,typical,peak}
}
function position(lens,x,y){
 const u=(x-lens.cx)/lens.rx,v=(y-lens.cy)/lens.ry
 const f=(Math.atan2(v,u)*N/TAU+N)%N,k=Math.floor(f),t=f-k
 const mix=a=>a[k]*(1-t)+a[wrap(k+1)]*t
 const dist=mix(lens.outer)-Math.hypot(u,v)
 return {dist,depth:dist-mix(lens.thick)}
}
function lensColour(image,b,lenses){
 const {data,width:w}=image,rows=[]
 for(let y=0;y<b.height;y++){
   const channels=[[],[],[],[]]
   for(const lens of lenses){
     const yy=clamp(y/b.height,.21,.79)*b.height+b.top
     for(let i=-22;i<=22;i++){
       const j=(Math.round(yy)*w+Math.round(lens.cx+i*lens.rx*.018))*4
       for(let c=0;c<4;c++)channels[c].push(data[j+c])
     }
   }
   rows.push(channels.map(a=>q(a,.64)))
 }
 const middle=rows.slice(Math.floor(rows.length*.23),Math.floor(rows.length*.77))
 const density=q(middle.map(r=>r[3]<100?0:Math.max(0,255-(r[0]+r[1]+r[2])/3)),.34)
 const tinted=density>42&&(!b.bg||Math.min(...b.bg.bg.slice(0,3))>182)
 // Suppress narrow dark bands from folded arms behind tinted lenses.
 const colours=rows.map((_,i)=>[0,1,2].map(c=>{
   const span=Math.ceil(b.height*.055)
   let value=0,n=0
   for(let j=Math.max(0,i-span);j<=Math.min(rows.length-1,i+span);j++){value+=rows[j][c];n++}
   return value/n
 }))
 return {tinted,colours}
}
function analyseFront(image){
 const b=matte(image)
 const {width:w,height:h}=image
 const sample=(x,y)=>x<0||y<0||x>=w-.5||y>=h-.5?0:b.strength[Math.round(y)*w+Math.round(x)]
 const lenses=[contour(sample,b,0),contour(sample,b,1)]
 if(Math.min(...lenses.map(l=>l.hits))<.38)reject()
 const colour=lensColour(image,b,lenses)
 // A folded arm may stick out beyond both hinges. Scale the face of the
 // frame by its upper span rather than by the tips of the temples.
 let x0=b.width,x1=0
 for(let j=0;j<b.height*.45;j++)for(let i=0;i<b.width;i++){
   if(b.strength[(b.top+j)*w+i+b.left]>12){x0=Math.min(x0,i);x1=Math.max(x1,i)}
 }
 const trim=Math.max(0,Math.min(x0,b.width-1-x1,b.width*.075)-2)
 return {b,lenses,trim,...colour}
}
export function analyseFrame(image){
 try{return analyseFront(image)}catch(error){
   if(!(error instanceof UnclearFrame))throw error
   const corrected=rectify(image)
   if(corrected){
     try{
       const front=analyseFront(corrected)
       if(!front.tinted&&front.lenses.every(l=>l.hits>=.7))return {...front,rectified:corrected.data}
     }catch(e){if(!(e instanceof UnclearFrame))throw e}
   }
   const isolated=removeBackdrop(image)
   if(!isolated)throw error
   const front=analyseFront(isolated)
   if(front.tinted||front.lenses.some(l=>l.hits<.85))throw error
   return {...front,backdropRemoved:isolated.data}
 }
}
// When the tip of an arm extends beyond a hinge, the outside silhouette
// has a break where it meets the rim. Bridge that short gap using the
// undisturbed rim directly above and below it, on each side independently.
function trimTemples(face,w,{b,trim}){
 if(trim<b.width*.018)return
 const {left,top,width:W,height:H,strength}=b
 for(const sign of [1,-1]){
   const start=(top+Math.floor(H*.45))*w+left+(sign===1?0:W-1)
   let first=H,last=-1
   for(let j=0;j<H*.35;j++){
     for(let x=0;x<trim+W*.017;x++){
       if(strength[start+j*w+x*sign]>64){first=Math.min(first,j);last=j;break}
     }
   }
   if(last<0||last-first>H*.29)continue
   const margin=Math.ceil(.051*H)
   const lo=first-margin,hi=last+margin
   function span(j){
     const row=start+j*w
     let a=W,z=-1
     for(let x=Math.floor(trim);x<W*.19;x++){
       if(face[(row+x*sign)*4+3]>100){a=Math.min(a,x);z=x}
     }
     return [a,z]
   }
   const [a,z]=span(lo),[c,d]=span(hi)
   if(z<=a||d<=c||Math.max(z-a,d-c)>W*.06)continue
   for(let j=lo+1;j<hi;j++){
     const t=(j-lo)/(hi-lo)
     const outside=a+(c-a)*t-W*.003,inside=z+(d-z)*t+W*.001
     for(let x=Math.floor(trim);x<W*.19;x++){
       const i=(start+j*w+x*sign)*4+3
       face[i]*=clamp(x-outside)*clamp(inside-x)
     }
   }
 }
}
export function isolateFrame(image,analysis,mode='auto'){
 // Mode changes reuse the same unmodified corrected source.
 const corrected=analysis.rectified||analysis.backdropRemoved
 if(corrected)image.data.set(corrected)
 const {b,lenses,colours,tinted,trim}=analysis
 const {width:w,data}=image,face=new Uint8ClampedArray(data.length)
 const {width:W,height:H,left,top}=b
 const dark=mode==='tint'||(mode==='auto'&&tinted)
 const raw=mode==='raw'
 const mid=left+W/2
 let bridge=-1,bridgeEnd=-1
 for(let y=0;y<H*.65;y++){
   const d=b.strength[(y+top)*w+Math.floor(mid)]
   if(d>13){if(bridge<0)bridge=y;bridgeEnd=y}
   else if(bridge>=0&&y-bridgeEnd>H*.026)break
 }
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
   const p=(y+top)*w+x+left,i=p*4
   const nx=Math.abs(x/W-.5),ny=y/H
   const {dist,depth}=position(lenses[x<W/2?0:1],x+left,y+top)
   const d=b.strength[p]
   const alpha=data[i+3]/255
   let a=b.bg?clamp((d-1)/35)*alpha:alpha
   let glass=raw?0:clamp(depth*H*.34+.5)
   if(!raw){
     // Trim arms protruding outside the frame, including folded tips.
     if(dist<-.01&&nx>.39&&ny>.45)a*=clamp(1+(dist+.01)*40)
     if(dist<-.01&&ny>.76)a*=clamp(1+(dist+.01)*27)
     if(dist<-.01&&nx<.09&&bridge>=0&&y>bridgeEnd+H*.025){
       const edge=clamp(1+(dist+.01)*45)
       a*=nx<.031?edge:Math.max(edge,clamp((nx-.031)*75)*clamp((ny-.47)*15))
     }
     if(dist<-.025&&d<45)a*=clamp((d-10)/35)
     if(b.bg&&ny>.56&&lenses[0].peak>80){
       // A pale acetate lower rim may be only a few levels darker than
       // the backdrop. Keep chromatic edges, suppress grey floor shadows.
       const chroma=Math.max(data[i],data[i+1],data[i+2])-Math.min(data[i],data[i+1],data[i+2])
       a*=Math.max(clamp((d-53)/64),clamp((chroma-5)/15)*clamp((d-8)/34))
     }
     if(b.bg&&ny>.78&&lenses[0].peak<=80)a*=clamp((d-5)/20)
   }
   let ga=0,gr=0,gg=0,gb=0
   if(glass){
     if(dark){
       const [r,g,blue]=tinted?colours[y]:[63+40*ny,68+40*ny,75+40*ny]
       ga=clamp(1-(r+g+blue)/765*.69,.49,.955)
       gr=r*.74;gg=g*.74;gb=blue*.76
     }else{
       ga=.026+.022*(1-ny);gr=112;gg=157;gb=191
     }
     // A broad studio light and a weaker cool edge, clipped to the aperture.
     const stripe=ny+.44*nx
     const spec=(dark?.21:.12)*Math.exp(-(((stripe-.31)/.078)**2))+.024*clamp(1-depth*8)
     const total=ga+spec*(1-ga)
     gr=(gr*ga*(1-spec)+230*spec)/total
     gg=(gg*ga*(1-spec)+244*spec)/total
     gb=(gb*ga*(1-spec)+255*spec)/total
     ga=total
   }
   const front=a*(1-glass),lens=ga*glass,total=front+lens
   if(total<.004)continue
   // Unmix the studio background at partially covered edges to avoid white fringes.
   const channel=(c,colour)=>{
     const value=data[i+c]
     const clean=b.bg&&front>0?clamp(value+(value-b.bg.bg[c])*Math.min(1.7,1/Math.max(a,.05)-1),0,255):value
     return (clean*front+colour*lens)/total
   }
   face[i]=channel(0,gr);face[i+1]=channel(1,gg);face[i+2]=channel(2,gb);face[i+3]=255*total
 }
 if(!raw&&!dark)trimTemples(face,w,analysis)
 data.set(face)
 return {left:left+trim,top,width:W-2*trim,height:H,tinted:dark,bridge:bridge<0?.3:(bridge+bridgeEnd)/(2*H)}
}
export function cutout(image){
 return isolateFrame(image,analyseFrame(image))
}
