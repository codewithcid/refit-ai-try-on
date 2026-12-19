import icons from './icons.js'
export const $=s=>document.querySelector(s)
export const icon=(name,n=20)=>'<svg width="'+n+'" height="'+n+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[name]+'</svg>'
export const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
export const btn=(label,ico,action,cls='primary')=>'<button class="'+cls+'" data-action="'+action+'">'+(ico?icon(ico,19):'')+label+'</button>'
export const intro=(title,desc)=>'<div class="intro"><div><h1>'+title+'<em>.</em></h1><p>'+desc+'</p></div></div>'
export function modal(title,body){
 const d=$('dialog')
 d.innerHTML='<div class="between"><h2>'+title+'</h2><button aria-label="Close" data-action="close">'+icon('x')+'</button></div>'+body
 if(!d.open)d.showModal()
}
export const error=e=>{const p=$('#error');if(p)p.textContent=e.message||String(e)}
export const media=async (facing='user')=>navigator.mediaDevices.getUserMedia({video:{width:{ideal:960},facingMode:{ideal:facing}},audio:false})
export const stop=s=>s?.getTracks().forEach(t=>t.stop())
export const mirrorButton=`<button class="flipPreview" type="button" aria-label="Mirror preview" hidden>
 <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" aria-hidden="true">
 <path d="M12 2v20" stroke-dasharray="3 2"/><path d="M9 5v14H2ZM15 5v14h7Z"/></svg><span>Mirror</span></button>`

// Mirroring is display-only. Keep pixels used by MediaPipe, FitCheck and
// outline capture in their original camera coordinates.
export function previewMirror(stream,display,button){
 const facing=stream.getVideoTracks()[0]?.getSettings?.()?.facingMode
 const rear=facing==='environment'
 const key=rear?'refit.mirror.rear':'refit.mirror.selfie'
 let mirrored=!rear
 try{
   const saved=localStorage.getItem(key)
   if(saved!==null)mirrored=saved==='true'
 }catch{}
 function apply(){
   display.dataset.mirrored=String(mirrored)
   display.setAttribute('aria-label',mirrored?'Mirrored camera preview':'Camera preview')
   button.setAttribute('aria-pressed',String(mirrored))
   button.title=mirrored?'Turn mirroring off':'Turn mirroring on'
 }
 apply()
 button.hidden=false
 button.onclick=()=>{
   mirrored=!mirrored
   apply()
   try{localStorage.setItem(key,String(mirrored))}catch{}
 }
}
export const sourceTag=sample=>'<span class="tag">'+(sample?'Sample data':'Local capture')+'</span>'
export const actions={}
export function show(html){
  $('main').innerHTML='<div class="page">'+html+'</div>'
  window.dispatchEvent(new Event('refit:view'))
}
export function activate(map){Object.assign(actions,map)}
export function cameraError(e){
 return /NotAllowed|Security/.test(e.name)?'Camera access is blocked. Allow camera access in this browser or try the sample.':'Camera unavailable. Close other camera apps, check the connection or try the sample.'
}
