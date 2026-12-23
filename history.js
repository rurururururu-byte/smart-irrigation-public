const $=id=>document.getElementById(id)
const fields={
 soil:['土壤湿度','%RH'], soil_c:['土壤温度','°C'], air:['空气温度','°C'],
 rh:['空气湿度','%RH'],co2:['二氧化碳','ppm'], meter:['水表读数','原始值'],gdd:['生长度日','GDD']
}
for(const [key,[name]] of Object.entries(fields)) $('metric').add(new Option(name,key))
const chart=echarts.init($('chart'),'agriculture')
const buttons=[...$('zones').children]
let zone=farmZone, generation=0
buttons.forEach(b=>b.onclick=()=>{zone=b.textContent[0];load()})
$('metric').onchange=$('day').onchange=load
$('all').onclick=()=>{$('day').value=''; load()}
window.onresize=()=>chart.resize()
const fmt=v=>Number(v.toFixed(3)).toLocaleString('zh-CN',{maximumFractionDigits:3})
async function load(){
 chooseZone(zone)
 const token=++generation, metric=$('metric').value,day=$('day').value
 const meter=metric==='meter', [name,unit]=fields[metric]
 buttons.forEach(b=>b.setAttribute('aria-pressed',b.textContent[0]===zone))
 chart.clear();chart.off('click')
 for(const id of ['heading','scope','stats','hint']) $(id).textContent=''
 $('warn').textContent='正在读取历史库…'
 try{
  const response=await readStatic('/smart-irrigation-public/api/history?'+new URLSearchParams({zone,metric,...(day?{day}:{})}))
  const data=await response.json()
  if(token!==generation)return
  if(!response.ok)throw Error(typeof data.detail==='string'?data.detail:'请选择试验范围内的日期')
  const values=data.points.map(p=>p[1]).filter(v=>v!==null)
  if(!values.length)throw Error('该时段没有有效读数，请选择其他日期。')
  const mode=metric==='gdd'?'每日记录':day?'原始采样':meter?'每日末次读数':'日均值'
  $('heading').textContent=name+' · '+unit
  $('scope').textContent=(data.scope==='shared'?'三区共享':zone+' 区')+'　/　'+mode
  const cards=[['有效原始读数',data.count],['曲线最低值',Math.min(...values)],['曲线最高值',Math.max(...values)],['曲线末值',values.at(-1)]]
  $('stats').innerHTML=cards.map(([label,v])=>'<div>'+label+'<strong>'+fmt(v)+'</strong></div>').join('')
  const time=s=>Date.parse(s+(day?'': 'T00:00:00')+'Z')
  const points=[]
  let prev=null
  for(const [s,v,n] of data.points){
   const t=time(s)
   if(prev!==null && t-prev>(day?1200000:86400000))points.push([(prev+t)/2,null])
   points.push([t,v,s,n]);prev=t
  }
  const color=meter?'#88c6ff':'#68edc5'
  chart.setOption({animation:false,useUTC:true,grid:{left:58,right:32,top:32,bottom:62},
   tooltip:{trigger:'axis',confine:true,formatter:params=>{
    const p=params[0]?.data
    return p?.[2]?p[2].replace('T',' ')+'<br>'+name+'　'+(p[1]===null?'缺测':fmt(p[1])+' '+unit)+'<br>有效读数　'+p[3]:'缺测'
   }},
   xAxis:{type:'time',axisLabel:{hideOverlap:true,formatter:day?'{HH}:{mm}':'{MM}/{dd}'}},
   yAxis:{type:'value',scale:true,splitLine:{lineStyle:{color:'#2b4951'}}},
   dataZoom:[{type:'inside',zoomOnMouseWheel:'ctrl'},{height:16,bottom:6,borderColor:'transparent',fillerColor:'#82bca844'}],
   series:[{type:'line',data:points,showSymbol:!day||values.length<10,symbol:'circle',symbolSize:6,
    color,lineStyle:{width:2},areaStyle:{opacity:.08},connectNulls:false}]},true)
  if(!day)chart.on('click',p=>{if(p.data?.[2]){$('day').value=p.data[2];load()}})
  $('hint').textContent=(metric==='gdd'?'积温每天记录一次，单日仅有一个数据点。':day?'采样间隔超过 20 分钟时断线。':'点击曲线上的圆点查看单日记录。')+
   (meter?' 水表仅展示原始表值，未换算用水量。':metric==='soil'?' 湿度沿用数据集标注，不能直接套用模拟灌溉阈值。':'')
  $('warn').textContent=data.zeros?.length?
   '待核实：'+data.zeros.map(s=>s.replace('T',' ')).join('、')+' 的土壤湿度为 0，保留原值并计入日均。':
   data.falls.length?'检测到 '+data.falls.length+' 次水表回落：'+data.falls.map(s=>s.replace('T',' ')).join('、'):''
 }catch(e){if(token===generation)$('warn').textContent=e.message}
}
load()
