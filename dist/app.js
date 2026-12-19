import {home} from './campaign.js'
import {passport} from './passport.js'
import {fit,study,report} from './fit.js'
import {lens,results} from './lens.js'
import {$,btn,icon,modal,actions,activate} from './ui.js'
import {validate} from './engine.js'
import {initMotion} from './motion.js'
import {authorise,requestFor,checkFit} from './verify.js'
import {startRun} from './trace.js'
import {checks} from './checks.js'
import {compare} from './compare.js'
import {picks} from './picks.js'
import {pilot} from './review.js'
const read=key=>{try{return JSON.parse(localStorage.getItem(key))}catch{return null}}
const records=key=>{const list=read(key);return Array.isArray(list)?list.filter(r=>r&&Number.isFinite(r.time)):[]}
const get=async path=>(await fetch(path)).json()
const [catalogue,recordings]=await Promise.all([get('catalogue.json'),get('study.json')])
let custom
try{custom=validate(read('refit.custom'))}catch{}
const ctx={catalogue:custom||validate(catalogue),imported:!!custom,study:recordings,history:records('refit.sessions'),linked:null,
 save(type,data){
   const run=startRun('Passport · '+(type==='fit'?'fit report':'candidate'))
   let at=performance.now()
   const gate=type==='lens'?authorise(requestFor(data.selection,data.width),data.rad,this.catalogue):
     {allowed:type==='fit'&&checkFit(data),reason:'Check report against review thresholds'}
   run.step('Permission check',at,gate.reason,gate.allowed?'ok':'blocked')
   if(!gate.allowed){
     run.finish('Blocked',type==='lens'?'outside':'fit')
     modal('Save blocked','<p>'+gate.reason+'</p>');return false
   }
   at=performance.now()
   const next=[{...data,type,id:crypto.randomUUID(),time:Date.now()},...this.history].slice(0,50)
   try{localStorage.setItem('refit.sessions',JSON.stringify(next))}
   catch{
     run.step('Browser storage',at,'Storage unavailable','blocked');run.finish('Save failed')
     modal('Could not save','<p>Check site storage or export and clear older records.</p>');return false
   }
   this.history=next
   run.step('Passport',at,type==='fit'?'Report saved':'Shortlisted for human review')
   run.finish('Saved locally')
   return true
 },
 favourites:records('refit.favourites'),
 toggleStyle({key,name,colour}){
   const next=this.favourites.some(f=>f.key===key)?this.favourites.filter(f=>f.key!==key):[{key,name,colour,time:Date.now()},...this.favourites]
   localStorage.setItem('refit.favourites',JSON.stringify(next))
   this.favourites=next
 },
 persist(){localStorage.setItem('refit.sessions',JSON.stringify(this.history))}
}
ctx.photoFrames=validate(catalogue)
const nav=[['studio','Studio','layout-grid'],['compare','Try-on','camera'],['fit','FitCheck','scan-face'],['lens','ReFrame','glasses'],['passport','Passport','book-user']]
const object=id=>'<span aria-hidden="true" class="object object-'+id+'"></span>'
$('nav').innerHTML='<span class="rail"></span>'+nav.map(([id,label])=>'<a href="#'+id+'">'+object(id)+label+'</a>').join('')
initMotion()
$('#help').innerHTML=icon('circle-help',21)
$('#help').onclick=()=>modal('About this studio',`<p>Use FitCheck to compare two neutral holds. ReFrame compares a single lens tracing with the openings in a catalogue. All recommendations need an optician’s review.</p>
<h3>Privacy</h3><p>Photos stay in this tab unless you save a comparison PNG to your device. Saved reports, lens outlines and favourite frames stay in this browser. Use Passport to remove them. This prototype assumes one wearer per browser profile.</p>
<h3>Research replay</h3><p>Niehorster, Pettenella, Marano, Carminati, Merigo & Nyström (2026). <a href="https://doi.org/10.1145/3803534" target="_blank" rel="noreferrer">Slippage of head-worn glasses during real-world behavior</a>. P01, Ray-Ban Meta, resampled and centred. <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noreferrer">CC BY-NC-SA 4.0</a>.</p>
<div class="row">${btn('Manage catalogue','sliders-horizontal','catalogue','outline')}${btn('Studio checks','activity','checks','outline')}</div>`)
function manage(){
 modal('Frame catalogue',`<p>${ctx.catalogue.length} ${ctx.imported?'imported':'illustrative'} frames active. The demo prices and shapes are examples. Opening a saved trace runs it against the current catalogue.</p>
 <a href="catalogue.json" download>Download example JSON</a><p class="small">Import an array with the same fields. Optionally provide 180 radii in mm per frame, clockwise from the right. See the README for details.</p>
 <input type="file" accept=".json" id="catalog" hidden><div class="row">${btn('Import JSON','upload','import')}${btn('Restore example','rotate-ccw','restore','outline')}</div><p id="notice" role="alert"></p>`)
 $('#catalog').onchange=async e=>{
   const file=e.target.files[0];if(!file)return
   const run=startRun('Catalogue import'),at=performance.now()
   try{
    if(file.size>12*1024*1024)throw Error('Use a JSON file below 12 MB.')
    const data=validate(JSON.parse((await file.text()).replace(/^\uFEFF/,'')))
    localStorage.setItem('refit.custom',JSON.stringify(data))
    run.step('Schema and storage',at,data.length+' rows accepted');run.finish('Imported');location.reload()
   }catch(err){
    run.step('Schema and storage',at,'Import rejected · previous catalogue retained','blocked');run.finish('Blocked','catalogue')
    $('#notice').textContent=err instanceof SyntaxError?'Invalid JSON. Check the example format.':err.message
   }
 }
}
function route(){
 ctx.cleanup?.();ctx.cleanup=null
 $('dialog').close()
 for(const k of Object.keys(actions))delete actions[k]
 const [page='studio',recordId]=(location.hash.slice(1)||'studio').split('/')
 if(page!=='picks'&&page!=='compare')ctx.collection=null
 document.body.classList.toggle('landing',page==='studio')
 document.querySelectorAll('nav a').forEach(a=>{
  if(a.hash==='#'+(page==='study'?'fit':page==='sample'?'lens':page==='picks'?'compare':page))a.setAttribute('aria-current','page')
  else a.removeAttribute('aria-current')
 })
 activate({fit:()=>location.hash='fit',lens:()=>location.hash='lens',study:()=>location.hash='study',sample:()=>location.hash='sample',passport:()=>location.hash='passport',
  compare:()=>location.hash='compare',picks:()=>location.hash='picks',live:()=>{
    const dock=document.querySelector('.tryDock')
    if(!dock?.disabled)return dock?.click()
    modal('Preparing live try-on','<p>Loading the Sienna model. Try again in a moment or use a photo.</p>'+btn('Try a photo','camera','compare'))
  },
  checks:()=>{$('dialog').close();location.hash='checks'},close:()=>$('dialog').close(),catalogue:manage,import:()=>$('#catalog').click(),restore:()=>{localStorage.removeItem('refit.custom');location.reload()},
  export:()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({research:ctx.study.source,license:ctx.study.license,changes:ctx.study.changes,sessions:ctx.history,favourites:ctx.favourites},null,2)],{type:'application/json'}));a.download='refit-passport.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)},
  guide:()=>modal('How it works',`<p><b>Compare two styles.</b> Open Try-on for a front-facing photo or tap Compare in the live camera. Choose a look, change its frame and save a comparison to your device.</p><p><b>Try on live.</b> Choose Sienna on the Studio landing page, allow camera access and look straight ahead. No stickers needed. Adjust the size for a visual preview or select Before to compare.</p><ol><li><b>Test the fit.</b> Wear your glasses and compare the rims live. Add two pink hinge stickers for a measured report, or explore the study recordings.</li><li><b>Choose Find frames.</b> The report tells ReFrame whether to prioritise adjustable nose pads.</li><li><b>Compare outlines.</b> Use the sample lens or a dark tracing. Review the overlay and save a candidate for an optician.</li></ol>${btn('Start with a sample','play','study')}`)
 })
 const saved=page==='passport'&&recordId&&ctx.history.find(r=>r.id===recordId)
 if(saved)(saved.type==='fit'?report:results)(ctx,saved)
 else if(page==='sample'){lens(ctx);actions.sample()}
 else ({fit,lens,study,passport,checks,pilot,compare,picks,studio:home}[page]||home)(ctx)
 window.dispatchEvent(new Event('refit:route'))
 $('main').focus({preventScroll:true})
}
document.addEventListener('click',e=>{
 const current=e.target.closest('nav a,.brand')
 if(current&&current.hash===location.hash){e.preventDefault();route();return}
 const key=e.target.closest('[data-action]')?.dataset.action
 if(key)actions[key]?.()
 if(e.target===$('dialog')&&e.target.getBoundingClientRect().left>e.clientX)$('dialog').close()
})
window.addEventListener('hashchange',route)
window.addEventListener('pagehide',()=>ctx.cleanup?.())
route()
