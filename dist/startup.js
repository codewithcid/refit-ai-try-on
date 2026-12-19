// A classic script can run when a user double-clicks the local HTML.
// Only attempt module imports from a server. A local file never contacts
// the hosted demo unless its owner explicitly chooses the online link.
;(()=>{
 const notice=document.getElementById('startupNotice')
 const title=document.getElementById('startTitle')
 const message=document.getElementById('startMessage')
 const online=document.getElementById('openStudio')
 const local=document.getElementById('openLocalStudio')
 const file=location.protocol==='file:'
 const route=/^#(picks|compare|studio|pilot|fit|lens|passport|checks|sample|study)$/.test(location.hash)?location.hash:'#picks'
 if(file){
   notice.hidden=false
   document.querySelector('header .tools').hidden=true
   document.querySelector('footer a').hidden=true
   document.querySelector('.brand').href='./index.html#studio'
   online.hash=route
   local.hash=route
   title.textContent='Finding your studio…'
   message.textContent='Checking for RE:FIT on this computer.'
   // Check a known thumbnail and its dimensions. Never send a local file
   // path in the request or pass untrusted fragment text to another origin.
   const check=port=>new Promise(resolve=>{
     const base='http://127.0.0.1:'+port+'/'
     const image=new Image()
     image.referrerPolicy='no-referrer'
     const timer=setTimeout(()=>resolve(null),1200)
     image.onload=image.onerror=()=>{
       clearTimeout(timer)
       resolve(image.naturalWidth===560&&image.naturalHeight===250?base:null)
     }
     image.src=base+'assets/frames/RF-101.webp?studio='+Date.now()
   })
   Promise.all([check(4173),check(4189)]).then(found=>{
     const origin=found.find(Boolean)
     if(origin){location.replace(origin+route);return}
     title.textContent='Open the fitting room.'
     message.innerHTML='For offline use, open <strong>Start Practice.cmd</strong> in the project folder and leave the window open. You can also use the online studio.'
   })
   return
 }
 const showRecovery=failed=>{
   if(!notice.isConnected)return
   title.textContent=failed?'Studio could not start.':'Opening your studio…'
   message.textContent=failed?'Some app files didn’t load. Check your connection or restart the local server, then try again.':'This is taking longer than usual. You can wait here or reload the studio.'
   online.textContent='Reload studio'
   online.href=location.href
   online.onclick=event=>{event.preventDefault();location.reload()}
   local.hidden=true
   notice.hidden=false
 }
 const slow=setTimeout(()=>showRecovery(false),4000)
 import('./app.js').catch(error=>{
   console.error('RE:FIT startup failed',error)
   showRecovery(true)
 }).finally(()=>clearTimeout(slow))
})()
