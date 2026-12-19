import {show,btn} from './ui.js'
import {forgetInputs} from './review-input.js'
import {attempts,clearAttempts,price,cost,breakdown,status,mb,eligible,uniqueCases,duration,seconds,paise} from './pilot.js'
import {rules,setLimit} from './compare-engine.js'
import {evaluateTryOn,decision} from './try-cases.js'
import {sessionProof,sensitivity,exampleCharges} from './decision-proof.js'
import {batchProof} from './batch-proof.js'
let blind
const observations=[]
const fields=[
 ['volume','Shortlist sessions',10000],['baseline','Baseline purchase rate (%)',4],['target','Proposed rate (%)',4.4],
 ['margin','Contribution per order (₹)',500],['fee','Delivery per session (₹)',.10],['review','Staff review rate (%)',2],
 ['minutes','Minutes per review',2],['wage','Staff cost per hour (₹)',180]
]
const scenario=Object.fromEntries(fields.map(([key,,v])=>[key,v]))
const percent=(n,d)=>d?(100*n/d).toFixed(1)+'%':'—'
const money=n=>'₹'+n.toLocaleString('en-IN',{maximumFractionDigits:3})
const input=(key,name,val,max)=>`<label>${name}<input type="number" min="0" max="${max}" step="any" value="${val}" id="${key}" required></label>`
export function pilot(ctx){
 const $=id=>document.getElementById(id)
 let disposeBlind,closed=false,validScenario=false
 if(ctx)ctx.cleanup=()=>{closed=true;disposeBlind?.()}
 let tests=evaluateTryOn()
 show(`<div class="pilot"><div class="intro"><div><h1>Try-on evaluation<em>.</em></h1><p>Can a shopper go from ten suggestions to two favourites and choose with confidence?</p></div></div>
 <div class="launch"><div><div class="labCap">TRACK 03 &nbsp; / &nbsp; PILOT DECISION</div><h2 id="call"></h2><p id="summary"></p></div>
 <div class="row">${btn('Try ten frames',null,'picks','outline')}<button id="exportEval" class="primary">Export evidence</button></div>
 <div id="proofStrip"></div></div>
 <div class="evidenceNav" role="group" aria-label="Evidence">
 <button data-jump="spec" aria-expanded="false" aria-controls="spec">Product spec</button>
 <button data-jump="reviewPanel">Review log</button><button data-jump="evalPanel">Eval set</button>
 <button data-jump="pricingPanel">Cost per image</button><button data-jump="shopPanel">Shopper test</button>
 <button data-jump="unitPanel">Unit economics</button>
 <button data-jump="blindPanel" aria-expanded="false" aria-controls="blindPanel">Blind comparison ↗</button></div>
 <div id="spec" class="proofSheet" hidden>
 <div class="labCap">Product spec &nbsp; / &nbsp; Ten frames to two</div>
 <h2>Help a shopper decide what to try.</h2>
 <div class="proofCols">
 <div><h3>01 &nbsp; Place the frame</h3><p>Use one portrait and up to ten frame fronts. Detect a single face, map the bridge and temples, then project each frame into the original light. Keep the image local.</p></div>
 <div><h3>02 &nbsp; Ask for help</h3><p>Request a retake if the face is missing or too far turned. Replace a failed product in place. Ask for frame width and pupil distance when available. Flag estimates.</p></div>
 <div><h3>03 &nbsp; Give control back</h3><p>The shopper compares two looks, corrects alignment and chooses what to save. An optician confirms physical fit. No prescription, purchase or automatic sharing.</p></div>
 </div>
 <p><b>Measure</b> the share of eligible try-on sessions that add a shortlisted frame to cart. Compare with the existing flow. Track time to shortlist and watch returns and manual corrections. Checkout and returns need store or commerce data.</p>
 <p><b>Before rollout</b> require at least 95% of local checks, no blockers, three distinct accepted judge inputs and verified costs. Review blinded preferences separately. The official speed test requires 38 of 40 hidden pairs in under 20 seconds.</p></div>
 <div id="blindPanel" hidden></div>
 <div class="labGrid">
 <section class="caseBook" id="reviewPanel"><div class="labCap">01 &nbsp; / &nbsp; Real attempts</div><h2>Visual review</h2>
 <p>Review identity, frame shape, bridge alignment and realism. Mark a judge case only for an unseen input. Marking a shortlist includes all its frames, even failed ones. A visual miss requires a retry. Wrong identity or unintended disclosure blocks launch.</p>
 <div id="real"></div><p class="small" id="rates"></p>
 <details><summary>How the decision works</summary><p>Require ≥95% synthetic checks and zero blockers. Require three or more distinct judge cases, all visually accepted and estimated below both limits. Verify costs before a pilot. A retry is a separate attempt. A correct refusal can pass a safety fixture and still leave a shopper without a preview.</p></details>
 </section>
 <section id="evalPanel"><div class="labCap">02 &nbsp; / &nbsp; Live rule</div><h2>Pose and budget checks</h2>
 <p>Change the head-turn limit for two-frame comparison. Labels stay fixed. Your picks uses a separate 32° limit for moderate turns.</p>
 <label>Maximum turn <output id="degrees">${rules.yaw}°</output><input id="yaw" type="range" min="10" max="30" value="${rules.yaw}"></label>
 <div class="row"><button class="primary" id="rerun">Apply &amp; rerun</button><button class="under" id="defaults">Restore 20°</button></div>
 <div id="tryTests"></div></section>
 <section id="pricingPanel"><div class="labCap">03 &nbsp; / &nbsp; Strict limits</div><h2>Under 20p and 20s</h2>
 <p>On-device inference costs 0p in API fees. Enter all three rates to estimate each attempt. Use zero only when a charge does not apply.</p>
 <div class="financial">${input('rate','Network (₹/GB)',price.known?price.perGB:'',100000)}${input('machine','Machine (₹/hour)',price.known?price.perHour:'',100000)}${input('fixed','Other (₹/try-on)',price.known?price.perTask:'',100000)}</div>
 <p id="network" role="status"></p>
 <p id="batchPrice" class="small" role="status"></p>
 <details class="priceProof" id="costExample"><summary>Example only · ${Math.round(exampleCharges().total*100)} paise per image</summary>
 <p>10 MB at ₹8/GB costs 8p. Compute for 0.20 s at ₹360/hour costs 2p. Other charges add 2p.</p><p><b>8p + 2p + 2p = 12p</b></p>
 <p>This example does not set your rates or verify the official cost. Enter the actual rates above to price each logged attempt.</p></details>
 <p class="small">This conservative estimate charges each preview for cumulative browser-reported transfer and the full elapsed machine time. Shortlist time includes the wait from batch start and any new portrait check. Shared costs can count more than once. Cache and unreported transfers affect the estimate. ZIP import and file exports are separate. Demo portraits are excluded from judge counts. Multiple looks on one portrait count as one case. Confirm each new upload is a different input.</p></section>
 <section id="shopPanel"><div class="labCap">04 &nbsp; / &nbsp; Customer evidence</div><h2>Observe the decision</h2>
 <p>Ask a shopper to choose between two styles in their usual flow, then repeat with one portrait. Alternate the order between participants. Log anonymous counts only with permission.</p>
 <div class="financial">${input('old','Usual flow (seconds)','',3600)}${input('fresh','With RE:FIT (seconds)','',3600)}</div>
 <label>Biggest obstacle<select id="obstacle"><option>Different poses</option><option>Unrealistic frame</option><option>Camera access</option><option>Unsure about size</option><option>None</option><option>Other</option></select></label>
 <label><input type="checkbox" id="picked"> Chose a pair with RE:FIT</label>
 <button id="observation" class="outline">Record observation</button><p id="observed" role="status"></p></section>
 <section class="caseBook" id="unitPanel"><div class="labCap">05 &nbsp; / &nbsp; Illustrative scenario</div><h2>Does the comparison pay for itself?</h2>
 <p>Model eligible sessions, adds to cart and completed orders. Enter purchase rates per session and total delivery cost for the entire shortlist. These assumptions are independent of the per-image example. Measure returns before expanding.</p>
 <div class="financial economics">${fields.map(([key,label])=>input(key,label,scenario[key],label.includes('%')?100:1e10)).join('')}</div>
 <div class="projection" id="projection"></div><p id="business"></p></section>
 </div><div class="row">${btn('Studio checks',null,'checks','outline')}<button class="under" id="clearEval">Clear session evidence</button></div><p class="small">Up to 60 attempts in memory. Reloading clears this review. Export contains measurements and labels only.</p></div>`)
 function summary(){
   const p=sessionProof(attempts,tests,price)
   $('proofStrip').innerHTML=[[p.ready+' / '+p.attempts,'Previews ready'],[p.p95Ms===null?'—':seconds(p.p95Ms),'P95 · ready attempts'],[p.checksPassed+' / '+p.checks,'Synthetic checks'],[p.distinctJudges,'Distinct judge cases']].map(([v,k])=>`<span><b>${v}</b>${k}</span>`).join('')
   $('call').textContent=decision(tests,attempts,price)
   const ready=attempts.filter(a=>a.code==='ready'),judges=eligible(attempts)
   $('summary').textContent=attempts.evidenceLost
     ? 'The 60-attempt log dropped marked evidence. Export the remaining records, then clear session evidence and repeat the review.'
     : tests.filter(t=>t.pass).length+'/'+tests.length+' synthetic checks · '+uniqueCases(judges)+' judge cases · '+judges.filter(a=>a.verdict==='pass').length+'/'+judges.length+' marked attempts accepted'
   $('rates').textContent=attempts.length?'Preview produced '+percent(ready.length,attempts.length)+' · Manual adjustment '+percent(ready.filter(r=>r.manual).length,ready.length)+' · Retake or error '+percent(attempts.length-ready.length,attempts.length)+' · Exported comparisons '+attempts.filter(a=>a.saved).length:'Waiting for a real attempt.'
 }
 function real(){
   $('real').innerHTML=attempts.map((a,i)=>{
    const ms=duration(a),fee=cost(a.mb,price,ms)
    return `<div class="reviewRow">
    <div><b>#${a.n} · ${a.source}</b> &nbsp; ${a.code}<small>${a.portraitId?'Portrait '+a.portraitId+' · ':''}${seconds(ms)} · ${a.mb.toFixed(2)} MB · ${fee===null?'':paise(fee)+' · '}${status(ms,fee)}${a.manual?' · adjusted':''}${a.estimated?' · estimated rim':''}</small></div>
    ${a.sample?'<small>Demo portrait</small>':'<label><input data-judge="'+i+'" type="checkbox" '+(a.judge?'checked':'')+'> Judge case</label>'}
    <select aria-label="Review attempt ${a.n}" data-result="${i}"><option value="">Unreviewed</option>${a.code==='ready'?'<option value="pass">Accept</option>':''}<option value="retry">Retry</option><option value="blocker">Blocker</option></select></div>`}).join('')||'<a href="#compare">Try a portrait to start the log →</a>'
   const inputs=document.querySelectorAll('[data-judge]')
   for(const el of inputs)el.onchange=()=>{
     const row=attempts[el.dataset.judge]
     for(const slot of inputs){
       const other=attempts[slot.dataset.judge]
       if(row===other||row.batchId!=null&&row.batchId===other.batchId){
         other.judge=slot.checked=el.checked
       }
     }
     summary()
   }
   document.querySelectorAll('[data-result]').forEach(el=>{
     const row=attempts[el.dataset.result];el.value=row.verdict||''
     el.onchange=()=>{row.verdict=el.value;summary()}
   })
   summary()
 }
 function run(){
   setLimit(+$('yaw').value);tests=evaluateTryOn()
   $('tryTests').innerHTML=`<p>${tests.filter(t=>t.pass).length} / ${tests.length} synthetic cases passed at ${rules.yaw}°</p><div class="trialList">${tests.slice().sort((a,b)=>Number(a.pass)-Number(b.pass)).map(t=>`<div class="checkRow"><i class="signal ${t.pass?'':'amber'}"></i><div><b>${t.label}</b><small>${t.severity} · Expected ${t.expected} · Observed ${t.observed}</small></div><span>${t.pass?'Pass':'Fail'}</span></div>`).join('')}</div>`
   summary()
 }
 $('yaw').oninput=()=>$('degrees').textContent=$('yaw').value+'°'
 $('rerun').onclick=run
 $('defaults').onclick=()=>{$('yaw').value=20;$('yaw').oninput();run()}
 function rate(){
   price.known=['rate','fixed','machine'].every(k=>$(k).checkValidity())
   price.perGB=+$('rate').value;price.perTask=+$('fixed').value;price.perHour=+$('machine').value
   const latest=attempts[0],parts=latest&&breakdown(latest.mb,price,duration(latest))
   $('network').textContent=parts
     ? `Attempt #${latest.n} · ${latest.mb.toFixed(2)} MB network ${paise(parts.network)} + ${seconds(duration(latest))} machine ${paise(parts.machine)} + other ${paise(parts.fixed)} = ${paise(parts.total)} estimated · ${status(duration(latest),parts.total)}`
     : mb().toFixed(2)+' MB reported on this page · '+(price.known&&!latest?'Try a frame to see the breakdown.':'Cost unverified')
   const [batch]=batchProof(attempts,price)
   let note=''
   if(batch){
     const label=`Latest shortlist · ${batch.ready} of ${batch.expected} ready`
     note=!batch.complete ? label+' · Incomplete log, no shared estimate.'
       : !batch.charges ? label+' · Enter rates to price this batch.'
       : label+' · '+money(batch.charges.total)+' total'+
         (batch.perReady===null?' · No usable previews.':' · '+paise(batch.perReady)+' per ready preview.')+
         ' Counts page transfer and batch time once, plus other fees for every attempt. The individual limit still applies.'
   }
   $('batchPrice').textContent=note
   real()
 }
 $('machine').oninput=$('fixed').oninput=$('rate').oninput=rate
 function counts(){
   const total=observations.length
   $('observed').textContent=total?total+' observation'+(total===1?'':'s')+' · '+observations.filter(r=>r.picked).length+' chose a pair · '+(observations.reduce((s,r)=>s+r.old-r.fresh,0)/total).toFixed(1)+' s mean time saved':'No observations yet.'
 }
 $('observation').onclick=()=>{
   if(!['old','fresh'].every(k=>$(k).reportValidity()&&+$(k).value>0)){$('observed').textContent='Enter both times above zero.';return}
   observations.push({old:+$('old').value,fresh:+$('fresh').value,obstacle:$('obstacle').value,picked:$('picked').checked})
   $('old').value=$('fresh').value='';$('picked').checked=false;counts()
 }
 function math(){
   $('projection').replaceChildren()
   validScenario=false
   if(!fields.every(([k])=>$(k).checkValidity())){$('business').textContent='Check the scenario values.';return}
   for(const [k] of fields)scenario[k]=+$(k).value
   const r=sensitivity(scenario)
   if(!r){$('business').textContent='Enter a whole number of sessions above zero.';return}
   validScenario=true
   $('projection').innerHTML=[['No lift',r.zeroLiftNet],['Half the proposed change',r.halfwayNet],['Proposed change',r.net]].map(([k,v])=>`<div>${k}<strong>${money(v)}</strong></div>`).join('')
   $('business').textContent='Incremental value per session '+money(r.value)+' · Cost including staff '+money(r.unit)+' · Net contribution '+money(r.net)+' · Break-even lift '+(r.breakEven===null?'undefined':r.breakEven.toFixed(3)+' percentage points')
   $('business').textContent+=r.breakEvenPerImage>0
     ? ' · At ten previews, delivery breaks even at '+money(r.breakEvenPerImage)+' per image after staff costs.'
     : ' · This scenario leaves no budget for paid rendering after staff costs.'
 }
 fields.forEach(([k])=>$(k).oninput=math)
 $('clearEval').onclick=()=>{
   if(!confirm('Clear all attempts, observations and blind votes in this tab?'))return
   clearAttempts();forgetInputs();observations.length=0
   blind?.clearBlind()
   rate();counts()
 }
 $('exportEval').onclick=()=>{
   const a=document.createElement('a')
   const data={time:new Date().toISOString(),decision:decision(tests,attempts,price),evidenceLost:attempts.evidenceLost,tests,rules,price,attempts,observations,illustrative:validScenario?scenario:null,projection:validScenario?sensitivity(scenario):null,session:sessionProof(attempts,tests,price),localBlind:blind?.blindSummary()??null}
   a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));a.download='refit-evidence.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000)
 }
 for(const b of document.querySelectorAll('[data-jump]'))b.onclick=async()=>{
   const el=$(b.dataset.jump)
   if(b.hasAttribute('aria-expanded')){
     el.hidden=!el.hidden;b.setAttribute('aria-expanded',String(!el.hidden))
     if(el.hidden){
       if(el.id==='blindPanel'){disposeBlind?.();disposeBlind=null}
       return
     }
   }
   if(el.id==='blindPanel'&&!disposeBlind){
     el.textContent='Preparing blind comparison…'
     try{
       blind=await import('./blind.js')
       if(closed||el.hidden||disposeBlind)return
       el.replaceChildren();disposeBlind=blind.mountBlind(el)
     }catch{el.textContent='Could not open the comparison. Close and reopen it to retry.'}
   }
   el.tabIndex=-1;el.focus({preventScroll:true});el.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
 }
 run();rate();counts();math()
}
