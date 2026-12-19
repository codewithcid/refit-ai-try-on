// Exercise the ordinary upload and Save all flow in a clean local browser.
// No gallery, network services, test hooks in app code, or manual server setup.
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdir, readFile, writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {join, resolve} from 'node:path'
import {unzipSync} from '../dist/assets/archive.js'
import {batchProof} from '../dist/batch-proof.js'
import {breakdown, duration, status} from '../dist/pilot.js'
import {evaluateTryOn} from '../dist/try-cases.js'

const root = fileURLToPath(new URL('../', import.meta.url))
const args = process.argv.slice(2)
if (args.length === 1 || args.length > 11) {
  console.error('Usage: npm run evaluate -- portrait.jpg frame1.png [frame2.webp ... frame10.jpg]')
  process.exit(2)
}
const {chromium} = await import('playwright-core').catch(() => {
  throw Error('Install the optional browser tools once with npm ci --prefix tools')
})
const example = !args.length
const portrait = example ? join(root, 'tools/fixtures/ar-test.png') : resolve(args[0])
const frames = Array.from({length:10}, (_,i) => join(root, 'dist/assets/front/RF-'+(101+i)+'.webp'))
const stamp = new Date().toISOString().replace(/[:.]/g, '-')
const output = join(root, 'local-results', stamp)

function pricing() {
  const values = ['REFIT_INR_GB','REFIT_INR_HOUR','REFIT_INR_ATTEMPT'].map(key => process.env[key])
  if (values.every(v => v == null)) return {source:'illustration',known:true,perGB:8,perHour:360,perTask:.02}
  assert.ok(values.every(v => v?.trim() && Number.isFinite(+v) && +v >= 0), 'Specify all three non-negative INR rates.')
  return {source:'operator input',known:true,perGB:+values[0],perHour:+values[1],perTask:+values[2]}
}
const rate = pricing()

async function launch() {
  const executablePath = process.env.REFIT_BROWSER
  if (executablePath) return chromium.launch({executablePath})
  for (const channel of ['chrome','msedge',undefined]) {
    try { return await chromium.launch({channel}) } catch { /* try the next installed browser */ }
  }
  throw Error('Install Chrome or Edge, or set REFIT_BROWSER to the Chromium executable.')
}

// Verify the displayed canvases, independently of the exported byte counts.
// This measures how much changed. It cannot tell if a product fits or looks real.
async function pixels(page, index) {
  await page.locator('[data-slot="'+index+'"] .pickImage').click()
  const result = await page.evaluate(() => {
    const get = () => {
      const c = document.querySelector('.inspectPortrait canvas')
      const {width,height} = c
      return {width,height,pixels:c.getContext('2d').getImageData(0,0,width,height).data}
    }
    const image = get()
    document.querySelector('#inspectBare').click()
    const original = get()
    if (original.width !== image.width || original.height !== image.height) throw Error('Portrait dimensions changed')
    let count = 0, left = image.width, right = -1
    for (let i=0; i<image.pixels.length; i+=4) {
      const diff = c => Math.abs(image.pixels[i+c] - original.pixels[i+c])
      if (Math.max(diff(0),diff(1),diff(2)) < 16) continue
      const x = (i/4) % image.width
      left = Math.min(left,x)
      right = Math.max(right,x)
      count++
    }
    return {width:image.width,height:image.height,
      changedPixels:count, changedSpanPx:count ? right-left+1 : 0}
  })
  await page.keyboard.press('Escape')
  return result
}

