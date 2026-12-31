import {createRequire} from 'node:module'
import {spawn} from 'node:child_process'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
import {apply} from '../index.js'
const base=process.env.MCU_TEST_TOOLS
const req=createRequire(resolve(base,'package.json'))
const {chromium}=req('playwright-core')
const {NativeToolRegistry}=req('@deepseek-ai/dsh-tool-registry-native')
const registry=new NativeToolRegistry()
apply({skills:{registerProvider(){}},inject:(needs,fn)=>fn({tools:registry,effect:run=>run(),webServer:{register(){}}})})
for(const name of ['mcu_doctor','mcu_snapshot','mcu_ui_snapshot','mcu_ui_propose'])assert.ok(registry.get(name))
console.log('Native tool definitions PASS')
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
const child=spawn(process.execPath,[resolve(base,'node_modules/@deepseek-ai/dsh/lib/bin.js'),'web','--no-open','--host','127.0.0.1','--port','0'],{windowsHide:true})
let log='',browser
for(const s of [child.stdout,child.stderr])s.on('data',d=>log+=d)
try{
 const address=/http:\/\/127\.0\.0\.1:\d+[^\s\x1b]*/
 for(let i=0;i<80;i++){if(child.exitCode!==null||address.test(log))break;await sleep(450)}
 if(child.exitCode!==null||!address.test(log))throw Error('Isolated DSH did not start')
 browser=await chromium.launch({headless:true})
 const page=await browser.newPage({viewport:{width:1490,height:970},locale:'zh-CN',colorScheme:'light'})
 page.on('pageerror',e=>console.log(e.message.slice(0,200)))
 page.setDefaultTimeout(8000)
 await page.goto(log.match(address)[0])
 await page.getByRole('button',{name:'打开右侧边栏'}).waitFor({state:'attached'});await sleep(900)
 if(await page.getByText('继续',{exact:true}).isVisible())await page.getByText('继续',{exact:true}).click()
 await sleep(400);await page.keyboard.press('Escape');await sleep(500)
 await page.keyboard.press('Control+Shift+b');await sleep(600)
 await page.getByText('MCU 工作台',{exact:true}).first().click()
 await page.locator('#mini canvas').waitFor()
 await sleep(500)
 await page.screenshot({path:'assets/dsh.png'})
 await page.locator('nav [data-page="debug"]').click()
 await page.locator('#dbOffline a').waitFor()
 await page.locator('nav [data-page="integrations"]').click()
 const post=async(selector,route)=>{
   const wait=page.waitForResponse(res=>res.url().endsWith('/mcu-workbench/'+route))
   await page.locator(selector).click()
   const response=await wait
   assert.equal(response.status(),200)
   return response.json()
 }
 const env=await post('#doctor','session')
 assert.ok(Object.keys(env).some(k=>k.startsWith('Node ')))
 assert.ok((await post('#send','session')).ok)
 assert.ok((await post('#forget','session')).ok)
 await page.locator('nav [data-page="display"]').click()
 assert.ok((await post('#designer #sync','display')).revision)
 console.log('DSH sidebar, doctor, snapshot, withdrawal, LVGL sync PASS')
}finally{
 if(browser)await browser.close()
 child.kill()
}



