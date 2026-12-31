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
 const phases=new Set()
 page.on('response',async r=>{
  if(!r.url().endsWith('/progress'))return
  const d=await r.json().catch(()=>null)
  if(d?.stage&&!phases.has(d.stage)){
   phases.add(d.stage)
   console.log('progress',d.stage,d.done,d.total)
   if(d.stage.startsWith('写入')&&d.done===1)await page.screenshot({path:'.local/reports/flash-progress.png'}).catch(()=>{})
  }
 })
 if(process.argv.includes('--download')){
  const start=performance.now()
  const d=await act('download')
  console.log('download seconds',(performance.now()-start)/1000)
  assert(d.log.includes('verified '+d.model.size)||d.log.includes('no changed pages'))
  if(d.log.includes('page verified')){
   assert.equal(d.log.match(/page verified/g)?.length,Number(d.log.match(/write plan (\d+)/)[1]))
   assert(phases.has('逐页校验')||[...phases].some(p=>p.startsWith('写入')))
  }
  await act('uart')
 }
 if(process.argv.includes('--array')){
  const expr='flags.ready && flags.bias < 0 ? samples[flags.mode - 3] + flags.bias + *probe : 0'
  for(const e of [expr,'samples[4]','flags.mode','flags.bias','*probe','samples[2]']){
   await el('#dbExpr').fill(e)
   await el('#dbEval').click()
  }
  await el('.dbDot[data-address="6786"]').click()
  for(let i=0;i<3;i++){
   const d=await act('break')
   const phase=d.locals.cycle&7
   assert.equal(d.results['flags.mode'],5)
   assert.equal(d.results['flags.bias'],-3)
   assert.equal(d.results['samples[2]'],phase+9)
   assert.equal(d.results['samples[4]'],null)
   assert.equal(d.results['*probe'],phase*3+7)
   assert.equal(d.results[expr],4*phase+13)
   assert.equal(await el('#dbResults b').first().textContent(),String(4*phase+13))
   assert.equal(d.tree.find(n=>n.name==='samples').children.length,4)
   if(!i){
    for(const name of ['samples','flags'])await el('#dbLocals summary').filter({hasText:name}).click()
    await el('#dbLocals').evaluate(e=>{e.style.maxHeight='none'})
    await page.screenshot({path:'.local/reports/watch-array.png',fullPage:true})
   }
   await act('resume')
  }
 }
 if(process.argv.includes('--probe')){
  const add=async text=>{await el('#dbExpr').fill(text);await el('#dbEval').click()}
  await add('gpio.Pins')
  await add('*probe')
  await el('#dbCode .cm-scroller').evaluate(e=>e.scrollTop=390)
  await el('.dbDot[data-address="6546"]').click()
  const stop=await act('break')
  assert.equal(stop.results['gpio.Pins'],8192)
  assert.equal(stop.tree.find(n=>n.name==='gpio').children.length,4)
  await el('#dbLocals summary').first().click()
  await page.screenshot({path:'.local/reports/gpio-tree.png',fullPage:true})
  const start=performance.now()
  let d
  for(const pc of [6708,6712,6718,6726,6730,6738]){
   d=await act('into')
   assert.equal(d.registers.PC,pc)
  }
  console.log('six steps seconds',(performance.now()-start)/1000, d.stack)
  assert.deepEqual(d.stack.slice(0,2).map(x=>x.name),['make_sample','main'])
  assert.equal(d.results['*probe'],(stop.locals.cycle&7)*3+7)
  assert.equal(d.locals.probe,d.tree.find(n=>n.name==='scaled').address)
  await el('#dbLocals summary').first().click()
  assert.equal(await el('#dbStack button').count(),d.stack.length)
  await page.screenshot({path:'.local/reports/probe-tree.png',fullPage:true})
  await el('#dbStack button').nth(1).click()
  assert.match(await el('#dbLocation').textContent(),/L33/)
  await act('out')
  await act('resume')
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
