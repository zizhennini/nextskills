import {EditorView,gutter,GutterMarker,lineNumbers,Decoration} from '@codemirror/view'
import {EditorState} from '@codemirror/state'
import {cpp} from '@codemirror/lang-cpp'
import {syntaxHighlighting,HighlightStyle} from '@codemirror/language'
import {tags} from '@lezer/highlight'
import icons from 'icons'
import template from './debug.html'
import css from './debug.css'
const colors=HighlightStyle.define([
 {tag:[tags.keyword,tags.controlKeyword],color:'#d3abff'},
 {tag:[tags.string,tags.number],color:'#ffcc8d'},
 {tag:[tags.typeName,tags.macroName],color:'#75ccfa'},
 {tag:tags.comment,color:'#89a7a3'},
 {tag:tags.function(tags.variableName),color:'#5de0c0'}])
const hex=(v,n=8)=>v==null?'—':'0x'+v.toString(16).padStart(n,'0').toUpperCase()
const regs=[...Array.from({length:13},(_,i)=>'R'+i),'SP','LR','PC','xPSR']
const local=location.origin==='http://127.0.0.1:17321'
class Marker extends GutterMarker{
 constructor(addr,active,pc){super();Object.assign(this,{addr,active,pc})}
 toDOM(){const el=document.createElement('span');el.className='dbDot'+(this.active?' on':'')+(this.pc?' pc':'')
 el.dataset.address=this.addr;el.title=hex(this.addr);el.textContent=this.pc?'▶':this.active?'●':'○';return el}
}
export function debug(host){
 host.innerHTML='<style>'+css+'</style>'+template
 const $=id=>host.querySelector('#db'+id),buttons=[...host.querySelectorAll('[data-do]')]
 const client=crypto.randomUUID?.()||String(Math.random())
 let expressions=[]
 let editor,model,busy=false,connected=false,held=false,pc,watch=['SystemCoreClock','uwTick'],points=new Set(),prev={},loaded=false
 const log=t=>{const el=$('Log');el.textContent=(el.textContent+'\n'+t).slice(-6000);el.scrollTop=el.scrollHeight}
 const msg=(t,err=false)=>{$('Msg').textContent=t;$('Msg').dataset.error=err}
 function update(){
  $('Speed').disabled=$('Ip').disabled=connected||busy
  $('Auto').disabled=!connected
  $('State').textContent=held?'已暂停':connected?'运行中':'未连接'
  for(const b of buttons){
   const op=b.dataset.do
   b.disabled=busy||!local||(['step','into','over','out','resume'].includes(op)&&!held)||(['pause','build','download','trial','backup','uart'].includes(op)&&held)||(op==='break'&&!points.size)||(op==='close'&&!connected)||(op==='connect'&&connected)
  }
  $('Count').textContent='断点 '+points.size+' / 4'
  $('Points').textContent=points.size?[...points].map(a=>hex(a,4)).join(' · '):'点击行号左侧圆点设置'
 }
 function code(focus=false,locationPC=pc){
  if(!model)return
  let name=$('File').value,hit
  if(model.lines){
   const row=model.lines[locationPC]
   if(row)hit={key:row[0],line:row[1]}
  }else if(pc!=null){
   for(const [key,file] of Object.entries(model.files)){
    for(const [line,addr] of Object.entries(file.rows)){
     if(addr<=pc&&pc-addr<32&&(!hit||addr>hit.addr))hit={key,line:+line,addr}
    }
   }
  }
  if(focus&&hit)name=$('File').value=hit.key
  const {text,rows}=model.files[name]
  const y=editor?.scrollDOM.scrollTop||0
  editor?.destroy()
  const at=hit?.key===name?hit.line:0
  $('Location').textContent=locationPC==null?'Keil AXF':hex(locationPC)+(at?' · L'+at:'')
  const marks=gutter({lineMarker(view,line){
    const n=view.state.doc.lineAt(line.from).number
    if(rows[n])return new Marker(rows[n],points.has(rows[n]),at===n)
    return null
   },domEventHandlers:{mousedown(view,line,e){
    e.preventDefault()
    const a=rows[view.state.doc.lineAt(line.from).number]
    if(!a||busy)return true
    if(points.has(a))points.delete(a)
    else if(points.size<4)points.add(a)
    else {msg('硬件最多支持四个断点',true);return true}
    queueMicrotask(()=>{code();update()});return true
   }}})
  editor=new EditorView({parent:$('Code'),root:host.getRootNode(),doc:text,extensions:[EditorState.readOnly.of(true),EditorView.editable.of(false),marks,lineNumbers(),cpp(),syntaxHighlighting(colors),
   EditorView.decorations.compute(['doc'],state=>Decoration.set(Object.entries(rows).filter(([n,a])=>+n===at||points.has(a)).map(([n])=>Decoration.line({class:+n===at?'dbPC':'dbBp'}).range(state.doc.line(+n).from)),true))]})
  if(focus&&at)editor.dispatch({effects:EditorView.scrollIntoView(editor.state.doc.line(at).from,{y:'center'})})
  else editor.scrollDOM.scrollTop=y
 }
 function renderWatch(){
  $('Watch').replaceChildren()
  for(const name of watch){
   const el=document.createElement('div'),b=document.createElement('b'),remove=document.createElement('button')
   el.append(name,b,remove);el.title=hex(model.variables[name][0])+' · '+model.variables[name][1]+' B'
   b.textContent=prev[name]==null?'—':prev[name]+' · '+hex(prev[name])
   remove.textContent='×';remove.onclick=()=>{watch=watch.filter(n=>n!==name);renderWatch()}
   $('Watch').append(el)
  }
 }
 const expanded=new Set()
 function branch(n,path){
  const group=!!n.children?.length
  const row=document.createElement(group?'details':'div')
  const head=document.createElement(group?'summary':'span')
  const pointer=n.type==='pointer_type'
  head.textContent=n.name+'   '+(n.value==null?(group?'':'—'):pointer?hex(n.value):n.value)+'   '+n.type
  head.title=n.address!=null?hex(n.address):'寄存器或无可用地址'
  row.append(head)
  if(group){
   row.open=expanded.has(path)
   row.ontoggle=()=>{if(row.isConnected)row.open?expanded.add(path):expanded.delete(path)}
   for(const child of n.children)row.append(branch(child,path+'.'+child.name))
  }
  return row
 }
 function scope(data={}){
  $('Stack').replaceChildren(...(data.stack||[]).map(({pc,sp,name},i)=>{
   const b=document.createElement('button'),line=model.lines[pc]
   b.textContent='#'+i+'  '+name+'  '+(line?line[0].split('/').pop()+':'+line[1]:hex(pc,4))
   b.title='SP '+hex(sp)+' · '+hex(pc)
   b.disabled=!line
   b.onclick=()=>code(true,pc)
   return b
  }))
  $('Locals').replaceChildren(...(data.tree||[]).map(n=>branch(n,n.name)))
  for(const [id,entries] of [['Results',expressions]]){
   const box=$(id)
   box.replaceChildren()
   for(const name of entries){
    const row=document.createElement('div'),v=document.createElement('b')
    const n=id==='Locals'?data.locals[name]:data.results?.[name]
    v.textContent=typeof n==='number'?String(n):'—'
    row.append(name,v)
    if(id==='Results'){
     const remove=document.createElement('button')
     remove.textContent='×'
     remove.onclick=()=>{expressions=expressions.filter(e=>e!==name);row.remove()}
     row.append(remove)
    }
    box.append(row)
   }
  }
 }
 $('Eval').onclick=()=>{
  const e=$('Expr').value.trim()
  if(!e||expressions.includes(e))return
  if(expressions.length>=8)return msg('最多监视 8 个表达式',true)
  expressions.push(e);$('Expr').value='';if(!held)scope()
  if(held)run('read')
 }
 $('Expr').onkeydown=e=>{if(e.key==='Enter')$('Eval').click()}
 function values(data){
  scope(data)
  if(data.model){
   model=data.model;points.clear();prev={};pc=null
   $('Info').textContent='Cortex-M0+   /   SWD   ·   Keil ARMCC   ·   '+model.size+' B   ·   '+model.sha.slice(0,10)
   $('File').replaceChildren(...Object.keys(model.files).sort().map(n=>new Option(n,n)))
   $('File').value=Object.keys(model.files).find(n=>n.endsWith('main.c'))||Object.keys(model.files)[0]
   const m=model.project
   if(m){
    $('Project').querySelector('summary').textContent=m.project+'   ·   '+m.target+'   ·   '+m.device+'   ·   '+m.files.length+' 个文件'
    $('Project').querySelector('pre').textContent=[m.groups.join(' / '),...m.files].join('\n')
   }
   $('Var').replaceChildren(...Object.keys(model.variables).map(n=>new Option(n,n)))
   watch=watch.filter(n=>model.variables[n]);renderWatch();code()
  }
  if(data.bytes){
   const lines=[]
   for(let i=0;i<64;i+=16){
    const slice=data.bytes.slice(i,i+16)
    lines.push(hex(data.address+i)+'   '+slice.map(x=>hex(x,2).slice(2)).join(' ')+'   '+slice.map(x=>x>=32&&x<127?String.fromCharCode(x):'.').join(''))
   }
   $('Mem').textContent=lines.join('\n')
   const delta=watch.map(n=>prev[n]!=null&&prev[n]!==data.watch[n])
   Object.assign(prev,data.watch);renderWatch()
   delta.forEach((v,i)=>$('Watch').children[i]?.querySelector('b').classList.toggle('delta',v))
  }
  if(data.registers||data.model){
   $('Regs').replaceChildren()
   for(const name of regs){
    const el=document.createElement('div'),b=document.createElement('b'),v=data.registers?.[name]
    b.textContent=hex(v);el.append(name,b)
    if(name==='PC'||prev[name]!=null&&prev[name]!==v)b.className='delta'
    $('Regs').append(el);prev[name]=v
   }
   $('Stamp').textContent=data.registers?new Date().toLocaleTimeString()+' 快照':'等待采样'
   pc=data.registers?.PC;code(true)
  }else if(!held&&pc!=null){pc=null;code()}
 }
 const send=async(op,keepalive=false)=>{
  const r=await fetch('/debug',{method:'POST',headers:{'Content-Type':'application/json','X-MCU-Lab':'1'},keepalive,body:JSON.stringify({op,client,speed:Number($('Speed').value),ip:$('Ip').value,points:[...points],addr:$('Addr').value,expressions,watch})})
  if(!r.ok)throw Error('调试服务 HTTP '+r.status)
  return r.json()
 }
 async function run(op,quiet=false){
  if(busy||!local)return
  if(op==='trial'&&!confirm('将试写 CW32 空白页 0x4000，读回、擦回空白并复位。继续吗？'))return
  if(op==='download'&&!confirm('将重新编译本机 CW32 demo 并通过 NexLink 写入差异页。改写会复位目标，传输中请保持供电和网络。继续吗？'))return
  busy=true;update()
  let poll
  if(op==='download'){
   const box=$('Progress'),bar=box.querySelector('progress'),note=box.querySelector('span'),start=performance.now()
   box.hidden=false;bar.removeAttribute('value');note.textContent='准备编译'
   poll=setInterval(async()=>{
    try{
     const d=await (await fetch('/progress',{headers:{'X-MCU-Lab':'1'}})).json()
     if(!d.stage||!poll)return
     if(d.total){bar.max=d.total;bar.value=d.done}else bar.removeAttribute('value')
     note.textContent=d.stage+(d.total?'  '+d.done+' / '+d.total:'')+' · '+Math.floor((performance.now()-start)/1000)+' s'
    }catch{}
   },300)
  }
  const label=buttons.find(b=>b.dataset.do===op)?.textContent||op
  if(!quiet)msg(label+(['backup','trial','download'].includes(op)?' · 请保持供电和网络，备份可能需要几分钟…':' · 处理中，请保持连接…'))
  try{
   const d=await send(op)
   connected=d.connected;held=d.held
   if(d.log&&!quiet)log(d.log.trim())
   if(d.error){scope();throw Error(d.error)}
   if(op==='close')$('Auto').checked=false
   if(op==='ping'){if(!connected){$('Auto').checked=false;update();msg('会话已释放，请重新连接')}return}
   values(d)
   if(!quiet){
    const result=d.log?.includes('no changed pages')?'镜像与设备一致，未擦写 Flash。':op==='load'?'已载入编译时源码，点击空心圆设置断点。':label+'完成'+(held?' · 内核暂停，继续可恢复运行':'')+(d.verified?' · 镜像一致':'')
    msg(result);log(new Date().toLocaleTimeString()+'  '+result)
   }
  }catch(e){$('Auto').checked=false;msg(e.message,true);log('! '+e.message)}
  finally{if(poll){clearInterval(poll);poll=null;$('Progress').hidden=true}busy=false;update()}
 }
 buttons.forEach(b=>b.onclick=()=>run(b.dataset.do))
 $('Clear').onclick=()=>{points.clear();code();update()}
 $('Add').onclick=()=>{const n=$('Var').value;if(n&&watch.length<12&&!watch.includes(n)){watch.push(n);renderWatch();if(connected)run('read')}}
 $('File').onchange=()=>{if(editor)editor.scrollDOM.scrollTop=0;code()}
 for(const b of buttons)if(b.dataset.icon)b.insertAdjacentHTML('afterbegin',icons[b.dataset.icon])
 $('Panel').hidden=!local;$('Offline').hidden=local
 const close=()=>{if(local&&connected&&!busy)send('close',true).catch(()=>{})}
 window.addEventListener('pagehide',close)
 let tick=0
 const timer=setInterval(()=>{if(!connected||busy||host.hidden||document.hidden)return
   if($('Auto').checked)run('read',true)
   else if(++tick%6===0)run('ping',true)
 },2000)
 update()
 return {leave(){if(held&&!busy)run('resume')},show(){if(local&&!loaded){loaded=true;run('load')}},destroy(){clearInterval(timer);window.removeEventListener('pagehide',close);close();editor?.destroy()}}
}
