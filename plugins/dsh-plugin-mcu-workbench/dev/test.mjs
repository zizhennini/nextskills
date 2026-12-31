import test from 'node:test'
import assert from 'node:assert/strict'
import {Readable} from 'node:stream'
import {readFileSync} from 'node:fs'
import {targets,detect,issues,diagnose,parsePlan,starter,starterTypes,scan} from '../src/model.js'
import {demo,canTrace,canChannel,numericFields,stream} from '../src/signals.js'
import {templates,exportFiles} from '../src/templates.js'
import {sample,generate} from '../lib/core.js'
test('GPIO events and imported Keil build',()=>{
  assert.equal(numericFields('[SET]').state,1)
  assert.equal(numericFields('[RESET]').state,0)
  assert.equal(numericFields('[RESET] failed').state,undefined)
  const plan=parsePlan(JSON.stringify({...starter(),format:'mcu-workbench/1',kind:'keil',entry:'APP/main.c',buildLog:'Program Size: Code=6076 RO-data=324 RW-data=20 ZI-data=1028'}))
  assert.equal(plan.entry,'APP/main.c')
  assert.equal(diagnose(plan.buildLog).bytes,6420)
})
import {sessionBridge,apply} from '../index.js'

test('each generated project can be identified and exported without the SDK',()=>{
  for(const k of starterTypes){
    const src=templates(k)
    const project=detect(Object.entries(src).map(([path,text])=>({path,text})))
    assert.equal(project.kind,k)
    assert.ok(src[targets[k].entry].includes('temperature='))
    const pack=exportFiles(starter(k),sample(),generate)
    assert.ok(pack['display/ui.c'].includes('ui_build'))
    assert.equal(parsePlan(pack['workbench.json']).mode,'starter')
    assert.ok(pack['telemetry/'+targets[k].entry])
  }
})
test('detect CubeMX, Keil, ESP-IDF, CMake and pin conflicts',()=>{
  const read=(path,text)=>detect([{path,text}])
  const cube=read('Board.ioc','Mcu.Name=STM32F407VGTx\nPA5.Signal=GPIO_Output\nPA6.Signal=GPIO_Output\nPB8.Signal=I2C1_SCL\n')
  assert.equal(cube.kind,'cube');assert.equal(cube.pins.GPIO_Output_PA6,'PA6')
  assert.equal(read('x.uvprojx','<Device>STM32F103C8</Device>').chip,'STM32F103C8')
  assert.equal(read('sdkconfig','CONFIG_IDF_TARGET="esp32s3"').chip,'esp32s3')
  assert.equal(read('CMakeLists.txt','project(test)').kind,'cmake')
  assert.equal(issues({pins:{SDA:'GPIO8',SCL:'8'}}).length,1)
  assert.throws(()=>read('notes.txt','not recognized'))
})
test('folder scan skips source contents and secrets',async()=>{
  const bomb=()=>{throw Error('unexpected read')}
  const p=await scan([{name:'.env',size:10,text:bomb},{name:'main.c',size:5,text:bomb},{name:'platformio.ini',size:18,text:async()=>'[env:t]\nboard = uno'}])
  assert.deepEqual(p.files,['main.c','platformio.ini'])
  assert.equal(p.chip,'uno')
})
test('diagnose IDF, PlatformIO, Arduino, Keil and GNU',()=>{
  const r=diagnose('Successfully created esp32s3 image.\napp.bin binary size 0x920f0 bytes. Smallest app partition is 0x100000 bytes.')
  assert.equal(r.partition,1048576);assert.equal(r.bytes,598256)
  assert.equal(diagnose('Program Size: Code=3 RO-data=4 RW-data=5 ZI-data=6').ram,11)
  assert.equal(diagnose('Flash: [===] (used 300 bytes from 500 bytes)').bytes,300)
  assert.equal(diagnose('Sketch uses 1234 bytes (1%). Maximum is 32768 bytes.').partition,32768)
  assert.equal(diagnose('main.c:7:2: error: missing\nBuilt target abc').status,'failed')
  assert.equal(diagnose('0 Error(s), 2 Warning(s).').status,'ok')
  assert.equal(diagnose('nothing').status,'unknown')
})
test('bounded telemetry, CAN FD offsets and cycle period',()=>{
  assert.equal(numericFields('x=1.2e3 y=-2').x,1200)
  assert.equal(numericFields('{"rpm":0}').rpm,0)
  const s=stream()
  for(let i=0;i<700;i++)s.insert('y='+i)
  assert.equal(s.rows.length,600);assert.equal(s.stats()[0].min,100)
  const c=canTrace('(1.1) can0 123#00FF\n(1.2) can0 123#11EE\n(1.3) can1 00123456##100112233445566778899AABB\nbad')
  assert.equal(c.count,3);assert.equal(c.dropped,1)
  assert.equal(Math.round(c.groups[0].sum*1000),100)
  assert.equal(canChannel(c.groups[1],8).stats()[0].last,136)
  assert.equal(demo().names.length,2)
})
test('do not include raw data in session snapshots, enforce owner, deletion and session isolation',async()=>{
  const api=sessionBridge()
  async function post(op,kind='owner'){
    const req=Readable.from([JSON.stringify({op,sid:'a',report:{chip:'S3',text:'secret',telemetry:{channels:[],raw:'secret'}}})])
    Object.assign(req,{method:'POST',headers:{'x-mcu-workbench':'1'}})
    let code;await api.handler(req,{writeHead:n=>code=n,end(){}},{principal:{kind}})
    return code
  }
  const read=async id=>(await api.tools[0].execute({},{agent:{session:{id}}})).text
  assert.equal(await post('share','guest'),403)
  assert.equal(await post('share'),200)
  assert.equal(JSON.parse(await read('a')).chip,'S3')
  assert.ok(!(await read('a')).includes('secret'))
  assert.match(await read('b'),/同步/)
  await post('clear')
  assert.match(await read('a'),/同步/)
})
test('register four DSH tools plus two isolated routes and one skill',async()=>{
  const tools=[],routes=[]
  let provider
  apply({skills:{registerProvider:f=>provider=f()},inject:(_,f)=>f({effect:run=>run(),webServer:{register:r=>routes.push(r)},tools:{register:t=>tools.push(t)}})})
  assert.equal(new Set(tools.map(t=>t.name)).size,4)
  assert.equal(routes.length,2)
  assert.match((await provider.get((await provider.list())[0])).content,/gsp_verify/)
})
test('actual IDF build report if available',{skip:!process.env.MCU_CHECK_IDF},()=>{
  const report=diagnose(readFileSync('.local/reports/telemetry.log','utf8'))
  assert.equal(report.status,'ok')
  assert.equal(readFileSync('.local/build-esp/telemetry.bin').length,report.bytes)
})

