import {debug} from './debug.js'
import {targets,starterTypes,signals,starter,normalize,validatePin,issues,scan,command,diagnose,parsePlan,summary} from './model.js'
import {templates,exportFiles} from './templates.js'
import {demo,stream,logData,canTrace,canChannel} from './signals.js'
import {plot,palette} from './plot.js'
import {circuit} from './art.js'
import {mountDesigner,generate,validate,sample} from 'designer'
import icons from 'icons'
import Papa from 'papaparse'
import {zipSync,strToU8} from 'fflate'
import html from './view.html'
import css from './style.css'

const pages=[['overview','工程','layout-dashboard'],['pins','引脚','cpu'],['build','构建','hammer'],['debug','调试','bug'],['serial','串口','activity'],['display','界面','monitor'],['integrations','协作','blocks']]
const plugin='dsh-plugin-mcu-workbench'
const human=b=>b==null?'未知':b>=1048576?(b/1048576).toFixed(2)+' MiB':(b/1024).toFixed(1)+' KiB'
function node(tag,text,cls){
  const n=document.createElement(tag)
  if(text!=null)n.textContent=text
  if(cls)n.className=cls
  return n
}
function mount(container,sid,ctx){
  const root=container.shadowRoot||container.attachShadow({mode:'open'})
  root.innerHTML='<style>'+css+'</style>'+html
  const $=s=>root.querySelector(s),all=s=>[...root.querySelectorAll(s)]
  const main=$('main'),notice=$('#notice'),modal=$('#modal')
  const sessionKey='mcu-workbench:plan:'+sid
  let p=starter(),report=null,series=demo(),origin='演示数据',current='overview',timer,disposed=false,paused=false,port,reader,reading,opening=false,closing=false,loading=false
  const live=!!ctx&&sid&&sid!=='default'
  function notify(s){notice.textContent=s;notice.hidden=false;clearTimeout(timer);timer=setTimeout(()=>notice.hidden=true,3800)}
  const guard=fn=>async(...args)=>{try{await fn(...args)}catch(e){notify(e.message||String(e))}}
  function action(id,fn){$('#'+id).onclick=guard(fn)}
  const addIcon=(el,key)=>el.insertAdjacentHTML('afterbegin',icons[key])
  all('[data-icon]').forEach(el=>addIcon(el,el.dataset.icon))
  $('.art').innerHTML=circuit()
  const designer=mountDesigner($('#designer'),sid)
  const mini=plot($('#mini'),true),scope=plot($('#scope'),false)
  const initialDark=window.matchMedia('(prefers-color-scheme:dark)').matches
  main.classList.toggle('dark',initialDark)
  function themeDesigner(){ $('#designer').shadowRoot.querySelector('main').classList.toggle('dark',main.classList.contains('dark')) }
  themeDesigner()
  action('theme',()=>{main.classList.toggle('dark');themeDesigner();charts()})
  function charts(){
    if(current==='overview')mini.update(series)
    if(current==='serial'&&!paused)scope.update(series)
  }
  const observer=new ResizeObserver(charts)
  observer.observe($('#mini'));observer.observe($('#scope'))
  const lab=debug($('#debug'))
  function go(key){
    notice.hidden=true
    if(current==='debug'&&key!=='debug')lab.leave()
    current=key
    for(const id of ['origin','open','export','connection','foot'])$('#'+id).hidden=key==='debug'
    for(const [id] of pages)$('#'+id).hidden=id!==key
    all('nav button').forEach(b=>{b.classList.toggle('active',b.dataset.page===key);b.setAttribute('aria-current',b.dataset.page===key?'page':'false')})
    $('#content').scrollTop=0
    if(key==='integrations')review()
    if(key==='debug')lab.show()
    if(key==='pins')renderPins()
    if(key==='serial'||key==='overview')renderSeries()
    requestAnimationFrame(()=>{if(!disposed)charts()})
  }
  for(const [key,title,icon] of pages){
    const b=node('button',title);b.dataset.page=key;addIcon(b,icon);$('nav').append(b)
  }
  all('[data-page]').forEach(b=>b.onclick=()=>go(b.dataset.page))
  function line(icon,title,subtitle,fn){
    const b=node('button'),label=node('span')
    addIcon(b,icon);label.append(node('b',title),node('small',subtitle));b.append(label)
    b.insertAdjacentHTML('beforeend',icons['chevron-right']);b.onclick=guard(fn)
    return b
  }
  function choose(title,choices,help){
    $('#dialogTitle').textContent=title
    $('#options').replaceChildren(...choices.map(([icon,label,desc,run])=>line(icon,label,desc,()=>{modal.close();return run()})))
    $('#help').textContent=help;modal.showModal()
  }
  action('cancel',()=>modal.close())
  function bindFile(id,fn){
    $('#'+id).onchange=guard(async e=>{
      const files=[...e.target.files];e.target.value=''
      if(!files.length)return
      if(loading)throw Error('正在读取文件')
      loading=true
      try{await fn(files)}finally{loading=false}
    })
  }
  async function read(f,max=2097152){
    if(f.size>max)throw Error('文件超过 '+human(max))
    return f.text()
  }
  const projectData=()=>({format:'mcu-workbench/1',name:p.name,chip:p.chip,kind:p.kind,baud:p.baud,pins:p.pins})
  function persist(){
    try{localStorage.setItem(sessionKey,JSON.stringify({...projectData(),mode:p.mode,entry:p.entry,files:p.files}))}
    catch{notify('本地保存失败，请导出工作包。')}
  }
  try{
    const saved=JSON.parse(localStorage.getItem(sessionKey))
    if(saved){
      p=parsePlan(JSON.stringify(saved))
      if(saved.mode==='starter'&&starterTypes.includes(p.kind))p.mode='starter'
      if(saved.mode==='import')p.mode='import'
      if(Array.isArray(saved.files))p.files=saved.files.filter(s=>typeof s==='string').slice(0,120)
      p.entry=typeof saved.entry==='string'?saved.entry:''
      if(p.mode!=='starter'){series=stream();origin='暂无数据'}
    }
  }catch{notify('上次工程无法恢复，请重新导入。')}
  function changeProject(next){
    if(port||opening||closing)throw Error('切换工程前请断开串口。')
    if(next.ui)validate(next.ui)
    $('#bundle').replaceChildren();$('#budget').oninput=null
    designer.load(next.ui||sample());delete next.ui
    p=next;report=p.buildLog?diagnose(p.buildLog):null
    $('#log').value=p.buildLog||'';delete p.buildLog;$('#filter').value=''
    resetSeries(p.mode==='starter'?demo():stream(),p.mode==='starter'?'演示数据':'暂无数据')
    persist();render();go('overview')
  }
  action('new',()=>choose('新建遥测示例',starterTypes.map(k=>['cpu',targets[k].label,targets[k].chip+' · '+targets[k].entry,()=>changeProject(starter(k))]),'生成独立示例，不操作传感器。切换工程会重置当前草稿，请先导出需要保留的设计。'))
  action('open',()=>choose('打开工程',[
    ['folder-open','选择工程目录','识别框架、芯片、入口及配置文件',()=>$('#folder').click()],
    ['file-code','选择工程文件','支持 .ioc、.uvprojx、.ino、CMakeLists.txt、sdkconfig 等',()=>$('#config').click()],
    ['file-json','恢复工作包','选择解压后的 workbench.json',()=>$('#config').click()]
  ],'仅读取配置和文件名，不运行导入工程。切换工程会替换当前草稿，包括界面设计。'))
  bindFile('folder',async files=>changeProject(await scan(files)))
  bindFile('config',async files=>{
    if(files.length===1&&/\.json$/i.test(files[0].name)&&files[0].name!=='project_description.json'){
      changeProject(parsePlan(await read(files[0])))
    }else changeProject(await scan(files))
  })
  function download(filename,bytes,type){
    const link=node('a')
    link.href=URL.createObjectURL(new Blob([bytes],{type}));link.download=filename
    root.append(link);link.click();link.remove()
    setTimeout(()=>URL.revokeObjectURL(link.href),15000)
  }
  action('export',()=>{
    const files=exportFiles(p,designer.read(),generate)
    download('mcu-workbench.zip',zipSync(Object.fromEntries(Object.entries(files).map(([path,s])=>[path,strToU8(s)]))),'application/zip')
    notify(p.mode==='starter'?'已导出示例、配置与独立界面':'已导出配置与独立界面，不包含原工程源码。')
  })
  function render(){
    const t=targets[p.kind],isExample=p.mode==='starter'
    $('#origin').textContent=isExample?'示例工程':p.mode==='plan'?'配置快照':'本地工程'
    $('#name').textContent=p.name
    $('#platform').textContent=t.label+'   /   '+(p.entry||'未定位入口')
    $('#chip').textContent=p.chip
    $('#boardinfo').textContent=t.label+'   ·   '+p.baud+' baud'
    $('#foot').textContent=t.label+'   /   '+p.chip
    $('#steps').replaceChildren(
      line('circuit-board','外设接线','配置 GPIO 与总线分配',()=>go('pins')),
      line('hammer','编译与分析','构建指令、日志和镜像大小',()=>go('build')),
      line('monitor','界面设计','打开 LVGL 9 可视化编辑器',()=>go('display')))
    const names=isExample?Object.keys(templates(p.kind)):p.files
    $('#entries').textContent=names.length?names.length+' 项':'未包含文件列表'
    $('#files').replaceChildren(...names.map(s=>{const row=node('div',s,'file');addIcon(row,'file-code');return row}))
    $('#cmd').textContent=command(p)
    $('#tip').textContent=isExample?'先导出并解压，在已配置 SDK 的终端中进入 telemetry 目录。示例使用合成数据，显示代码独立提供。':'只读分析。请在可信工程目录核对 SDK 与构建目标，命令不会自动执行。'
    $('#starterSource').hidden=!isExample
    $('#sourceCode').textContent=isExample?templates(p.kind)[t.entry]:''
    $('#terminal').hidden=!ctx
    if(![...$('#baud').options].some(o=>+o.value===p.baud))$('#baud').append(new Option(p.baud,p.baud))
    $('#baud').value=p.baud
    renderPins();renderBuild();renderSeries()
  }
  function renderPins(){
    const errors=issues(p),entries=Object.entries(p.pins)
    $('#pinChip').textContent=p.chip
    $('#count').textContent=entries.length+' 路'
    $('#wired').textContent=entries.length+' 路'
    $('#wireMsg').textContent=errors.length?errors.length+' 项待核对':entries.length?'无重复引脚':'未分配'
    $('#pinIssues').replaceChildren(...errors.map(s=>node('p',s,'warn')))
    $('#pinList').replaceChildren(...entries.map(([k,v])=>{
      const row=node('div',null,'wire'),remove=node('button','移除','push')
      remove.onclick=()=>{delete p.pins[k];persist();renderPins()}
      row.append(node('strong',k),node('code',v),remove);return row
    }))
  }
  $('#signal').replaceChildren(...signals.map(k=>new Option(k,k)))
  $('#assign').onsubmit=e=>{
    e.preventDefault()
    const value=normalize($('#gpio').value)
    if(!validatePin(value))return notify('请输入合法的引脚编号。')
    p.pins[$('#signal').value]=value;$('#gpio').value=''
    persist();renderPins()
  }
  action('getPins',()=>{
    const pins=designer.read().pins
    if(!Object.keys(pins).length)return notify('请先在界面 → 硬件中设置引脚。')
    let added=0
    for(const [k,v] of Object.entries(pins))if(!Object.hasOwn(p.pins,k)){p.pins[k]=String(v);added++}
    persist();renderPins();notify('新增 '+added+' 路，保留已有信号。')
  })
  function renderBuild(){
    const status=({failed:'有错误',ok:'有成功标记',unknown:'待核对'})[report?.status]||'未导入'
    $('#built').textContent=report?.bytes!=null?human(report.bytes):status
    $('#buildMsg').textContent=report?(report.bin?'BIN 文件大小':report.errors+' 错误 · '+report.warnings+' 警告'):'等待构建输出'
    const panel=$('#report');panel.replaceChildren()
    if(!report)return
    panel.append(node('h3',report.bin?'仅文件测量':status,report.status==='failed'?'warn':''))
    if(report.bytes!=null){
      panel.append(node('p','镜像 / Flash　'+human(report.bytes)+(report.partition?' / '+human(report.partition):'')+(report.ram!=null?'　RAM '+human(report.ram):'')))
      if(report.partition){const bar=node('progress');bar.max=report.partition;bar.value=report.bytes;panel.append(bar)
        if(report.bytes>report.partition)panel.append(node('p','超过已报告的容量','warn'))}
    }
    if(!report.bin)panel.append(node('p',$('#buildMsg').textContent+' · 按行匹配，最多展示前 100 项。'))
    for(const m of report.messages)panel.append(node('pre',m.line+'   '+m.text,m.level==='error'?'warn':''))
  }
  action('terminal',()=>ctx.sidebarRight.openTab('terminal'))
  action('copyCmd',()=>copy(command(p)))
  action('parse',()=>{report=diagnose($('#log').value);renderBuild()})
  action('clear',()=>{$('#log').value='';report=null;renderBuild()})
  action('artifact',()=>$('#logs').click())
  action('gspLoad',()=>$('#gspFile').click())
  bindFile('gspFile',async files=>{
    const bundles=files.filter(f=>/\.gspb$/i.test(f.name))
    if(bundles.length!==1)throw Error('请选择一个 .gspb 文件。')
    const file=bundles[0], api=files.find(f=>f.name===file.name.slice(0,-5)+'.api.json')
    if(api)JSON.parse(await read(api))
    const update=()=>{
      const limit=Number($('#budget').value)*1024
      const hint=limit>0?(file.size<=limit?'预算内':'超出预算 '+human(file.size-limit)):'请输入正数预算'
      const panel=$('#bundle')
      panel.replaceChildren(node('p',file.name+' · '+human(file.size)+' · '+hint,limit>=file.size?'ok':'warn'))
      if(api)panel.append(node('p','同名 API 文件可解析。将两个文件放在当前工作区后，交给 gsp_verify_interaction 预览。'),
        node('pre',JSON.stringify({mode:'preview',artifact:file.name,api:api.name,budget_flash_bytes:Math.floor(limit)},null,2)))
      else panel.append(node('p','未选择同名 .api.json 文件。'))
    }
    $('#budget').oninput=update;update()
  })
  bindFile('logs',async ([f])=>{
    if(/\.bin$/i.test(f.name)){
      $('#log').value=''
      report={...diagnose(''),bin:true,bytes:f.size}
    }else{
      $('#log').value=await read(f,8388608);report=diagnose($('#log').value)
    }
    renderBuild()
  })
  async function copy(text){
    try{await navigator.clipboard.writeText(text);notify('已复制')}
    catch{notify('剪贴板不可用，请选中内容手动复制。')}
  }

  let refresh,trace
  function resetSeries(next,label){
    series=next;origin=label;paused=false
    if(label!=='CAN 回放'){trace=null;$('#canBox').hidden=true}
    $('#pause').textContent='冻结视图'
    renderSeries()
  }
  function renderSeries(){
    all('.source').forEach(s=>s.textContent=origin)
    $('#channels').textContent=series.names.length+' 路'
    $('#channelMsg').textContent=origin
    $('#connection').textContent=port?'串口连接中 · '+p.baud:'串口未连接'
    $('#connection').classList.toggle('ok',!!port)
    $('#connect').textContent=port?'断开串口':'连接串口'
    for(const id of ['baud','importLog','demo','importCan'])$('#'+id).disabled=!!port||opening||closing
    $('#connect').disabled=opening||closing
    if(paused)return
    const stats=series.stats()
    $('#values').replaceChildren(...stats.slice(0,3).map((s,i)=>{
      const span=node('span'),dot=node('i')
      dot.style.background=palette[i];span.append(dot,s.name,node('b',String(s.last??'—')));return span
    }))
    const table=node('table')
    for(const cells of [['通道','当前','最小','最大'],...stats.map(s=>[s.name,s.last,s.min,s.max])]){
      const tr=node('tr')
      for(const v of cells)tr.append(node(table.rows.length?'td':'th',v??'—'))
      table.append(tr)
    }
    $('#stats').replaceChildren(table)
    const raw=$('#raw')
    raw.textContent=series.raw.filter(line=>line.includes($('#filter').value)).join('\n')||'暂无记录'
    raw.scrollTop=raw.scrollHeight
    charts()
  }
  for(const b of [9600,19200,38400,57600,115200,230400,460800,921600])$('#baud').append(new Option(b,b))
  $('#baud').onchange=e=>{p.baud=+e.target.value;persist();render()}
  $('#filter').oninput=renderSeries
  action('demo',()=>resetSeries(demo(),'演示数据'))
  action('reset',()=>resetSeries(stream(),port?'串口':'暂无数据'))
  action('pause',()=>{paused=!paused;$('#pause').textContent=paused?'恢复显示':'冻结视图';renderSeries()})
  action('csv',()=>{
    if(!series.rows.length)throw Error('没有可导出的数据')
    const csv=Papa.unparse([['sample',...series.names],...series.rows],{escapeFormulae:true})
    download('telemetry.csv','\ufeff'+csv,'text/csv;charset=utf-8')
  })
  action('importLog',()=>$('#samples').click())
  action('importCan',()=>$('#canFile').click())
  function canSelect(reset=false){
    if(!trace)return
    const group=trace.groups[Number($('#canId').value)]
    if(reset){
      const bytes=Math.max(1,...group.frames.map(f=>f.length/2))
      $('#canOffset').replaceChildren(...Array.from({length:Math.ceil(bytes/8)},(_,i)=>new Option('B'+i*8+' – B'+(i*8+7),i*8)))
    }
    const period=group.intervals?(1000*group.sum/group.intervals).toFixed(2)+' ms':'未知'
    $('#canInfo').textContent=group.count+' 帧 · 平均周期 '+period+' · 全部 '+trace.count+' 帧 · 跳过 '+trace.dropped+' 行'
    resetSeries(canChannel(group,Number($('#canOffset').value)),'CAN 回放')
  }
  $('#canId').onchange=()=>canSelect(true)
  $('#canOffset').onchange=()=>canSelect()
  bindFile('canFile',async ([f])=>{
    const next=canTrace(await read(f))
    if(port||opening)throw Error('请先断开串口。')
    trace=next;$('#canBox').hidden=false
    $('#canId').replaceChildren(...trace.groups.map((g,i)=>new Option(g.key,i)))
    canSelect(true)
  })
  bindFile('samples',async ([f])=>{
    const text=await read(f)
    if(port||opening)throw Error('请先断开串口。')
    resetSeries(logData(text,/\.csv$/i.test(f.name),Papa),'文件回放')
    if(!series.rows.length)notify('已导入原始记录，未找到数值字段。')
  })
  async function listen(device){
    const decoder=new TextDecoder()
    let partial=''
    try{
      reader=device.readable.getReader()
      while(!disposed&&!closing){
        const {value,done}=await reader.read()
        if(done)break
        const lines=(partial+decoder.decode(value,{stream:true})).split(/\r?\n/)
        partial=lines.pop().slice(-2048)
        for(const line of lines)series.insert(line.slice(0,1024))
        if(!refresh)refresh=setTimeout(()=>{refresh=null;if(!disposed)renderSeries()},180)
      }
    }catch{if(!closing&&!disposed)notify('串口读取中断')}
    finally{
      reader?.releaseLock();reader=null
      await device.close().catch(()=>{})
      port=null;closing=false
      if(!disposed){origin='串口记录';renderSeries()}
    }
  }
  async function stop(){
    if(!port)return
    closing=true
    await reader?.cancel().catch(()=>{})
    await reading
  }
  action('connect',async()=>{
    if(port)return stop()
    if(!navigator.serial)throw Error('此宿主不提供 Web Serial，可在 Edge 或 Chrome 打开独立预览，或导入日志。')
    opening=true;renderSeries()
    try{
      const device=await navigator.serial.requestPort()
      if(disposed)return
      await device.open({baudRate:p.baud})
      if(disposed){await device.close();return}
      port=device;resetSeries(stream(),'串口实时')
      reading=listen(device)
    }finally{opening=false;if(!disposed)renderSeries()}
  })
  function snapshot(){
    return summary(p,report,{origin,channels:series.stats()})
  }
  const api=async(op)=>{
    if(!live)throw Error('请在 DSH 会话中使用。')
    const res=await fetch(new URL('mcu-workbench/session',document.baseURI),{method:'POST',headers:{'Content-Type':'application/json','X-MCU-Workbench':'1'},body:JSON.stringify({op,sid,report:op==='share'?snapshot():undefined})})
    if(!res.ok)throw Error('宿主接口不可用 · '+res.status)
    return res.json()
  }
  function review(){
    $('#review').textContent=JSON.stringify(snapshot(),null,2)
  }
  function device(label,value){
    const n=node('div',label,'device')
    n.append(node('span',value));return n
  }
  async function doctor(){
    const panel=$('#capabilities')
    panel.replaceChildren(device('Web Serial',navigator.serial?'提供接口':'不可用，可导入日志'),device('LVGL 设计器','已集成'))
    if(live){
      const result=await api('doctor')
      for(const [label,found] of Object.entries(result))panel.append(device(label,found?'已发现':'未检测到'))
    }else panel.append(device('本机 SDK / DSH 插件','需在 DSH 中检查'))
  }
  $('#send').hidden=$('#forget').hidden=!live
  action('copyReport',()=>copy(JSON.stringify(snapshot(),null,2)))
  action('send',async()=>{review();await api('share');notify('快照已同步，5 分钟内可调用 mcu_snapshot')})
  action('forget',async()=>{await api('clear');notify('已清空待查询的快照。历史对话不会删除。')})
  action('doctor',doctor)
  $('#capabilities').append(device('检测范围','点击检查环境，仅读取工具状态'))
  render();go(location.hash==='#debug'?'debug':'overview')
  return ()=>{disposed=true;lab.destroy();stop();clearTimeout(refresh);clearTimeout(timer);observer.disconnect();scope.destroy();mini.destroy();designer.destroy();root.replaceChildren()}
}
if(window.__ModuleLoader__)window.__ModuleLoader__.load({id:plugin,factory(require){
  const React=require('react')
  return {inject:['slots','sidebarRight','sidebarRightTabs'],apply(ctx){
    function Panel({sid,sessionId}){
      const ref=React.useRef(null),id=sid||sessionId||'default'
      React.useEffect(()=>mount(ref.current,id,ctx),[id])
      return React.createElement('div',{ref,style:{width:'100%',height:'100%',minHeight:0}})
    }
    ctx.effect(()=>ctx.sidebarRightTabs.register({id:plugin,kind:'mcu-workbench',title:()=>'MCU 工作台',keepMounted:true,
      guide:[{id:'open',order:31,title:()=>'MCU 工作台',description:()=>'工程、引脚、构建、串口与界面',icon:()=>React.createElement('span',null,'◈')}]}),'MCU tab')
    ctx.effect(()=>ctx.slots.inject('sidebar.right.pane.tab',()=>ctx.slots.register({
      name:'sidebar.right.pane.tab',key:plugin,locale:plugin,inject:sid=>({sid})
    },Panel)),'MCU panel')
  }}
}})
else mount(document.getElementById('mcu'),'preview',null)



