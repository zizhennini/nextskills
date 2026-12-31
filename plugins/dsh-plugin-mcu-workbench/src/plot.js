import {init,use} from 'echarts/core'
import {LineChart} from 'echarts/charts'
import {GridComponent,TooltipComponent,DataZoomComponent,LegendComponent} from 'echarts/components'
import {CanvasRenderer} from 'echarts/renderers'
use([LineChart,GridComponent,TooltipComponent,DataZoomComponent,LegendComponent,CanvasRenderer])
export const palette=['#16ac92','#6283f5','#ed9957','#b77ae6','#d36288','#79ab47','#36a4be','#ae8a74']
export function plot(el,small){
  let chart,previous
  function update(series){
    if(!el.clientWidth||!el.clientHeight)return
    if(!series.rows.length){
      chart?.dispose();chart=null
      el.textContent='等待数值数据'
      return
    }
    if(!chart){el.replaceChildren();chart=init(el,null,{renderer:'canvas'})}
    const css=getComputedStyle(el),fg=css.getPropertyValue('--sub'),grid=css.getPropertyValue('--line')
    const keep=previous===series?chart.getOption():null
    previous=series
    if(chart.getWidth()!==el.clientWidth||chart.getHeight()!==el.clientHeight)chart.resize()
    chart.setOption({
      animation:false,color:palette,backgroundColor:'transparent',
      grid:{top:small?12:42,right:15,bottom:small?24:52,left:48},
      tooltip:{trigger:'axis',renderMode:'richText',confine:true},
      legend:{show:!small,top:0,bottom:'auto',selected:keep?.legend?.[0]?.selected||{},textStyle:{color:fg},type:'scroll',pageTextStyle:{color:fg}},
      xAxis:{type:'category',data:series.rows.map(r=>r[0]),axisLine:{show:false},axisTick:{show:false},axisLabel:{color:fg,fontSize:10},boundaryGap:false},
      yAxis:{type:'value',scale:true,splitNumber:3,splitLine:{lineStyle:{color:grid,type:'dashed'}},axisLabel:{color:fg,fontSize:10}},
      dataZoom:small?[]:[{type:'slider',start:keep?.dataZoom?.[0]?.start??0,end:keep?.dataZoom?.[0]?.end??100,height:14,bottom:6,showDetail:false},{type:'inside',zoomOnMouseWheel:'ctrl'}],
      series:series.names.map((name,i)=>({name,type:'line',symbol:'none',lineStyle:{width:2},areaStyle:small?{opacity:.07}:undefined,
        data:series.rows.map(row=>row[i+1]??null)}))
    },{notMerge:true})
  }
  return {update,destroy(){chart?.dispose()}}
}
