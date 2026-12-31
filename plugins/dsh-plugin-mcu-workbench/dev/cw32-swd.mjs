import net from 'node:net'
import {once} from 'node:events'
import assert from 'node:assert/strict'
const mock=process.argv.includes('--mock')
const host=mock?'127.0.0.1':process.env.NEXLINK_IP||'192.168.4.1'
let server
if(mock){
 server=net.createServer(sock=>sock.on('data',req=>{
   const response={'0201':'0201','05000102':'050101774cbB0b','03':'0301'}[req.toString('hex')]
   assert(response)
   const b=Buffer.from(response,'hex')
   sock.write(b.subarray(0,1));setTimeout(()=>sock.write(b.subarray(1)),15)
 }))
 server.listen(0,host);await once(server,'listening')
}else{
 assert(process.argv.includes('--wired'),'Disconnect other SWD probes before using --wired')
 const status=await (await fetch('http://'+host+'/api/status',{signal:AbortSignal.timeout(4000)})).json()
 assert(status.project==='nexlink'&&status.usbmode==='off')
}
const socket=net.connect(server?.address().port||5555,host)
socket.setTimeout(3500,()=>socket.destroy(Error('DAP timeout')))
const chunks=socket[Symbol.asyncIterator]()
let pending=Buffer.alloc(0)
async function take(n){
 while(pending.length<n){
   const pkt=await chunks.next()
   assert(!pkt.done,'DAP disconnected')
   pending=Buffer.concat([pending,pkt.value])
 }
 const result=pending.subarray(0,n);pending=pending.subarray(n);return result
}
try{
 await once(socket,'connect')
 socket.write(Buffer.from([2,1]))
 assert.deepEqual([...(await take(2))],[2,1])
 const ids=[]
 for(let i=0;i<(process.argv.includes('--stress')?100:3);i++){


  if(process.argv.includes('--stress'))await new Promise(r=>setTimeout(r,40))
  socket.write(Buffer.from([5,0,1,2]))
  const header=await take(3)
  assert.deepEqual([...header],[5,1,1],'SWD transfer failed: '+header.toString('hex'))
  ids.push((await take(4)).readUInt32LE())
 }
 assert(ids[0]!==0xffffffff&&(ids[0]&1)&&new Set(ids).size===1)
 console.log(mock?'Mock only':'SWD DP',ids.length,[...new Set(ids)].map(n=>'0x'+n.toString(16)))
}finally{
 socket.end(Buffer.from([3]));server?.close()
}




