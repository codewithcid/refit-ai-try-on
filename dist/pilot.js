// Tab-only, bounded, no images, file names or face coordinates.
export const attempts=[]
export const price={perGB:0,perTask:0,known:false}
export const mb=()=>performance.getEntriesByType('resource').reduce((a,r)=>a+(r.transferSize||0),performance.getEntriesByType('navigation')[0]?.transferSize||0)/1e6
// Round arithmetic noise at the exact 20-paise boundary before applying the strict cap.
export const cost=(dataMB,rate=price)=>rate.known?Number((rate.perTask+dataMB*rate.perGB/1000).toFixed(10)):null
export function status(ms,fee){
 if(!Number.isFinite(ms)||ms<0||ms>=20000||fee!==null&&(!Number.isFinite(fee)||fee<0||fee>=.2))return 'Over limit'
 if(fee===null)return 'Cost unverified'
 return 'Within estimate'
}
export function record(source,code,started,extra={}){
 const row={n:(attempts[0]?.n||0)+1,source,code,ms:performance.now()-started,mb:mb(),...extra}
 attempts.unshift(row);attempts.length=Math.min(attempts.length,60)
 return row
}
export function receipt(row){
 const fee=cost(row.mb)
 return (row.ms/1000).toFixed(2)+' s · 0p API · '+(fee===null?'Delivery unpriced':(fee*100).toFixed(2)+'p estimated')+' · '+status(row.ms,fee)
}
