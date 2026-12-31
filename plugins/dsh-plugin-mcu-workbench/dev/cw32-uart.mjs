import net from 'node:net'
import {once} from 'node:events'
import {setTimeout as wait} from 'node:timers/promises'
import {randomBytes} from 'node:crypto'
import {writeFileSync,existsSync} from 'node:fs'
import assert from 'node:assert/strict'
const host=process.env.NEXLINK_IP||'192.168.4.1'
async function status(){
 const s=await (await fetch('http://'+host+'/api/status',{signal:AbortSignal.timeout(4000)})).json()
 assert(['8619a939650ba96625b66ca8bdcf345228bc54107e1b5e6438289d0d990dfcc6','2dda61000f5925a5adb88742b3fa2003b963c931aa4e2d1b328837a646fa4ed0','0dd4c4c70c34927b34c05d5609e3cb7282d02d7ff2500afc196c562ae8c1d9ad','97cbcd5c050a7eeaf79b7b6e5d8fce3f376be405d2cb68046839b32fee3b4085'].includes(s.elf))
 assert.equal(s.usbmode,'off')
 return s
}
const s=await status()
console.log('baud',s.baud,'rx',s.rx,'tx',s.tx)
const port=net.connect(3333,host)
try{
 await once(port,'connect',{signal:AbortSignal.timeout(4000)})
 port.setNoDelay(true)
 let buf='',start=performance.now()
 const rows=[],samples=[]
 port.on('data',data=>{
   buf+=data.toString('latin1')
   const lines=buf.split('\n')
   buf=lines.pop().slice(-2048)
   for(const line of lines){
    const sample=line.match(/^cycle=(\d+) sample=(\d+)\r?$/)
    if(sample)samples.push(sample.slice(1).map(Number))
    const m=line.match(/\[(SET|RESET)\]\r?$/)
    if(m)rows.push([Math.round(performance.now()-start),Number(m[1]==='SET')])
   }
 })
 await wait(4200)
 if(samples.length||process.argv.includes('--v2')){
   assert(samples.length>=2&&samples.every(([c,s])=>s===(c&7)*3+7),'CW32 V2 sample mismatch')
   console.log('CW32 V2 samples PASS',samples.slice(0,3))
 }
 console.log('events',rows.length,'sample',rows.slice(0,5))
 if(rows.length>=6&&new Set(rows.map(r=>r[1])).size===2){
  writeFileSync(existsSync('../boards')?'../boards/CW32-UART.csv':'.local/reports/CW32-UART.csv','ms,PC13\n'+rows.join('\n')+'\n')
  if(process.argv.includes('--echo')){
   // Upper-case alphabet excludes every character used by the demo's telemetry.
   const alphabet='ABCDFGHIJKLMNOQU'
   const nonce=Array.from(randomBytes(8),x=>alphabet[x&15]).join('')
   const received=()=>[...answer].filter(c=>alphabet.includes(c)).join('')
   let answer=''
   port.on('data',x=>answer+=x.toString('latin1'))
   // Begin in the demo's 500 ms quiet interval. Do not flood its UART ISR.
   const deadline=performance.now()+1500
   while(!answer.includes('[SET]\r\n')&&performance.now()<deadline)await wait(5)
   answer=''
   for(const [index,c] of [...nonce].entries()){
    port.write(c)
    const until=performance.now()+600
    while(received()!==nonce.slice(0,index+1)&&performance.now()<until)await wait(3)
   }
   await wait(80)
   assert.equal(received(),nonce,'No matching echo')
   console.log('8-byte echo PASS')
  }
 }
 if(process.argv.includes('--echo'))assert(rows.length>=6&&new Set(rows.map(r=>r[1])).size===2,'CW32 heartbeat missing, no echo test')
 const end=await status()
 console.log('RX delta',end.rx-s.rx,'TX delta',end.tx-s.tx)
}finally{port.destroy()}


