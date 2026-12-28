import {NativeToolRegistry} from '../.local/tools/node_modules/@deepseek-ai/dsh-tool-registry-native/lib/index.js'
import {Readable} from 'node:stream'
import assert from 'node:assert/strict'
import {bridge} from '../../bridge.js'
import {sample} from '../../core.js'

const api=bridge(), registry=new NativeToolRegistry()
for(const t of api.tools)registry.register(t)
const invoke=async (tool,args={},id='test-session')=>(await registry.get(tool).execute(args,{agent:{session:{id}}})).text
const sync=async(body,kind='owner')=>{
  const req=Readable.from([JSON.stringify({sid:'test-session',...body})])
  Object.assign(req,{method:'POST',headers:{'x-lvgl-workbench':'1'}})
  let code,result
  await api.handler(req,{writeHead:n=>code=n,end:data=>result=JSON.parse(data)},{principal:{kind}})
  return {code,...result}
}
const p=sample()
assert.equal((await sync({project:p},'guest')).code,403)
const {revision}=await sync({project:p})
const snapshot=await invoke('lvgl_snapshot')
assert.equal(JSON.parse(snapshot).revision,revision)
assert.ok(!snapshot.includes('工作室'))
assert.match(await invoke('lvgl_snapshot',{},'other-session'),/未同步/)
const args={id:'brightness',revision,value:78}
assert.match(await invoke('lvgl_propose',args),/采纳/)
assert.equal((await sync({revision})).proposal.from,65)
assert.equal(JSON.parse(await invoke('lvgl_snapshot')).widgets[2].value,65)
p.items[2].value=78
const next=await sync({project:p})
assert.equal(next.proposal,null)
assert.equal((await sync({revision})).code,409)
assert.match(await invoke('lvgl_propose',args),/变化/)
assert.equal(JSON.parse(await invoke('lvgl_snapshot')).widgets[2].value,78)
await sync({revision:next.revision,clear:true})
assert.match(await invoke('lvgl_snapshot'),/未同步/)
console.log('NativeToolRegistry: owner gate, snapshot, proposal, isolation, revision and cleanup PASS')
