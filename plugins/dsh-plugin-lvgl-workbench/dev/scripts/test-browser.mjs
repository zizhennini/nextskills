import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {chromium} from '../.local/tools/node_modules/playwright-core/index.mjs'
import assert from 'node:assert/strict'
import {bridge} from '../../bridge.js'
import {Readable} from 'node:stream'
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true})
try {
 const page=await browser.newPage({viewport:{width:1120,height:700}})
 page.setDefaultTimeout(2500)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.goto(pathToFileURL(resolve('../preview.html')).href)
 const el=s=>page.locator(s)
 await el('#screen').waitFor()
 const setVal=async v=>{await el('#detail input[type=number]').fill(String(v));await page.keyboard.press('Tab')}
 await setVal(73)
 assert.ok((await el('#screen').textContent()).includes('73%'))
 await el('#undo').click()
 assert.ok((await el('#screen').textContent()).includes('65%'))
 await el('#mode').click()
 await el('#screen text[data-index="5"]').click()
 assert.equal(await el('#screen rect[data-index="4"]').first().getAttribute('fill'),'#344659')
 await el('#mode').click()
 assert.equal(await el('#screen rect[data-index="4"]').first().getAttribute('fill'),'#44d9b8')
 const box=await el('#screen text[data-index="0"]').boundingBox()
 await page.mouse.move(box.x+4,box.y+3)
 await page.mouse.down()
 await page.mouse.move(box.x+16,box.y+14,{steps:4})
 await page.mouse.up()
 assert.notEqual(await el('#fields input').first().inputValue(),'20')
 await el('#undo').click()
 await el('#code').click()
 assert.match(await el('textarea').inputValue(),/LV_EVENT_CLICKED/)
 await el('#close').click()
 const old=JSON.parse(readFileSync('examples/light.json','utf8'))
 old.items.forEach(a=>{delete a.id;delete a.target;delete a.toggle})
 await el('input[type=file]').setInputFiles({name:'legacy.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(old))})
 await page.getByText('widget_1',{exact:true}).waitFor()
 for(const width of [320,390,768,1024,1440]){
   await page.setViewportSize({width,height:700})
   await page.waitForTimeout(100)
   assert.ok(await el('#space').evaluate(e=>e.scrollWidth<=e.clientWidth),String(width))
   if(width<850){
     await el('#tabs button').last().click()
     assert.ok(await el('#editor').isVisible())
     await el('#tabs button').nth(1).click()
   }
   await el('#theme').click()
 }
 await el('#board').click()
 assert.ok(await el('#touch').isVisible())
 assert.deepEqual(errors,[])
 console.log('Edge: import, slider, undo, button, drag, export, hardware, theme, five widths PASS')
 // Exercise the real panel and bridge with a simulated agent and in-memory transport.
 const api=bridge(),context={agent:{session:{id:'fixture'}}}
 await page.route('http://localhost:18222/**',async route=>{
   const path=new URL(route.request().url()).pathname
   if(path==='/lvgl-workbench/sync'){
     const req=Readable.from([route.request().postData()])
     Object.assign(req,{method:'POST',headers:route.request().headers()})
     let status,body
     await api.handler(req,{writeHead:n=>status=n,end:data=>body=data},{principal:{kind:'owner'}})
     return route.fulfill({status,body,contentType:'application/json'})
   }
   if(path==='/client.js')return route.fulfill({path:'../client.js',contentType:'text/javascript'})
   return route.fulfill({contentType:'text/html',body:`<meta charset="utf-8"><div id="mount" style="height:690px"></div><script>
     window.__ModuleLoader__={load({factory}){
       const react={useRef:()=>({current:document.querySelector('#mount')}),useEffect:f=>f(),createElement:()=>{}}
       factory(()=>react).apply({effect:f=>f(),sidebarRightTabs:{register:()=>{}},
         slots:{inject:(_,f)=>f(),register:(_,panel)=>panel({sid:'fixture'})}})
     }}
   </script><script src="/client.js"></script>`})
 })
 await page.goto('http://localhost:18222/')
 await el('#sync').click()

 await page.getByText('已同步',{exact:true}).waitFor()
 const [snapshot,propose]=api.tools
 const {revision}=JSON.parse((await snapshot.execute({},context)).text)
 await propose.execute({revision,id:'brightness',value:79},context)
 await el('#accept').click({timeout:6000})
 assert.ok((await el('#screen').textContent()).includes('79%'))
 await el('#undo').click()
 assert.ok((await el('#screen').textContent()).includes('65%'))
 assert.deepEqual(errors,[])
 console.log('Simulated agent: proposal -> user accept -> canvas -> undo PASS')
}finally{await browser.close()}
