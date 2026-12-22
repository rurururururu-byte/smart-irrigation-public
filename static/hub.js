(() => {
const $=id=>document.getElementById(id), query=new URLSearchParams(location.search);
const page=location.pathname.includes('alerts')?'alerts':location.pathname.includes('decision')?'decision':'overview';
const name={alerts:'异常告警中心',decision:'智能决策建议',overview:'综合驾驶舱'}[page];
$('heading').textContent=name;document.title=name+' · 智慧农业';
for(const id of ['overview','decision','alerts'])$(id).hidden=id!==page;
const time=t=>[Math.floor(t/60),t%60].map(n=>String(n).padStart(2,'0')).join(':');
const pct=x=>x==null?'缺测':(100*x).toFixed(2)+'%';
const table=(heads,rows)=>'<div class="scroll"><table><thead><tr>'+heads.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
let data,chart,timer,shown=[],lastZone;
const get=(f,z,p)=>data.find(x=>x.id===[f,z,p].join('/'));
const abnormal=r=>r.locked||r.quality!=='有效'||r.fault!=='正常';
function events(run){
 const list=[];let current;
 for(const r of run.rows){
  if(abnormal(r)){
   if(!current){
    current={fault:run.id.split('/')[0],start:r.t,focus:r.t,state:'待核验',reason:r.reason};
    list.push(current);
   }
   if(r.quality==='疑似漂移'&&current.reason!=='疑似漂移'){current.reason=r.quality;current.focus=r.t}
   if(r.fault==='重复回执')current.state='已忽略';
  }else if(current){
   if(current.state!=='已忽略'){current.end=r.t;current.state='已恢复'}
   current=null;
  }
 }
 return list;
}
function advise(r){
 if(r.locked)return ['暂停操作，核验回执','执行结果未知。先核对阀门位置与流量，避免重复下发。'];
 if(r.quality!=='有效')return ['暂停灌溉，复核读数',r.quality+'。检查探头和参考值，恢复有效后重新累计低墒次数。'];
 if(['低温','断电','离线'].includes(r.fault))return ['保持保护状态','检查'+r.fault+'原因，确认环境与设备恢复后再评估。'];
 if(r.action==='关闭')return ['结束本轮灌溉','本轮已确认 '+r.litres+' L。下一轮重新判断墒情。'];
 if(r.active)return [r.action==='开启'?'满足模拟开启条件':'本轮模拟灌溉中','监测停止阈值、时长上限和异常信号。'+(r.fault==='重复回执'?'重复回执已忽略。':'')];
 if(r.t===1440)return ['回放结束','请重新选择回放时间。'];
 return r.v<r.limit?['等待连续低墒','还需 '+(3-r.count)+' 次连续有效低值。']:['暂不灌溉','当前测值未低于启动线，继续观察。'];
}
const load=async url=>{const res=await fetch(url);if(!res.ok)throw Error(res.status);return res.json()};
async function past(z){
 lastZone=z;$('past').textContent='读取历史数据…';
 try{
 const [a,b,models]=await Promise.all(['soil','soil_c'].map(m=>load('/api/history?zone='+z+'&metric='+m)).concat(load('/forecast.json')));
 if(lastZone!==z)return;
 const x=models.find(r=>r.zone===z),m=x.models[x.selected],h=a.points.at(-1);
 $('past').innerHTML=z+' 区 · '+h[0]+'　湿度 '+h[1].toFixed(2)+' %RH　土温 '+b.points.at(-1)[1].toFixed(2)+' °C　<a href="/history.html?zone='+z+'">历史曲线 →</a><br>测试期末预测 '+m.predicted.at(-1).toFixed(2)+' %RH　'+m.name+' · 测试 MAE '+m.mae.toFixed(4)+'　<a href="/training.html?zone='+z+'">模型对照 →</a><br><small>历史评估仅供巡检参考，%RH 不参与仿真阈值判断。</small>';
 }catch{if(lastZone===z)$('past').textContent='历史数据暂不可用，请检查历史库和离线模型。'}
}
function render(){
 const z=$('zone').value,f=$('fault').value,p=$('policy').value,n=+$('step').value;
 const run=get(f,z,p),r=run.rows[n],q={zone:z,fault:f,policy:p,step:n};
 const url=(path,extra={})=>path+'?'+new URLSearchParams({...q,...extra});
 chooseZone(z);
 for(const a of document.querySelectorAll('.ag-links a'))if(['/','/decision.html','/alerts.html','/lab.html'].includes(a.pathname))a.href=url(a.pathname);
 history.replaceState(null,'',url(location.pathname));
 $('lab').href=url('/lab.html');$('more').href=url('/decision.html');$('center').href=url('/alerts.html');
 $('clock').textContent=time(r.t);
 const [headline,advice]=advise(r);
 const status=x=>x.locked?'锁定待查':x.active?'模拟开启':'已关闭';
 const quality=x=>x.locked?'回执未知':x.quality!=='有效'?x.quality:x.fault!=='正常'?x.fault:'有效';
 const sum=x=>x.rows.slice(0,n+1).reduce((v,b)=>v+(b.litres??0),0);
 if(page==='overview'){
 if(lastZone!==z)past(z);
 const zones=[...'ABC'].map(k=>get(f,k,p)),bad=zones.filter(x=>abnormal(x.rows[n]));
 $('metrics').innerHTML=[['土壤体积含水率',pct(r.v),z+' 区 · '+quality(r)],['模拟温度',r.temp==null?'缺测':r.temp+' °C',r.stage],['三区累计确认水量',zones.reduce((a,x)=>a+sum(x),0)+' L','截至 '+time(r.t)+' · 未知量除外'],['当前异常分区',bad.length+' / 3',f+'场景 · '+p]].map(([k,v,t])=>'<div class="card"><small>'+k+'</small><b>'+v+'</b><small>'+t+'</small></div>').join('');
 $('summary').innerHTML='<h3>'+headline+'</h3><p>'+r.reason+' · '+status(r)+'</p><p>启动线 '+pct(r.limit)+'　连续低墒 '+r.count+' 次</p><p>'+advice+'</p>';
 $('zones').innerHTML=table(['分区','墒情','状态','质量','累计确认'],zones.map((x,i)=>{const b=x.rows[n],k='ABC'[i];return ['<a href="'+url('/',{zone:k})+'">'+k+' 区 ↗</a>',pct(b.v),status(b),quality(b),sum(x)+' L']}));
 $('brief').innerHTML=bad.map(x=>'<p class="warn">'+x.id.split('/')[1]+' 区 · '+x.rows[n].reason+'</p>').join('')||'<p>此刻三区均无异常。</p><a href="'+url('/',{fault:'漂移',zone:'A',step:4})+'">演示 A 区漂移告警 →</a>';
 chart.setOption({animation:false,grid:{left:42,right:22,top:17,bottom:30},tooltip:{trigger:'axis'},xAxis:{type:'category',data:run.rows.map(b=>time(b.t)),axisLabel:{interval:35,hideOverlap:true}},yAxis:{type:'value',scale:true},series:['v','limit'].map((key,i)=>({type:'line',showSymbol:false,name:i?'启动线':'墒情',data:run.rows.map(b=>b[key]==null?null:+(100*b[key]).toFixed(2)),color:i?'#cd7c2b':'#137c68',lineStyle:{type:i?'dashed':'solid'},areaStyle:i?undefined:{opacity:.09},markLine:i?undefined:{symbol:'none',label:{show:false},data:[{xAxis:n}]}}))});
 }else if(page==='decision'){
 $('details').innerHTML='<small>'+z+' 区 · '+time(r.t)+' · '+r.stage+' · '+status(r)+'</small><h3>'+headline+'</h3><p>'+advice+'</p>'+table(['判断环节','当前证据','规则'],[['安全检查',quality(r),'异常优先处理，回执未知时锁定'],['启动条件',pct(r.v)+' / 启动线 '+pct(r.limit),'连续 3 次严格低于启动线'],['连续计数',r.count+' 次','每 10 分钟采样一次'],['停止条件',r.reason,'达到 28% 或满 '+(p==='短脉冲'?10:20)+' 分钟，异常保护优先']])+'<p>建议来自当前仿真记录。历史预测仅供巡检，不参与阀门控制。</p>';
 $('compare').innerHTML=table(['策略','确认量','低于 18%','回执未知','期末墒情'],[...$('policy').options].map(o=>{const x=get(f,z,o.value);return [o.value+(o.value===p?' · 当前':''),x.litres+' L',x.deficit_min+' 分钟',x.unknown+' 次',x.end_pct+'%']}));
 }else{
 $('clock').textContent=time(r.t)+' · '+quality(r);
 const list=data.filter(x=>x.id.endsWith('/'+z+'/'+p)&&($('scope').selectedIndex===0||x===run)).flatMap(events).sort((a,b)=>a.start-b.start);
 shown=list.filter(e=>!$('state').selectedIndex||e.state===$('state').value);
 $('totals').textContent=z+' 区 · '+p+' · 共 '+list.length+' 条，筛选后 '+shown.length+' 条。全日记录包含当前时刻之后的事件。';
 $('export').disabled=!shown.length;
 $('records').innerHTML=shown.length?table(['场景','首次异常','恢复','结果','原因','定位'],shown.map(e=>[e.fault,time(e.start),e.end?time(e.end):'—',e.state,e.reason,['decision','lab'].map((k,i)=>'<a href="'+url('/'+k+'.html',{fault:e.fault,step:e.focus/10})+'">'+(i?'回放':'建议')+' '+time(e.focus)+'</a>').join('　')])):'<p>当前筛选没有记录，可切换到全部场景或其他分区。</p>';
 }
}
function stop(){clearInterval(timer);timer=null;$('play').textContent='播放'}
function seek(n){stop();$('step').value=n;render()}
$('export').onclick=()=>{
 const csv=['分区,策略,场景,首次异常,恢复,状态,原因',...shown.map(e=>[$('zone').value,$('policy').value,e.fault,time(e.start),e.end?time(e.end):'',e.state,e.reason].join(','))].join('\r\n');
 const a=document.createElement('a');a.download='仿真告警.csv';a.href=URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
load('/lab.json?v=drift1').then(d=>{
 data=d;
 ['fault','zone','policy'].forEach((key,i)=>{
 const sel=$(key);for(const v of new Set(d.map(x=>x.id.split('/')[i])))sel.add(new Option(v,v));
 if([...sel.options].some(o=>o.value===query.get(key)))sel.value=query.get(key);
 });
 $('step').value=/^\d+$/.test(query.get('step'))?query.get('step'):2;
 $('content').hidden=false;
 if(page==='overview'){
 chart=echarts.init($('trend'));window.addEventListener('resize',()=>chart.resize());
 chart.getZr().on('click',e=>{const pt=[e.offsetX,e.offsetY];if(chart.containPixel('grid',pt))seek(chart.convertFromPixel({seriesIndex:0},pt)[0])});
 }
 for(const sel of document.querySelectorAll('select'))sel.onchange=()=>seek($('step').value);
 $('reset').onclick=()=>seek(0);$('step').oninput=()=>seek($('step').value);
 $('play').onclick=()=>{if(timer)return stop();if(+$('step').value===144)seek(0);$('play').textContent='暂停';timer=setInterval(()=>{$('step').stepUp();render();if(+$('step').value===144)stop()},700)};
 render();$('loading').hidden=true;
}).catch(err=>{console.error(err);$('content').hidden=true;$('loading').textContent='原型加载失败，请确认已生成完整的 lab.json 后刷新。'});
})();
