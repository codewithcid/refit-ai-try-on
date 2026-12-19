// Only enumerated shopping preferences and frame references cross devices.
// A code is an unsigned request. It cannot authenticate a person or an order.
export const goals=['Try both frames','Check the bridge fit','Compare frame widths','Find lighter alternatives']
export const fits=['No fit preference','A snug fit','More room at the temples','A lighter feel']
export const budgets=['No budget set','Up to ₹1,500','Up to ₹2,500','Up to ₹5,000','Up to ₹10,000']
export const life=7*86400000
const origin='https://refit-vision-hack.vercel.app/store.html'
export const studioId=s=>typeof s==='string'&&/^(?:sienna|RF-1(?:0[1-9]|1[0-4]))$/.test(s)
export const isRef=s=>studioId(s)||typeof s==='string'&&/^p[1-9][0-9]{3,8}$/.test(s)
const valid=(values,i)=>Number.isInteger(i)&&i>=0&&i<values.length
export function validPass(p){
 return !!p&&Array.isArray(p.ids)&&p.ids.length>=1&&p.ids.length<=2&&p.ids.every(isRef)&&
   new Set(p.ids).size===p.ids.length&&valid(goals,p.goal)&&valid(fits,p.fit)&&valid(budgets,p.budget)
}
export function passLink(p,now=Date.now()){
 if(!validPass(p)||!Number.isSafeInteger(p.expires)||p.expires<=now||p.expires>now+life+300000)throw RangeError('Check the frame references and refresh this pass.')
 return origin+'#'+['v1',p.expires.toString(36),p.goal,p.fit,p.budget,...p.ids].join('.')
}
export function parsePass(hash,now=Date.now()){
 if(typeof hash!=='string'||hash.length>92||!/^#v1\.[0-9a-z]{8,10}\.\d\.\d\.\d\.[A-Za-z0-9.-]+$/.test(hash))return null
 const [,end,g,f,b,...ids]=hash.split('.')
 const expires=parseInt(end,36),p={ids,goal:+g,fit:+f,budget:+b}
 if(!Number.isSafeInteger(expires)||expires.toString(36)!==end||expires>now+life+300000||!validPass(p))return null
 return {ids,expires,expired:expires<=now,goal:goals[p.goal],fit:fits[p.fit],budget:budgets[p.budget]}
}
export async function readFrames(ids){
 if(!ids.every(isRef))throw Error('Unknown frame reference.')
 const studio=[{id:'sienna',name:'Sienna',colour:'Honey tortoiseshell'}]
 if(ids.some(id=>id.startsWith('RF-'))){
   const res=await fetch('catalogue.json')
   if(!res.ok)throw Error('Catalogue unavailable')
   studio.push(...await res.json())
 }
 return ids.map(id=>{
  const found=studio.find(s=>s.id===id)
  if(!found&&studioId(id))throw Error('Check the catalogue version')
  return found?{id,name:found.name,colour:found.colour,image:'assets/front/'+id+'.webp',studio:true}:
    {id:id.slice(1),name:'Product '+id.slice(1),colour:'Confirm the colour in store',image:null,studio:false}
 })
}
