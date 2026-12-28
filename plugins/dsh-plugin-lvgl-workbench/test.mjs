import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {runInNewContext} from 'node:vm'
import {apply,name} from './index.js'
const src=await readFile(new URL('./client.js', import.meta.url),'utf8')
const window={}
runInNewContext(src,{window})
const {sample,generate,validate,profiles,size}=window.test
test('DSH provider',async()=>{
  let provider
  apply({skills:{registerProvider:f=>provider=f()}})
  const [entry]=await provider.list()
  assert.equal(entry.name,name)
  assert.match((await provider.get(entry)).content,/ui_build/)
})
test('DSH client tab',()=>{
  let tab,slot
  runInNewContext(src,{window:{__ModuleLoader__:{load:({factory})=>factory(()=>({})).apply({
    effect:f=>f(),sidebarRightTabs:{register:t=>tab=t},slots:{inject:(_,f)=>f(),register:s=>slot=s}
  })}}})
  assert.equal(tab.kind,name)
  assert.equal(slot.key,tab.id)
})
test('all screen sizes and rotations',()=>{
  for(const screen of profiles.keys())for(const rotate of [true,false]){
    const p={...sample(),screen,rotate}
    p.items.forEach(a=>Object.assign(a,{x:0,y:0,w:60}))
    assert.ok(generate(p).includes(size(p).join('x')))
  }
})
test('text escaping and input rejection',()=>{
  const p=sample(), a=p.items[0]
  a.text='中文"\\'
  assert.ok(generate(p).includes(JSON.stringify(a.text)))
  for(const patch of [{x:-1},{w:500},{type:'constructor'},{value:101},{text:'\0'}])
    assert.throws(()=>validate({...p,items:[{...a,...patch}]}))
})
test('older JSON, duplicate GPIO 0 and invalid pin',()=>{
  const p=sample()
  delete p.pins
  const report=window.test.inspect
  assert.ok(report(p).issues.some(x=>x.includes('SDA')))
  p.pins={SDA:0,SCL:0}
  assert.ok(report(p).issues.some(x=>x.includes('GPIO 0 冲突')))
  p.pins.DC=-1
  assert.throws(()=>validate(p))
})
test('RGB budget and overlap, no inactive pins or label contents in review',()=>{
  const p=sample()
  p.screen=7;p.touch=0;p.pins={SDA:11}
  p.items.push({...p.items[0],id:'extra'})
  const r=window.test.inspect(p)
  assert.equal(r.rgb565Bytes.twoFrames,1536000)
  assert.ok(r.issues.some(x=>x.includes('重叠')))
  assert.ok(!JSON.stringify(r).includes('ROOM'))
  assert.equal(Object.keys(r.pins).length,0)
})
test('shared SPI clock and separate chip selects',()=>{
  const p=sample()
  p.touch=4;p.pins={SCLK:1,MOSI:2,MISO:3,LCD_CS:4,TP_CS:5,DC:6}
  assert.ok(!window.test.inspect(p).issues.some(x=>x.includes('引脚')||x.includes('冲突')))
  p.pins.TP_CS=4
  assert.match(window.test.inspect(p).issues.find(x=>x.includes('冲突')),/冲突/)
})

test('legacy IDs are stable and generated C uses bound callbacks',()=>{
  const p=sample()
  const src=generate(p)
  assert.match(src,/lv_obj_add_event_cb\(obj2, update_percent, LV_EVENT_VALUE_CHANGED, obj1\)/)
  assert.match(src,/lv_obj_add_event_cb\(obj5, toggle_switch, LV_EVENT_CLICKED, obj4\)/)
  for(const a of p.items){delete a.id;delete a.target;delete a.toggle}
  validate(p)
  assert.equal(p.items[0].id,'widget_1')
  const first=generate(p)
  assert.equal(generate(p),first)
  p.items[0].id=p.items[1].id
  assert.throws(()=>validate(p))
})
test('reject dangling or wrong-type event targets',()=>{
  const p=sample()
  p.items[2].target='power'
  assert.throws(()=>validate(p))
  delete p.items[2].target
  p.items[5].toggle='missing'
  assert.throws(()=>validate(p))
})
