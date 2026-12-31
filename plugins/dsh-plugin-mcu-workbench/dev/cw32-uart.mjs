import net from 'node:net'
import {once} from 'node:events'
import {setTimeout as wait} from 'node:timers/promises'
import {randomBytes} from 'node:crypto'
import {writeFileSync,existsSync} from 'node:fs'
import assert from 'node:assert/strict'
const host=process.env.NEXLINK_IP||'192.168.4.1'
async function status(){
 const s=await (await fetch('http://'+host+'/api/status',{signal:AbortSignal.timeout(4000)})).json()
 assert.equal(s.elf,'6675b8dfdcdd7edd91422f52efdd299fc07498eae28a3acf6d60e9655b45e251')
 assert.equal(s.usbmode,'off')
 return s
}
const s=await status()
console.log('baud',s.baud,'rx',s.rx,'tx',s.tx)
const port=net.connect(3333,host)
try{
 await once(port,'connect',{signal:AbortSignal.timeout(4000)})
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
   const nonce='CW'+randomBytes(3).toString('hex')
   let answer=''
   port.on('data',x=>answer+=x.toString('latin1'))
   for(const c of nonce){port.write(c);await wait(4)}
   await wait(950)
   assert(answer.replace(/\[(?:RE)?SET\]\r?\n|cycle=\d+ sample=\d+\r?\n/g,'').includes(nonce),'No matching echo')
   console.log('8-byte echo PASS')
  }
 }
 if(process.argv.includes('--echo'))assert(rows.length>=6&&new Set(rows.map(r=>r[1])).size===2,'CW32 heartbeat missing, no echo test')
 const end=await status()
 console.log('RX delta',end.rx-s.rx,'TX delta',end.tx-s.tx)
}finally{port.destroy()}


