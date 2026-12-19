import {show,btn} from './ui.js'
import {attempts,price,cost,status,mb} from './pilot.js'
import {rules,setLimit} from './compare-engine.js'
import {evaluateTryOn,decision,business} from './try-cases.js'
const observations=[]
const fields=[
 ['volume','Try-ons',10000],['baseline','Purchase rate today (%)',4],['target','Proposed rate (%)',4.4],
 ['margin','Contribution per order (₹)',500],['fee','Delivery per try-on (₹)',.10],['review','Staff review rate (%)',2],
 ['minutes','Minutes per review',2],['wage','Staff cost per hour (₹)',180]
]
const scenario=Object.fromEntries(fields.map(([key,,v])=>[key,v]))
const percent=(n,d)=>d?(100*n/d).toFixed(1)+'%':'—'
const money=n=>'₹'+n.toLocaleString('en-IN',{maximumFractionDigits:3})
const input=(key,name,val,max)=>`<label>${name}<input type="number" min="0" max="${max}" step="any" value="${val}" id="${key}" required></label>`
export function pilot(){
 const $=id=>document.getElementById(id)
 let tests=evaluateTryOn()
 show(`<div class="pilot"><div class="intro"><div><h1>Try-on evaluation<em>.</em></h1><p>Can a shopper compare two frames on one portrait and confidently pick a pair?</p></div></div>
 <div class="launch"><div><div class="labCap">TRACK 03 &nbsp; / &nbsp; PILOT DECISION</div><h2 id="call"></h2><p id="summary"></p></div>
 <div class="row">${btn('Try a photo',null,'compare','outline')}<button id="exportEval" class="primary">Export evidence</button></div></div>
 <div class="labGrid">
 <section class="caseBook"><div class="labCap">01 &nbsp; / &nbsp; Real attempts</div><h2>Visual review</h2>
 <p>Review identity, frame shape, bridge alignment and realism. Mark a judge case only for a distinct, unseen input. Count each attempt once. A visual miss requires a retry. Wrong identity or unintended disclosure blocks launch.</p>
 <div id="real"></div><p class="small" id="rates"></p>
 <details><summary>How the decision works</summary><p>Require ≥95% synthetic checks and zero blockers. Require three or more distinct judge cases, all visually accepted and estimated below both limits. Verify costs before a pilot. A retry is a separate attempt. A correct refusal can pass a safety fixture and still leave a shopper without a preview.</p></details>
 </section>
 <section><div class="labCap">02 &nbsp; / &nbsp; Live rule</div><h2>Pose and budget checks</h2>
 <p>Change the permitted head turn for the next portrait. The expected labels stay fixed as the rule changes.</p>
 <label>Maximum turn <output id="degrees">${rules.yaw}°</output><input id="yaw" type="range" min="10" max="30" value="${rules.yaw}"></label>
 <div class="row"><button class="primary" id="rerun">Apply &amp; rerun</button><button class="under" id="defaults">Restore 20°</button></div>
 <div id="tryTests"></div></section>
 <section><div class="labCap">03 &nbsp; / &nbsp; Strict limits</div><h2>Under 20p and 20s</h2>
 <p>Inference runs on the device. The app pays 0p per model call. Enter the applicable delivery and other rates for a cost scenario.</p>
 <div class="financial">${input('rate','Network (₹/GB)',price.known?price.perGB:'',100000)}${input('fixed','Other (₹/try-on)',price.known?price.perTask:'',100000)}</div>
 <p id="network"></p>
 <p class="small">A conservative allocation of this page’s cumulative browser-reported transfer to each attempt. Caches and unreported transfers affect the estimate. Time runs from file selection or live camera request to first display. Style swaps are separate.</p></section>
 <section><div class="labCap">04 &nbsp; / &nbsp; Customer evidence</div><h2>Observe the decision</h2>
 <p>Ask a shopper to choose between two styles in their usual flow, then repeat with one portrait. Alternate the order between participants. Log anonymous counts only with permission.</p>
 <div class="financial">${input('old','Usual flow (seconds)','',3600)}${input('fresh','With RE:FIT (seconds)','',3600)}</div>
 <label>Biggest obstacle<select id="obstacle"><option>Different poses</option><option>Unrealistic frame</option><option>Camera access</option><option>Unsure about size</option><option>None</option><option>Other</option></select></label>
 <label><input type="checkbox" id="picked"> Chose a pair with RE:FIT</label>
 <button id="observation" class="outline">Record observation</button><p id="observed" role="status"></p></section>
 <section class="caseBook"><div class="labCap">05 &nbsp; / &nbsp; Illustrative scenario</div><h2>Does the comparison pay for itself?</h2>
 <p>These editable assumptions are examples. A controlled pilot would measure purchase conversion and guard against increased returns. Conversion changes here are hypothetical.</p>
 <div class="financial economics">${fields.map(([key,label])=>input(key,label,scenario[key],label.includes('%')?100:1e10)).join('')}</div>
 <p id="business"></p></section>
 </div><div class="row">${btn('Studio checks',null,'checks','outline')}<button class="under" id="clearEval">Clear session evidence</button></div><p class="small">Up to 60 attempts in memory. Reloading clears this review. Export contains measurements and labels only.</p></div>`)
 function summary(){
   $('call').textContent=decision(tests,attempts,price)
   const ready=attempts.filter(a=>a.code==='ready'),judges=attempts.filter(a=>a.judge)
   $('summary').textContent=tests.filter(t=>t.pass).length+'/'+tests.length+' synthetic checks · '+judges.filter(a=>a.verdict==='pass').length+'/'+judges.length+' judge cases accepted'
   $('rates').textContent=attempts.length?'Preview produced '+percent(ready.length,attempts.length)+' · Manual adjustment '+percent(ready.filter(r=>r.manual).length,ready.length)+' · Retake or error '+percent(attempts.length-ready.length,attempts.length)+' · Exported comparisons '+attempts.filter(a=>a.saved).length:'Waiting for a real attempt.'
 }
 function real(){
   $('real').innerHTML=attempts.map((a,i)=>`<div class="reviewRow">
    <div><b>#${a.n} · ${a.source}</b> &nbsp; ${a.code}<small>${(a.ms/1000).toFixed(2)} s · ${a.mb.toFixed(2)} MB · ${price.known?(100*cost(a.mb)).toFixed(2)+'p · ':''}${status(a.ms,cost(a.mb))}${a.manual?' · adjusted':''}</small></div>
    <label><input data-judge="${i}" type="checkbox" ${a.judge?'checked':''}> Judge case</label>
    <select aria-label="Review attempt ${a.n}" data-result="${i}"><option value="">Unreviewed</option>${a.code==='ready'?'<option value="pass">Accept</option>':''}<option value="retry">Retry</option><option value="blocker">Blocker</option></select></div>`).join('')||'<a href="#compare">Try a portrait to start the log →</a>'
   document.querySelectorAll('[data-judge]').forEach(el=>el.onchange=()=>{attempts[el.dataset.judge].judge=el.checked;summary()})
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
   price.known=['rate','fixed'].every(k=>$(k).checkValidity())
   price.perGB=+$('rate').value;price.perTask=+$('fixed').value
   $('network').textContent=mb().toFixed(2)+' MB reported on this page · '+(price.known?(cost(mb())*100).toFixed(2)+'p estimated':'Cost unverified')
   real()
 }
 $('fixed').oninput=$('rate').oninput=rate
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
   if(!fields.every(([k])=>$(k).checkValidity())){$('business').textContent='Check the scenario values.';return}
   for(const [k] of fields)scenario[k]=+$(k).value
   const r=business(scenario)
   $('business').textContent='Value per attempt '+money(r.value)+' · Cost including staff '+money(r.unit)+' · Net contribution '+money(r.net)+' · Break-even lift '+(r.breakEven===null?'undefined':r.breakEven.toFixed(3)+' percentage points')
 }
 fields.forEach(([k])=>$(k).oninput=math)
 $('clearEval').onclick=()=>{if(confirm('Clear all attempts and observations in this tab?')){attempts.length=observations.length=0;real();counts()}}
 $('exportEval').onclick=()=>{
   const a=document.createElement('a')
   const data={time:new Date().toISOString(),decision:decision(tests,attempts,price),tests,rules,price,attempts,observations,illustrative:scenario,projection:business(scenario)}
   a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));a.download='refit-evidence.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000)
 }
 run();rate();counts();math()
}
