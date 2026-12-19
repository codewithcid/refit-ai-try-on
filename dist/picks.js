import {show,icon,esc,modal} from './ui.js'
import {warmTracker} from './tracker.js'
import {products,analyseSelfie,gallery,renderPair,png,bands} from './collection.js'
import {hasDetails,detail,detailedItems} from './detail.js'
import {record} from './pilot.js'
import {fileCase} from './review-input.js'
import {read} from './try-render.js'
import {frameWorkers} from './frame-workers.js'
import {openVisit} from './visit.js'
import {cloudAvailable, reportBatch} from './passport-cloud.js'

let batchSerial=0
const tick=()=>new Promise(resolve=>requestAnimationFrame(resolve))
const save=(blob,name)=>{
 const a=document.createElement('a')
 a.href=URL.createObjectURL(blob);a.download=name;a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
function snapshot(parent,canvas){
 const image=document.createElement('canvas')
 image.width=180;image.height=180
 const w=Math.min(canvas.width,canvas.height)
 image.getContext('2d').drawImage(canvas,(canvas.width-w)/2,(canvas.height-w)*.25,w,w,0,0,180,180)
 parent.replaceChildren(image)
}
export function picks(ctx){
 warmTracker().catch(()=>{})
 const state=ctx.collection??={}
 const $=s=>document.querySelector(s)
 const builtins=[{id:'sienna',name:'Sienna'},...ctx.photoFrames].slice(0,10).map(f=>({ref:f.id,name:f.name,url:'assets/front/'+f.id+'.webp'}))
 let closed=false,busy=false,swap=-1,pool
 let previews=Promise.resolve()
 state.items??=builtins.map(t=>({...t}));state.chosen??=[]
 ctx.cleanup=()=>{closed=true;pool?.close()}
 show(`<div class="edit">
  <div class="intro"><div><div class="micro">The fitting room</div><h1>Your picks<em>.</em></h1>
  <p>One portrait. Up to ten frames. Shortlist two to see them side by side.</p></div>
  <div class="pickPaths"><a href="#compare" class="under">Two-frame view →</a><a href="#pilot" class="under">Evaluation →</a></div></div>
  <input id="pickSelfie" type="file" accept="image/jpeg,image/webp,image/png" hidden>
  <input id="pickProducts" type="file" accept="image/jpeg,image/webp,image/png" multiple hidden>
  <input id="pickZip" type="file" accept=".zip" hidden>
  <section class="editInputs">
    <button id="choosePortrait"><span class="pickCover">${icon('camera',24)}</span><span><small>01 &nbsp; Portrait</small><strong>Choose selfie</strong></span>${icon('upload',17)}</button>
    <button id="chooseProducts"><span class="pickCover">${icon('glasses',26)}</span><span><small>02 &nbsp; Frames</small><strong>Upload frames</strong></span>${icon('upload',17)}</button>
    <button class="primary" id="renderAll" hidden>Try my picks →</button>
    <button id="useDemo"><img src="assets/studio-model.webp" alt="" width="56" height="56"><span><small>AI portrait</small><strong>Try on a model</strong></span><svg width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.6" aria-hidden="true"><path d="M3 12h17m-7-7 7 7-7 7"/></svg></button>
  </section>
  <div class="editOptions"><button class="under" id="library">Open sample ZIP</button><button class="under" id="localSet" hidden>Load event samples</button><button class="under" id="useStudio">Studio collection</button>
  <button class="under" id="measurements">Sizing options</button><button class="under" id="clearPicks">Clear</button>
  ${cloudAvailable()?`<label class="metricChoice"><input type="checkbox" id="shareMetrics" autocomplete="off">
    Share counts &amp; timing only
    <span id="metricStatus" role="status"></span></label>`:''}</div>
  <div id="editNotice" role="status"></div>
  <section id="sheet" aria-label="Frame previews"></section>
  <div class="editFoot"><div><strong id="shortCount">Select two looks</strong><small>Processed on this device · Fit is estimated</small></div>
  <button id="savePicks" class="outline" disabled>${icon('download',17)} Save all</button>
  <button class="outline" id="shortPass" aria-haspopup="dialog" hidden>Take to store</button>
  <button id="comparePicks" class="primary" disabled>Compare pair →</button></div>
 </div>`)
 const notice=msg=>{if(!closed)$('#editNotice').textContent=msg}
 const optIn=$('#shareMetrics')
 let reportId=0
 if(optIn)optIn.onchange=()=>{
   reportId++
   $('#metricStatus').textContent=optIn.checked?'Future batches · no images or IDs':''
 }
 function report(summary){
   if(!optIn?.checked||closed)return
   const id=++reportId
   const status=note=>{if(!closed&&reportId===id)$('#metricStatus').textContent=note}
   status('Sending summary…')
   reportBatch(summary).then(()=>status('Summary sent'),()=>status('Summary unavailable'))
 }
 const fail=e=>notice(e.message||'Please try a different image.')
 const ready=()=>state.items.filter(t=>t.output)
 function sync(){
   if(closed)return
   const chosen=state.chosen
   $('#shortPass').hidden=!chosen.length
   $('#shortPass').disabled=busy
   $('#comparePicks').disabled=busy||chosen.length!==2
   $('#savePicks').disabled=busy||!ready().length
   $('#shortCount').textContent=chosen.length?chosen.length+' of 2 selected':'Select two looks'
   document.querySelectorAll('[data-select]').forEach(b=>{
     const i=chosen.indexOf(+b.dataset.select)
     b.setAttribute('aria-pressed',i!==-1);b.textContent=i===-1?'+':i===0?'A':'B'
   })
 }
 function lock(value){
   busy=value
   if(closed)return
   for(const el of document.querySelectorAll('.editInputs,.editOptions,#sheet'))el.inert=value
   $('#renderAll').disabled=value
   sync()
 }
 function discard(){
   for(const item of state.items){delete item.output;delete item.ms;delete item.error}
   state.chosen=[]
 }
 function tile(i){
   const item=state.items[i],card=$('[data-slot="'+i+'"]'),error=item.error||item.inputError
   const caption=item.rim?.rectified?'Estimated':item.usedPreview?'Preview':item.ms!=null?(item.ms/1000).toFixed(2)+' s':item.width?item.width+' mm':'Front view'
   card.innerHTML=`<button class="pickImage" aria-label="${item.output?'Inspect':'Replace'} ${esc(item.name)}"></button>
    <div class="pickLabel"><span>${esc(item.name)}</span><small>${error?'Retry':caption}</small></div>`
   const box=card.querySelector('.pickImage')
   if(item.output){
     const {x,y,width}=state.pose,c=item.output,side=Math.min(c.width,c.height,width*1.9)
     const thumb=document.createElement('canvas')
     thumb.width=420;thumb.height=480
     const h=Math.min(c.height,side*480/420),w=h*420/480
     thumb.getContext('2d').drawImage(c,Math.min(c.width-w,Math.max(0,x-w/2)),Math.min(c.height-h,Math.max(0,y-h*.43)),w,h,0,0,420,480)
     box.append(thumb)
     box.onclick=()=>inspect(i)
     const select=document.createElement('button')
     select.dataset.select=i
     select.setAttribute('aria-label','Shortlist '+item.name)
     select.onclick=()=>{
       const pos=state.chosen.indexOf(i)
       if(pos!==-1)state.chosen.splice(pos,1)
       else if(state.chosen.length<2)state.chosen.push(i)
       else state.chosen[1]=i
       sync()
     }
     card.append(select)
   }else{
     if(error){
       box.textContent='Replace image ↗';box.title=error;box.classList.add('badFrame')
       box.setAttribute('aria-label','Replace '+item.name+'. '+error)
     }else if(item.file&&state.source){
       // The render queue is about to decode this upload. Do not also hand
       // all ten originals to <img> for full-size decoding in parallel.
       box.textContent='Preparing…'
     }else if(item.file){
       // Frame-first uploads need only small thumbnails. Decode serially
       // and abandon queued work when another selection replaces the grid.
       previews=previews.then(async()=>{
         if(closed||!box.isConnected||pool)return
         const preview=await read(item.file,420)
         if(closed||!box.isConnected)return
         preview.style.padding='8%'
         box.append(preview)
       }).catch(e=>{
         if(closed||!box.isConnected)return
         item.error=e.message||'Unreadable frame'
         tile(i)
       })
     }else{
       const img=new Image();img.alt='';img.src=item.url
       box.append(img)
     }
     box.onclick=()=>{swap=i;$('#pickProducts').multiple=false;$('#pickProducts').click()}
   }
 }
 function layout(){
   if(closed)return
   $('#sheet').innerHTML=state.items.map((_,i)=>'<article data-slot="'+i+'"></article>').join('')
   state.items.forEach((_,i)=>tile(i))
   $('#chooseProducts strong').textContent=state.items.some(t=>t.file||t.inputError)?state.items.length+' frame'+(state.items.length===1?'':'s')+' · Change':'Upload frames'
   if(state.source){
     snapshot($('#choosePortrait .pickCover'),state.source)
     $('#choosePortrait strong').textContent='Change portrait'
   }else{
     $('#choosePortrait .pickCover').innerHTML=icon('camera',24)
     $('#choosePortrait strong').textContent='Choose selfie'
   }
   $('#renderAll').hidden=!state.source
   $('#useDemo').hidden=!!state.source
   $('#renderAll').textContent='Try '+state.items.length+' frame'+(state.items.length===1?'':'s')+' →'
   if(state.dataset){
     $('#library').textContent='Browse samples'
     $('#localSet').hidden=true
   }
   sync()
 }
 const filename=i=>'RE-FIT-'+String(i+1).padStart(2,'0')+'-'+state.items[i].name.replace(/[^a-z0-9_-]/gi,'_')+'.png'
 function inspect(i){
   const t=state.items[i]
   modal(esc(t.name),`<div class="inspectPortrait"></div><div class="row"><button class="primary" id="savePick">Save portrait</button><button class="under" id="inspectBare">Original</button><button class="under" id="replacePick">Replace frame</button></div>`)
   const d=$('dialog')
   d.classList.add('pickDetail')
   const host=$('.inspectPortrait')
   if(t.rim.rectified){
     const note=document.createElement('p')
     note.textContent='Estimated front from an angled photo. One rim was mirrored. Check shape and pattern against the product.'
     host.after(note)
   }
   host.append(t.output)
   $('#savePick').onclick=async()=>{
     const output=t.output,name=filename(i)
     try{
       const blob=await png(output)
       if(!closed&&host.isConnected&&d.open&&host.firstChild===output)save(blob,name)
     }catch(e){fail(e)}
   }
   $('#inspectBare').onclick=e=>{
     const bare=host.firstChild===t.output
     host.replaceChildren(bare?state.source:t.output)
     $('#savePick').disabled=bare
     e.currentTarget.textContent=bare?'Show frame':'Original'
   }
   $('#replacePick').onclick=()=>{d.close();swap=i;$('#pickProducts').multiple=false;$('#pickProducts').click()}
   d.addEventListener('close',()=>{d.classList.remove('pickDetail');host.replaceChildren()},{once:true})
 }
 async function run(indices=state.items.map((_,i)=>i),started=performance.now()){
   if(closed||busy)return
   if(!state.source){$('#pickSelfie').click();return}
   lock(true)
   try{
     if(indices.length===state.items.length&&matchMedia('(max-width:625px)').matches)$('#editNotice').scrollIntoView({block:'start'})
     const batchId=++batchSerial
     let completed=0,under20s=0,elapsedMs=0
     pool??=frameWorkers(indices.map(i=>state.items[i]))
     for(const [n,i] of indices.entries()){
       const t=state.items[i],job=pool?.jobs.get(t)
       let at=performance.now()
       notice('Fitting '+(n+1)+' of '+indices.length+' · '+t.name)
       let result
       try{
         const rim=job&&await job.ready
         if(closed)return
         if(job?.at)at=Math.min(at,job.at)
         result=await renderPair(state.source,state.pose,rim?{...t,rim}:t,state.pd)
       }catch(e){result={output:null,error:e.message||'Could not render this frame.'}}
       if(closed)return
       // Publish a slot and its evidence together. An interrupted render must
       // not erase a previous result or leave a visible tile without a row.
       delete t.error
       Object.assign(t,result)
       if(!t.output)state.chosen=state.chosen.filter(index=>index!==i)
       t.ms=performance.now()-at
       tile(i)
       elapsedMs=performance.now()-started
       if(t.output){completed++;if(elapsedMs<20000)under20s++}
       record('Shortlist '+(i+1),t.output?'ready':'frame',at,{...state.review,batchId,batchSize:indices.length,styles:['pick-'+(i+1)],yaw:32,elapsedFromStartMs:elapsedMs,manual:!!t.width,estimated:!!t.rim?.rectified,preview:!!t.usedPreview})
       await tick()
       if(closed)return
     }
     report({attempted:indices.length,ready:completed,under20s,elapsedMs})
     const n=ready().length
     const duration=((performance.now()-started)/1000).toFixed(2)+' s'
     const hint=n===state.items.length?'Tap a portrait to inspect. Use + to shortlist.':
       state.items.some(t=>t.inputError)?'Replace flagged images with JPEG, WebP or PNG files under 12 MB.':
       'Replace the flagged frames with a straight-on product photo.'
     notice(n+' of '+state.items.length+' ready · '+(indices.length<state.items.length?'Replacement ': 'Batch ')+duration+' · '+hint)
   }finally{pool?.close();pool=null;lock(false)}
 }
 async function face(file,replacing=false,started=performance.now(),sample=false){
   if(!file||closed||busy)return
   lock(true);notice('Checking your portrait…')
   const review=await fileCase(file,sample)
   if(closed)return
   try{
     // Product isolation is independent of the wearer. Start it while the
     // detector is loading, but publish nothing until the portrait passes.
     pool=frameWorkers(state.items)
     const result=await analyseSelfie(file)
     if(closed)return
     if(replacing&&state.source||state.pd==='iris'&&!result.pose.irisReference)state.pd=null
     Object.assign(state,result,{review});discard();layout()
   }catch(e){
     if(!closed){
       if(pool){pool.close();pool=null;layout()}
       record('Shortlist portrait','portrait',started,review)
       notice(e.message+(state.source?' Previous portrait retained.':''))
     }
     return
   }
   finally{lock(false)}
   await run(undefined,started)
 }
 async function changeFrames(files){
   if(!files.length||closed||busy)return
   try{
     const items=products(files,{keepInvalid:true})
     for(const item of items)item.uploaded=true
     if(swap===-1){
       state.items=items;discard();layout()
       if(state.source)await run()
       else notice(items.some(t=>t.inputError)?'Replace flagged images or choose a portrait to try the remaining frames.':'Frames ready. Choose a portrait to see them on your face.')
     }else{
       if(state.items.some((v,i)=>i!==swap&&v.name.toLowerCase()===items[0].name.toLowerCase()))throw Error('That frame is already in your selection.')
       state.items[swap]=items[0]
       state.chosen=state.chosen.filter(i=>i!==swap)
       layout()
       if(state.source)await run([swap])
     }
   }catch(e){fail(e)}finally{swap=-1}
 }
 $('#choosePortrait').onclick=()=>$('#pickSelfie').click()
 $('#useDemo').onclick=async()=>{
   const at=performance.now()
   lock(true);notice('Opening the studio portrait…')
   let file
   try{
     const response=await fetch('assets/studio-model.webp')
     if(!response.ok)throw Error('The studio portrait is unavailable. Choose your own photo.')
     file=await response.blob()
   }catch(e){fail(e);return}finally{lock(false)}
   if(!closed){
     state.pd=null
     await face(file,false,at,true)
   }
 }
 $('#chooseProducts').onclick=()=>{swap=-1;$('#pickProducts').multiple=true;$('#pickProducts').click()}
 $('#renderAll').onclick=()=>run()
 $('#pickSelfie').onchange=e=>{const f=e.target.files[0];e.target.value='';face(f,true)}
 $('#pickProducts').onchange=e=>{const files=[...e.target.files];e.target.value='';changeFrames(files)}
 $('#clearPicks').onclick=()=>{
   ctx.cleanup()
   ctx.collection=null
   picks(ctx)
   window.scrollTo({top:0,behavior:'instant'})
   document.querySelector('#choosePortrait').focus({preventScroll:true})
 }
 $('#useStudio').onclick=()=>{state.items=builtins.map(t=>({...t}));discard();layout();if(state.source)run()}
 $('#shortPass').onclick=()=>openVisit(ctx,state.chosen.map(i=>state.items[i].ref||''))
 $('#comparePicks').onclick=async()=>{
   if(state.chosen.length!==2)return
   const list=ready(),indices=state.chosen.map(i=>list.indexOf(state.items[i]))
   lock(true)
   try{
     const items=[]
     for(const t of list){
       const input=t.file?await read(t.file):null
       if(closed)return
       items.push({name:t.name,rim:t.rim,input,photo:input,fit:t.fit,mode:'auto',ref:t.ref||''})
     }
     if(closed)return
     ctx.pair={source:state.source,pose:state.pose,items,indices,review:state.review}
     location.hash='compare'
   }catch(e){fail(e)}finally{lock(false)}
 }
 $('#savePicks').onclick=async()=>{
   lock(true)
   try{
     const {zipSync}=await import('./assets/archive.js')
     if(closed)return
     const files={}
     for(const [i,t] of state.items.entries())if(t.output){
       files[filename(i)]=new Uint8Array(await (await png(t.output)).arrayBuffer())
       if(closed)return
     }
     save(new Blob([zipSync(files,{level:0})],{type:'application/zip'}),'RE-FIT-picks.zip')
   }catch(e){fail(e)}finally{lock(false)}
 }
 $('#measurements').onclick=()=>{
   modal('Frame sizing',`<p>Use total frame width in millimetres, or choose an approximate size band. Leave blank for visual fit. If you know your distance between pupils, enter it for scale.</p>
   <form class="widthForm"><label>Distance between pupils <input type="number" min="40" max="85" step=".1" value="${Number(state.pd)||''}" placeholder="mm"></label>
   <div class="irisOption">${state.pose?.irisReference?'<label><input type="checkbox" id="irisSize" '+(state.pd==='iris'?'checked':'')+'> Estimate scale from iris width</label><small>Adult preview only. Uses an average iris diameter. A known pupil distance gives a better reference.</small>':'<small>For an optional iris estimate, use a sharp close-up looking straight ahead. Without calibration, sizing uses a 136 mm reference.</small>'}</div>
   ${state.items.map((t,i)=>`<label><span>${esc(t.name)}</span><select aria-label="Size band for ${esc(t.name)}"><option value="">Size estimate</option>${Object.entries(bands).map(([name,w])=>'<option value="'+w+'">'+name+'</option>').join('')}</select><input type="number" min="95" max="185" step=".1" value="${t.width||''}" placeholder="mm" aria-label="Total width for ${esc(t.name)}"></label>`).join('')}
   <button class="primary">Apply sizing</button></form>`)
   const inputs=[...document.querySelectorAll('.widthForm input[type=number]')]
   const iris=$('#irisSize')
   if(iris){
     iris.disabled=!!inputs[0].value
     inputs[0].oninput=()=>{
       iris.disabled=!!inputs[0].value
       if(iris.disabled)iris.checked=false
     }
   }
   document.querySelectorAll('.widthForm select').forEach((s,i)=>{
     const field=inputs[i+1]
     const reflect=()=>s.value=Object.values(bands).includes(+field.value)?field.value:''
     reflect();field.oninput=reflect
     s.onchange=()=>{field.value=s.value}
   })
   $('.widthForm').onsubmit=e=>{
     e.preventDefault();state.pd=Number(inputs[0].value)||(iris?.checked?'iris':null)
     state.items.forEach((t,i)=>t.width=Number(inputs[i+1].value)||null)
     $('dialog').close();discard();layout();if(state.source)run()
   }
 }
 function browse(){
   const {faces,frames}=state.dataset
   const chosen=new Set(state.dataset.chosen??frames.slice(0,10))
   let person=state.dataset.person??faces[0],page=state.dataset.page??0
   modal('Sample library',`<div class="sampleTabs"><button id="people">${faces.length} portraits</button><button id="products">${frames.length} frames</button><input type="search" placeholder="Find a PID" aria-label="Find a product" hidden></div><div class="sampleGrid"></div>
   <div class="sampleActions"><button class="under" id="nextSet">Next 10 frames</button><button class="under" id="emptySet">Clear frames</button>${state.dataset.details?'<label class="detailSwitch"><input type="checkbox" id="useDetail" '+(state.dataset.hd===false?'':'checked')+'> High detail</label>':''}<button class="primary" id="trySet"></button></div>
   <div class="sampleHint" role="status"></div>`)
   const d=$('dialog'),grid=$('.sampleGrid'),query=$('.sampleTabs input'),go=$('#trySet')
   d.classList.add('sampleLibrary')
   let views=[],visible='faces'
   function clear(){views.forEach(URL.revokeObjectURL);views=[]}
   d.addEventListener('close',()=>{clear();d.classList.remove('sampleLibrary')},{once:true})
   function mark(){
     go.textContent='Try '+chosen.size+' frame'+(chosen.size===1?'':'s')+' →'
     go.disabled=!chosen.size
     $('.sampleHint').textContent='Portrait '+(faces.indexOf(person)+1)+' · '+chosen.size+'/10 selected. '+(chosen.size===10?'Choosing another frame replaces the first selection.':'Choose more frames in the Frames tab.')
     for(const b of grid.children)b.setAttribute('aria-pressed',b.item===person||chosen.has(b.item))
   }
   function list(mode){
     clear();visible=mode;grid.replaceChildren();grid.scrollTop=0
     const portraits=mode==='faces'
     query.hidden=portraits
     $('#people').setAttribute('aria-pressed',portraits)
     $('#products').setAttribute('aria-pressed',!portraits)
     for(const [i,file] of (portraits?faces:frames).entries()){
       if(!portraits&&!file.name.includes(query.value))continue
       const b=document.createElement('button'),img=new Image()
       img.loading='lazy';img.src=URL.createObjectURL(file);views.push(img.src)
       img.alt='';b.item=file
       b.append(img,portraits?'Portrait '+(i+1):file.name.split('.')[0])
       b.onclick=()=>{
         if(portraits)person=file
         else if(chosen.has(file))chosen.delete(file)
         else{
           if(chosen.size>=10)chosen.delete(chosen.values().next().value)
           chosen.add(file)
         }
         mark()
       }
       grid.append(b)
     }
     mark()
   }
   $('#people').onclick=()=>list('faces')
   $('#products').onclick=query.oninput=()=>list('frames')
   $('#emptySet').onclick=()=>{chosen.clear();list('frames')}
   $('#nextSet').onclick=()=>{
     page=(page+10)%frames.length;chosen.clear()
     for(let i=0;i<Math.min(10,frames.length);i++)chosen.add(frames[(page+i)%frames.length])
     query.value='';list('frames');grid.children[page]?.scrollIntoView({block:'nearest'})
   }
   go.onclick=async()=>{
     const started=performance.now()
     const hd=!!$('#useDetail')?.checked
     const items=products([...chosen])
     for(const item of items){
       if(/^[1-9]\d{3,8}\.jpg$/i.test(item.file.name))item.ref='p'+item.file.name.slice(0,-4)
       const same=state.items.find(t=>(t.preview??t.file)===item.file)
       if(same)item.width=same.width
     }
     d.close()
     let portrait=person
     if(hd){
       lock(true);notice('Loading detailed images from this device…')
       try{
         const files=await Promise.all([detail(person,'chars'),detailedItems(items)])
         portrait=files[0]
       }catch(e){fail(e);return}finally{lock(false)}
       if(closed)return
     }
     // A manually uploaded portrait may have replaced the last library
     // selection. Its calibration belongs only to that wearer.
     if(!state.review?.sample||state.dataset.person!==person)state.pd=null
     Object.assign(state.dataset,{chosen:[...chosen],person,page,hd})
     state.items=items
     state.source=state.pose=null;state.chosen=[]
     layout();face(portrait,false,started,true)
   }
   list(visible)
 }
 async function openZip(input,local=false){
   lock(true);notice('Reading the sample gallery on this device…')
   try{
     const file=await input
     if(closed)return
     const dataset=await gallery(file)
     if(closed)return
     dataset.details=local&&await hasDetails()
     if(closed)return
     state.dataset=dataset
     layout();notice('Gallery ready.');browse()
   }catch(e){fail(e)}finally{lock(false)}
 }
 $('#library').onclick=()=>state.dataset?browse():$('#pickZip').click()
 $('#pickZip').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)openZip(f)}
 if(location.hostname==='127.0.0.1'||location.hostname==='localhost'){
   fetch('/practice.zip',{method:'HEAD'}).then(r=>{if(!closed&&r.ok&&r.headers.get('content-type')==='application/zip')$('#localSet').hidden=false}).catch(()=>{})
   $('#localSet').onclick=()=>openZip(fetch('/practice.zip',{redirect:'error'}),true)
 }
 layout()
 if(state.files){const f=state.files;delete state.files;changeFrames(f)}
 else if(state.source&&state.items.some(t=>!t.output&&!t.error))run(state.items.flatMap((t,i)=>!t.output&&!t.error?[i]:[]))
 else notice(ready().length?'Choose a look to inspect it or shortlist a pair.':'Use a selfie without glasses. Try the studio collection or upload your own front views.')
}
