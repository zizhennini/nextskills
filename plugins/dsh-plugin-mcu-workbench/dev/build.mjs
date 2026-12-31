import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {build} from '../.local/vendor/node_modules/esbuild/lib/main.js'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const read=f=>readFileSync(f,'utf8').replaceAll('\r\n','\n')
const deps=resolve('.local/vendor/node_modules')
const upstream=existsSync('../dsh-plugin-lvgl-workbench/core.js')?'../dsh-plugin-lvgl-workbench/':'../../nextskills/plugins/dsh-plugin-lvgl-workbench/'
const lv=f=>read(upstream+f)
const input=lv('dev/designer/panel.js')
const start=input.indexOf('function mount(host,sid)')
const end=input.indexOf('    return ()=>{disposed=true;')
if(start<0||end<start||!input.includes("new URL('lvgl-workbench/sync'"))throw Error('Check upstream designer adapter')
const designer=lv('core.js')+'\nconst icons='+lv('dev/designer/icons.json')+
  '\nconst VIEW='+JSON.stringify('<style>'+lv('dev/designer/style.css')+'</style>'+lv('dev/designer/view.html'))+'\n'+
  input.slice(start,end).replace('function mount(','export function mountDesigner(')
    .replaceAll('lvgl-workbench/sync','mcu-workbench/display').replaceAll('lvgl-workbench:v1:','mcu-display:v1:')+
  `return {
    read:()=>structuredClone(draft||p),
    load(data){
      const next=validate(structuredClone(data))
      if(draft)$('#mode').click()
      disconnect(); drag=null;sliding=null;history=[];p=next;n=0;scale=0;board(false);save();render()
    },
    destroy(){disposed=true;disconnect();observer.disconnect();root.replaceChildren()}
  }
}`
writeFileSync('.local/designer.js',designer)
const icons={}
for(const key of 'bug cpu sun download folder-open plus cable circuit-board hammer activity arrow-up-right terminal copy upload plug refresh-cw x layout-dashboard monitor blocks chevron-right file-code file-json'.split(' '))
  icons[key]=read(deps+'/lucide-static/icons/'+key+'.svg').trim()
writeFileSync('.local/icons.json',JSON.stringify(icons))
await build({entryPoints:['src/client.js'],bundle:true,outfile:'client.js',target:'es2022',format:'iife',
  minify:true,legalComments:'inline',nodePaths:[deps],alias:{designer:resolve('.local/designer.js'),icons:resolve('.local/icons.json')},
  loader:{'.html':'text','.css':'text'}})
writeFileSync('lib/core.js',lv('core.js'))
writeFileSync('lib/bridge.js',lv('bridge.js').replaceAll("'lvgl_snapshot'","'mcu_ui_snapshot'").replaceAll("'lvgl_propose'","'mcu_ui_propose'").replace('打开 LVGL 工作台','打开 MCU 工作台的界面页'))
const notices=['Embedded LVGL designer and bridge: NextSkills LVGL Workbench 0.3.0, Apache-2.0, adapted for this plugin.']
for(const file of ['lucide-static/LICENSE','echarts/NOTICE','echarts/LICENSE','echarts/licenses/LICENSE-d3','zrender/LICENSE','tslib/CopyrightNotice.txt','tslib/LICENSE.txt','papaparse/LICENSE','fflate/LICENSE'])
  notices.push('## '+file+'\n\n'+read(deps+'/'+file).trim())
for(const key of Object.keys(JSON.parse(read('.local/vendor/package-lock.json')).packages)){
 if(!/^node_modules\/(?:@codemirror|@lezer|@marijn|style-mod|w3c-keyname|crelt)/.test(key))continue
 const path='.local/vendor/'+key+'/LICENSE'
 if(existsSync(path))notices.push('## '+key.slice(13)+'\n\n'+read(path))
}
writeFileSync('THIRD_PARTY_NOTICES.md',notices.join('\n\n')+'\n')



