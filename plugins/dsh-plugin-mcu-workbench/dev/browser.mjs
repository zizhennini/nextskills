import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {unzipSync,strFromU8} from '../.local/vendor/node_modules/fflate/esm/browser.js'
const {chromium}=createRequire(resolve(process.env.MCU_TEST_TOOLS,'package.json'))('playwright-core')
const browser=await chromium.launch({headless:true})
try{
 const page=await browser.newPage({viewport:{width:1160,height:900},colorScheme:'light'})
 const errors=[]
 page.on('pageerror',e=>{console.error(e.message,e.stack.slice(0,220));errors.push(e.message)})
 page.setDefaultTimeout(3600)
 const el=s=>page.locator(s)
 const go=id=>el('nav [data-page="'+id+'"]').click()
 const upload=(s,name,data)=>el(s).setInputFiles({name,mimeType:'text/plain',buffer:Buffer.from(data)})
 const file=pathToFileURL(resolve('preview.html')).href
 await page.goto(file)
 await el('#mini canvas').waitFor()
 await page.screenshot({path:'assets/dashboard.png'})
 const saved=page.waitForEvent('download')
 await el('#export').click()
 const zip=unzipSync(readFileSync(await (await saved).path()))
 assert.match(strFromU8(zip['telemetry/main/main.c']),/vTaskDelay/)
 assert.match(strFromU8(zip['display/ui.c']),/lv_slider_create/)
 if(process.env.MCU_CHECK_IDF)assert.equal(strFromU8(zip['telemetry/main/main.c']),readFileSync('.local/telemetry/main/main.c','utf8'))
 await go('pins')
 for(const k of ['SDA','SCL']){
   await el('#signal').selectOption(k)
   await el('#gpio').fill('8')
   await el('#assign button').click()
 }
 assert.match(await el('#pinIssues').textContent(),/同时/)
 await go('display')
 await el('#designer #mode').click()
 await el('#designer #screen text[data-index="5"]').click()
 await el('#designer #mode').click()
 await el('#designer #board').click()
 const pin=el('#designer #pins input').first()
 await pin.fill('19');await pin.press('Tab')
 await go('pins')
 await el('#getPins').click()
 assert.match(await el('#pinList').textContent(),/SCLK19/)
 await go('build')
 await upload('#logs','build.log','main.c:33:2: error: missing ;\nwarning: failed')
 await el('#build #report h3').waitFor()
 assert.match(await el('#build #report').textContent(),/1 错误/)
 if(process.env.MCU_CHECK_IDF){
  await el('#logs').setInputFiles(resolve('.local/reports/telemetry.log'))
  await el('#build #report progress').waitFor()
  assert.ok(await el('#build #report progress').evaluate(e=>e.value>100000))
 }
 await el('#gspFile').setInputFiles([{name:'scene.gspb',mimeType:'application/octet-stream',buffer:Buffer.alloc(4096)},{name:'scene.api.json',mimeType:'application/json',buffer:Buffer.from('{}')}])
 await el('#bundle').filter({hasText:'scene'}).waitFor()
 await el('#budget').fill('1')
 assert.match(await el('#bundle').textContent(),/超出预算/)
 await go('serial')
 await upload('#samples','measure.csv','time,temp,current\n0,12,17\n1,15,14')
 await el('#stats').filter({hasText:'temp15'}).waitFor()
 assert.match(await el('#stats').textContent(),/temp15/)
 await upload('#canFile','capture.log','(0.02) can0 123#11AA\n(0.03) can0 123#11BB\n(0.04) can1 512#00')
 await el('#canInfo').filter({hasText:'10.00 ms'}).waitFor()
 assert.match(await el('#canInfo').textContent(),/10.00 ms/)
 await el('#canId').selectOption('1')
 assert.match(await el('#canInfo').textContent(),/^1 帧/)
 await el('#demo').click()
 await el('header #theme').first().click()
 await page.waitForTimeout(240)
 await page.screenshot({path:'assets/telemetry.png'})
 await go('overview')
 await upload('#config','Board.ioc','Mcu.Name=STM32F405RG\nPA9.Signal=USART1_TX')
 await page.getByText('STM32F405RG',{exact:true}).first().waitFor()
 assert.equal(await el('#channels').textContent(),'0 路')
 await go('pins')
 assert.match(await el('#pinList').textContent(),/PA9/)
 await go('overview')
 await upload('#config','workbench.json',zip['workbench.json'])
 await page.getByText('ESP32-S3',{exact:true}).first().waitFor()
 await el('#new').click()
 await el('#options button').nth(2).click()
 assert.match(await el('#platform').textContent(),/Arduino/)
 for(const width of [320,390,650,1024,1440]){
   await page.setViewportSize({width,height:780})
   for(const id of ['overview','pins','build','serial','display','integrations']){
     await go(id)
     await page.waitForTimeout(55)
     const excess=await el('#content').evaluate(e=>e.scrollWidth-e.clientWidth)
     assert.ok(excess<=2,id+' overflow '+width+' by '+excess)
   }
 }
 if(process.env.MCU_CHECK_BOARDS){
   await page.setViewportSize({width:1160,height:900})
   for(const name of ['CW32-COM6','ESP32S3-COM12']){
     const data=readFileSync('../boards/'+name+'.json')
     await upload('#config',name+'.json',data)
     await page.getByText(JSON.parse(data).name,{exact:true}).first().waitFor()
     await go('build')
     assert.equal(await el('#log').inputValue(),JSON.parse(data).buildLog)
     await page.screenshot({path:'../boards/'+name+'.png'})
   }
 }
 assert.deepEqual(errors,[])
 console.log('PASS: export ZIP, restore, LVGL integration, pins, builds, GSP, CSV, CAN, CubeMX, templates, 30 layouts')
}finally{await browser.close()}
