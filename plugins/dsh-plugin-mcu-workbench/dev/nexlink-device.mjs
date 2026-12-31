import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {networkInterfaces} from 'node:os'
import {setTimeout as wait} from 'node:timers/promises'
import {request} from 'node:http'
import assert from 'node:assert/strict'
const ip=process.env.NEXLINK_IP||'192.168.4.1'
const mode=process.argv[2]||'status'
assert(['check','status','ota','test'].includes(mode))
function image(bin){
 assert(bin.length>4096 && bin.length<=4194304)
 assert.equal(bin[0],0xe9)
 assert.equal(bin.readUInt16LE(12),9)
 assert.equal(bin.readUInt32LE(32),0xabcd5432)
 assert.equal(bin.subarray(80,112).toString().split('\0')[0],'nexlink')
 assert.equal(bin[23],1)
 assert(createHash('sha256').update(bin.subarray(0,-32)).digest().equals(bin.subarray(-32)))
 return bin.subarray(176,208).toString('hex')
}
const bin=['test','status'].includes(mode)?null:readFileSync('.local/nb/nexlink.bin')
const elf=bin&&image(bin)
if(mode==='check'){
 const broken=Buffer.from(bin);broken[300]^=1
 assert.throws(()=>image(broken))
 console.log('S3 NexLink image valid; corrupted image rejected',elf)
 process.exit(0)
}
const localAddress=Object.values(networkInterfaces()).flat().find(x=>x.address.startsWith(ip.slice(0,ip.lastIndexOf('.')+1)))?.address
assert(localAddress,'Connect to the NexLink subnet first')
function api(path,body){
 return new Promise((resolve,reject)=>{
  const req=request({hostname:ip,localAddress,path:'/api/'+path,method:body?'POST':'GET',
   headers:body?{'Content-Type':'application/octet-stream','Content-Length':body.length}:{},
   signal:AbortSignal.timeout(body?90000:4500)},res=>{
   const chunks=[]
   res.on('error',reject)
   res.on('data',chunk=>{if((res.size=(res.size||0)+chunk.length)>8192)res.destroy(Error('Oversized response'));else chunks.push(chunk)})
   res.on('end',()=>res.statusCode===200?resolve(Buffer.concat(chunks)):reject(Error('HTTP '+res.statusCode)))
  })
  req.on('error',reject);req.end(body)
 })
}
async function status(){
 const s=JSON.parse(await api('status'))
 assert(['ota_0','ota_1'].includes(s.slot)&&'dapcfg' in s&&'usbmode' in s&&s.ip===ip)
 assert(!s.project||s.project==='nexlink')
 console.log(s.slot,s.ota,s.page,s.usbmode,s.uptime,s.oled_frames)
 return s
}
async function capture(){
 const fb=await api('lcd')
 if(!fb.length){console.log('OLED unavailable');return}
 assert.equal(fb.length,1024)
 const pixels=Array.from({length:8192},(_,i)=>fb[(i>>10)*128+i%128]>>(i>>7&7)&1?'#a2f2ff':'#071119')
 writeFileSync('../boards/live.html','<!doctype html><title>NexLink OLED</title><canvas width="128" height="64" style="width:768px;image-rendering:pixelated"></canvas><script>const c=document.querySelector("canvas").getContext("2d");'+JSON.stringify(pixels)+'.forEach((p,i)=>{c.fillStyle=p;c.fillRect(i%128,i>>7,1,1)})</script>')
}
const old=await status()
await capture()
if(mode==='test'){
 const pins=JSON.parse(await api('pins'))
 assert.equal(pins.order.length,pins.pos_io.length)
 console.log('Pins',pins)
 const pwm=JSON.parse(await api('pwm'))
 assert(Number.isFinite(pwm.freq)&&Number.isFinite(pwm.duty))
 console.log('PWM',pwm)
 for(const route of ['spi','i2c']){
  const history=JSON.parse(await api(route))
  console.log(route,history.running,history.count,history.history?.length)
 }
 const frames=[]
 await api('btn?b=1&a=press');await wait(550);assert.equal((await status()).page,(old.page+5)%6)
 try{
  await api('btn?b=2&a=long')
  for(let i=0;i<6;i++){
   if(i)await api('btn?b=3&a=press')
   await wait(650)
   const v=await status()
   assert.equal(v.page,i)
   const data=await api('lcd')
   console.log(v.menu,data.length)
   assert.equal(data.length,1024)
   frames.push(data)
  }
  assert.equal(new Set(frames.map(x=>x.toString('hex'))).size,6)
  writeFileSync('.local/reports/live.raw',Buffer.concat(frames))
 }finally{
  await api('btn?b=2&a=long')
  for(let k=0;k<old.page;k++)await api('btn?b=3&a=press')
  await wait(550)
  const end=await status()
  assert.equal(end.page,old.page)
  if(old.oled_frames!==undefined)assert(end.oled_frames>old.oled_frames)
 }
}
if(mode==='ota'){
 assert.equal(old.ota,'ok')
 if(old.elf?.toLowerCase()===elf)process.exit(0)
 const result=JSON.parse(await api('ota',bin))
 assert(result.ok&&result.bytes===bin.length&&result.partition!==old.slot)
 for(let i=0;i<20;i++){
  await wait(3000)
  const s=await status().catch(()=>null)
  if(s?.slot===result.partition&&s.ota==='ok'&&s.elf?.toLowerCase()===elf){
   console.log('Confirmed new slot and ELF');await capture();process.exit(0)
  }
 }
 throw Error('Reboot or firmware confirmation not observed; inspect before retrying')
}


