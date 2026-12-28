  function mount(host,sid) {
    const root=host.shadowRoot || host.attachShadow({mode:'open'})
    root.innerHTML=VIEW
    const $=s=>root.querySelector(s), svg=$('#screen')
    const key='lvgl-workbench:v1:'+sid
    let p=sample(), n=2, history=[], drag, draft=null, sliding=null
    try {const raw=localStorage.getItem(key); if(raw)p=validate(JSON.parse(raw))} catch {$('#message').textContent='无法恢复草稿，请导入工程'}
    const main=$('main')
    const all=s=>[...root.querySelectorAll(s)]
    const icon=k=>icons[k]||''
    const glyph={button:'square-mouse-pointer',label:'type',slider:'sliders-horizontal',bar:'minus',switch:'toggle-right'}
    for(const el of all('[data-icon]'))el.insertAdjacentHTML('afterbegin',icon(el.dataset.icon))
    main.classList.toggle('dark',window.matchMedia('(prefers-color-scheme: dark)').matches)
    $('#theme').onclick=()=>main.classList.toggle('dark')
    function tab(i){
      all('#tabs button').forEach((b,j)=>b.classList.toggle('active',i===j))
      $('#left').classList.toggle('open',i===0)
      $('#right').classList.toggle('open',i===2)
    }
    function board(on){
      $('#editor').hidden=on
      $('#hardware').open=on
      $('#design').classList.toggle('active',!on)
      $('#board').classList.toggle('active',on)
      $('#tabs').lastElementChild.textContent=on?'接线':'属性'
      tab(on?2:1)
    }
    all('#tabs button').forEach((e,i)=>e.onclick=()=>tab(i))
    $('#design').onclick=()=>board(false)
    $('#board').onclick=()=>board(true)
    $('#close').onclick=()=>$('#result').close()
    let scale=0
    function resize(){
      const [w,h]=size(p),stage=$('#stage')
      const fit=Math.max(.2,Math.min(1.5,(stage.clientWidth-38)/w,(stage.clientHeight-70)/h))
      const z=scale||fit
      svg.style.width=w*z+'px';svg.style.height=h*z+'px'
      $('#zoom').textContent=scale?Math.round(z*100)+'%':'适应'
    }
    const observer=new ResizeObserver(resize)
    observer.observe($('#stage'))
    $('#zoom').onclick=()=>{scale=0;resize()}
    $('#plus').onclick=()=>{scale=Math.min(4,(scale||svg.clientWidth/size(p)[0])+.25);resize()}
    $('#minus').onclick=()=>{scale=Math.max(.25,(scale||svg.clientWidth/size(p)[0])-.25);resize()}
    let synced=false,revision,proposal,poll,seq=0,disposed=false
    const syncBtn=$('#sync')
    syncBtn.title='将控件参数和接线同步到当前会话，不含文本。再次点击停止。'
    syncBtn.hidden=!window.__ModuleLoader__||!sid||sid==='default'
    function disconnect(){
      clearInterval(poll)
      const active=synced
      synced=false;seq++;syncBtn.textContent='同步到会话';$('#proposal').hidden=true
      if(active&&revision)fetch(new URL('lvgl-workbench/sync',document.baseURI),{method:'POST',
        headers:{'Content-Type':'application/json','X-LVGL-Workbench':'1'},
        body:JSON.stringify({sid,revision,clear:true}),keepalive:true}).catch(()=>{})
    }
    async function sync(push=false,dismiss){
      if(!synced||disposed)return
      const request=++seq
      const project=push?{version:p.version,screen:p.screen,touch:p.touch,rotate:p.rotate,pins:p.pins,
        items:p.items.map(({id,type,x,y,w,h,value,target,toggle})=>({id,type,x,y,w,h,value,target,toggle,text:''}))}:undefined
      try{
        const res=await fetch(new URL('lvgl-workbench/sync',document.baseURI),{method:'POST',
          headers:{'Content-Type':'application/json','X-LVGL-Workbench':'1'},body:JSON.stringify({sid,revision,project,dismiss})})
        if(!res.ok)throw Error(res.status)
        const state=await res.json()
        if(disposed||request!==seq)return
        revision=state.revision;proposal=state.proposal
        syncBtn.textContent='已同步'
        $('#proposal').hidden=!proposal
        if(proposal)$('#proposal span').textContent='AI 提案 · '+proposal.id+'  '+proposal.from+' → '+proposal.value
      }catch(e){
        if(request!==seq||disposed)return
        synced=false;syncBtn.textContent='重试同步'
        $('#proposal').hidden=true
        $('#message').textContent='会话同步不可用 · '+e.message
      }
    }
    syncBtn.onclick=()=>{
      if(synced)return disconnect()
      synced=true;sync(true)
      clearInterval(poll)
      poll=setInterval(()=>{if(synced&&!draft&&!drag&&revision)sync()},2000)
    }
    $('#reject').onclick=()=>sync(false,proposal.token)
    $('#accept').onclick=()=>{
      if(!proposal||drag||draft)return
      const i=p.items.findIndex(a=>a.id===proposal.id&&a.value===proposal.from)
      if(i<0)return
      const {value,token}=proposal
      n=i;edit(q=>q.items[i].value=value);board(false)
      if(value===proposal.from)sync(false,token)
    }
    const options=(el,list)=>el.replaceChildren(...list.map((x,i)=>new Option(x,i)))
    options($('#panel'),profiles.map(([d,w,h,c])=>d+' '+w+'×'+h+' · '+c))
    options($('#touch'),inputs)
    function save(){
      $('#result').close()
      $('#proposal').hidden=true
      if(synced){revision=undefined;sync(true)}
      try {localStorage.setItem(key,JSON.stringify(p)); $('#message').textContent=''} catch {$('#message').textContent='自动保存失败，请导出 JSON'}
    }
    function edit(fn){
      const next=structuredClone(p)
      fn(next)
      validate(next)
      history.push(p)
      if(history.length>50)history.shift()
      p=next;save();render()
    }
    function fit(next){
      const [W,H]=size(next)
      for(const a of next.items){
        a.w=Math.min(a.w,W);a.h=Math.min(a.h,H)
        a.x=Math.min(a.x,W-a.w);a.y=Math.min(a.y,H-a.h)
      }
    }
    $('#panel').onchange=e=>edit(q=>{q.screen=+e.target.value;fit(q)})
    $('#rotate').onclick=()=>edit(q=>{q.rotate=!q.rotate;fit(q)})
    $('#touch').onchange=e=>edit(q=>q.touch=+e.target.value)
    $('#undo').onclick=()=>{if(history.length){p=history.pop();save();render()}}
    $('#remove').onclick=()=>edit(q=>{
      const [removed]=q.items.splice(n,1)
      for(const a of q.items){
        if(a.target===removed.id)delete a.target
        if(a.toggle===removed.id)delete a.toggle
      }
    })
    $('#layers').onchange=e=>{n=+e.target.value;render()}
    for(const [type,title] of Object.entries(types)){
      const b=document.createElement('button')
      b.innerHTML=icon(glyph[type])+title
      b.onclick=()=>{
        if(p.items.length>=100){$('#message').textContent='最多 100 个控件';return}
        board(false);n=p.items.length
        edit(q=>q.items.push(widget(type,12,12+(n*31)%(size(q)[1]-54),type==='switch'?52:116,type==='slider'||type==='bar'?12:30,title)))
      }
      $('#tools').append(b)
    }
    $('#review').onclick=()=>{
      const box=$('textarea')
      box.value='请检查以下 LVGL 9 布局与接线风险，列出还需确认的板卡资料。\n'+JSON.stringify(inspect(p),null,2)
      $('#result').showModal()
      $('#download').hidden=true
      $('#fileName').textContent='检查摘要';box.focus();box.select()
    }
    $('#mode').onclick=()=>{
      if(drag)return
      board(false)
      if(draft){p=draft;draft=null}else{draft=p;p=structuredClone(p)}
      sliding=null
      main.classList.toggle('running',!!draft)
      $('#mode').textContent=draft?'返回设计':'试运行'
      for(const el of [$('#panel'),$('#rotate')])el.disabled=!!draft
      $('#mode').className=draft?'primary':''
      $('#events').hidden=!draft
      $('#events').textContent='点击按钮、开关或拖动滑条。返回后恢复设计值。'

      $('#result').close()
      render()
    }
    function checks(){
      const r=inspect(p), {required,optional}=wiring(p)
      $('#hardware summary').textContent='布局与接线 · '+r.issues.length+' 项待确认'
      $('#report').textContent=r.issues.join('\n')||'静态检查未发现问题，仍需核对实物'
      const pins=$('#pins')
      const keys=[...required,...optional]
      if(pins.dataset.keys!==keys.join()){
        pins.dataset.keys=keys.join()
        pins.replaceChildren()
        for(const k of keys){
          const label=document.createElement('label'),input=document.createElement('input')
          label.textContent=k;input.type='number';input.min=0;input.max=255
          input.placeholder=required.includes(k)?'待确认':'可选'
          input.onchange=()=>{
            if(!input.checkValidity()){input.value=p.pins[k]??'';return}
            edit(q=>{if(input.value==='')delete q.pins[k];else q.pins[k]=+input.value})
          }
          label.append(input);pins.append(label)
        }
      }
      keys.forEach((k,i)=>pins.children[i].lastChild.value=p.pins[k]??'')
    }
    function draw(){
      svg.replaceChildren()
      const [W,H]=size(p)
      svg.setAttribute('viewBox','0 0 '+W+' '+H)
      svg.style.aspectRatio=W+'/'+H
      resize()
      function shape(tag,attrs,i){
        const el=document.createElementNS(svg.namespaceURI,tag)
        for(const [k,v] of Object.entries(attrs)) el.setAttribute(k,v)
        if(i!=null)el.dataset.index=i
        svg.append(el);return el
      }
      shape('rect',{width:W,height:H,fill:'#102335'})
      p.items.forEach(({x,y,w,h,type,text,value},i)=>{
        const rect=(width,fill,rx)=>shape('rect',{x,y,width,height:h,fill,rx},i)
        const on=value>=50, sw=type==='switch'
        rect(w,type==='label'?'transparent':type==='button'?'#167969':sw&&on?'#44d9b8':'#344659',sw?h/2:6)
        if(type==='label'||type==='button'){
          const btn=type==='button',src=p.items.find(s=>s.target===p.items[i].id)
          if(src)text=src.value+'%'
          shape('text',{x:btn?x+w/2:x,y:y+h/2,'text-anchor':btn?'middle':'start','dominant-baseline':'central',fill:'white','font-size':14},i).textContent=text
        }else{
          if(!sw)rect(w*value/100,'#44d9b8',6)
          const r=sw?Math.min(w,h)*.42:h*.75
          if(type!=='bar')shape('circle',{cx:x+(sw?(on?w-h/2:h/2):w*value/100),cy:y+h/2,r,fill:'white'},i)
        }
        if(!draft&&i===n)shape('rect',{x,y,width:w,height:h,fill:'none',stroke:'#76caff','stroke-dasharray':'4 2','pointer-events':'none'})
      })
    }
    function render(){
      const [w,h]=size(p)
      n=Math.max(0,Math.min(n,p.items.length-1))
      $('#panel').value=p.screen;$('#touch').value=p.touch
      checks()
      $('output').textContent=w+' × '+h+' px · RGB565 单帧 / 双帧 '+(w*h/512).toFixed(1)+' / '+(w*h/256).toFixed(1)+' KiB'
      options($('#layers'),p.items.map((a,i)=>(i+1)+' · '+types[a.type]+' '+a.text.slice(0,10)))
      $('#caption').textContent='01 / HOME   ·   '+profiles[p.screen][3]
      $('#tree').replaceChildren()
      p.items.forEach((a,i)=>{
        const b=document.createElement('button')
        b.innerHTML=icon(glyph[a.type]);b.append(a.id)
        b.classList.toggle('active',i===n)
        b.onclick=()=>{n=i;board(false);render()}
        $('#tree').append(b)
      })
      $('#layers').value=n;$('#undo').disabled=!!draft||!history.length
      const a=p.items[n]
      $('#remove').disabled=!a
      $('#fields').replaceChildren();$('#detail').replaceChildren()
      draw()
      $('#identity').textContent=a?'ID  /  '+a.id:'请先添加控件'
      $('#binding').replaceChildren()
      if(!a)return
      if(a.type==='button'){
        const select=document.createElement('select')
        select.setAttribute('aria-label','点击切换开关')
        select.append(new Option('无联动',''),...p.items.filter(b=>b.type==='switch').map(b=>new Option(b.id,b.id)))
        select.value=a.toggle||''
        select.onchange=()=>edit(q=>{if(select.value)q.items[n].toggle=select.value;else delete q.items[n].toggle})
        $('#binding').append('点击切换开关',select)
      }
      if(a.type==='slider'){
        const labels=p.items.filter(b=>b.type==='label'&&!p.items.some(c=>c!==a&&c.target===b.id))
        const bind=document.createElement('select')
        bind.setAttribute('aria-label','百分比绑定')
        bind.append(new Option('无联动',''),...labels.map(b=>new Option(b.id,b.id)))
        bind.value=a.target||''
        bind.onchange=()=>edit(q=>{if(bind.value)q.items[n].target=bind.value;else delete q.items[n].target})
        $('#binding').append('百分比同步至文本',bind)
        const slider=document.createElement('input')
        slider.type='range';slider.value=a.value;slider.setAttribute('aria-label','初始值')
        slider.onchange=()=>edit(q=>q.items[n].value=+slider.value)
        $('#detail').append(slider)
      }
      const limits={x:[0,w-a.w],y:[0,h-a.h],w:[1,w-a.x],h:[1,h-a.y],value:[0,100]}
      for(const k of ['x','y','w','h',['label','button'].includes(a.type)?'text':'value']){
        const label=document.createElement('label'),input=document.createElement('input')
        label.textContent=({text:'文字',value:a.type==='switch'?'开关（≥50 开启）':'数值 0–100'})[k]||k.toUpperCase()
        input.value=a[k];input.maxLength=128
        const src=p.items.find(s=>s.target===a.id)
        if(k==='text'&&src){input.readOnly=true;input.value=src.value+'%  ← '+src.id}
        if(limits[k]){input.type='number';[input.min,input.max]=limits[k]}
        input.onchange=()=>{
          if(!input.checkValidity()||input.type==='number'&&!input.value){input.value=a[k];return}
          edit(q=>q.items[n][k]=k==='text'?input.value.replace(/[\x00-\x1f]/g,''):+input.value)
        }
        label.append(input);$(k.length===1?'#fields':'#detail').append(label)
      }
    }
    const point=e=>new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse())
    svg.onpointerdown=e=>{
      if(drag||!e.target.dataset.index)return
      if(draft){
        const i=+e.target.dataset.index,a=p.items[i]
        if(a.type==='slider'){
          sliding={i,id:e.pointerId}
          svg.setPointerCapture(e.pointerId)
          svg.onpointermove(e);return
        }
        if(a.type==='switch')a.value=a.value>=50?0:100
        if(a.toggle){
          const sw=p.items.find(b=>b.id===a.toggle)
          sw.value=sw.value>=50?0:100
        }
        $('#events').textContent='#'+(i+1)+' '+types[a.type]+(a.type==='button'?' · 点击（模拟）':a.type==='switch'?(a.value?' · 开':' · 关'):' · 只读')
        draw();return
      }
      n=+e.target.dataset.index
      drag={id:e.pointerId,start:point(e),before:p}
      svg.setPointerCapture(e.pointerId);p=structuredClone(p);render()
    }
    svg.onpointermove=e=>{
      if(sliding?.id===e.pointerId){
        const a=p.items[sliding.i]
        a.value=Math.max(0,Math.min(100,Math.round((point(e).x-a.x)*100/a.w)))
        $('#events').textContent='#'+(sliding.i+1)+' 滑条 · '+a.value+'%'
        draw();return
      }
      if(drag?.id!==e.pointerId)return
      const pt=point(e), a=p.items[n], b=drag.before.items[n], [w,h]=size(p)
      a.x=Math.max(0,Math.min(w-a.w,Math.round(b.x+pt.x-drag.start.x)))
      a.y=Math.max(0,Math.min(h-a.h,Math.round(b.y+pt.y-drag.start.y)))
      draw()
    }
    svg.onlostpointercapture=()=>{
      sliding=null
      if(!drag)return
      if(JSON.stringify(p)!==JSON.stringify(drag.before)){history.push(drag.before);if(history.length>50)history.shift();save()}
      drag=null;render()
    }
    function download(name,data){
      const a=document.createElement('a')
      a.href=URL.createObjectURL(new Blob([data],{type:'text/plain;charset=utf-8'}))
      a.download=name;root.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
    }
    $('#save').onclick=()=>download('screen.json',JSON.stringify(p,null,2))
    $('#code').onclick=()=>{$('#fileName').textContent='ui.c · LVGL 9';$('textarea').value=generate(p);$('#download').hidden=false;$('#result').showModal()}
    $('#download').onclick=()=>download('ui.c',generate(p))
    const file=$('input[type=file]')
    $('#load').onclick=()=>file.click()
    file.onchange=async()=>{
      try{
        const f=file.files[0];if(!f)return
        if(f.size>262144)throw Error('工程超过 256 KiB')
        const data=validate(JSON.parse(await f.text()))
        edit(q=>{for(const k of Object.keys(sample()))q[k]=data[k]})
      }catch(e){$('#message').textContent=e.message}finally{file.value=''}
    }
    render()
    return ()=>{disposed=true;disconnect();observer.disconnect();root.replaceChildren()}
  }

  const id='dsh-plugin-lvgl-workbench'
  if(window.__ModuleLoader__)window.__ModuleLoader__.load({id,factory(require){
    const React=require('react')
    function Icon(){return React.createElement('span',null,'▣')}
    function Panel({sid,sessionId}){
      const ref=React.useRef(null), key=sid||sessionId||'default'
      React.useEffect(()=>mount(ref.current,key),[key])
      return React.createElement('div',{ref,style:{height:'100%',width:'100%',minHeight:0}})
    }
    return {inject:['slots','sidebarRight','sidebarRightTabs'],apply(ctx){
      ctx.effect(()=>ctx.sidebarRightTabs.register({id,kind:'lvgl-workbench',title:()=>'LVGL 工作台',keepMounted:true,
        guide:[{id:'open',order:32,title:()=>'LVGL 工作台',description:()=>'编辑屏幕并生成 LVGL 9 C',icon:Icon}]}),'LVGL tab')
      ctx.effect(()=>ctx.slots.inject('sidebar.right.pane.tab',()=>ctx.slots.register({
        name:'sidebar.right.pane.tab',key:id,locale:id,inject:sid=>({sid})
      },Panel)),'LVGL panel')
    }}
  }})
  else if(typeof document!=='undefined')mount(document.querySelector('#preview'),document.querySelector('#preview').dataset.sid || 'preview')
  else window.test={generate,validate,sample,profiles,size,inspect}
