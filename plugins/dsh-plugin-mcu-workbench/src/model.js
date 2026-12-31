// Pure data model. Never interpolate a user-supplied board name into executable text.
export const targets = {
  idf:{label:'ESP-IDF', command:'idf.py build', entry:'main/main.c', chip:'ESP32-S3'},
  pio:{label:'PlatformIO', command:'pio run',entry:'src/main.cpp',chip:'esp32-s3-devkitc-1'},
  arduino:{label:'Arduino',command:'arduino-cli compile --fqbn arduino:avr:uno .',entry:'telemetry.ino',chip:'Arduino Uno'},
  zephyr:{label:'Zephyr',command:'west build -b qemu_cortex_m3 -d build .',entry:'src/main.c',chip:'qemu_cortex_m3'},
  cube:{label:'STM32CubeMX', command:'',entry:'Core/Src/main.c',chip:'未指定'},
  keil:{label:'Keil µVision',command:'',entry:'main.c',chip:'未指定'},
  cmake:{label:'CMake',command:'cmake -S . -B build\ncmake --build build',entry:'main.c',chip:'未指定'}
}
export const signals = ['SDA','SCL','MOSI','MISO','SCLK','LCD_CS','DC','RST','BL','TP_CS','IRQ','TX','RX','PWM','ADC','LED']
const safeBoard=/^[A-Za-z0-9_./:+ -]{1,64}$/
const pinPattern=/^(?:GPIO[0-9]{1,3}|P[A-K][0-9]{1,2}|[AD]?[0-9]{1,3})$/
export function validatePin(pin){
  return pinPattern.test(pin)
}
export function normalize(pin){
  return String(pin).trim().toUpperCase().replace(/^GPIO\s*/,'').replace(/^0+(?=[0-9])/,'')
}
export function issues(p){
  const result=[],map=new Map()
  for(const [signal,raw] of Object.entries(p.pins)){
    const pin=normalize(raw)
    if(!pin)continue
    if(!validatePin(pin))result.push(signal+' 引脚格式无效')
    if(map.has(pin))result.push(pin+' 同时分配给 '+map.get(pin)+' 和 '+signal)
    map.set(pin,signal)
  }
  for(const pair of [['SDA','SCL'],['TX','RX']]){
    const [a,b]=pair
    if(Boolean(p.pins[a])!==Boolean(p.pins[b]))result.push(pair.join(' / ')+' 仅分配一根信号线')
  }
  return result
}
export const starterTypes=['idf','pio','arduino','zephyr']
export function starter(kind='idf'){
  if(!starterTypes.includes(kind))throw Error('模板不存在')
  const t=targets[kind]
  return {kind,name:'telemetry',chip:t.chip,baud:115200,pins:{},files:[],mode:'starter',entry:t.entry}
}
export function parsePlan(s){
  const p=JSON.parse(s)
  if(p?.format!=='mcu-workbench/1'||!Object.hasOwn(targets,p.kind)||typeof p.name!=='string'||p.name.length>100||
    typeof p.chip!=='string'||!safeBoard.test(p.chip)&&p.chip!=='未指定'||
    !Number.isSafeInteger(p.baud)||p.baud<300||p.baud>4000000||
    !p.pins||typeof p.pins!=='object'||Array.isArray(p.pins))throw Error('工作台文件无效')
  for(const [k,v] of Object.entries(p.pins)){
    if(!/^[A-Za-z0-9_.-]{1,64}$/.test(k)||typeof v!=='string'||!validatePin(v))throw Error('引脚定义无效')
  }
  if(Object.keys(p.pins).length>256)throw Error('引脚数量过多')
  const mode=p.template===true&&starterTypes.includes(p.kind)&&targets[p.kind].chip===p.chip?'starter':'plan'
  const entry=mode==='plan'&&typeof p.entry==='string'&&/^[\w/-]{1,128}\.(?:c|cpp|ino)$/i.test(p.entry)?p.entry:targets[p.kind].entry
  const buildLog=typeof p.buildLog==='string'&&p.buildLog.length<=4096?p.buildLog:''
  return {name:p.name,kind:p.kind,baud:p.baud,chip:p.chip,pins:p.pins,mode,files:[],entry,ui:p.ui,buildLog}
}
export function command(p){
  if(p.kind==='keil')return '在 µVision 打开 .uvprojx，使用 F7 编译。'
  if(p.kind==='cube')return '在 CubeMX 检查 .ioc，使用项目配置的 IDE 编译。'
  if(p.mode!=='starter'&&p.kind==='arduino')return 'arduino-cli board list\n# 确认 FQBN 后再编译'
  if(p.mode!=='starter'&&p.kind==='zephyr')return 'west boards\n# 选定目标板后执行 west build'
  return targets[p.kind].command
}
const get=(s,r,f='')=>s.match(r)?.[1]?.trim()||f
export function detect(files){
  // Top-level manifests take precedence over build trees and dependency sources.
  const sorted=[...files].sort((a,b)=>a.path.split('/').length-b.path.split('/').length||a.path.localeCompare(b.path))
  const find=re=>sorted.find(f=>re.test(f.path))
  const text=re=>find(re)?.text||''
  const cmake=text(/(^|\/)CMakeLists\.txt$/i), sdk=text(/(^|\/)sdkconfig(?:\.defaults)?$/i)
  const ini=text(/(^|\/)platformio\.ini$/i),ioc=text(/\.ioc$/i),keil=text(/\.uvprojx?$/i)
  const arduino=find(/\.ino$/i), desc=text(/(^|\/)project_description\.json$/i)
  let meta={}
  if(desc)try{meta=JSON.parse(desc)||{}}catch{}
  let kind,chip='',name=get(cmake,/^\s*project\s*\(\s*["']?([\w.-]+)/im),pins={},baud=115200
  if(ini){
    kind='pio';chip=get(ini,/^\s*board\s*=\s*([\w.-]+)/im)
    baud=Number(get(ini,/^\s*monitor_speed\s*=\s*(\d+)/im))||baud
  }else if(/IDF_PATH|esp_idf/i.test(cmake)||/CONFIG_IDF_TARGET=/.test(sdk)||meta.idf_path){
    kind='idf';chip=String(meta.target||get(sdk,/^CONFIG_IDF_TARGET="([^"]+)"/m)||get(cmake,/set\s*\(\s*IDF_TARGET\s+"?([\w-]+)/i))
    name=String(meta.project_name||name)
    baud=Number(meta.monitor_baud||get(sdk,/^CONFIG_ESP_CONSOLE_UART_BAUDRATE=(\d+)/m))||baud
  }else if(ioc||keil){
    kind=ioc?'cube':'keil'
    chip=get(ioc,/^Mcu\.(?:CPN|Name|UserName)=(.+)/m)||get(keil,/<Device>([^<]+)<\/Device>/i)
    for(const m of ioc.matchAll(/^(P[A-K]\d{1,2})(?:-[^.\r\n]+)?\.Signal=([\w-]{1,54})\s*$/gm)){
      if(Object.keys(pins).length>=256)break
      const signal=m[2] in pins?m[2]+'_'+m[1]:m[2]
      pins[signal]=m[1]
    }
  }else if(/find_package\s*\(\s*Zephyr/i.test(cmake)||find(/(^|\/)prj\.conf$/i)){
    kind='zephyr';chip=get(cmake,/set\s*\(\s*BOARD\s+"?([\w.-]+)/i)
  }else if(arduino){
    kind='arduino';name=arduino.path.split('/').pop().slice(0,-4)
  }else if(cmake)kind='cmake'
  else throw Error('未识别项目，请选择工程根目录或工程配置文件。')
  const root=sorted.find(f=>f.path.includes('/'))?.path.split('/')[0]
  const entry=kind==='arduino'?arduino.path:find(/(^|\/)(main\.(cpp|c)|app_main\.c)$/i)?.path
  return {kind,name:(name||root||sorted[0].path).slice(0,100),chip:safeBoard.test(chip)?chip:'未指定',
    baud:Number.isInteger(baud)&&baud>=300&&baud<=4000000?baud:115200,pins,mode:'import',
    files:sorted.slice(0,120).map(f=>f.path),entry:entry||''}
}
export async function scan(list){
  const entries=[...list].map(f=>({f,path:f.webkitRelativePath||f.name}))
    .filter(e=>!/(^|\/)(node_modules|\.git|\.pio|\.local|managed_components|CMakeFiles|esp-idf\/components)\//i.test(e.path))
  const manifests=entries.filter(e=>/(^|\/)(?:CMakeLists\.txt|platformio\.ini|prj\.conf|sdkconfig(?:\.defaults)?|project_description\.json|[^/]+\.(?:ioc|uvprojx?))$/i.test(e.path))
    .sort((a,b)=>a.path.split('/').length-b.path.split('/').length)
  let budget=8*1024*1024
  for(const e of manifests.slice(0,60)){
    if(e.f.size<=Math.min(budget,3*1024*1024)){
      e.text=await e.f.text()
      budget-=e.f.size
    }
  }
  return detect(entries.filter(e=>e.text||/\.(?:ino|cpp|c|h|hpp|s|ld)$/i.test(e.path)))
}
export function diagnose(text){
  const messages=[]
  let bytes=null,partition=null,ram=null,errors=0,warnings=0,success=false,failure=false
  const lines=text.replace(/\x1b\[[0-9;]*m/g,'').split(/\r?\n/)
  for(let i=0;i<lines.length;i++){
    const s=lines[i].slice(0,3000)
    if(/(?:\berror\b\s*(?:[:#]|[a-z]\d+)|undefined reference|fatal error|^CMake Error|:\s*error\s*:)/i.test(s)){
      errors++;if(messages.length<100)messages.push({level:'error',line:i+1,text:s})
    }else if(/\bwarning\s*(?:[:#]|[a-z]\d+)/i.test(s)){
      warnings++;if(messages.length<100)messages.push({level:'warning',line:i+1,text:s})
    }
    const idf=s.match(/binary size (0x[\da-f]+).*?partition is (0x[\da-f]+)/i)
    const arm=s.match(/Program Size:\s*Code=(\d+)\s+RO-data=(\d+)\s+RW-data=(\d+)\s+ZI-data=(\d+)/i)
    const flash=s.match(/Flash:\s*.*?\(used (\d+) bytes from (\d+) bytes/i)||s.match(/Sketch uses (\d+) bytes.*?Maximum is (\d+) bytes/i)
    const mem=s.match(/RAM:\s*.*?\(used (\d+) bytes/i)||s.match(/Global variables use (\d+) bytes/i)
    if(idf||flash){const m=idf||flash;bytes=Number(m[1]);partition=Number(m[2])}
    if(mem)ram=Number(mem[1])
    if(arm){bytes=+arm[1]+ +arm[2]+ +arm[3];ram=+arm[3]+ +arm[4]}
    if(/Project build complete|Successfully created .* image|\[SUCCESS\]|0 Error\(s\)|Built target /.test(s))success=true
    if(/build stopped|^FAILED:|\[FAILED\]|[1-9]\d* Error\(s\)|build failed|exit status [1-9]/i.test(s))failure=true
  }
  return {errors,warnings,messages,bytes,partition,ram,status:errors||failure?'failed':success?'ok':'unknown'}
}
export function summary(p,build,stats){
  return {framework:targets[p.kind].label,chip:p.chip,baud:p.baud,pins:p.pins,source:p.mode,
    checks:issues(p).length,build:build?{status:build.status,errors:build.errors,warnings:build.warnings,bytes:build.bytes,partition:build.partition,ram:build.ram}:null, telemetry:stats}
}
