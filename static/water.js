(()=>{
 const $=id=>document.getElementById(id),dlg=$('water'),msg=$('waterMsg'),bed=$('bedName'),mode=$('waterMode');
 const fields=['stage','adaptive','scenario','dayIndex','temp','humidity','rain','daily','auto','at','minutes','moisture','low','high'];
 const path=()=>'/api/v1/irrigation/'+encodeURIComponent(bed.value);
 let epoch=0,loaded=false,busy=false;
 async function api(suffix='',body){
  const r=await fetch(path()+suffix,body?{method:suffix==='/demo'?'PUT':'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{cache:'no-store'});
  const data=await r.json();
  if(!r.ok)throw Error(typeof data.detail==='string'?data.detail:'请核对输入参数');
  return data;
 }
 async function refresh(){
  if(busy)return;
  const id=++epoch,live=mode.value==='live';
  try{
   const {demo,ready,now,plans}=await api();
   if(id!==epoch)return;
   const r=demo.run,s=demo.settings;
   $('goWater').disabled=live?!ready:!!r;
   $('halt').disabled=live&&!ready;
   $('elapsed').hidden=live;
   if(live){
    $('waterState').textContent=ready?'现场 · 待核验':'现场控制已锁定';
    $('waterInfo').textContent=ready?'操作前请核实接线和现场情况':'待核实地块接线、网关回读和独立超时关阀。不会下发命令。';
    return;
   }
   $('waterState').textContent=r?'模拟灌溉中 · '+Math.max(0,Math.ceil(r.end-now))+' 秒':'模拟 · 已关阀';
   $('elapsed').value=r?(now-r.start)/r.durationSec:0;
   $('waterInfo').textContent='模拟含水量 '+plans[bed.value].moisture+' %VWC　'+(s.daily?'每天 '+s.at:'定时关闭')+'　智能'+(s.auto?'开启':'关闭');
   if(!loaded)for(const k of fields)$(k)[typeof s[k]==='boolean'?'checked':'value']=s[k];
   if(!loaded){$('adaptive').onchange();$('moisture').dataset.edited='';}
   if(!$('moisture').dataset.edited&&document.activeElement!==$('moisture'))$('moisture').value=plans[bed.value].moisture;
   advice(plans,demo,now);
   loaded=true;
   $('waterHistory').replaceChildren(...demo.logs.map(l=>{
    const row=document.createElement('div');
    row.textContent=new Date(l.time*1000).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'})+'　'+l.text;
    return row;
   }));
   if(!demo.logs.length)$('waterHistory').textContent='本地暂无记录';
  }catch(e){
   if(id!==epoch)return;
   $('waterState').textContent='连接中断 · 状态未知';$('goWater').disabled=true;
   $('waterInfo').textContent='等待重新连接，请核对现场状态';
  }
 }
 const cards=new Map();
 function selectCard(){
  for(const [name,btn] of cards){
   const pressed=String(name===bed.value);
   if(btn.getAttribute('aria-pressed')!==pressed)btn.setAttribute('aria-pressed',pressed);
  }
 }
 function change(){
  selectCard();
  previous='';
  window.dispatchEvent(new Event('irrigationchange'));
  $('analysisPanel').hidden=$('beds').hidden=mode.value==='live';
  $('layout').classList.toggle('live',mode.value==='live');
  epoch++;loaded=false;msg.textContent='';$('waterPw').value='';
  const live=mode.value==='live';
  $('pwRow').hidden=!live;$('demoRules').hidden=live;
  $('goWater').textContent=live?'确认现场灌溉':'开始模拟灌溉';
  $('waterState').textContent='读取中';$('waterInfo').textContent='';
  $('goWater').disabled=$('halt').disabled=true;
  $('waterHistory').replaceChildren();refresh();
 }
 bed.onchange=mode.onchange=change;
 dlg.querySelectorAll('[data-sec]').forEach(b=>b.onclick=()=>$('seconds').value=b.dataset.sec);
 async function submit(action){
  if(busy)return;
  const live=mode.value==='live',start=action==='/start';
  if(start&&(!$('seconds').value||!$('seconds').reportValidity()))return;
  if(live&&start&&!confirm('确认开启 '+bed.value+' 电磁阀 '+$('seconds').value+' 秒？'))return;
  const body=action==='/demo'?Object.fromEntries(fields.map(k=>[k,$(k).type==='checkbox'?$(k).checked:['at','stage','scenario'].includes(k)?$(k).value:+$(k).value])):
   {source:mode.value,reason:start?'手动启动':'紧急停灌',password:live?$('waterPw').value:'',idempotencyKey:crypto.randomUUID()};
  if(start)body.durationSec=+$('seconds').value;
  $('waterPw').value='';busy=true;const id=++epoch;
  bed.disabled=mode.disabled=true;msg.textContent='处理中…';
  try{
   const result=await api(action,body);
   if(id===epoch){
    $('wxNote').textContent='';loaded=false;
    msg.textContent=live?(result.data?.confirmed?'网关已确认，请核对现场':'尚未确认，请核对现场'):'模拟操作已记录';
   }
  }catch(e){if(id===epoch)msg.textContent=e.message}
  finally{busy=bed.disabled=mode.disabled=false;refresh()}
 }
 $('goWater').onclick=()=>submit('/start');
 $('halt').onclick=()=>submit('/stop');
 $('moisture').oninput=()=>$('moisture').dataset.edited='1';
 $('rules').onsubmit=e=>{e.preventDefault();submit('/demo')};
 $('removePlan').onclick=()=>{$('daily').checked=false;$('rules').requestSubmit()};
 const query=new URLSearchParams(location.search);
 $('strategyLink').href='/strategy.html'+location.search;
 if([...bed.options].some(o=>o.value===query.get('bed')))bed.value=query.get('bed');
 const charts={},labels=['当前','次日不灌','次日灌后估计'];
 const chartSize=new ResizeObserver(entries=>{for(const {target} of entries)if(target.clientWidth)charts[target.id]?.resize()});
 function plot(id,names,values){
  if(!charts[id])chartSize.observe($(id));
  const chart=charts[id]??=echarts.init($(id));
  chart.resize();
  chart.setOption({animation:false,grid:{left:40,right:22,bottom:32,top:30},xAxis:{type:'category',data:names,axisLabel:{color:'#b4d4cf'}},
   yAxis:{type:'value',axisLabel:{color:'#a3c0bb'},splitLine:{lineStyle:{color:'#ffffff16'}}},
   series:[{type:'bar',data:values,barMaxWidth:56,itemStyle:{borderRadius:[6,6,0,0],color:p=>['#70c4e0','#efbd75','#65ebbf'][p.dataIndex]},label:{show:true,position:'top',color:'#effffa',formatter:'{c}%'}}]},true);
 }
 window.addEventListener('resize',()=>Object.values(charts).forEach(c=>c.resize()));
 let previous='';
 function advice(plans,d,now){
  const p=plans[bed.value],s=d.settings,h=d.history||[];
  const fingerprint=JSON.stringify([bed.value,plans,h,s,!!d.run,Math.max(0,Math.ceil((d.last+3600-now)/60))]);
  if(previous===fingerprint)return;
  previous=fingerprint;
  for(const [name,v] of Object.entries(plans)){
   let btn=cards.get(name);
   if(!btn){
    btn=document.createElement('button');
    btn.type='button';
    btn.append(document.createElement('b'),document.createTextNode(''));
    btn.onclick=()=>{if(!busy&&bed.value!==name){bed.value=name;change()}};
    cards.set(name,btn);
    $('beds').append(btn);
   }
   const title=name+' · '+v.moisture+'%';
   const detail=(v.active?'灌溉中':v.reason)+(v.auto?' · 托管':'');
   if(btn.firstChild.textContent!==title)btn.firstChild.textContent=title;
   if(btn.lastChild.data!==detail)btn.lastChild.data=detail;
  }
  selectCard();
  const wait=Math.ceil((d.last+3600-now)/60);
  $('recommend').textContent=d.run?'灌溉执行中':p.seconds?'建议灌溉 '+p.seconds+' 秒 · '+(p.seconds/30).toFixed(1)+' L':'暂不灌溉';
  $('why').textContent=bed.value+' · '+s.stage+' · '+p.reason+'。启动线 '+p.low+'%，目标 '+p.target+'%，上限 '+s.high+'%。'+(s.auto&&wait>0&&!d.run?'托管冷却约 '+wait+' 分钟。':'');
  $('basis').textContent=s.temp+' °C · 湿度 '+s.humidity+'% · 24h 降水 '+s.rain+' mm。历史样本 '+p.date+' · '+s.scenario+' 区 '+p.model+' 变化 '+p.delta+'，蒸散 −'+p.loss+'，降雨 +'+p.rain+'（百分点）。每升预计提升 '+p.gain+' 个百分点。';
  plot('balance',labels,[p.moisture,p.future,+Math.min(100,p.future+p.seconds/30*p.gain).toFixed(2)]);
  $('applyTime').disabled=!p.seconds||!!d.run;
  $('applyTime').onclick=()=>{$('seconds').value=p.seconds;msg.textContent='已填入建议时长，点击开始模拟灌溉执行'};
  const last=h.at(-1),total=h.reduce((a,x)=>a+x.litres,0);
  $('effect').textContent=last?h.length+' 次 · 合计 '+total.toFixed(2)+' L · 上次含水量 '+last.before.toFixed(2)+'% → '+last.after.toFixed(2)+'%（模拟）':'完成一次模拟灌溉后，在这里对比前后含水量。';
  const managed=h.filter(x=>['当前缺水','次日预计缺水'].includes(x.reason));
  if(managed.length){
   const baseline=managed.reduce((a,x)=>a+x.baseline,0);
   const used=managed.reduce((a,x)=>a+x.litres,0);
   $('effect').textContent+=' · 托管较每次运行满设定时长少用 '+(baseline-used).toFixed(2)+' L（模拟，含提前停灌）';
  }
  $('trend').hidden=!last;
  if(last)plot('trend',['灌溉前','灌溉后'],[last.before,last.after].map(v=>+v.toFixed(2)));
 }
 $('adaptive').onchange=()=>$('low').disabled=$('adaptive').checked;
 change();
 setInterval(refresh,1000);
})();
