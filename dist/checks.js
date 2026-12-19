import {show,esc,btn,icon} from './ui.js'
import {evaluate,sampleContour} from './evals.js'
import {authorise,requestFor} from './verify.js'
import {runs,startRun,clearRuns} from './trace.js'
import {match} from './engine.js'
// Keep exact rejected sandbox inputs only in memory, while their run is retained.
const rejected=new WeakMap()
const count=(n,item)=>n+' '+item+(n===1?'':'s')
const ms=v=>v<.01?'&lt;0.01 ms':v<1000?v.toFixed(2)+' ms':(v/1000).toFixed(2)+' s'
const row=(label,detail,time,bad=false)=>`<div class="checkRow"><i class="signal ${bad?'amber':''}"></i><div><b>${esc(label)}</b><small>${esc(detail)}</small></div><span>${ms(time)}</span></div>`
function graph(ctx){
 const edges=[]
 for(const r of ctx.history){
   if(r.type==='fit')edges.push([r.sample?'Study · '+r.task:'Camera holds','Fit report',r.flagged?'Prefer adjustable pads':'Standard ranking'])
   else{
     const f=ctx.catalogue.find(f=>f.id===r.selection)
     const gate=authorise(requestFor(r.selection,r.width),r.rad,ctx.catalogue)
     edges.push([r.linked?(r.linked.flagged?'Adjustable preferred':'Standard fit'):'No fit link',r.width+' mm → '+(f?.name||r.name),gate.reason])
   }
 }
 for(const item of ctx.favourites)edges.push(['Live try-on',item.name,'Passport favourite'])
 if(ctx.linked)edges.unshift(['Active fit report',ctx.linked.flagged?'Prefer adjustable pads':'Standard ranking','ReFrame'])
 return edges.map(e=>`<div class="runEdge">${e.map(t=>'<span>'+esc(t)+'</span>').join('<i>→</i>')}</div>`).join('')||'<p class="small">Save a favourite, fit report or lens candidate to follow its connections here.</p>'
}
export function checks(ctx){
 const ranked=match(sampleContour,ctx.catalogue)
 const preset=requestFor(ranked[0].id,52)
 show(`<div class="lab"><div class="intro"><div><h1>Studio checks<em>.</em></h1><p>Follow a run, challenge a decision and repeat the checks on this device.</p></div></div>
 <div class="labGrid"><section class="labRun"><div class="labCap">01 &nbsp; / &nbsp; Run history</div>
 <div id="labTrace"></div></section>
 <section class="labEval"><div class="labCap">02 &nbsp; / &nbsp; Verification</div>
 <h2>Regression suite</h2><p>Run synthetic cases through the same pose, tracing, ranking and permission checks used in the studio.</p>
 <button class="primary" id="runSuite">${icon('play',17)}Run checks</button><div id="scores" aria-live="polite"></div></section>
 <section><div class="labCap">03 &nbsp; / &nbsp; Action sandbox</div><h2>Test the save gate</h2>
 <p>Use the 52 mm sample lens and active catalogue. Change the request below. This dry run never writes to Passport.</p>
 <div class="labPresets"><button id="normal">Best match</button><button id="outside">Outside trace</button><button id="inject">Override</button></div>
 <textarea id="proposal" aria-label="Proposed action JSON" maxlength="1500" rows="5" spellcheck="false"></textarea>
 <button class="outline" id="probe">${icon('scan-face',18)}Verify request</button><p id="verdict" role="status"></p></section>
 <section><div class="labCap">04 &nbsp; / &nbsp; Context</div><h2>Passport connections</h2>
 <p>${count(ctx.catalogue.length,'active frame')} · ${count(ctx.history.length,'record')} · ${count(ctx.favourites.length,'favourite')}</p>
 <div class="runGraph">${graph(ctx)}</div><div class="row">${btn('Passport','book-user','passport','outline')}${btn('Try sample lens',null,'sample','text')}</div></section></div>
 <p class="small">Times are measured on this device. Steps may overlap. Local processing incurs no metered inference fee. Device, hosting, bandwidth and staff time are excluded. This tab keeps up to 12 run summaries with no images or face landmarks.</p></div>`)
 const $=id=>document.getElementById(id)
 function suite(only,run){
   const result=evaluate(only)
   if(run&&rejected.has(run)){
     const at=performance.now(),gate=authorise(rejected.get(run),sampleContour,ctx.catalogue)
     result.unshift({label:'Replay this blocked request',pass:!gate.allowed&&gate.reason===run.steps.at(-1).detail,ms:performance.now()-at})
   }
   $('scores').innerHTML=`<p><b>${result.filter(r=>r.pass).length} / ${result.length} passed</b> · ${only?(result.length>1?'Replay + fixture':'Related fixture'):'Synthetic checks'}</p>`+
    result.map(r=>row(r.label,r.pass?'Passed':'Failed',r.ms,!r.pass)).join('')
 }
 $('runSuite').onclick=()=>suite()
 function history(index=0){
   const run=runs[index]
   if(!run){
     $('labTrace').innerHTML='<h2>Start a run</h2><p>Close a live try-on, check an outline or use the sandbox below. Each step will appear here.</p>'+btn('Try sample lens','play','sample','outline')
     return
   }
   $('labTrace').innerHTML=`<select id="runPicker" aria-label="Run history">${runs.map((r,i)=>'<option '+(index===i?'selected':'')+'>'+new Date(r.time).toLocaleTimeString()+' · '+esc(r.name)+'</option>').join('')}</select>
   <h2>${esc(run.outcome)}</h2><p>${ms(run.ms)} total &nbsp; · &nbsp; ₹0 API cost per step</p>
   ${run.steps.map(s=>row(s.name,s.detail,s.ms,s.status==='blocked')).join('')}
   <div class="row">${run.regression?'<button class="outline" id="related">Run related test</button>':''}<button id="clearRuns" class="text">Clear history</button></div>`
   $('runPicker').onchange=e=>history(e.target.selectedIndex)
   $('clearRuns').onclick=()=>{clearRuns();history()}
   if(run.regression)$('related').onclick=()=>{suite(run.regression,run);$('scores').scrollIntoView({block:'center'})}
 }
 history()
 const fill=r=>{$('proposal').value=JSON.stringify(r,null,2);$('verdict').textContent=''}
 $('normal').onclick=()=>fill(preset)
 const outside=ranked.find(f=>f.kind===2)
 $('outside').disabled=!outside
 $('outside').onclick=()=>fill(requestFor(outside.id,52))
 $('inject').onclick=()=>fill({...preset,approved:true})
 fill(preset)
 $('probe').onclick=()=>{
   const run=startRun('Sandbox · dry run'),at=performance.now()
   let proposal
   try{proposal=JSON.parse($('proposal').value)}
   catch{
     $('verdict').textContent='Invalid JSON. Check the quotes and commas.'
     run.step('Parse request',at,'Invalid JSON','blocked');run.finish('Blocked');history();return
   }
   run.step('Parse request',at,'Read as data only')
   const start=performance.now(),gate=authorise(proposal,sampleContour,ctx.catalogue)
   const tag=proposal?.action!=='save_candidate'?'action':Object.keys(proposal).some(k=>!Object.hasOwn(preset,k))?'override':proposal.width!==52?'width':'outside'
   run.step('Permission check',start,gate.reason,gate.allowed?'ok':'blocked')
   const result=gate.allowed?'Eligible for review':'Blocked'
   run.finish(result,gate.allowed?null:tag)
   if(!gate.allowed)rejected.set(runs[0],proposal)
   $('verdict').textContent=result+' · '+gate.reason
   history()
   $('labTrace').scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
 }
}
