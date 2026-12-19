import {breakdown, duration, eligible, status, uniqueCases} from './pilot.js'
import {business} from './try-cases.js'
import {batchProof} from './batch-proof.js'

export function sessionProof(rows,tests,rate){
 const marked=eligible(rows)
 const sample=rows.filter(r=>r.code==='ready')
 const priced=rows.map(row=>{
  const ms=duration(row), charges=breakdown(row.mb,rate,ms)
  return {attempt:row.n,ms,charges,result:status(ms,charges?.total??null)}
 })
 const ms=sample.map(duration).filter(v=>Number.isFinite(v)&&v>=0).sort((a,b)=>a-b)
 return {checksPassed:tests.filter(t=>t.pass).length,checks:tests.length,distinctJudges:uniqueCases(marked),
   judgeAttempts:marked.length,judgeAccepted:marked.filter(r=>r.code==='ready'&&r.verdict==='pass').length,
   underTime:ms.filter(v=>v<20000).length,attempts:rows.length,
   ready:sample.length,p95Ms:ms.length?ms[Math.ceil(ms.length*.95)-1]:null,priced,batches:batchProof(rows,rate),
   flags:rows.filter(r=>r.code!=='ready'||r.verdict==='retry'||r.verdict==='blocker').map(r=>({
    attempt:r.n, outcome:r.code, verdict:r.verdict||'unreviewed', priority:r.verdict==='blocker'?'blocker':'investigate',
    action:r.verdict==='blocker'?'Stop and investigate before another pilot':r.code==='frame'?'Check the product angle and retry this slot':'Review the attempt and create a synthetic regression case'
   }))}
}
export function sensitivity(s){
 if(!s||!['volume','baseline','target','margin','fee','review','minutes','wage'].every(k=>Number.isFinite(s[k])&&s[k]>=0)||
    Math.max(s.baseline,s.target,s.review)>100||!Number.isSafeInteger(s.volume)||s.volume<1)return null
 const r=business(s)
 const staffPerSession=Number((r.unit-s.fee).toFixed(10))
 const breakEvenPerImage=Number(((r.value-staffPerSession)/10).toFixed(10))
 return {basis:'shortlist session',staffPerSession,breakEvenPerImage,extraOrders:Number(((s.target-s.baseline)*s.volume/100).toFixed(8)),zeroLiftNet:-r.unit*s.volume,
   halfwayNet:(r.value*.5-r.unit)*s.volume,...r}
}
export function exampleCharges(){return breakdown(10,{known:true,perGB:8,perHour:360,perTask:.02},200)}
