// For oblique open-temple studio photos, detect enclosed white apertures.
// A consistent difference in both size and elevation distinguishes the
// near and far rims. Leave ambiguous, tinted and cropped shots unsupported.
export function apertures({data,width:w,height:h}){
 const mask=new Uint8Array(w*h),queue=new Uint32Array(w*h),holes=[]
 for(let p=0;p<mask.length;p++)mask[p]=data[4*p+3]>245&&Math.min(data[4*p],data[4*p+1],data[4*p+2])>=230?1:0
 for(let p=0;p<mask.length;p++){
  if(!mask[p])continue
  let l=w,r=0,t=h,b=0,n=1
  queue[0]=p;mask[p]=0
  for(let j=0;j<n;j++){
   const i=queue[j],x=i%w,y=Math.floor(i/w)
   l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)
   for(const k of [i-1,i+1,i+w,i-w])if(mask[k]){mask[k]=0;queue[n++]=k}
  }
  if(l*t>0&&r<w-1&&b<h-1&&n>w*h*.006)holes.push({l,r,t,b,n,w:r-l+1,h:b-t+1,x:(l+r)/2,y:(t+b)/2})
 }
 return holes.sort((a,b)=>b.n-a.n)
}

export function rectify(image){
 const {width:w,height:h,data}=image
 if(w<280||h<90)return
 for(const corner of [0,w-1,w*(h-1),w*h-1]){
   const i=corner*4
   if(Math.min(data[i],data[i+1],data[i+2],data[i+3])<230)return
 }
 const [a,b,extra]=apertures(image)
 if(!b||extra&&extra.n>b.n*.2)return
 const dir=Math.sign(a.x-b.x),dx=Math.abs(a.x-b.x),slope=(a.y-b.y)/dx
 const ratio=b.w/a.w
 if(ratio<.59||ratio>.84||b.n/a.n<.49||b.n/a.n>.84||b.h/a.h<.86||b.h/a.h>1.08||
    slope<.085||slope>.24||dx/a.w<1.12||dx/a.w>1.5||a.w<95||a.w/a.h<.96||a.w/a.h>1.55)return
 for(const hole of [a,b])if(hole.n/(hole.w*hole.h)<.59||hole.n/(hole.w*hole.h)>.92)return
 // Correct vertical lean and foreshortening around the better resolved
 // rim. The bridge bisects the gap between the openings. Reuse the near
 // half for both sides, so an open arm never becomes part of the front.
 const bridge=(a.x+b.x)/2-dir*(a.w-b.w)/4
 const radius=Math.abs(bridge-a.x)
 const stretch=1.18
 const span=Math.round((radius+a.w*.69)*stretch)
 if(2*span>w-2||a.h*.7>=h/2)return
 const out=new Uint8ClampedArray(data.length).fill(255)
 const cx=Math.floor(w/2),cy=Math.floor(h/2)
 for(let j=-Math.floor(a.h*.68);j<a.h*.65;j++){
   const y=cy+j
   if(y<0||y>=h)continue
   for(let i=0;i<span;i++){
     const u=(i+.5)/stretch-radius
     const x0=a.x+dir*(u+j*.104),y0=a.y+j+u*slope*.83
     const x=Math.floor(x0),sy=Math.floor(y0)
     if(x<0||x>=w-1||sy<0||sy>=h-1)continue
     const tx=x0-x,ty=y0-sy,p=4*(sy*w+x)
     const l=4*(y*w+cx-1-i),r=4*(y*w+cx+i)
     for(let c=0;c<3;c++){
       const k=p+c
       out[l+c]=out[r+c]=(1-ty)*((1-tx)*data[k]+tx*data[k+4])+ty*((1-tx)*data[k+4*w]+tx*data[k+4*w+4])
     }
   }
 }
 // Keep only the connected front. The opposite earpiece can otherwise
 // appear as a floating mark above the reconstructed frame.
 const seen=new Uint8Array(w*h),queue=new Uint32Array(w*h)
 const ink=p=>Math.min(out[p*4],out[p*4+1],out[p*4+2])<228
 let start=cy-Math.floor(a.h*.53)
 while(start<cy&&!ink(start*w+cx))start++
 if(start>=cy)return
 queue[0]=start*w+cx;seen[queue[0]]=1
 let count=1,edge=0
 for(let j=0;j<count;j++){
   const p=queue[j]
   edge=Math.max(edge,p%w-cx)
   for(const k of [p-1,p+1,p-w,p+w,p-w-1,p-w+1,p+w-1,p+w+1]){
     if(seen[k]||!ink(k))continue
     seen[k]=1;queue[count++]=k
   }
 }
 if(edge<span*.89||count<.038*span*a.h)return
 for(let p=0;p<seen.length;p++)if(!seen[p]&&!seen[p-1]&&!seen[p+1]&&!seen[p-w]&&!seen[p+w])out.fill(255,p*4,p*4+3)
 return {data:out,width:w,height:h}
}
