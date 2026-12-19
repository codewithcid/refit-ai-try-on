// Tab-only, bounded, no images, file names or face coordinates.
export const attempts=Object.assign([],{evidenceLost:false})
export function clearAttempts(){
 attempts.length=0
 attempts.evidenceLost=false
}
let serial=0
// Opaque tab-local IDs keep ten frames on one portrait from being counted
// as ten different judge inputs. Never derive identifiers from user pixels.
export const newCase=(sample=false)=>({portraitId:++serial,sample})
export const eligible=rows=>rows.filter(r=>r.judge&&!r.sample)
export const uniqueCases=rows=>new Set(eligible(rows).map(r=>r.portraitId??r)).size
export const duration=row=>row.elapsedFromStartMs??row.ms
export const price={perGB:0,perTask:0,perHour:0,known:false}
export const mb=()=>performance.getEntriesByType('resource').reduce((a,r)=>a+(r.transferSize||0),performance.getEntriesByType('navigation')[0]?.transferSize||0)/1e6
// Legacy two-rate callers have no machine charge. The review form requires
// an explicit hourly rate, including zero, before setting known.
export function breakdown(dataMB,rate=price,ms){
 const {known,perGB,perTask,perHour=0}=rate
 if(ms===undefined&&perHour===0)ms=0
 if(!known||![perGB,perTask,perHour,dataMB,ms].every(v=>Number.isFinite(v)&&v>=0))return null
 const network=dataMB*perGB/1000,machine=ms*perHour/3600000
 // Remove arithmetic noise at the strict 20-paise boundary.
 const total=Number((network+machine+perTask).toFixed(10))
 return {network,machine,fixed:perTask,total}
}
export const cost=(dataMB,rate=price,ms)=>breakdown(dataMB,rate,ms)?.total??null
export function status(ms,fee){
 if(!Number.isFinite(ms)||ms<0||ms>=20000||fee!==null&&(!Number.isFinite(fee)||fee<0||fee>=.2))return 'Over limit'
 if(fee===null)return 'Cost unverified'
 return 'Within estimate'
}
export function record(source,code,started,extra={}){
 const row={n:(attempts[0]?.n||0)+1,source,code,ms:performance.now()-started,mb:mb(),...extra}
 attempts.unshift(row)
 if(attempts.length>60){
   const oldest=attempts.pop()
   // A later batch must never turn a lost verdict into a passing review.
   if(oldest.judge||oldest.verdict)attempts.evidenceLost=true
 }
 return row
}
// Keep a value just below a strict limit distinguishable from the limit.
function displayLimit(value){
 const rounded=value.toFixed(2)
 return value<20&&rounded==='20.00'?'<20.00':rounded
}
export const seconds=ms=>displayLimit(ms/1000)+' s'
export const paise=fee=>displayLimit(fee*100)+'p'
export function receipt(row){
 const ms=duration(row),fee=cost(row.mb,price,ms)
 return seconds(ms)+' · 0p API · '+(fee===null?'Rates pending':paise(fee)+' estimated')+' · '+status(ms,fee)
}
