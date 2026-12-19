import {apertures} from './rectify.js'

// A spotlight may make the borders darker than the rims. Look for one
// dark object entirely detached from those borders. The original pixels
// are kept only if two light openings and the bridge are verifiable.
export function removeBackdrop({data,width:w,height:h}){
 if(w<250||h<100)return
 const mask=new Uint8Array(w*h),queue=new Uint32Array(w*h)
 let min=255,max=0
 for(let p=0;p<mask.length;p++){
   const i=p*4
   if(data[i+3]<250)return
   const grey=(data[i]+data[i+1]+data[i+2])/3
   if(p<w||p>=w*(h-1)||p%w===0||p%w===w-1){
     min=Math.min(min,grey);max=Math.max(max,grey)
   }
   if(grey<110)mask[p]=1
 }
 if(max-min<55)return
 let frame
 for(let start=0;start<mask.length;start++){
   if(mask[start]!==1)continue
   let l=w,r=0,t=h,b=0,n=1
   mask[start]=2;queue[0]=start
   for(let j=0;j<n;j++){
     const p=queue[j],x=p%w,y=Math.floor(p/w)
     l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)
     for(const k of [p-w,p+w,p-1,p+1])if(mask[k]===1){mask[k]=2;queue[n++]=k}
   }
   if(!l||!t||r===w-1||b===h-1||n<w*h*.008)continue
   if(frame)return
   frame={l,r,t,b,n}
   for(let j=0;j<n;j++)mask[queue[j]]=3
 }
 if(!frame)return
 const {l,r,t,b,n}=frame,W=r-l+1,H=b-t+1
 if(W<w*.62||W/H<2.2||W/H>4.1||n<W*H*.095||n>W*H*.45||
    Math.abs(l+r-w)>w*.15||Math.abs(t+b-h)>h*.32)return
 let mirrored=0,neutral=0,bridge=0
 const output={width:w,height:h,data:new Uint8ClampedArray(data.length).fill(255)}
 for(let y=t;y<=b;y++)for(let x=l;x<=r;x++){
   const p=y*w+x,i=p*4
   if(mask[p]!==3)continue
   if(x===Math.floor((l+r)/2)){
     if(y>t+H*.56)return
     bridge++
   }
   if(mask[y*w+l+r-x]===3)mirrored++
   const red=data[i],green=data[i+1],blue=data[i+2]
   if(Math.max(red,green,blue)<100&&Math.max(red,green,blue)-Math.min(red,green,blue)<42)neutral++
   output.data[i]=red;output.data[i+1]=green;output.data[i+2]=blue
 }
 if(mirrored<n*.86||neutral<n*.82||bridge<H*.025||bridge>H*.3)return
 const holes=apertures(output).sort((a,b)=>a.x-b.x)
 if(holes.length!==2)return
 const [a,z]=holes
 if(Math.abs(a.x+z.x-l-r)>W*.04||Math.abs(a.y-z.y)>H*.06||
    Math.abs(a.n-z.n)>.12*a.n||z.l-a.r<W*.055||z.l-a.r>W*.22)return
 for(const hole of holes){
   const fill=hole.n/(hole.w*hole.h)
   if(hole.w<W*.28||hole.w>W*.45||hole.h<H*.58||hole.h>H*.97||
      fill<.48||fill>.92||Math.abs(hole.y-t-H/2)>H*.1)return
   // Check the actual source before treating a hole as clear glass.
   let bright=0,count=0
   for(let y=hole.t;y<=hole.b;y++)for(let x=hole.l;x<=hole.r;x++){
     const p=y*w+x,i=p*4
     if(mask[p]===3)continue
     count++
     if(Math.min(data[i],data[i+1],data[i+2])>145&&
        data[i]+data[i+1]+data[i+2]>525)bright++
   }
   if(bright<count*.94)return
 }
 return output
}
