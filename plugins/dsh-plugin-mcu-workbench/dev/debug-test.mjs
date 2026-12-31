import {spawn} from 'node:child_process'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {once} from 'node:events'
import assert from 'node:assert/strict'
const {chromium}=createRequire(resolve(process.env.MCU_TEST_TOOLS,'package.json'))('playwright-core')
const fixture=process.argv.includes('--fixture')
const server=spawn(resolve(process.env.IDF_TOOLS_PATH,'python_env/idf5.5_py3.11_env/Scripts/python.exe'),['-B',fixture?'dev/debug_fixture.py':'dev/debug_server.py'],{windowsHide:true})
server.stderr.on('data',d=>console.log(String(d).trim()))
let browser,page
try{
 await once(server.stdout,'data',{signal:AbortSignal.timeout(8000)})
 browser=await chromium.launch({headless:true})
 page=await browser.newPage({viewport:{width:1480,height:1000}})
 page.setDefaultTimeout(7000)
 page.on('pageerror',e=>console.error(e.stack?.slice(0,300)))
 const el=s=>page.locator(s)
 await page.goto('http://127.0.0.1:17321/#debug')
 await el('#dbFile').filter({hasText:'main.c'}).waitFor()
 const act=async op=>{
  const response=page.waitForResponse(r=>r.url().endsWith('/debug')&&r.request().postDataJSON().op===op,{timeout:1200000})
  await el('[data-do="'+op+'"]').click()
  const d=await (await response).json()
  console.log(op,d.held,d.error||d.registers?.PC?.toString(16)||d.log.slice(-110),d.watch)
  assert(!d.error,d.error)
  await page.waitForTimeout(170)
  return d
 }
 await el('#dbCode .cm-scroller').evaluate(e=>e.scrollTop=390)
  await el('#dbCode .dbDot[data-address="6546"]').waitFor()
 await page.screenshot({path:'.local/reports/db-initial.png'})
 if(fixture||process.argv.includes('--board')){
  page.on('dialog',dialog=>dialog.accept())
  if(!process.argv.includes('--only-trial')){
  await act('build')
  if(process.env.NEXLINK_IP)await el('#dbIp').fill(process.env.NEXLINK_IP)
  await act('connect')
  await el('#dbCode .cm-scroller').evaluate(e=>e.scrollTop=390)
  await el('#dbCode .dbDot[data-address="6546"]').click()
  const hit=await act('break')
  assert.equal(hit.registers.PC,6546)
  assert.equal(hit.bytes.length,64)
  assert(hit.watch.SystemCoreClock>0)
  await page.screenshot({path:fixture?'.local/reports/debug-fixture.png':'.local/reports/debug.png'})
  const step=await act('step')
  assert.notEqual(step.registers.PC,6546)
  await act('resume')
  await el('#dbVar').selectOption('uwTickFreq')
  const w=page.waitForResponse(r=>r.url().endsWith('/debug')&&r.request().postDataJSON().op==='read')
  await el('#dbAdd').click()
  assert(Object.hasOwn((await (await w).json()).watch,'uwTickFreq'))
  await act('pause')
  await act('resume')
  await act('snapshot')
  await el('#dbAddr').fill('0x00000000')
  assert.equal((await act('read')).bytes[3],32)
  await act('uart')
  if(fixture||process.argv.includes('--download'))await act('download')
  }
  if(fixture||process.argv.includes('--backup'))await act('backup')
  if(fixture||process.argv.includes('--trial')){
   const t=await act('trial')
   if(!fixture)assert.match(t.log,/blank restored/)
  }
  if(process.argv.includes('--only-trial'))await act('uart')
  await act('close')
 }
 for(const width of [320,390,720,1120,1440]){
  await page.setViewportSize({width,height:800})
  console.log(width,await el('#content').evaluate(e=>e.scrollWidth-e.clientWidth))
 }
}finally{
 if(page){
   await page.screenshot({path:'.local/reports/db-last.png'}).catch(()=>{})
   const close=page.locator('[data-do="close"]')
   if(await close.isEnabled().catch(()=>false)){
     await close.click().catch(()=>{});await page.waitForTimeout(1600)
   }
 }
 await browser?.close()
 server.kill()
}
