import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {parsePlan,diagnose,issues} from '../src/model.js'
const text=p=>readFileSync('.local/'+p,'utf8')
const meta=JSON.parse(text('nb/project_description.json'))
assert.equal(meta.target,'esp32s3')
assert.equal(meta.project_name,'nexlink')
const pins=Object.fromEntries([...text('nex/main/pinout.h').matchAll(/^#define\s+PIN_((?:UART[01]|SWD|OLED|BTN|FREE)_\w+)\s+(\d+)\b/gm)].map(m=>[m[1],m[2]]))
assert.equal(pins.UART0_TX,'43')
assert.equal(pins.UART1_RX,'21')
const buildLog=text('reports/swd.log').split(/\r?\n/).filter(l=>/^Successfully created esp32s3 image|^nexlink.bin binary size/.test(l)).slice(-2).join('\n')
const plan={format:'mcu-workbench/1',kind:'idf',name:'NexLink · COM12',chip:'ESP32-S3',entry:'main/main.c',baud:+meta.monitor_baud,pins,buildLog}
const report=diagnose(buildLog)
assert.equal(report.status,'ok')
assert.equal(report.bytes,readFileSync('.local/nb/nexlink.bin').length)
assert.deepEqual(issues(parsePlan(JSON.stringify(plan))),[])
writeFileSync('../boards/ESP32S3-COM12.json',JSON.stringify(plan,null,2)+'\n')
console.log(report.bytes,Object.keys(pins).length)





