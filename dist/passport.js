import {$,btn,esc,icon,modal,show,activate} from './ui.js'
import {styles,loadStyle,thumbnail,heart} from './wardrobe.js'
import {openMirror} from './mirror.js'
import {mountFrame,disposeFrame} from './viewer.js'
import {stamp,glyph,chip,flight,securityLines} from './insignia.js'
import {openVisit,storedProfile} from './visit.js'

const arrow=glyph('arrow',19)
const services=[
 ['Live try-on','Try a frame and tap the heart to keep it.',0,'try0'],
 ['FitCheck','Check how your glasses move and save a report.',1,'fit'],
 ['ReFrame','Find a new frame for your existing lenses.',2,'lens']
]
const tabs=['All','Favourites','Fit reports','Lens matches']
const date=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric'})
export function passport(ctx){
 const items=styles(ctx)
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
 let filter=0,ended=false,closeMirror,dispose,request=0
 show(`<section class="passHero">
   <picture><source media="(max-width: 680px)" srcset="assets/pass-mobile.png"><img src="assets/pass-cover.png" alt="Navy RE:FIT passport with a gold glasses emblem, a ticket and tortoiseshell frames" fetchpriority="high"></picture>
   <div class="passCover"><div class="edition">${chip} Personal collection</div>
   <h1>Eyewear<br><i>Passport</i>${flight}</h1>
   <p>Save your favourites and bring your shortlist to the store with one QR code.</p>
   <button class="visitLaunch" aria-haspopup="dialog">${glyph('all',18)} <span id="visitCaption"></span> ${arrow}</button>
   <button class="passLaunch quickTry"><span class="passSource"></span>${glyph('camera')} Live try-on ${arrow}</button></div>
 </section>
 <section class="journal" aria-label="Your collection">
   <div class="journalBar"><div class="passTabs" role="group" aria-label="Filter saved items"></div>
   <div class="passTools"><button class="passTool" data-action="checks">${icon('activity',18)}Checks</button><button class="passTool" data-action="catalogue">${glyph('stack',18)}Catalogue</button><button class="passTool" data-action="export">${glyph('export',18)}Export</button></div></div>
   <div class="passBody"></div>
 </section>`)
 document.body.classList.add('bookPage')
 const hero=$('.passHero'),banner=hero.querySelector('img')
 const refreshVisit=()=>{
   const p=storedProfile(ctx)
   $('#visitCaption').textContent=p?(p.expires>Date.now()?'Show store pass':'Refresh store pass'):'Create store pass'
   if(p?.nickname)hero.querySelector('.edition').lastChild.textContent=' '+p.nickname+' · Personal collection'
   else hero.querySelector('.edition').lastChild.textContent=' Personal collection'
 }
 refreshVisit()
 $('.visitLaunch').onclick=()=>openVisit(ctx,null,refreshVisit)
 function sync(){
   if(!reduced)banner.style.translate='0 '+Math.min(scrollY,hero.offsetHeight)*.12+'px'
 }
 sync()
 window.addEventListener('scroll',sync,{passive:true})
 window.addEventListener('resize',sync)
 function cleanup(){
   ended=true;request++
   closeMirror?.();dispose?.()
   window.removeEventListener('scroll',sync)
   window.removeEventListener('resize',sync)
   document.body.classList.remove('bookPage')
 }
 ctx.cleanup=cleanup
 const body=$('.passBody')
 const quick=$('.quickTry')
 quick.onclick=()=>launch(0,quick)
 async function launch(index,button=body.querySelector('[data-action="try'+index+'"]')){
   if(!button||button.hasAttribute('aria-busy')||$('dialog').open)return
   document.querySelectorAll('.passLaunch[aria-busy]').forEach(el=>el.removeAttribute('aria-busy'))
   const key=++request
   const host=button.querySelector('.passSource')
   button.setAttribute('aria-busy','true')
   const failed=()=>{
     button.removeAttribute('aria-busy')
     if(!ended&&key===request)modal('Live try-on unavailable','<p>Check the connection and open this page with WebGL 2 enabled.</p>')
   }
   try{
     const frame=await loadStyle(items[index])
     if(ended||request!==key||!button.isConnected){if(frame.external)disposeFrame(frame.external);return}
     dispose?.()
     dispose=mountFrame(host,frame,lift=>{
       if(!lift)return failed()
       if(ended||request!==key||!button.isConnected||$('dialog').open){dispose?.();return}
       button.removeAttribute('aria-busy')
       closeMirror=openMirror(lift(),ctx,index,()=>{
         dispose?.();dispose=null
         if(ended)return
         render()
         const after=body.querySelector('[data-action="try'+index+'"]')
         if(button===quick&&!quick.hidden)quick.focus({preventScroll:true})
         else after?.focus({preventScroll:true})
       })
     })
   }catch{failed()}
 }
 items.forEach((_,i)=>activate({['try'+i]:()=>launch(i)}))
 function startTile([title,desc,index,action]){
   return `<button class="passTile passLaunch ink${index}" data-action="${action}">
     <span class="passSource"></span>
     <span class="stampArt">${securityLines}<span class="folio">0${index+1}</span>${stamp(index)}</span>
     <span class="passText"><strong>${title} ${arrow}</strong><span>${desc}</span></span>
   </button>`
 }
 function favourite(entry){
   const i=items.findIndex(item=>entry.key===item.key)
   const id=ctx.favourites.indexOf(entry)
   activate({['unheart'+id]:()=>{ctx.toggleStyle(entry);render()}})
   return `<article class="passCard ink0">
     <div class="passVisual">${securityLines}<div class="passObject">${i<0?glyph('lens',64):thumbnail(items[i])}</div>${stamp(0)}
     <button class="removeStyle" data-action="unheart${id}" aria-label="Remove ${esc(entry.name)} from favourites" title="Remove from favourites">${heart}</button></div>
     <div class="passDate">Favourite &nbsp; / &nbsp; ${date.format(entry.time)}</div>
     <h2>${esc(entry.name)}</h2><p>${esc(entry.colour)}</p>
     ${i<0?'<small>Unavailable in the current catalogue</small>':`<button class="passLaunch under" data-action="try${i}"><span class="passSource"></span>Try on live ${arrow}</button>`}
   </article>`
 }
 function record(r){
   const i=ctx.history.indexOf(r),isFit=r.type==='fit'
   const found=!isFit&&items.find(item=>item.frame?.id===r.selection)
   activate({
     ['read'+i]:()=>{location.hash='passport/'+r.id},
     ['link'+i]:()=>{ctx.linked=r;location.hash='lens'},
     ['delete'+i]:()=>modal('Delete this record?',`<p>Any separately saved comparisons will keep their linked readings.</p>${btn('Delete record','trash-2','remove'+i)}`),
     ['remove'+i]:()=>{ctx.history.splice(i,1);ctx.persist();if(ctx.linked?.id===r.id)ctx.linked=null;$('dialog').close();render()}
   })
   const title=isFit?(r.sample?esc(r.task):'Live fit report'):esc(r.name)
   const caption=isFit?(r.flagged?'Review frame stability':'Review with wearer'):esc(r.width)+' mm lens outline'
   return `<article class="passCard ink${isFit?1:2}">
    <div class="passVisual">${securityLines}${found?'<div class="passObject">'+thumbnail(found)+'</div>':''}${stamp(isFit?1:2)}
    <button class="removeStyle trash" data-action="delete${i}" aria-label="Delete ${title}">${icon('trash-2',18)}</button></div>
    <div class="passDate">${isFit?'FitCheck':'ReFrame'} &nbsp; / &nbsp; ${r.sample?'Sample':'Local'} &nbsp; / &nbsp; ${date.format(r.time)}</div>
    <h2>${title}</h2><p>${caption}</p>
    <div class="passLinks">${btn('Open',null,'read'+i,'under')}${isFit?btn('Use in ReFrame',null,'link'+i,'under'):''}</div></article>`
 }
 function render(){
   const entries=[...ctx.history,...ctx.favourites].sort((a,b)=>b.time-a.time)
   const groups=[entries,ctx.favourites,ctx.history.filter(r=>r.type==='fit'),ctx.history.filter(r=>r.type==='lens')]
   const records=groups[filter]
   $('.passTools [data-action="export"]').hidden=!entries.length
   quick.removeAttribute('aria-busy')
   $('.passTabs').innerHTML=tabs.map((name,i)=>`<button data-group="${i}" aria-pressed="${i===filter}">${glyph(['all','fav','fit','lens'][i])}${name}<sup>${groups[i].length}</sup></button>`).join('')
   $('.passTabs').querySelectorAll('button').forEach((tab,i)=>tab.onclick=()=>{
     if(i===filter)return
     request++;dispose?.();dispose=null
     filter=i;render()
     $('.passTabs').children[i].focus({preventScroll:true})
   })
   const title=records.length?(filter?tabs[filter]:'Your stamps'):filter?['','Save a favourite','Create a fit report','Find a lens match'][filter]:'Collect your first stamp'
   const content=records.length?records.map(r=>r.type?record(r):favourite(r)).join(''):
     (filter?[services[filter-1]]:services).map(startTile).join('')
   body.innerHTML=`<div class="pageTitle"><h2>${title}</h2><span>Saved in this browser</span></div><div class="passGrid${filter&&!records.length?' single':''}">${content}</div>`
 }
 render()
}
