// Layout, input and camera behaviour stay functional with motion disabled.
export function initMotion(){
 const {gsap,ScrollTrigger,Lenis}=window
 const narrow=matchMedia('(pointer: coarse)')
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 let smooth,animation,frame
 if(gsap&&ScrollTrigger)gsap.registerPlugin(ScrollTrigger)
 function configure(){
   smooth?.destroy();smooth=null
   if(!reduced.matches&&!narrow.matches&&Lenis){
    smooth=new Lenis({autoRaf:true,lerp:.14,allowNestedScroll:true,anchors:false,
      prevent:el=>el.matches?.('dialog,#frames,video,input,canvas')})
    smooth.on('scroll',()=>ScrollTrigger?.update())
   }
 }
 configure()
 reduced.addEventListener('change',()=>{configure();if(reduced.matches)animation?.revert()})
 narrow.addEventListener('change',configure)
 const rail=document.querySelector('.rail')
 function positionNav(animate){
   const active=document.querySelector('nav [aria-current]')
   if(!active){rail.hidden=true;return}
   rail.hidden=false
   const props={x:active.offsetLeft,y:active.offsetTop,width:active.offsetWidth,height:active.offsetHeight}
   if(!gsap)return
   if(animate&&!reduced.matches)gsap.to(rail,{...props,duration:.48,ease:'power3.out',overwrite:true})
   else gsap.set(rail,props)
 }
 window.addEventListener('resize',()=>positionNav(false))
 document.fonts.ready.then(()=>positionNav(false))
 window.addEventListener('refit:route',()=>positionNav(true))
 window.addEventListener('refit:view',()=>{
   animation?.revert()
   cancelAnimationFrame(frame)
   smooth?.scrollTo(0,{immediate:true,force:true})
   window.scrollTo({top:0,behavior:'instant'})
   if(!gsap||reduced.matches)return
   frame=requestAnimationFrame(()=>{
     const page=document.querySelector('.page')
     animation=gsap.context(()=>{
       const enter=(targets,delay,y=20)=>{if(page.querySelector(targets))gsap.from(targets,{delay,opacity:0,y,duration:.68,ease:'power3.out',stagger:.07,clearProps:'opacity,transform'})}
       enter('.intro h1,.intro p,.guide',0,13)
       enter('.card,.passport,.split>*,.page>.panel',.09,22)
     },page)
     ScrollTrigger?.refresh()
   })
 })
 window.addEventListener('refit:explore',({detail})=>{
   if(smooth)smooth.scrollTo(detail,{duration:1.15})
   else window.scrollTo({top:detail,behavior:reduced.matches?'instant':'smooth'})
 })
}
