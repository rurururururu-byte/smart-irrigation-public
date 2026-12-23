(()=>{
 const get=id=>document.getElementById(id);
 const state=get('soilState'),box=get('soilValues'),graph=get('soilChart'),note=get('soilAdvice');
 const time=t=>new Date(t*1000).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false});
 let mode='live',seq=0;
 const charts=new Map();
 const bed=()=>get('bedName')?.value||get('focusZone')?.textContent.trim()||'桑树示范区';
 let since=0,pending=false;
 const observer=new ResizeObserver(entries=>{for(const {target} of entries)echarts.getInstanceByDom(target)?.resize()});
 const colors=['#80f2bb','#ffca79','#bbaaff','#6bdcff','#ffac93','#78baff','#ffdf76','#94eddf'];
 function clearCharts(){
  observer.disconnect();for(const chart of charts.values())chart.dispose();
  charts.clear();graph.replaceChildren();graph.hidden=true;box.hidden=true;
 }
 function draw(d){
  const keys=Object.keys(d.points).filter(k=>d.history.some(([,v])=>Number.isFinite(v[k])));
  if([...charts.keys()].join()!==keys.join())clearCharts();
  graph.hidden=box.hidden=!keys.length;
  for(const k of keys){
   if(!charts.has(k)){
    const el=document.createElement('div');graph.append(el);
    observer.observe(el);
   }
  }
  keys.forEach((k,i)=>{
   if(!charts.has(k))charts.set(k,echarts.init(graph.children[i]));
   const chart=charts.get(k),[name,unit]=d.points[k],data=[];
   for(const [t,v] of d.history){
    if(data.length&&t*1000-data.at(-1)[0]>90000)data.push([t*1000-1,null]);
    data.push([t*1000,v[k]??null]);
   }
   const color=colors[i%colors.length],value=d.values[k]??'—';
   const clock=t=>new Date(t).toLocaleTimeString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false});
   chart.getDom().setAttribute('aria-label',name+' '+value+' '+unit);
   const pad=mode==='demo' ? .05 : null;
   chart.setOption({
    animationDuration:0,animationDurationUpdate:0,
    title:{left:6,top:4,text:name+'   {v|'+value+' '+unit+'}',textStyle:{color:'#defff3',fontSize:13,rich:{v:{fontSize:15,color,fontWeight:600}}}},
    tooltip:{trigger:'axis',renderMode:'richText',confine:true,valueFormatter:v=>v==null?'缺测':v+' '+unit},
    grid:{top:38,left:8,right:34,bottom:6,containLabel:true},
    xAxis:{type:'time',min:mode==='demo'?data[0][0]:'dataMin',max:mode==='demo'?Math.max(data[0][0]+30000,d.ts*1000):'dataMax',splitNumber:chart.getWidth()<440?2:4,axisLabel:{color:'#bde3db',formatter:clock,hideOverlap:true,showMaxLabel:false},axisPointer:{label:{formatter:p=>time(p.value/1000)}}},
    yAxis:{type:'value',scale:true,min:pad?({min})=>Math.floor((min-pad)*100)/100:null,max:pad?({max})=>Math.ceil((max+pad)*100)/100:null,splitNumber:2,axisLabel:{color:'#bde3db',formatter:v=>+v.toFixed(3)},splitLine:{lineStyle:{color:'#ffffff22'}}},
    series:[{name,type:'line',data,showSymbol:true,symbolSize:(_,p)=>p.dataIndex===data.length-1?6:0,color,connectNulls:false,areaStyle:{opacity:.09}}]});
  });
 }
 async function update(source){
  const token=++seq;
  pending=true;
  const zone=bed();
  get('soilSource').hidden=source!=='demo';
  if(mode!==source)since=0;

  if(mode!==source){
   clearCharts();note.textContent='';state.textContent='正在切换…';
  }
  mode=source;
  get('soilDemo').setAttribute('aria-pressed',String(mode==='demo'));
  get('soilLive').setAttribute('aria-pressed',String(mode==='live'));
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);
  try{
   const res=await fetch('/api/sensors?source='+source+(source==='demo'?'&zone='+encodeURIComponent(zone):''),{cache:'no-store',signal:controller.signal});
   if(!res.ok)throw Error();
   const d=await res.json();
   if(token!==seq)return;

   if(source==='demo'){
    if(!since)since=d.ts-5;
    d.history=d.history.filter(([t])=>t>=since);
    state.textContent=d.plot+' · 模拟 · '+time(d.ts).slice(-8)+' 北京时间 · 每秒更新 · 环境 60 倍速';
    note.textContent=d.advice;
   }else{
    state.textContent=d.ts?[d.plot,d.status,time(d.ts)+' 北京时间','每 30 秒刷新'].join(' · '):'现场网关未接入，可切换到模拟演示';
    note.textContent=d.ts?d.advice+' · 自动联动已锁定':'';
   }
   draw(d);
  }catch{
   if(token!==seq)return;
   state.textContent='采集服务不可用，等待重连';clearCharts();note.textContent='暂停判断';
  }finally{clearTimeout(timer);if(token===seq)pending=false}
 }
 get('soilLive').onclick=()=>update('live');
 get('soilDemo').onclick=()=>update('demo');
 window.addEventListener('resize',()=>charts.forEach(chart=>chart.resize()));
 const follow=()=>update(get('waterMode')?.value==='demo'?'demo':'live');
 window.addEventListener('irrigationchange',follow);
 follow();
 setInterval(()=>{if(!pending&&mode==='demo')update(mode)},1000);
 setInterval(()=>{if(!pending&&mode==='live')update(mode)},30000);
})();
