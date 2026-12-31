import {inspect} from './core.js'
import {randomUUID} from 'node:crypto'

export function bridge(){
  const sessions=new Map()
  function current(sid){
    const state=sessions.get(sid)
    if(state && Date.now()-state.seen>300000){sessions.delete(sid);return}
    return state
  }
  function publish(sid,p){
    if(typeof sid!=='string'||!sid||sid.length>200)throw Error('Missing session')
    const report=inspect(p)
    const previous=current(sid)
    const json=JSON.stringify(report)
    if(previous?.json===json)return previous
    const state={json,report,revision:randomUUID(),proposal:null,seen:Date.now()}
    if(sessions.size>=64&&!previous)sessions.delete(sessions.keys().next().value)
    sessions.set(sid,state)
    return state
  }
  async function handler(req,res,peer){
    const send=(code,data)=>{
      res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'})
      res.end(JSON.stringify(data))
    }
    if(peer?.principal?.kind!=='owner'||req.method!=='POST'||req.headers['x-lvgl-workbench']!=='1')return send(403,{})
    try{
      let body=''
      req.setEncoding('utf8')
      for await(const chunk of req){
        body+=chunk
        if(body.length>65536)return send(413,{})
      }
      const {sid,project,revision,dismiss,clear}=JSON.parse(body)
      const state=project?publish(sid,project):current(sid)
      if(!state||(!project&&revision!==state.revision))return send(409,{})
      state.seen=Date.now()
      if(clear){sessions.delete(sid);return send(200,{})}
      if(dismiss&&state.proposal?.token===dismiss)state.proposal=null
      send(200,{revision:state.revision,proposal:state.proposal})
    }catch{send(400,{})}
  }
  const output={schema:{type:'object',properties:{text:{type:'string'}},required:['text'],additionalProperties:false},
    render:(_,v)=>[{type:'text',text:v.text}]}
  function tool(name,description,properties,run){
    return {name,description,parameters:{type:'object',properties,required:Object.keys(properties),additionalProperties:false},output,
      async execute(args,exec){
        const state=current(exec?.agent?.session?.id)
        return {text:state?run(state,args):'本会话未同步画布。请打开 MCU 工作台的界面页并启用会话同步。'}
      }}
  }
  const tools=[
    tool('mcu_ui_snapshot','Read current LVGL layout, IDs, values and hardware checks without label contents.',{},
      s=>JSON.stringify({revision:s.revision,...s.report})),
    tool('mcu_ui_propose','Propose a slider or progress bar value. The user must accept in the LVGL panel.',
      {revision:{type:'string'},id:{type:'string'},value:{type:'integer',minimum:0,maximum:100}},(s,a)=>{
        const w=s.report.widgets.find(w=>w.id===a.id)
        if(a.revision!==s.revision)return '工程已变化，请重新调用 lvgl_snapshot'
        if(!w||!['slider','bar'].includes(w.type)||!Number.isInteger(a.value)||a.value<0||a.value>100)throw Error('控件或数值不支持')
        s.proposal={token:randomUUID(),id:w.id,value:a.value,from:w.value}
        return '已提议修改 '+w.id+'，等待用户在侧栏采纳。'
      })
  ]
  return {handler,tools,publish,clear:sid=>sessions.delete(sid)}
}
