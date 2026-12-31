  const profiles = [
    ['1.47″',172,320,'ST7789'], ['1.69″',240,280,'ST7789'],
    ['1.90″',170,320,'ST7789'], ['2.40″',240,320,'ILI9341'],
    ['2.80″',240,320,'ST7789'], ['3.50″',320,480,'ST7796'],
    ['3.50″',320,480,'ILI9488'], ['4.30″',800,480,'RGB']
  ]
  const inputs = ['无触摸','CST328','CST3530','GT911','XPT2046']
  const types = {label:'文本',button:'按钮',bar:'进度条',slider:'滑条',switch:'开关'}
  const size = p => {
    const [,w,h] = profiles[p.screen]
    return p.rotate ? [h,w] : [w,h]
  }
  const widget = (type,x,y,w,h,text='',value=60) => ({type,x,y,w,h,text,value})
  const sample = () => ({version:1,screen:4,rotate:false,touch:1,pins:{},items:[
    {...widget('label',20,24,180,24,'工作室  /  01'),id:'room'}, {...widget('label',20,75,180,24,'65%'),id:'percent'},
    {...widget('slider',22,112,192,12,'',65),id:'brightness',target:'percent'}, {...widget('label',20,163,100,24,'电源'),id:'power_label'},
    {...widget('switch',164,158,52,28,'',100),id:'power'}, {...widget('button',20,242,200,48,'电源控制'),id:'toggle_power',toggle:'power'}
  ]})
  function validate(p) {
    if (!p || p.version!==1 || !Number.isInteger(p.screen) || !profiles[p.screen] ||
        !Number.isInteger(p.touch) || !inputs[p.touch] || typeof p.rotate!=='boolean' ||
        !Array.isArray(p.items) || p.items.length>100) throw Error('不支持的工程格式')
    if(p.pins===undefined)p.pins={}
    if(!p.pins || typeof p.pins!=='object' || Array.isArray(p.pins) ||
       Object.entries(p.pins).some(([k,v])=>!signals.includes(k)||!Number.isInteger(v)||v<0||v>255))
      throw Error('GPIO 配置无效')
    const [W,H] = size(p)
    for (const a of p.items) {
      if (!a || !Object.hasOwn(types,a.type) || typeof a.type!=='string' ||
          typeof a.text!=='string' || a.text.length>128 || /[\x00-\x1f]/.test(a.text) ||
          ![a.x,a.y,a.w,a.h,a.value].every(Number.isInteger) ||
          a.x<0 || a.y<0 || a.w<1 || a.h<1 || a.x+a.w>W || a.y+a.h>H ||
          a.value<0 || a.value>100) throw Error('控件属性无效或超出屏幕')
    }
    const ids=new Set()
    for(const a of p.items){
      if(a.id===undefined){
        let i=1
        while(p.items.some(b=>b.id==='widget_'+i))i++
        a.id='widget_'+i
      }
      if(typeof a.id!=='string'||!/^[a-z][a-z0-9_]{0,39}$/.test(a.id)||ids.has(a.id))throw Error('控件 ID 重复或无效')
      ids.add(a.id)
    }
    const bound=new Set()
    for(const a of p.items)if(a.toggle!==undefined){
      if(a.type!=='button'||!p.items.some(b=>b.id===a.toggle&&b.type==='switch'))throw Error('按钮绑定无效')
    }
    for(const a of p.items)if(a.target!==undefined){
      if(a.type!=='slider'||bound.has(a.target)||!p.items.some(b=>b.id===a.target&&b.type==='label'))throw Error('滑条绑定无效')
      bound.add(a.target)
    }
    return p
  }
  const spi=['SCLK','MOSI','LCD_CS','DC']
  const signals=[...spi,'MISO','TP_CS','SDA','SCL','RST','BL','IRQ']
  function wiring(p){
    const rgb=profiles[p.screen][3]==='RGB'
    const required=[...rgb?[]:spi,...p.touch===4?['SCLK','MOSI','MISO','TP_CS']:p.touch?['SDA','SCL']:[]]
    return {rgb,required:[...new Set(required)],optional:[...rgb?[]:['RST','BL'],...p.touch?['IRQ']:[]]}
  }
  function inspect(p){
    validate(p)
    const [w,h]=size(p), {rgb,required,optional}=wiring(p)
    const issues=[], pins={}, used=new Map()
    const missing=required.filter(k=>p.pins[k]===undefined)
    if(missing.length)issues.push('待确认引脚 '+missing.join('、'))
    if(rgb)issues.push('RGB 数据线、同步信号与时序需按板卡资料核对')
    for(const k of [...required,...optional]){
      const v=p.pins[k]
      if(v===undefined)continue
      pins[k]=v
      if(used.has(v))issues.push('GPIO '+v+' 冲突 · '+used.get(v)+' / '+k)
      used.set(v,k)
    }
    let overlaps=0
    p.items.forEach((a,i)=>{
      if(a.type==='switch' && a.w<a.h)issues.push('#'+(i+1)+' 开关宽度小于高度')
      if(a.type==='slider' && (a.x<a.h*.75||a.x+a.w+a.h*.75>w||a.y<a.h*.25||a.y+a.h*1.25>h))issues.push('#'+(i+1)+' 滑块可能被裁切')
      for(let j=0;j<i;j++){
        const b=p.items[j]
        if(a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y&&++overlaps<=5)
          issues.push('#'+(j+1)+' 与 #'+(i+1)+' 重叠，请确认层级')
      }
    })
    if(overlaps>5)issues.push('另有 '+(overlaps-5)+' 对重叠')
    if(p.items.some(a=>['button','label'].includes(a.type)&&/[^ -~]/.test(a.text)))issues.push('请核对字体是否覆盖非 ASCII 字符')
    return {status:'仅静态检查，未编译、未上板',panel:profiles[p.screen][0],driver:profiles[p.screen][3],
      width:w,height:h,rotation:p.rotate?90:0,touch:inputs[p.touch],pins,
      rgb565Bytes:{oneFrame:w*h*2,twoFrames:w*h*4,dual40Rows:w*40*4},issues,
      widgets:p.items.map(({id,type,x,y,w,h,value,target,toggle})=>({id,type,x,y,w,h,value,target,toggle}))}
  }
  function generate(p) {
    validate(p)
    const [W,H] = size(p)
    const lines = [
      '// LVGL 9 | '+W+'x'+H+' | '+profiles[p.screen][3]+' | '+(p.touch?inputs[p.touch]:'no touch'),
      '// Register display/input first. Enable widgets and provide a font containing all glyphs.',
      '#include "lvgl.h"','',
      ...(p.items.some(a=>a.target)?[
        'static void update_percent(lv_event_t *e) {',
        '    lv_label_set_text_fmt(lv_event_get_user_data(e), "%d%%", (int)lv_slider_get_value(lv_event_get_target(e)));',
        '}','']:[]),
      ...(p.items.some(a=>a.toggle)?[
        'static void toggle_switch(lv_event_t *e) {',
        '    lv_obj_t *sw = lv_event_get_user_data(e);',
        '    lv_obj_set_state(sw, LV_STATE_CHECKED, !lv_obj_has_state(sw, LV_STATE_CHECKED));',
        '    lv_obj_send_event(sw, LV_EVENT_VALUE_CHANGED, NULL);',
        '}','']:[]),
      'void ui_build(lv_obj_t *root) {',
      '    lv_obj_set_style_bg_color(root, lv_color_hex(0x102335), 0);',
      '    lv_obj_set_style_pad_all(root, 0, 0);'
    ]
    p.items.forEach(({type,x,y,w,h,text,value},i)=>{
      const v='obj'+i
      const add=s=>lines.push('    '+s+';')
      add('lv_obj_t *'+v+' = lv_'+type+'_create(root)')
      add('lv_obj_set_size('+[v,w,h].join(', ')+')')
      add('lv_obj_set_pos('+[v,x,y].join(', ')+')')
      if (type==='button' || type==='label') {
        const label=type==='button'?'caption'+i:v
        if (label!==v) {
          add('lv_obj_set_style_bg_color('+v+', lv_color_hex(0x167969), 0)')
          add('lv_obj_t *'+label+' = lv_label_create('+v+')')
        }
        add('lv_label_set_text('+label+', '+JSON.stringify(text).replaceAll('?','\\?')+')')
        add('lv_obj_set_style_text_color('+label+', lv_color_white(), 0)')
        if (label!==v) add('lv_obj_center('+label+')')
      } else {
        const part=type==='switch'?'LV_PART_INDICATOR | LV_STATE_CHECKED':'LV_PART_INDICATOR'
        add('lv_obj_set_style_bg_color('+v+', lv_color_hex(0x44d9b8), '+part+')')
        if(type==='slider')add('lv_obj_set_style_bg_color('+v+', lv_color_white(), LV_PART_KNOB)')
        if (type==='switch') {
          if (value>=50) add('lv_obj_add_state('+v+', LV_STATE_CHECKED)')
        } else add('lv_'+type+'_set_value('+v+', '+value+', LV_ANIM_OFF)')
      }
    })
    p.items.forEach((a,i)=>{
      if(a.toggle)lines.push('    lv_obj_add_event_cb(obj'+i+', toggle_switch, LV_EVENT_CLICKED, obj'+p.items.findIndex(b=>b.id===a.toggle)+');')
      if(!a.target)return
      const j=p.items.findIndex(b=>b.id===a.target)
      lines.push('    lv_obj_add_event_cb(obj'+i+', update_percent, LV_EVENT_VALUE_CHANGED, obj'+j+');',
        '    lv_obj_send_event(obj'+i+', LV_EVENT_VALUE_CHANGED, NULL);')
    })
    return [...lines,'}',''].join('\n')
  }

export {sample,generate,inspect,validate,size,profiles,types,inputs}
