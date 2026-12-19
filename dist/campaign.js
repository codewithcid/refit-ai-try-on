import {btn,esc,icon,modal,show,$} from './ui.js'
import {stage,mountFrame,readModel} from './viewer.js'
import {openMirror} from './mirror.js'
const features=[
 {id:'picks',section:'AI Try-On',src:'muse',alt:'Black acetate frames in warm side light',line:'One face.',italic:'Ten looks.',copy:'Try your shortlist on a single selfie. Compare your favourite two.',cta:'Try my picks',second:'Live camera',action:'live',detail:'See up to ten frames on the same portrait. Shortlist two for a closer look and save your favourites. Your photo stays on your device.',photo:'duet',photoAlt:'Two models in fine metal and tortoiseshell frames'},
 {id:'lens',section:'ReFrame',src:'still',alt:'Tortoiseshell glasses on dark polished stone',line:'Same lenses.',italic:'New frame.',copy:'Find a new home for the lenses you love.',cta:'Open ReFrame',second:'Try sample',action:'sample',detail:'Photograph a lens tracing and compare its outline with replacement frames. Save a shortlist for an optician to check in person.',photo:'still',photoAlt:'A tortoiseshell frame seen from the front'},
 {id:'passport',section:'Passport',src:'profile',alt:'Fine gold frames with a double bridge',line:'Your eyewear,',italic:'remembered.',copy:'Keep your fit reports and frame matches together.',cta:'View passport',second:'How it works',action:'guide',detail:'Revisit previous fit reports and keep track of replacement options. Saved measurements stay in this browser. Passport stores no images of your face.',photo:'profile',photoAlt:'A man in lightweight gold eyeglasses'}
]
const pause='<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M5 2v12M11 2v12" stroke="currentColor" stroke-width="2"/></svg>'
export function home(ctx){
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 const lineButtons=f=>btn(f.cta,null,f.id,'campaignButton')+btn(f.second,f.action==='guide'?null:'play',f.action,'under')
 show(`<section class="cinema" aria-roledescription="carousel" aria-label="Fitting studio">
 <div class="scene">${features.map((f,i)=>`<div class="slide slide${i}${i?'':' current'}" aria-hidden="${!!i}"><img src="assets/${f.src}.png" alt="${f.alt}" fetchpriority="${i?'low':'high'}"></div>`).join('')}</div>
 <div class="filmCopy"></div>
 <div class="filmNav"><div class="filmKeys"><button class="playpause"></button><div class="ticks">${features.map((f,i)=>`<button aria-label="Show ${f.section} campaign" data-index="${i}"><span></span></button>`).join('')}</div></div>
 <button class="explore">Explore the studio <span></span></button>
 <button class="tryDock" disabled aria-label="Try on Sienna live"><span class="miniFrame"></span><span class="dockLabel">Sienna<small>Try on live</small></span><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M5 19 19 5M5 5h14v14"/></svg></button>
 </div></section>
 <section class="editorial"><div class="editTabs" role="group" aria-label="Studio tools">${features.map((f,i)=>`<button data-tab="${i}">${f.section}</button>`).join('')}</div><div class="feature"></div></section>
 <section class="collection"><div class="productInfo"><div class="micro">Frame study &nbsp; / &nbsp; 3D</div><div class="modelInfo"></div>
 <div class="swatches"></div><p class="fine">${ctx.imported?'Imported':'Sample'} lens outlines with illustrative bridges and temples.</p>
 <button class="tryStage campaignButton" disabled>${icon('camera')}Try on live</button>
 <div class="filmActions">${btn('Compare a lens',null,'lens','under')}<button class="under" id="loadGlb">Open GLB</button></div>
 <input type="file" accept=".glb" hidden id="glbFile"><p role="status" id="modelStatus" class="fine"></p></div>${stage()}</section>`)
 const hero=$('.cinema'),scene=$('.scene'),head=$('header')
 const parts=[...document.querySelectorAll('.slide')],ticks=[...document.querySelectorAll('[data-index]')],play=$('.playpause')
 let current=0,progress=0,paused=reduced.matches,over=false,ending=false,raf,last=performance.now(),visible=true
 function setPlay(){
    play.innerHTML=paused?icon('play',15):pause
    play.setAttribute('aria-label',paused?'Play campaign':'Pause campaign')
    hero.classList.toggle('paused',paused||over||!visible)
 }
 function select(index,manual=false){
    current=index;progress=0;last=performance.now()
    const f=features[current]
    for(let i=0;i<3;i++){
      parts[i].classList.toggle('current',current===i)
      parts[i].setAttribute('aria-hidden',current!==i)
      ticks[i].setAttribute('aria-pressed',current===i)
      ticks[i].firstChild.style.transform='scaleX(0)'
    }
    $('.filmCopy').innerHTML=`<div class="kicker">${f.section}</div><h1>${f.line}<br><i>${f.italic}</i></h1><p>${f.copy}</p><div class="filmActions">${lineButtons(f)}</div>`
    if(manual)paused=true
    setPlay()
 }
 function run(time){
    if(ending)return
    if(visible&&!paused&&!over&&!document.hidden&&!$('dialog').open){
      progress+=Math.min(100,time-last)/10500
      if(progress>=1)select((current+1)%3)
      ticks[current].firstChild.style.transform='scaleX('+progress+')'
    }
    last=time;raf=requestAnimationFrame(run)
 }
 select(0);raf=requestAnimationFrame(run)
 ticks.forEach((t,i)=>t.onclick=()=>select(i,true))
 play.onclick=()=>{paused=!paused;setPlay()}
 const hover=value=>{over=value;setPlay()}
 $('.filmCopy').onmouseenter=()=>hover(true)
 $('.filmCopy').onmouseleave=()=>hover(false)
 $('.filmCopy').onfocusin=()=>hover(true)
 $('.filmCopy').onfocusout=()=>hover(false)
 let touch
 hero.addEventListener('touchstart',e=>{touch=e.touches[0]},{passive:true})
 hero.addEventListener('touchend',e=>{
   if(!touch)return
   let dx=e.changedTouches[0].clientX-touch.clientX,dy=e.changedTouches[0].clientY-touch.clientY
   if(Math.abs(dx)>60&&Math.abs(dx)>Math.abs(dy)*1.6)select((current+(dx>0?2:1))%3,true)
 },{passive:true})
 const sync=()=>{
   head.classList.toggle('paper',scrollY>hero.clientHeight-head.offsetHeight-2)
   visible=scrollY<hero.clientHeight*.8
   if(!reduced.matches)scene.style.transform='translate3d(0,'+Math.min(scrollY*.18,hero.clientHeight*.18)+'px,0)'
   hero.classList.toggle('paused',paused||over||!visible)
 }
 sync();window.addEventListener('scroll',sync,{passive:true});window.addEventListener('resize',sync)
 $('.explore').onclick=()=>window.dispatchEvent(new CustomEvent('refit:explore',{detail:hero.offsetHeight-head.offsetHeight}))
 const tabs=[...document.querySelectorAll('[data-tab]')]
 const panel=i=>{
    const f=features[i]
    tabs.forEach((t,n)=>t.setAttribute('aria-pressed',i===n))
    $('.feature').innerHTML=`<div class="editPhoto"><img src="assets/${f.photo}.png" alt="${f.photoAlt}"></div><div class="editCopy">
    <div class="micro">In focus</div><h2>${i===2?'Eyewear passport':f.section}</h2><p>${f.detail}</p>
    <div class="filmActions">${lineButtons(f)}</div>
    <div class="serviceStrip"><span class="object object-${i===0?'fit':f.id}"></span><span>${['Photo or live camera','Camera or outline upload','Saved on this device'][i]}</span></div></div>`
 }
 tabs.forEach((t,i)=>t.onclick=()=>panel(i));panel(0)
 const sample=ctx.catalogue.slice(0,5)
 const colors=['#19243b','#ba915e','#43452e','#944522','#232222']
 $('.swatches').innerHTML=sample.map((f,i)=>`<button data-model="${i}" aria-label="${esc(f.name+' '+f.colour)}" title="${esc(f.name)}" style="--swatch:${colors[i]}">${ctx.imported?i+1:''}</button>`).join('')
 let dispose,miniDispose,closeMirror,task=0
 const dock=$('.tryDock'),stageButton=$('.tryStage')
 function unavailable(){
   dock.disabled=false
   $('.miniFrame').innerHTML=icon('glasses',42)
   dock.onclick=()=>modal('Live try-on unavailable','<p>Open this page in a browser with WebGL 2 and hardware acceleration. If the model could not load, check your connection and reload.</p>')
 }
 const ready=(button,index)=>lift=>{
   if(!lift&&button===dock)return unavailable()
   button.disabled=!lift
   button.hidden=!lift
   if(!lift)return
   button.onclick=()=>{
     if(ending||$('dialog').open)return
     closeMirror=openMirror(lift(),ctx,index)
   }
 }
 const fileBytes=fetch('assets/sienna.glb').then(r=>r.arrayBuffer())
 fileBytes.then(bytes=>readModel(bytes,true)).then(external=>{
   if(!ending)miniDispose=mountFrame($('.miniFrame'),{external},ready(dock,0))
 }).catch(()=>{if(!ending)unavailable()})
 const caption=$('.fine').textContent
 function choose(i){
    task++;$('.fine').textContent=caption;$('#modelStatus').textContent=''
    dispose?.();const f=sample[i]
    $('.modelInfo').innerHTML=`<h2>${esc(f.name)}</h2><p>${esc(f.colour)} &nbsp; / &nbsp; ${f.width} × ${f.height} mm</p>`
    document.querySelectorAll('[data-model]').forEach(b=>b.setAttribute('aria-pressed',String(i)===b.dataset.model))
    stageButton.disabled=true;stageButton.hidden=false
    dispose=mountFrame($('.model'),f,ready(stageButton,i+1))
 }
 document.querySelectorAll('[data-model]').forEach((b,i)=>b.onclick=()=>choose(i))
 $('.swatches').insertAdjacentHTML('afterbegin','<button data-model="sienna" title="Sienna · Tortoiseshell" aria-label="Sienna tortoiseshell" style="--swatch:linear-gradient(125deg,#261506,#b76624,#2e160f,#cd7327,#351809)"></button>')
 async function sienna(){
   const key=++task
   dispose?.()
   $('.modelInfo').innerHTML='<h2>Sienna</h2><p>Honey tortoiseshell</p>'
   $('.fine').textContent='3D concept · 140 mm display width. For visual review only.'
   $('#modelStatus').textContent=''
   document.querySelectorAll('[data-model]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.model==='sienna'))
   $('.model').innerHTML='<span>Preparing frame…</span>'
   try{
     stageButton.disabled=true;stageButton.hidden=false
     const bytes=await fileBytes
     if(ending||key!==task)return
     const external=await readModel(bytes,true)
     if(ending||key!==task)return
     dispose=mountFrame($('.model'),{external},ready(stageButton,0))
   }catch{if(!ending&&task===key)choose(0)}
 }
 $('[data-model="sienna"]').onclick=sienna
 sienna()
 $('#loadGlb').onclick=()=>$('#glbFile').click()
 $('#glbFile').onchange=async e=>{
   const file=e.target.files[0];if(!file)return
   e.target.value=''
   const key=++task
   const status=$('#modelStatus')
   status.textContent='Reading on device…'
   try{
    if(file.size>50e6)throw Error('size')
    const external=await readModel(await file.arrayBuffer())
    if(ending||task!==key)return
    dispose?.()
    $('.modelInfo').innerHTML='<h2>Custom frame</h2><p>'+esc(file.name)+'</p>'
    document.querySelectorAll('[data-model]').forEach(b=>b.setAttribute('aria-pressed',false))
    $('.fine').textContent='Local preview only. Catalogue dimensions stay unchanged.'
    status.textContent=''
    stageButton.hidden=true
    dispose=mountFrame($('.model'),{external})
   }catch{if(task===key)status.textContent='Use an uncompressed, self-contained GLB under 50 MB.'}
 }
 const reveal=new IntersectionObserver(entries=>entries.forEach(v=>{if(v.isIntersecting){v.target.classList.add('arrived');reveal.unobserve(v.target)}}),{threshold:.08})
 reveal.observe($('.editorial'));reveal.observe($('.collection'))
 ctx.cleanup=()=>{ending=true;closeMirror?.();cancelAnimationFrame(raf);miniDispose?.();dispose?.();reveal.disconnect();window.removeEventListener('scroll',sync);window.removeEventListener('resize',sync);head.classList.remove('paper')}
}
