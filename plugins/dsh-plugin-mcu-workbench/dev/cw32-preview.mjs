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
 await upload('#config','CW32-COM6.json',readFileSync('../boards/CW32-COM6.json'))
 await page.getByText('CW32F030C8T6',{exact:true}).first().waitFor()
 await go('serial')
 await upload('#samples','CW32-UART.csv',readFileSync('../boards/CW32-UART.csv','utf8').replace('ms,','time,'))
 await el('#stats').filter({hasText:'PC13'}).waitFor()
 await page.waitForTimeout(600)
 console.log(await el('#stats').textContent())
 await page.screenshot({path:'../boards/CW32-telemetry.png'})
}finally{await browser.close()}
