import {match,traceLens,points,outline} from './engine.js'
import {startRun} from './trace.js'
import {authorise,requestFor,checkFit} from './verify.js'
import {preview} from './viewer.js'
import {$,activate,btn,sourceTag,show,intro,media,stop,error,esc,cameraError,icon,mirrorButton,previewMirror} from './ui.js'
const heading=intro('ReFrame','Compare a lens outline with replacement frame openings.')
const polygon=(r,style,dx=0,dy=0)=>'<polygon '+style+' points="'+points(r).map(([x,y])=>(x+dx)+','+(y+dy)).join(' ')+'"/>'
const sample=()=>({sample:true,width:52,rad:outline({width:52,height:41,power:2.85})})
export function lens(ctx){
 const linked=ctx.linked
 show(heading+`<div class="split"><div class="hero photo"><img src="assets/lens.png" alt="Lens and amber frame"></div>
 <section class="panel"><h2>Capture a lens outline</h2><ol><li>Use a dark, closed tracing of one lens on plain white paper.</li><li>Keep the top edge up. Photograph it straight down with clear margins.</li><li>Enter the measured width to set the scale.</li></ol>
 <div class="row">${btn('Use camera','camera','photo')}${btn('Upload outline','upload','upload','outline')}</div><input id="file" type="file" accept="image/*" hidden>
 ${btn('Try a sample lens','play','sample','text')}<p id="error" role="alert"></p>
 <p class="small">A transparent lens alone may be invisible. Ask staff for a tracing if the lens is mounted.</p></section></div>
 <div class="linkbar">${icon('book-user')} ${linked?(linked.sample?'Study sample':'Local fit report')+' linked · '+(linked.flagged?'Adjustable pads preferred':'Standard ranking'):'No fit report linked'} ${linked?btn('Unlink',null,'unlink','text'):btn('Choose from passport',null,'passport','text')}</div>`)
 activate({photo:()=>photo(ctx),upload:()=>$('#file').click(),sample:()=>results(ctx,{...sample(),linked}),unlink:()=>{ctx.linked=null;lens(ctx)}})
 $('#file').onchange=async e=>{
   const file=e.target.files[0];if(!file)return
   try{const bmp=await createImageBitmap(file);if(e.target.isConnected)edit(ctx,bmp);bmp.close()}catch{error('Could not open that image. Try a JPEG or PNG.')}
 }
}
async function photo(ctx){
 let stream,closed=false
 const close=ctx.cleanup=()=>{closed=true;stop(stream)}
 show(heading+`<section class="panel"><div class="traceCamera"><video class="snapshot" playsinline muted></video>${mirrorButton}</div><p>Centre one bold tracing with a white margin on all sides. Mirroring changes only the preview.</p><div class="row">${btn('Capture','camera','capture')}${btn('Cancel','x','back','outline')}</div><p id="error" role="alert"></p></section>`)
 const v=$('video'),b=$('[data-action="capture"]')
 b.disabled=true
 activate({back:()=>{close();lens(ctx)},capture:()=>{edit(ctx,v);close()}})
 try{
   stream=await media('environment')
   if(closed)return stop(stream)
   previewMirror(stream,v,$('.flipPreview'))
   v.srcObject=stream;await v.play();b.disabled=false
 }catch(e){close();if(v.isConnected)error(cameraError(e))}
}
function edit(ctx,img){
 const cv=document.createElement('canvas'),w=img.videoWidth||img.width,h=img.videoHeight||img.height
 const scale=Math.min(1,1000/Math.max(w,h))
 cv.width=w*scale;cv.height=h*scale
 const g=cv.getContext('2d');g.drawImage(img,0,0,cv.width,cv.height)
 const src=g.getImageData(0,0,cv.width,cv.height)
 show(heading+`<div class="split"><div class="panel trace"></div><section class="panel"><h2>Review the trace</h2><p>Check that the teal contour follows the full outer edge. Retake if the image is tilted or the contour is off.</p><label>Ink threshold<input id="contrast" type="range" min="30" max="245" value="135"></label><label>Actual width in mm<input id="width" type="number" placeholder="Measured edge to edge" min="20" max="90" step="0.1"></label><p id="error" role="alert"></p><div class="row">${btn('Compare frames','glasses','compare')}${btn('Retake','refresh-cw','back','outline')}</div></section></div>`)
 $('.trace').append(cv)
 let shape
 function detect(){
   shape=null;error('');g.putImageData(src,0,0)
   const run=startRun('ReFrame · tracing'),at=performance.now()
   try{
    shape=traceLens(src,+$('#contrast').value)
    run.step('Contour extraction',at,'180 rays measured');run.finish('Ready to scale')
    g.beginPath();points(shape.radii).forEach(([x,y])=>g.lineTo(shape.cx+x,shape.cy+y));g.closePath()
    g.strokeStyle='#00c4a1';g.lineWidth=Math.max(cv.width/190,2);g.stroke()
   }catch(e){run.step('Contour extraction',at,'No usable single contour','blocked');run.finish('Retake','trace');error(e)}
   $('[data-action="compare"]').disabled=!shape
 }
 $('#contrast').oninput=detect;detect()
 activate({back:()=>lens(ctx),compare:()=>{
   const width=+$('#width').value
   if(width<20||width>90||!$('#width').checkValidity()){
     const run=startRun('ReFrame · calibration')
     run.step('Scale check',performance.now(),'Invalid measured width','blocked');run.finish('Correct width','width')
     return error('Enter a width from 20 to 90 mm in steps of 0.1 mm.')
   }
   results(ctx,{width,rad:shape.radii.map(r=>r*width/shape.pixels),sample:false,linked:ctx.linked})
 }})
}
const names=['Close outline','Recut review','Outside trace']
export function results(ctx,r){
 const run=startRun('ReFrame · '+(r.sample?'sample':'local')),start=performance.now()
 if(r.linked&&!checkFit(r.linked)){
   run.step('Fit context',start,'Conflicting report · repeat FitCheck','blocked');run.finish('Retest','fit')
   ctx.linked=null;lens(ctx);error('This fit report is inconsistent. Repeat FitCheck or continue without it.');return
 }
 run.step('Fit context',start,r.linked?(r.linked.flagged?'Adjustable pads preferred':'Standard ranking'):'No linked report')
 const at=performance.now()
 const ranked=match(r.rad,ctx.catalogue,r.linked)
 run.step('Rank openings',at,ranked.length+' frames × 180 angles')
 let selected=ranked.find(f=>f.id===r.selection)||ranked[0],filter=-1
 const verifyAt=performance.now(),decision=authorise(requestFor(selected.id,r.width),r.rad,ctx.catalogue)
 run.step('Independent geometry check',verifyAt,decision.reason,decision.allowed?'ok':'blocked')
 run.finish(decision.allowed?'Review required':'Withheld',decision.allowed?null:'outside')
 show(intro('Frame comparison',(ctx.imported?'Imported':'Illustrative')+' catalogue · '+ranked.length+' frames · '+r.width+' mm lens')+`
 <div class="split compare"><section class="panel overlay"></section><section class="panel"><div class="between"><h2>Frame shortlist</h2>${sourceTag(r.sample)}</div>
 <p class="small">${r.linked?(r.linked.sample?'Study sample':'Fit report')+' linked. '+(r.linked.flagged?'Adjustable pads rank first within each group.':'Ranked by shape difference.'):'Ranked by outline difference.'}</p>
 <div class="tabs" id="filters"></div><div id="frames"></div></section></div>
 <div class="linkbar">${icon('triangle-alert')} One outline only. An optician must verify both lenses, optical centres, prescription, bevel and physical fit.</div>`)
 function draw(){
   const f=selected,mark=f.kind===2?'#c24d25':'#3730b2'
   const size=Math.max(34,...r.rad,...f.target)*1.15
   $('.overlay').innerHTML=`<div class="between"><h2>${esc(f.name)}</h2><span class="tag k${f.kind}">${names[f.kind]}</span></div>
   <svg class="geometry" viewBox="${-size} ${-size*.84} ${size*2} ${size*1.68}" aria-label="Lens and frame outline overlay">${polygon(r.rad,'fill="#10ba9d28" stroke="#00987c" stroke-width=".45"')}${polygon(f.target,'fill="none" stroke="'+mark+'" stroke-width=".48" stroke-dasharray="1.2 .65"')}</svg>
   <div class="legend"><span>━ &nbsp;Existing lens</span><span style="color:${mark}">┄ &nbsp;Frame opening</span></div>
   <p>${['Similar projected outlines. Verify the original model, size and mounting before considering a transfer.','The opening is smaller across the sampled angles. Ask the lab to assess recutting.','The outline fails the screening tolerance. Choose another opening.'][f.kind]}</p>
   <p class="small">Largest radial difference · ${f.error.toFixed(2)} mm &nbsp; / &nbsp; ${f.adjustable?'Adjustable pads':'Fixed bridge'}</p>
   <div class="row">${f.kind<2?btn('Save candidate','book-user','save'):''}${btn('View in 3D','glasses','preview','outline')}${btn('New trace','refresh-cw','restart','text')}</div>`
   activate({preview:()=>preview(selected)})
   $('#filters').innerHTML=['All',...names].map((t,i)=>btn(t,null,'filter'+i,'smallBtn '+(i-1===filter?'primary':'outline'))).join('')
   const subset=ranked.filter(x=>filter<0||x.kind===filter)
   $('#frames').innerHTML=subset.slice(0,60).map((item,i)=>{
     activate({['pick'+i]:()=>{selected=item;draw()}})
     return `<button class="frame ${item===selected?'active':''}" data-action="pick${i}"><svg viewBox="-36 -32 72 64">${polygon(item.target,'fill="#e6ecff" stroke="#282658" stroke-width="2"')}</svg><span><strong>${esc(item.name)} · ${esc(item.colour)}</strong><small>${item.width} × ${item.height} mm · ${names[item.kind]}${item.preferred?' · Adjustable':''}</small></span><b>₹${item.price.toLocaleString('en-IN')}</b></button>`
   }).join('')||'<p>No frames in this group.</p>'
   if(subset.length>60)$('#frames').insertAdjacentHTML('beforeend','<p>Showing the first 60 candidates.</p>')
 }
 for(let i=0;i<4;i++)activate({['filter'+i]:()=>{filter=i-1;const choice=ranked.find(x=>filter===-1||x.kind===filter);if(choice)selected=choice;draw();$('#frames').scrollTop=0}})
 activate({save:()=>{if(ctx.save('lens',{...r,selection:selected.id,name:selected.name}))location.hash='passport'},restart:()=>lens(ctx)})
 draw()
}
