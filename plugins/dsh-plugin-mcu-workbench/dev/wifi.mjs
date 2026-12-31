import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const {chromium}=createRequire(resolve(process.env.MCU_TEST_TOOLS,'package.json'))('playwright-core')
const b=readFileSync('.local/nb/nexlink.bin')
const start=b.indexOf('<!DOCTYPE html>')
assert(start>=0)
const html=b.subarray(start,b.indexOf(0,start)).toString()
assert(html.includes('</script>'))
const browser=await chromium.launch({headless:true})
try{
const page=await browser.newPage({viewport:{width:375,height:812}})
page.on('pageerror',e=>console.error(e.message))
const ssid='办公 2.4G + <test> "'
let reply=[{ssid,rssi:-61}]
await page.route('**/*',r=>{
 const url=new URL(r.request().url())
 if(url.pathname==='/')return r.fulfill({contentType:'text/html; charset=utf-8',body:html})
 if(url.pathname==='/api/wifi')return r.fulfill({status:Array.isArray(reply)?200:503,json:reply})
 return r.abort()
})
await page.goto('http://nexlink.test/')
const scan=()=>page.evaluate(()=>document.getElementById('wifiScan').onclick())
await scan()
assert.equal(await page.locator('#wifiList span').first().textContent({timeout:1500}),ssid)
await page.locator('#wifiList button').evaluate(b=>b.click())
assert.equal(await page.inputValue('#wifiSsid'),ssid)
reply=[];await scan();assert.match(await page.textContent('#wifiList'),/未发现/)
reply={error:'scan failed'};await scan();assert.match(await page.textContent('#wifiList'),/扫描失败/)
assert(await page.isEnabled('#wifiScan'))
console.log('PASS firmware embedded WiFi page, selection, empty, error and retry')
}finally{await browser.close()}
