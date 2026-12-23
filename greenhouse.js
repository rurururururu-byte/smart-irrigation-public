(() => {
'use strict';
const $=id=>document.getElementById(id),params=new URLSearchParams(location.search);
const devices=['通风风机','水帘风机','遮阳帘','补光灯','滴灌系统'];

const time=n=>[Math.floor(n/6),n%6*10].map(v=>String(v).padStart(2,'0')).join(':');
const pct=v=>v==null?'缺测':(100*v).toFixed(2)+'%';
const row=(a,b)=>`<div class="row"><small>${a}</small><b>${b}</b></div>`;
const nav=document.querySelector('.ag-work');
nav.querySelector('.ag-links a').setAttribute('aria-current','page');
const zone=farmZone;
const houses={
 A:{crop:'番茄',scene:'番茄栽培区',positions:[[18,42],[84,49],[70,23],[42,38],[52,80]],
    checks:['检查幼苗叶色与滴头出水。','检查花序、通风与授粉情况。','观察果实着色，记录裂果情况。']},
 B:{crop:'甜椒',scene:'甜椒高架栽培区',positions:[[91,39],[17,40],[28,22],[51,23],[63,84]],
    checks:['检查幼苗叶色与种植槽供水。','查看花朵与坐果情况，检查遮阳帘。','观察甜椒转色与果面日灼，检查支架。']},
 C:{crop:'马铃薯',scene:'马铃薯垄作区',positions:[[24,42],[88,42],[70,20],[40,19],[55,80]],
    checks:['检查垄面出苗是否均匀。','观察叶面斑点，检查垄间积水。','检查垄土覆盖与滴灌均匀性。']}
};
const {crop,scene,positions,checks}=houses[zone];
document.body.dataset.zone=zone;
$('sceneName').textContent=scene;
$('picture').style.setProperty('--house-photo','url("/smart-irrigation-public/house-'+zone.toLowerCase()+'.jpg")');
$('picture').setAttribute('role','group');
$('picture').setAttribute('aria-label',scene+'设备');
const mobile=matchMedia('(max-width:660px)');
function locatePins(){
 const narrow={A:[[16,47],[84,52],[68,27],[40,27],[50,82]],B:[[85,49],[15,50],[27,23],[57,24],[61,85]],C:[[17,51],[85,51],[70,24],[38,24],[53,81]]};
 const layout=mobile.matches?narrow[zone]:positions;
 layout.forEach(([x,y],i)=>{
  const pin=$('device'+i);
  pin.style.left=x+'%';
  pin.style.top='max('+(mobile.matches?'47px':'36px')+', calc('+y+'% - '+(mobile.matches?9:17)+'px))';
 });
}
document.title=zone+' 区'+crop+'温室 · 智慧农业';
document.querySelector('h1').innerHTML='智慧温室 '+zone+' 区 <span>'+crop+'种植环境调控</span>';
$('leaf').search=document.querySelector('footer a').search='?zone='+zone;
const origin=new URLSearchParams(params);
if(['A','B','C'].includes(origin.get('fromZone')))origin.set('zone',origin.get('fromZone'));
origin.delete('fromZone');
$('back').href='/smart-irrigation-public/?'+origin;
$('parkLink').href='/smart-irrigation-public/park.html?zone='+zone;
let data,run,chart,timer,mode='climate',selected=-1,commands=[],seen=new Set();
const step=()=>+$('step').value;
const offline=r=>['离线','断电'].includes(r.fault);
const unsafe=r=>offline(r)||r.locked||r.quality!=='有效'||r.fault==='低温';
const actionAt=(k,n)=>commands.findLast(c=>c.k===k&&c.n<=n)?.value??null;
function sample(r,n){
 // Local environmental scenarios. The original soil trace and confirmed water remain immutable.
 const sun=Math.max(0,Math.sin((n/6-6)*Math.PI/12));
 const auto=[sun>.55?65:20,sun>.84?55:0,sun>.7?45:0,sun<.25&&n>=33&&n<114?70:0,100];
 const values=auto.map((v,k)=>offline(r)?0:actionAt(k,n)??v);
 const [fan,pad,shade,lamp]=values;
 const active=r.active&&!unsafe(r)&&values[4]>0;
 const temp=r.fault==='低温'?1:21+13*sun-fan*.036-pad*.038-shade*.019+lamp*.008;
 const humidity=78-17*sun-fan*.04+pad*.12+(active?2:0);
 return {values,active,temp,humidity,light:Math.round(sun*43000*(1-shade/100)+lamp*85),
 co2:Math.round(515-95*sun-fan*.54)};
}
function change(k,value){
 const n=step();
 commands=commands.filter(c=>c.k!==k||c.n<n);
 commands.push({k,n,value});render();
}
function stop(){clearInterval(timer);timer=null;$('play').textContent='播放'}
function focus(k){
 selected=k;
 devices.forEach((_,i)=>$('device'+i).setAttribute('aria-pressed',i===k));
 document.querySelectorAll('.device').forEach((d,i)=>d.classList.toggle('selected',i===k));
 $('tip').textContent=devices[k]+' · '+['提高风速可降低温度和湿度。','水帘降温同时增加湿度。','展开遮阳帘可减少入射光照。','提高亮度可增加温室光照。','暂停只作用于本页，恢复自动后仍需满足原策略与保护条件。'][k];
}
devices.forEach((name,k)=>{
 const pin=document.createElement('button');
 pin.className='tagPin';pin.id='device'+k;pin.setAttribute('aria-pressed','false');
 pin.onclick=()=>{stop();focus(k);$('ctrl'+k).focus({preventScroll:true});$('box'+k).scrollIntoView({block:'nearest'})};
 $('pins').append(pin);
 const d=document.createElement('div');d.className='device';d.id='box'+k;
 d.innerHTML=`<div class="deviceTop"><b>${name}</b><button id="auto${k}" aria-label="${name}恢复自动"></button></div><output id="out${k}"></output>`+
 (k<4?`<input type="range" min="0" max="100" step="5" id="ctrl${k}" aria-label="${name}百分比">`:'<button id="ctrl4">暂停滴灌</button>');
 $('controls').append(d);
 $('auto'+k).onclick=()=>{stop();focus(k);change(k,null)};
 const control=$('ctrl'+k);control.onfocus=()=>focus(k);
 if(k<4)control.oninput=()=>{stop();focus(k);change(k,+control.value)};
 else control.onclick=()=>{stop();focus(k);change(4,actionAt(4,step())===0?null:0)};
});
locatePins();
mobile.addEventListener('change',locatePins);
const historyCache=new Map();
async function historical(){
 const days=+$('period').value;
 const keys=mode==='soil'?['soil']:['air','rh'];
 const key=keys.join(',');
 const note=$('source');
 note.hidden=false;note.textContent='正在读取帕尔马历史库…';chart.clear();
 try{
  if(!historyCache.has(key))historyCache.set(key,Promise.all(keys.map(async metric=>{
   const res=await readStatic('/smart-irrigation-public/api/history?zone='+zone+'&metric='+metric);
   if(!res.ok)throw Error(res.status);
   return (await res.json()).points;
  })));
  const lists=await historyCache.get(key);
  if(days!==+$('period').value||key!==(mode==='soil'?'soil':'air,rh'))return;
  const dates=lists[0].slice(-days).map(x=>x[0]);
  note.textContent='帕尔马 · '+(mode==='soil'?zone+' 区土壤':'园区共享气象')+' · '+dates[0]+' 至 '+dates.at(-1);
  chart.setOption({animation:false,textStyle:{color:'#abc9cc'},tooltip:{trigger:'axis',confine:true},legend:{textStyle:{color:'#bdd9da'}},
   grid:{top:30,left:42,right:39,bottom:22},xAxis:{type:'category',data:dates,axisLabel:{formatter:v=>v.slice(5)}},
   yAxis:keys.map((_,i)=>({type:'value',scale:true,splitNumber:3,splitLine:{show:!i,lineStyle:{color:'#274449'}}})),
   series:lists.map((list,i)=>{
    const byDay=new Map(list);
    return {type:'line',name:mode==='soil'?'土壤湿度 %RH':i?'空气湿度 %RH':'气温 °C',color:i||mode==='soil'?'#6de4cb':'#ffb46b',yAxisIndex:i,data:dates.map(d=>byDay.get(d)??null)};
   })},true);
 }catch{
  historyCache.delete(key);
  if(days===+$('period').value&&key===(mode==='soil'?'soil':'air,rh'))note.textContent='历史数据暂不可用，请检查历史库。';
 }
}
function plot(frames,n){
 if(+$('period').value)return;
 $('source').hidden=true;
 const make=(name,unit,color,values,index=0)=>({name:name+' '+unit,type:'line',yAxisIndex:index,showSymbol:false,color,data:values.map(v=>v==null?null:+v.toFixed(2)),lineStyle:{width:2},areaStyle:{opacity:.09}});
 const series=mode==='climate'?[make('温度','°C','#ffb46b',frames.map((x,i)=>offline(run.rows[i])?null:x.temp)),make('湿度','%','#6de4cb',frames.map((x,i)=>offline(run.rows[i])?null:x.humidity),1)]:
 mode==='soil'?[make('含水率','%','#5fe5bf',run.rows.map(r=>offline(r)||r.v==null?null:r.v*100)),make('启动线','%','#f5b76d',run.rows.map(r=>r.limit*100))]:
 [make('光照','lux','#f8c36f',frames.map((x,i)=>offline(run.rows[i])?null:x.light))];
 series[0].markLine={symbol:'none',label:{show:false},data:[{xAxis:n}]};
 chart.setOption({animation:false,legend:{textStyle:{color:'#b9d6d6'},top:0},tooltip:{trigger:'axis',confine:true},
 grid:{left:47,top:33,bottom:22,right:mode==='climate'?40:24},textStyle:{color:'#abc9cc'},
 xAxis:{type:'category',boundaryGap:false,data:frames.map((_,i)=>time(i)),axisLabel:{interval:35,hideOverlap:true}},
 yAxis:Array.from({length:mode==='climate'?2:1},(_,i)=>({type:'value',scale:true,splitNumber:3,splitLine:{show:!i,lineStyle:{color:'#274449'}}})),series},true);
}
function render(){
 const n=step(),r=run.rows[n],frames=run.rows.map(sample),s=frames[n],fault=$('fault').value;
 const q='?'+new URLSearchParams({zone,policy:$('policy').value,fault,step:n});
 history.replaceState(null,'',location.pathname+q);
 for(const link of nav.querySelectorAll('a'))link.search=q;
 $('alerts').href='/smart-irrigation-public/alerts.html'+q;$('decision').href='/smart-irrigation-public/strategy.html'+q;$('lab').href='/smart-irrigation-public/lab.html'+q;
 $('clock').textContent=time(n);
 const amount=run.rows.slice(0,n+1).reduce((a,b)=>a+(b.litres??0),0);
 $('gauges').innerHTML=[['空气温度',s.temp.toFixed(1),'°C',45],['空气湿度',s.humidity.toFixed(1),'%',100],['CO₂ 浓度',s.co2,'ppm',1000],['光照强度',s.light,'lux',50000],['土壤含水率',r.v==null?'—':(r.v*100).toFixed(2),'%',100],['回放确认量',amount,'L',Math.max(1,run.litres)]].map(([label,v,u,max],i)=>{
 const value=offline(r)&&i<5?'—':v;
 return `<div class="gauge"><small>${label}</small><i style="--angle:${Math.min(180,(+value||0)*180/max)}deg;--tone:${['#f6b473','#68ebca','#8ad6fb','#f7cd74','#66e7ba','#9dd8ef'][i]}"></i><strong>${value}<small>${u}</small></strong></div>`;
 }).join('');
 devices.forEach((name,k)=>{
 const manual=actionAt(k,n)!==null;
 const label=offline(r)?r.fault:k===4?(unsafe(r)?'保护中':manual?'已暂停':s.active?'开启':'关闭'):s.values[k]?s.values[k]+'%':'关闭';
 $('device'+k).innerHTML=name+'<b>'+label+'</b>';
 $('auto'+k).textContent=manual?'恢复自动':'自动';$('auto'+k).disabled=!manual;
 $('out'+k).textContent=label;
 if(k<4){$('ctrl'+k).value=s.values[k];$('ctrl'+k).style.setProperty('--value',s.values[k]+'%')}else $('ctrl4').textContent=manual?'恢复自动':'暂停滴灌';
 $('ctrl'+k).disabled=offline(r)||(k===4&&unsafe(r));
 });
 const issue=unsafe(r)||r.fault==='重复回执',key=fault+'-'+$('policy').value+'-'+n;
 $('alarm').innerHTML=issue?`<b class="amber">${time(n)} · ${r.locked?'回执待核验':r.reason}</b><p>${r.locked?'保持锁定，核验流量与阀位。':r.fault==='重复回执'?'已忽略重复回执。':'检查设备和读数，恢复后重新评估。'}</p><button id="ack">${seen.has(key)?'已阅 · 保护状态不变':'标记已阅'}</button>`:
 '<b class="mint">当前无异常</b><p>最近采样 '+time(n)+'　·　每 10 分钟一次</p><button id="demo">查看漂移案例 →</button>';
 if(issue)$('ack').onclick=()=>{stop();seen.add(key);render()};
 else if(zone!=='A'){
  const next=run.rows.find(b=>b.t>r.t&&b.action!=='保持');
  if(next){
   $('demo').textContent='下一次'+next.action+' · '+time(next.t/10)+' →';
   $('demo').onclick=()=>{stop();$('step').value=next.t/10;render()};
  }else $('demo').replaceWith(Object.assign(document.createElement('small'),{textContent:'本轮暂无后续阀门动作'}));
 }
 else $('demo').onclick=()=>{$('fault').value='漂移';$('step').value=4;switchRun()};
 const paused=actionAt(4,n)===0;
 $('advice').innerHTML=`<h3 class="${unsafe(r)?'amber':'mint'}">${unsafe(r)?'暂停灌溉，等待核验':paused?'本页已暂停滴灌':s.active?'滴灌运行中':'当前未灌溉'}</h3><p>原策略 · ${r.reason}</p>`+
 row('启动阈值',pct(r.limit))+row('连续低墒',r.count+' 次')+row('全日回放确认量',run.litres+' L')+'<p>调节设备不改写原回放的土壤读数与水量。</p>';
 $('crop').innerHTML=row('温室作物',crop+' · '+stageLabel(zone,r.stage));
 const stages=['苗期','开花','膨果'];
 $('inspection').textContent=checks[stages.indexOf(r.stage)];
 $('stages').innerHTML=stages.map(v=>'<span class="'+(r.stage===v?'active':'')+'">'+stageLabel(zone,v)+'</span>').join('');
 const log=run.rows.slice(0,n+1).flatMap((b,i)=>b.action!=='保持'||unsafe(b)?[{n:i,msg:'策略 · '+b.action+' / '+b.reason}]:[])
 .concat(commands.filter(c=>c.n<=n).map(c=>({n:c.n,msg:devices[c.k]+' · '+(c.value==null?'恢复自动':c.k===4?'暂停':c.value+'%')})));
 log.unshift({n:0,msg:'开始回放 · '+$('policy').value+'策略 / '+fault});
 $('records').innerHTML=log.reverse().sort((a,b)=>b.n-a.n).map(c=>`<div class="row"><time>${time(c.n)}</time>${c.msg}</div>`).join('')||'<small>暂无动作记录</small>';
 plot(frames,n);
}
function switchRun(){
 stop();commands=[];run=data.find(x=>x.id===[$('fault').value,zone,$('policy').value].join('/'));
 $('tip').textContent='手动调节从当前时刻生效。切换策略或场景后恢复自动。';render();
}
async function init(){
 const response=await readStatic('/smart-irrigation-public/lab.json?v=drift1');data=await response.json();
 for(const [key,i] of [['policy',2],['fault',0]]){
 const sel=$(key);for(const value of new Set(data.map(x=>x.id.split('/')[i])))sel.add(new Option(value,value));
 if([...sel.options].some(o=>o.value===params.get(key)))sel.value=params.get(key);
 sel.onchange=switchRun;
 }
 $('step').value=/^\d+$/.test(params.get('step'))?params.get('step'):2;
 $('loading').hidden=true;$('house').hidden=false;
 chart=echarts.init($('plot'));new ResizeObserver(()=>chart.resize()).observe($('plot'));
 chart.getZr().on('click',e=>{if(+$('period').value)return;const pt=[e.offsetX,e.offsetY];if(chart.containPixel('grid',pt)){stop();$('step').value=chart.convertFromPixel({seriesIndex:0},pt)[0];render()}});
 $('step').oninput=()=>{stop();render()};
 $('play').onclick=()=>{if(timer)return stop();if(step()===144)$('step').value=0;$('play').textContent='暂停';timer=setInterval(()=>{$('step').stepUp();render();if(step()===144)stop()},750)};
 $('reset').onclick=()=>{$('step').value=0;seen.clear();switchRun()};
 $('auto').onclick=()=>{
  stop();const n=step();
  commands=commands.filter(c=>c.n<n);
  devices.forEach((_,k)=>{if(actionAt(k,n)!==null)commands.push({k,n,value:null})});
  render();
 };
 $('period').onchange=()=>{
  stop();const past=+$('period').value>0;
  document.querySelector('[data-chart=light]').hidden=past;
  if(past&&mode==='light')$('tabs').firstElementChild.click();
  else if(past)historical();else render();
 };
 for(const b of $('tabs').children){b.classList.toggle('on',b.dataset.chart===mode);b.onclick=()=>{mode=b.dataset.chart;for(const t of $('tabs').children)t.classList.toggle('on',t===b);if(+$('period').value)historical();else render()}};
 switchRun();
}
init().catch(e=>{console.error(e);$('loading').hidden=false;$('loading').textContent='无法读取温室回放，请检查实验库并刷新。';$('house').hidden=true});
})();
