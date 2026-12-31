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
 if(process.env.NEXLINK_IP)await el('#dbIp').fill(process.env.NEXLINK_IP)
 const act=async op=>{
  const response=page.waitForResponse(r=>r.url().endsWith('/debug')&&r.request().postDataJSON().op===op,{timeout:1200000})
  await el('[data-do="'+op+'"]').click()
  const d=await (await response).json()
  console.log(op,d.held,d.error||d.registers?.PC?.toString(16)||d.log,d.watch,d.locals,d.results)
  assert(!d.error,d.error)
  await page.waitForTimeout(170)
  return d
 }
 page.on('dialog',dialog=>dialog.accept())
 if(process.argv.includes('--download')){
  const d=await act('download')
  assert(d.log.includes('verified 7100')||d.log.includes('no changed pages'))
  if(d.log.includes('verified 7100'))assert.equal(d.log.match(/page verified/g)?.length,Number(d.log.match(/write plan (\d+)/)[1]))
  await page.screenshot({path:'.local/reports/v2-download.png'})
  await act('uart')
 }
 if(!process.argv.includes('--download')){
  const expr='scaled == (cycle & 7) * 3 + 7'
  await el('#dbExpr').fill(expr)
  await el('#dbEval').click()
  await el('#dbCode .cm-scroller').evaluate(e=>e.scrollTop=390)
  await el('.dbDot[data-address="6546"]').click()
  const stop=await act('break')
  assert.equal(stop.registers.PC,6546)
  assert.equal(stop.bytes.length,64)
  const cycle=stop.locals.cycle
  assert.equal(typeof cycle,'number')
  const start=performance.now()
  for(const a of [0x1a34,0x1a38,0x1a3e,0x1a46,0x1a4c]){
   const d=await act('into')
   assert.equal(d.registers.PC,a)
   if(a===0x1a4c){
    assert.equal(d.locals.cycle,cycle)
    assert.equal(d.results[expr],1)
    assert.equal(d.locals.phase,cycle&7)
    assert.equal(await el('#dbResults b').textContent(),'1')
    await page.screenshot({path:'.local/reports/v2-watch.png',fullPage:true})
   }
  }
  console.log('five steps seconds',(performance.now()-start)/1000)
  assert.equal((await act('out')).registers.PC,0x1998)
  assert.equal((await act('over')).locals.sample,(cycle&7)*3+7)
  await act('resume')
  const next=await act('break')
  const after=await act('over')
  assert.equal(after.registers.PC,0x199a)
  assert.equal(after.locals.sample,(next.locals.cycle&7)*3+7)
  await act('step')
  await act('resume')
  await act('uart')
 }
 await act('close')
}finally{
 if(page){
  const close=page.locator('[data-do="close"]')
  if(await close.isEnabled().catch(()=>false)){
   await close.click().catch(()=>{})
   await page.waitForTimeout(2000)
  }
 }
 await browser?.close();server.kill()
}
