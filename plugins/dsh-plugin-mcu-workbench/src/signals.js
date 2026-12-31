// Input supports newline-delimited JSON, common UART key=value logs and CSV.
export function numericFields(line){
  const values=Object.create(null)
  const put=(name,v)=>{
    if(/^[\p{L}_][\p{L}\d _.-]{0,29}$/u.test(name)&&typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=1e20)values[name]=v
  }
  if(/^\[(?:SET|RESET)\]$/.test(line))put('state',line==='[SET]'?1:0)
  else if(line.startsWith('{')){
    try{for(const [k,v] of Object.entries(JSON.parse(line)))put(k,v)}catch{}
  }else{
    for(const m of line.matchAll(/([\p{L}_][\p{L}\d_.-]{0,29})\s*[:=]\s*(-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)/giu))put(m[1],Number(m[2]))
  }
  return values
}
export function stream(){
  const raw=[],rows=[],names=[]
  let count=0
  const insert=(line,values=numericFields(line.trim()))=>{
    raw.push(line.slice(0,1024))
    if(raw.length>600)raw.shift()
    if(!Object.keys(values).length)return
    for(const k of Object.keys(values))if(!names.includes(k)&&names.length<8)names.push(k)
    rows.push([++count,...names.map(k=>Object.hasOwn(values,k)?values[k]:null)])
    if(rows.length>600)rows.shift()
  }
  function stats(){
    return names.map((name,i)=>{
      const arr=rows.map(r=>r[i+1]).filter(Number.isFinite)
      return {name,last:arr.at(-1)??null,min:arr.length?Math.min(...arr):null,max:arr.length?Math.max(...arr):null}
    })
  }
  return {raw,rows,names,insert,stats}
}
export function demo(){
  const series=stream()
  for(let i=0;i<120;i++){
    const a=(24.7+1.8*Math.sin(i*.092)+.3*Math.cos(i*.39)).toFixed(2)
    const b=(20.1+.9*Math.sin(i*.17)+.25*Math.sin(i*.75)).toFixed(2)
    series.insert('inlet='+a+',outlet='+b)
  }
  return series
}
export function logData(text,csv,parser){
  const series=stream()
  if(!csv){
    for(const line of text.split(/\r?\n/).filter(Boolean).slice(-600))series.insert(line.slice(0,1024))
  }else{
    const parsed=parser.parse(text,{skipEmptyLines:'greedy',preview:20001})
    if(parsed.meta.truncated)throw Error('CSV 最多 20,000 行')
    const [header,...data]=parsed.data
    if(!header||!data.length||header.length>64)throw Error('需要 CSV 表头及数据，最多 64 列。')
    for(const row of data.slice(-600)){
      const values=Object.create(null)
      header.forEach((key,i)=>{
        const k=key.trim()
        if(/^(?:timestamp|time|index|sample|时间)$/i.test(k)||!k||!row[i]?.trim())return
        const v=Number(row[i])
        if(Number.isFinite(v)&&Math.abs(v)<=1e20)values[k.slice(0,30)]=v
      })
      series.insert(row.join(','),values)
    }
  }
  return series
}

// Linux can-utils candump -L: (seconds) can0 123#0011 / 123##10011
export function canTrace(text){
  const grouped=new Map()
  let count=0,dropped=0
  for(const line of text.split(/\r?\n/)){
    if(!line.trim())continue
    const match=/^\s*(?:\((\d+(?:\.\d+)?)\)\s+)?([A-Za-z0-9_.-]{1,20})\s+([a-f\d]{3}|[a-f\d]{8})#(#[a-f\d])?([a-f\d]*)\s*$/i.exec(line)
    if(!match){dropped++;continue}
    const [,stamp,bus,id,flag,data]=match,dlc=data.length/2
    if(!Number.isInteger(dlc)||dlc>(flag?64:8)||parseInt(id,16)>(id.length===3?0x7ff:0x1fffffff)){dropped++;continue}
    const key=bus+' '+id.toUpperCase()+(flag?' FD':'')
    if(!grouped.has(key)){
      if(grouped.size>=256){dropped++;continue}
      grouped.set(key,{key,count:0,intervals:0,sum:0,frames:[]})
    }
    const item=grouped.get(key),time=Number(stamp)
    if(Number.isFinite(time)&&time>=item.last){item.intervals++;item.sum+=time-item.last}
    item.last=time;item.count++;count++
    item.frames.push(data.toUpperCase())
    if(item.frames.length>600)item.frames.shift()
  }
  if(!count)throw Error('未识别 candump 数据帧，例如 (1.200) can0 123#0102')
  return {groups:[...grouped.values()],count,dropped}
}
export function canChannel(group,start=0){
  const data=stream()
  for(const payload of group.frames){
    const fields={}
    for(let i=start;i<Math.min(start+8,payload.length/2);i++)fields['B'+i]=parseInt(payload.slice(i*2,i*2+2),16)
    data.insert(group.key+'   '+payload,fields)
  }
  return data
}
