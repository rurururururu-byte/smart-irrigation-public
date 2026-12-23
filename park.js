window.openWater=name=>location.href='/smart-irrigation-public/decision.html?bed='+encodeURIComponent(name||'桑树示范区');
document.getElementById('waterOpen').onclick=()=>window.openWater();
(() => {
const $=id=>document.getElementById(id);
const paths={
 leaf:'M20 3C18 6 5 2 4 13a7 7 0 0 0 12 6C21 15 20 3 20 3ZM3 22 15 10M10 15v-4M10 15h5',
 expand:'M8 4H4v4M16 4h4v4M4 16v4h4M20 16v4h-4',
 drop:'M12 2C9 7 5 11 5 15a7 7 0 0 0 14 0c0-4-4-8-7-13ZM9 15a3 3 0 0 0 3 3',
 temp:'M9 14V5a3 3 0 0 1 6 0v9a5 5 0 1 1-6 0ZM12 9v9M18 6h3M18 10h2',
 alert:'M12 2 1 21h22ZM12 9v5M12 17v.2',
 check:'M12 2 3 6v6q1 7 9 10 8-3 9-10V6ZM8 12l3 3 5-6',
 map:'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3ZM9 3v15M15 6v15',
 valve:'M3 10l18 10V10L3 20ZM12 15V5M7 5h10',
 growth:'M12 22V11Q2 12 3 3q9-1 9 8ZM12 17q0-10 10-10 0 10-10 10Z',
 wave:'M2 12h5l3-8 4 16 3-8h5',
};
const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[k]+'"/></svg>';
const header=document.querySelector('header');
header.firstElementChild.innerHTML='<h1 id="heading"></h1>';

$('heading').textContent='综合驾驶舱';
header.firstElementChild.insertAdjacentHTML('beforeend','<nav class="parkTabs" aria-label="园区切换"><a id="home">智慧温室</a><a aria-current="page" href="/smart-irrigation-public/park.html">示范园区</a></nav>');
$('home').href='/smart-irrigation-public/?zone='+window.farmZone;
document.querySelector('.ag-links a').setAttribute('aria-current','page');
function add(parent,text,cls='',tag='div'){
 const node=document.createElement(tag);node.className=cls;node.textContent=text;parent.append(node);return node;
}
const state=d=>d.online===true?'在线':d.online===false?'离线':'未知';
const schedules=d=>(d.schedules||[]).map(scheduleText);
function daily(d){
 const events=[];
 for(const s of schedules(d)){
  const m=s.match(/^每天 (\d\d):(\d\d)（北京时间） · (.+?) · 通道 (\d+) (开启|关闭)$/);
  if(m)events.push({time:m[1]+':'+m[2],min:+m[1]*60 + +m[2],channel:m[4],on:m[5]==='开启',status:m[3]});
 }
 return events.sort((a,b)=>a.min-b.min);
}
function pair(d){
 const a=daily(d),start=a.find(e=>e.on),end=a.find(e=>!e.on);
 if(a.length!==2||!start||!end||start.channel!==end.channel||start.min===end.min)return null;
 return {minutes:(end.min-start.min+1440)%1440,channel:start.channel,text:start.time+' – '+end.time+(end.min<start.min?' 次日':'')};
}
function openCard(d,action){
 const panel=d.card.querySelector('.records');
 if(action&&panel&&(panel.hidden||panel.dataset.open!==action))d.card.querySelector('[data-action="'+action+'"]').click();
 d.card.scrollIntoView({block:'center'});d.card.focus({preventScroll:true});
}
let selected='',version=0;
function pick(d){
 selected=d.name;version++;$('zoneMenu').hidden=true;
 document.querySelectorAll('[data-bed]').forEach(n=>n.setAttribute('aria-pressed',String(n.dataset.bed===selected)));
 for(const id of ['metrics','summary','axis','info','recent'])$(id).replaceChildren();
 $('focusZone').textContent=d.name;
 const info=d.inspection;
 $('source').textContent=d.online===false?'离线 · 云端留存值':d.online===true?'云端快照':'状态未知';
 for(let i=1;i<=4;i++){
  const name='通道 '+i;
  add(add($('metrics'),name),info.values?.[name]||'未知','','b');
 }
 const meta=info.meta;
 add($('info'),d.kind+' · '+state(d)+' · '+(meta.品牌||'—'),'mint');
 add($('info'),meta.型号||'型号未知');
 add($('info'),'UIID '+meta.UIID+'　固件 '+(meta.固件||'—'));
 add($('info'),'查看四路控制 ↗','link','button').onclick=()=>openCard(d);
 const lines=schedules(d);
 for(const s of lines.slice(0,2))add($('summary'),planLabel(s.replace('（北京时间）','')),'planline');
 if(!lines.length)add($('summary'),'未返回定时信息');
 $('tasks').onclick=e=>{e.preventDefault();openCard(d,'定时任务')};
 const events=daily(d);
 for(const e of events){
  const dot=add($('axis'),' ',e.on?'start':'end','i');dot.style.left=e.min/14.4+'%';dot.title=planLabel('通道 '+e.channel)+' '+e.time+(e.on?' 开启':' 关闭');
 }
 $('axisText').textContent=d.name+'　'+[...new Set(events.map(e=>planLabel('通道 '+e.channel)))].join('、')+'　'+(events.map(e=>e.time+(e.on?' 开启':' 关闭')).join('　')||'暂无可绘制的每日计划');
 $('recent').textContent='按需查询 '+d.name+' 最近 30 条云端记录';
 $('logs').disabled=!d.ref;
 $('logs').onclick=async()=>{
  const v=++version;$('logs').disabled=true;$('recent').textContent='查询中…';
  try{
   const r=await post('history',{ref:d.ref});if(version!==v)return;
   $('recent').replaceChildren();for(const line of r.lines)add($('recent'),line);
  }catch(e){if(v===version)$('recent').textContent=historyError(e.message)}
  finally{if(v===version)$('logs').disabled=false}
 };
}
const menu=$('zoneMenu');
$('dismissZone').onclick=()=>menu.hidden=true;
document.addEventListener('keydown',e=>{if(e.key==='Escape')menu.hidden=true});
document.addEventListener('click',e=>{if(!e.target.closest('.pin,#zoneMenu'))menu.hidden=true});
function pin(d,i){
 const b=add($('pins'),'','pin','button');b.dataset.bed=d.name;
 add(b,d.name+' ▾','','span');
 const [x,y]=[[22,37],[67,24],[34,65],[78,54]][i];
 b.style.left=x+'%';b.style.top=y+'%';
 b.onclick=()=>{
  $('waterPin').onclick=()=>{menu.hidden=true;window.openWater(d.name)};
  $('zoneMenuTitle').textContent=d.name;menu.hidden=false;
  menu.style.left=Math.max(3,Math.min($('campus').clientWidth-menu.offsetWidth-3,b.offsetLeft-menu.offsetWidth/2))+'px';
  menu.style.top=Math.max(3,Math.min(b.offsetTop+6,$('campus').clientHeight-menu.offsetHeight-4))+'px';
  $('showZone').onclick=()=>pick(d);$('inspect').onclick=()=>{pick(d);openCard(d)};
 };
}
window.parkReset=()=>{
 version++;menu.hidden=true;$('logs').disabled=true;$('tasks').onclick=null;
 for(const id of ['pins','zones','valves','brief','durations','cams','schedule','summary','metrics','info','recent','axis','axisText','source','focusZone'])$(id).replaceChildren();
 $('stamp').textContent='正在读取模拟…';$('security').hidden=true;
};
window.parkError=msg=>{
 $('stamp').textContent=msg;
 for(const id of ['zones','valves','durations','cams','schedule','summary','metrics','info','recent'])$(id).textContent='等待云端数据';
 $('brief').textContent=msg;
 const link=add($('pins'),'前往模拟授权 ↗','auth','a');link.href='/smart-irrigation-public/park.html';
};
window.parkRender=({rows,warnings=[]})=>{
 const devices=rows.filter(d=>d.kind==='共享');
 for(const d of devices)d.card.tabIndex=-1;
 const beds=devices.filter(d=>d.ref),cams=devices.filter(d=>d.inspection?.meta?.UIID==='260'||d.inspection?.meta?.型号==='CAM-B1P');
 const offline=devices.filter(d=>d.online===false),online=devices.filter(d=>d.online===true);
 $('stamp').textContent='模拟 · '+new Date().toLocaleTimeString('zh-CN',{hour12:false})+' 更新';
 const dial=add($('valves'),'','dial');dial.style.setProperty('--open',(100*online.length/(devices.length||1))+'%');dial.style.setProperty('--locked',(100*offline.length/(devices.length||1))+'%');
 add(dial,devices.length,'','b');const counts=add($('valves'),'','counts');
 for(const [k,n] of [['在线',online.length],['离线',offline.length],['状态未知',devices.length-online.length-offline.length]])add(add(counts,k,'','span'),n,'','b');
 add($('brief'),offline.length?'离线 '+offline.length+' 台 · '+offline.map(d=>d.name).join('、'):devices.length?'未发现离线设备':'暂无共享设备','warn');
 if(warnings.length)add($('brief'),'部分清单未返回，请查看详情');
 const max=Math.max(1,...beds.map(d=>pair(d)?.minutes||0));
 beds.forEach((d,i)=>{
  if(i<4)pin(d,i);
  const b=add($('zones'),d.name,'zoneRow','button');b.dataset.bed=d.name;b.onclick=()=>pick(d);
  add(b,state(d),d.online===false?'warn':'mint','small');
  const p=pair(d),meter=add($('durations'),d.name,'meter');
  add(add(meter,''),'','','i').style.width=(p?p.minutes/max*100:0)+'%';
  add(meter,p?p.minutes:'—','','b');
  const row=add($('schedule'),p?d.name+' · '+planLabel('通道 '+p.channel):d.name,'planrow','button');row.onclick=()=>{pick(d);openCard(d,'定时任务')};
  add(row,p?p.text:'查看任务','mint','b');
 });
 for(const d of cams){
  const row=add($('cams'),d.name,'planrow','button');row.onclick=()=>openCard(d);
  add(row,state(d),d.online===true?'mint':'warn','span');
  add($('cams'),d.inspection.meta.型号||'摄像头','','small');
 }
 if(!cams.length)$('cams').textContent='暂无共享摄像头';
 if(beds.length)pick(beds.find(d=>d.name===selected)||beds[0]);
 else for(const id of ['zones','durations','schedule','summary','metrics','info','recent'])$(id).textContent='暂无四路开关';
};
$('refresh').onclick=load;load();
})();
