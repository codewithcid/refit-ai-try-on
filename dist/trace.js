// One tab, bounded history. Never log pixels, landmarks, raw inputs or error stacks.
const key='refit.runs.v1'
function read(){
 try{
   const saved=JSON.parse(sessionStorage.getItem(key))
   if(Array.isArray(saved))return saved.filter(r=>r&&Array.isArray(r.steps)).slice(0,12)
 }catch{}
 return []
}
export const runs=read()
function write(){
 try{sessionStorage.setItem(key,JSON.stringify(runs))}catch{}
}
export function clearRuns(){runs.length=0;write()}
export function startRun(name){
 const run={name,time:Date.now(),steps:[]}
 const started=performance.now()
 return {
   step(name,at,detail,status='ok'){
     run.steps.push({name,ms:performance.now()-at,detail,status,apiCost:0})
   },
   finish(outcome,regression){
     run.outcome=outcome
     run.ms=performance.now()-started
     if(regression)run.regression=regression
     runs.unshift(run);runs.length=Math.min(runs.length,12)
     write()
   }
 }
}