async function run(browser, base, name, products) {
  const page = await browser.newPage({serviceWorkers:'block', reducedMotion:'reduce'})
  const errors = []
  page.on('pageerror', () => errors.push('Page error'))
  await page.route('**/*', route => {
    const req = route.request()
    if (new URL(req.url()).origin === base && ['GET','HEAD'].includes(req.method())) return route.continue()
    errors.push('Unexpected request')
    return route.abort()
  })
  try {
    const start = performance.now()
    await page.goto(base+'/#picks', {waitUntil:'domcontentloaded'})
    await page.locator('#pickProducts').waitFor({state:'attached'})
    const controlsMs = Math.ceil(performance.now() - start)
    await page.setInputFiles('#pickProducts', products)
    // Deliberately do not wait for model warm-up or for frame thumbnails.
    const accepted = await page.locator('#chooseProducts strong').textContent()
    if (!accepted.includes('Change')) throw Error('Product selection failed. Use distinct product names.')
    await page.setInputFiles('#pickSelfie', portrait)
    await page.waitForFunction(() => !document.querySelector('#renderAll').disabled &&
      !document.querySelector('#sheet').inert, null, {timeout:60000})
    const previewsMs = Math.ceil(performance.now() - start)
    const rows = await page.evaluate(async () => [...(await import('./pilot.js')).attempts].reverse())
    assert.ok(rows.length, 'No attempt logged')
    const ready = rows.filter(row => row.code === 'ready')
    assert.equal(await page.locator('#sheet [data-select]').count(), ready.length)
    let archive = {}
    if (ready.length) {
      const downloading = page.waitForEvent('download')
      await page.locator('#savePicks').click()
      const zip = await downloading
      archive = unzipSync(new Uint8Array(await readFile(await zip.path())))
      assert.equal(Object.keys(archive).length, ready.length)
    }
    const exportMs = Math.ceil(performance.now() - start)
    const slots = []
    for (const [index,row] of rows.entries()) {
      const ms = duration(row)
      const charges = breakdown(row.mb,rate,ms)
      const slot = {slot:index+1, outcome:row.code, elapsedMs:+ms.toFixed(2),
        pageMB:row.mb, charges, estimate:status(ms,charges?.total ?? null)}
      if (row.code === 'ready') {
        const prefix = 'RE-FIT-'+String(index+1).padStart(2,'0')+'-'
        const bytes = Buffer.from(archive[Object.keys(archive).find(key => key.startsWith(prefix))])
        assert.equal(bytes.subarray(0,8).toString('hex'), '89504e470d0a1a0a')
        slot.pixels = await pixels(page,index)
        assert.equal(bytes.readUInt32BE(16),slot.pixels.width)
        assert.equal(bytes.readUInt32BE(20),slot.pixels.height)
        assert.ok(slot.pixels.changedPixels > 0, 'Output identical to input at the contrast threshold')
        await writeFile(join(output,name+'-'+(index+1)+'.png'),bytes,{flag:'wx'})
      }
      slots.push(slot)
    }
    assert.deepEqual(errors,[])
    return {name,requested:products.length,ready:ready.length,
      under20s:ready.filter(row => duration(row)<20000).length,
      controlsMs,previewsMs,exportMs,batch:batchProof(rows,rate)[0] ?? null,slots}
  } finally { await page.close() }
}
async function cases() {
  if (!example) return [['custom',args.slice(1).map(p => resolve(p))]]
  const product = await readFile(frames[0])
  const sameFrame = [127,132,136,140,145].map((width,i) => ({
    name:`size-${i+1}@${width}mm.webp`, mimeType:'image/webp', buffer:product
  }))
  const mixed = frames.slice(0,9).map((path,i) => readFile(path).then(buffer =>
    ({name:'front-'+i+'.webp', mimeType:'image/webp', buffer})))
  return [
    ['single',frames.slice(0,1)],
    ['ten',frames],
    ['sizing',sameFrame],
    ['mixed',[...await Promise.all(mixed),{name:'empty.jpg',mimeType:'image/jpeg',buffer:Buffer.alloc(0)}]]
  ]
}

const server = spawn(process.execPath,['server.mjs'],{
  cwd:root,env:{...process.env,PORT:'0'},windowsHide:true,stdio:['ignore','pipe','inherit']
})
let browser
try {
  const [message] = await once(server.stdout,'data',{signal:AbortSignal.timeout(10000)})
  const base = String(message).match(/http:\/\/127\.0\.0\.1:\d+/)?.[0]
  assert.ok(base,'Failed to start loopback server')
  browser = await launch()
  await mkdir(output,{recursive:true})
  const report = {
    scope:example?'Public fixture, development only':'Operator inputs, local only',
    runtime:{node:process.version,browser:browser.version(),platform:process.platform,arch:process.arch},
    units:'Milliseconds, decimal MB and INR. Browser resource timing. Rates are estimates.',
    timing:'Per-slot time starts with portrait submission. Controls, previews and ZIP export are cumulative from navigation in a clean browser context. Export includes download and unzip.',
    costs:'Per-slot charges include cumulative page traffic and queue time. Batch pricing shares those once and charges failures. Both exclude UI setup and file export. No official pricing.',
    pixels:'RGB change of 16 or more in any channel, before PNG encoding. Width includes arms and shadows. No physical calibration, identity judgment or realism score.',
    rate,policy:evaluateTryOn(),runs:[]
  }
  for (const [name,files] of await cases()) {
    const result = await run(browser,base,name,files)
    report.runs.push(result)
    console.log(name, result.ready+'/'+result.requested,'ready,',result.previewsMs,'ms from navigation,',result.exportMs,'ms through export')
  }
  await writeFile(join(output,'report.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'})
  console.log('Saved local PNGs and report.json in local-results/'+stamp)
  assert.ok(report.policy.every(c => c.pass),'A policy fixture regressed')
  for (const r of report.runs) {
    const expected = r.name==='mixed' ? 9 : r.requested
    assert.equal(r.ready,expected,'Review the failed inputs in report.json')
    assert.equal(r.under20s,expected,'A preview exceeded the time budget')
    if (r.name==='mixed') assert.equal(r.slots[9].outcome,'frame')
    if (r.name==='sizing') {
      const spans = r.slots.map(s => s.pixels.changedSpanPx)
      assert.ok(spans.every((x,i) => !i || x>spans[i-1]),'Width controls did not increase the rendered span')
    }
  }
} finally {
  server.kill()
  await browser?.close()
}
