import {esc} from './ui.js'
import {model,readModel,disposeFrame} from './viewer.js'
import {outline,points} from './engine.js'

export const heart='<svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M12 21 3.6 12.6C-2 6.5 6.1-1 12 5.8 17.9-1 26 6.5 20.4 12.6Z"/></svg>'
const chevron='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>'
export const styles=ctx=>[
 {key:'sienna',name:'Sienna',colour:'Honey tortoiseshell',asset:'sienna'},
 ...ctx.catalogue.slice(0,14).map(f=>({
    key:ctx.imported?'custom:'+JSON.stringify([f.id,f.name,f.width,f.height,f.power,f.colour,f.radii,f.adjustable]):f.id,
    frame:f,name:f.name,colour:f.colour,asset:ctx.imported?null:f.id
 }))
]
export function thumbnail(item){
 if(item.front)return '<img src="'+item.url+'" alt="" draggable="false">'
 if(item.asset)return '<img src="assets/frames/'+item.asset+'.webp" alt="" draggable="false">'
 const f=item.frame,line=points(f.radii||outline(f)).join(' ')
 return '<svg viewBox="-89 -37 178 74" aria-hidden="true">'+[-1,1].map(s=>'<polygon transform="translate('+s*(f.width/2+10)+' 0) scale('+s+' 1)" fill="#bdd2de42" stroke="#211d1c" stroke-width="3" points="'+line+'"/>').join('')+'<path d="M-11 -4 Q0 -11 11 -4" fill="none" stroke="#211d1c" stroke-width="3"/></svg>'
}
export async function loadStyle(item){
 if(item.front){
   const [T,{uploadModel}]=await Promise.all([import('./assets/three.js'),import('./upload-model.js')])
   return {external:uploadModel(T,item)}
 }
 if(item.frame)return item.frame
 const bytes=await fetch('assets/sienna.glb').then(r=>r.arrayBuffer())
 return {external:await readModel(bytes,true)}
}
export function switcherMarkup(items){
 return `<div class="pickRow" hidden>
 <button aria-label="Previous frame" class="stepFrame previous">${chevron}</button>
 <div class="pickList" role="group" aria-label="Choose a frame">${items.map((item,i)=>`<button data-style="${i}" title="${esc(item.name+' · '+item.colour)}">${thumbnail(item)}<span>${esc(item.name)}</span></button>`).join('')}</div>
 <button aria-label="Next frame" class="stepFrame next">${chevron}</button></div>`
}
// The original studio mesh stays in its scene. Cache alternatives only until
// the mirror closes, then return the unmodified canvas to its original host.
export function wardrobe(view,ctx,items,start,d,reduced,signal){
 const {T,scene,renderer,camera,canvas}=view
 const cache=new Map([[start,view.glasses]])
 const list=d.querySelector('.pickList'),buttons=[...list.children],save=d.querySelector('.keepFrame')
 let current=start,requested=start,transition=null,closed=false,ticket=0
 const find=s=>d.querySelector(s)
 let timeout
 const notify=msg=>{
   clearTimeout(timeout)
   find('.frameNotice').textContent=msg
   if(msg)timeout=setTimeout(()=>notify(''),2400)
 }
 const saved=i=>ctx.favourites.some(r=>r.key===items[i].key)
 function update(){
   const item=items[current]
   find('.mirrorHeader h2').textContent=item.name
   find('.finishName').textContent=item.colour
   save.setAttribute('aria-pressed',saved(current))
   save.setAttribute('aria-label',saved(current)?'Remove from Passport':'Save to Passport')
   save.title=save.getAttribute('aria-label')
   buttons.forEach((b,i)=>b.setAttribute('aria-pressed',i===current))
 }
 function reveal(i,instant=false){
   const b=buttons[i]
   list.scrollTo({left:b.offsetLeft+(b.offsetWidth-list.clientWidth)/2,top:b.offsetTop+(b.offsetHeight-list.clientHeight)/2,behavior:instant||reduced?'instant':'smooth'})
 }
 const ro=new ResizeObserver(()=>{if(list.clientWidth)reveal(requested,true)})
 ro.observe(list)
 update()
 save.onclick=()=>{
   if(items[current].front)return
   try{
     ctx.toggleStyle(items[current])
     update()
     notify(saved(current)?'Saved to Passport':'Removed from Passport')
   }catch{notify('Could not save in this browser')}
 }
 function settle(){
   if(!transition)return
   cache.get(current).visible=false
   current=transition.to
   update()
   transition=null
   canvas.style.removeProperty('transform')
   canvas.style.removeProperty('opacity')
 }
 async function choose(index,focus=false){
   const i=(index+items.length)%items.length
   const token=++ticket
   if(focus)buttons[i].focus({preventScroll:true})
   requested=i
   reveal(i)
   notify('')
   d.querySelector('.compareView[aria-pressed=true]')?.click()
   if(i===transition?.to)return
   if(i===current&&!transition)return
   if(!cache.has(i)){
     buttons[i].setAttribute('aria-busy','true')
     let object
     try{
       const style=await loadStyle(items[i])
       object=style.external||model(T,style)
       if(closed||token!==ticket){disposeFrame(object);return}
       // Compile before the fade so the previous pair remains fully visible.
       await renderer.compileAsync(object,camera,scene)
       if(closed||token!==ticket){disposeFrame(object);return}
       object.visible=false
       scene.add(object)
       cache.set(i,object)
     }catch{
       if(object)disposeFrame(object)
       if(!closed&&token===ticket){requested=transition?.to??current;notify('Could not load this frame. Choose another.')}
       return
     }finally{buttons[i].removeAttribute('aria-busy')}
   }
   if(closed||token!==ticket)return
   if(transition&&!transition.swapped){transition.to=i;return}
   if(i===current)return
   const now=performance.now()
   // Reverse the fade if another frame is picked midway through its entrance.
   const reverse=transition?Math.max(0,(1-(now-transition.at)/360)/.55):0
   transition={to:i,at:now-162*reverse,swapped:false}
   if(reduced)settle()
 }
 buttons.forEach((b,i)=>b.onclick=()=>choose(i))
 find('.previous').onclick=()=>choose(requested-1)
 find('.next').onclick=()=>choose(requested+1)
 d.addEventListener('keydown',e=>{
   if(e.target.matches('input')||!list.clientWidth||!['ArrowLeft','ArrowRight'].includes(e.key))return
   e.preventDefault()
   choose(requested+(e.key==='ArrowLeft'?-1:1),true)
 },{signal})
 return {
   get sienna(){return current===0},
   get item(){return items[current]},
   step(now){
     if(transition){
       const t=Math.min(1,Math.max(0,(now-transition.at)/360))
       if(t>=.45&&!transition.swapped){
         cache.get(current).visible=false
         current=transition.to
         transition.swapped=true
         update()
       }
       const distance=t<.45?t/.45:(1-t)/.55
       const amount=distance*distance*(3-2*distance)
       canvas.style.opacity=String(1-amount)
       canvas.style.transform='translateY('+(-13*amount)+'px)'
       if(t===1)settle()
     }
     return cache.get(current)
   },
   dispose(){
     closed=true
     clearTimeout(timeout)
     ro.disconnect()
     canvas.style.removeProperty('opacity');canvas.style.removeProperty('transform')
     for(const [i,obj] of cache)if(i!==start)disposeFrame(obj)
   }
 }
}
