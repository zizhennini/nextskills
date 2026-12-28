import {spawn} from 'node:child_process'
import {chromium} from '../../.local/tools/node_modules/playwright-core/index.mjs'
import assert from 'node:assert/strict'
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
const child=spawn(process.execPath,['.local/tools/node_modules/@deepseek-ai/dsh/lib/bin.js','web','--no-open','--host','127.0.0.1','--port','0'],{windowsHide:true})
let log='',browser
for(const s of [child.stdout,child.stderr])s.on('data',d=>log+=d)
try{
 const address=/http:\/\/127\.0\.0\.1:\d+[^\s\x1b]*/
 for(let i=0;i<80;i++){if(child.exitCode!==null||address.test(log))break;await sleep(450)}
 if(child.exitCode!==null||!address.test(log))throw Error('Host did not start')
 browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true})
 const page=await browser.newPage({viewport:{width:1450,height:890},locale:'zh-CN'})
 page.setDefaultTimeout(7500)
 await page.goto(log.match(address)[0])
 await page.getByRole('button',{name:'打开右侧边栏'}).waitFor({state:'attached'})
 await sleep(900)
 if(await page.getByText('继续',{exact:true}).isVisible())await page.getByText('继续',{exact:true}).click()
 await sleep(500)
 await page.keyboard.press('Escape')
 await sleep(300)
 await page.keyboard.press('Control+Shift+b')
 await page.getByText('LVGL 工作台',{exact:true}).first().click()
 await page.locator('#panel').waitFor()
 const synced=page.waitForResponse(r=>r.url().endsWith('/lvgl-workbench/sync'))
 await page.locator('#sync').click()
 const res=await synced
 assert.equal(res.status(),200)
 assert.ok((await res.json()).revision)
 assert.ok(!res.request().postData().includes('工作室'))
 await page.getByText('已同步',{exact:true}).waitFor()
 await page.screenshot({path:'dsh-web.png'})
 console.log('DSH Web: sidebar + authenticated sync PASS')
}finally{
 if(browser)await browser.close()
 child.kill()
}
