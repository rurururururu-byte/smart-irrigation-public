function historyError(message){return /平台错误码 407$/.test(message)?'当前 AppID 无权读取操作记录（407）。可在易微联小程序查看，定时任务仍可单独查询。':message}
const el=id=>document.getElementById(id), say=text=>el('status').textContent=text;
async function post(path,data={}){
 const r=await fetch('/api/ewelink/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),cache:'no-store'});
 const result=await r.json();if(!r.ok)throw Object.assign(Error(result.detail||'请求失败'),{status:r.status});return result;
}
// Local display alias only. Keep the channel number in cloud data and commands.
function planLabel(text){
 return text.replace(/通道 1(?!\d)/g,'灌溉电磁阀（通道 1）');
}
function scheduleText(line){
 const parts=line.split(' · ');
 const match=/^(\d{1,2})\s+(\d{1,2})\s+\*\s+\*\s+(\*|[0-6](?:,[0-6])*)$/.exec(parts[2]||'');
 if(parts[0]!=='重复'||!match||+match[1]>59||+match[2]>23)return line+'（原始时间，未换算）';
 const hour=Number(match[2])+8;
 const days=match[3]==='*'?[]:[...new Set(match[3].split(',').map(n=>(Number(n)+Math.floor(hour/24))%7))].sort();
 const period=!days.length||days.length===7?'每天':days.map(n=>'周'+'日一二三四五六'[n]).join('、');
 return [period+' '+String(hour%24).padStart(2,'0')+':'+match[1].padStart(2,'0')+'（北京时间）',parts[1],...parts.slice(3)].join(' · ');
}
let busy=false,paused=false,lastTime='',previous='',started=0;
function syncText(text){
 el('syncState').textContent=text;
 if(el('stamp'))el('stamp').textContent=text;
}
function showChanges(changes=[]){
 el('changeBox').hidden=false;
 el('changeCount').textContent=changes.length;
 const list=el('changeLines');list.replaceChildren();
 if(!changes.length)list.textContent='尚未发现变更';
 for(const event of changes){
  const row=document.createElement('div');
  row.style.cssText='padding:9px 0;border-bottom:1px solid #809f9955';
  const fmt=items=>items.map(s=>s.includes(' · ')?planLabel(scheduleText(s)):s).join('，');
  row.textContent=event.time+'　'+event.name+' · '+event.kind+'　'+fmt(event.before)+' → '+fmt(event.after);
  list.append(row);
 }
}
async function load(auto=false){
 if(busy||auto===true&&(paused||document.hidden||el('opDialog').open))return;
 busy=true;started=Date.now();el('refresh').disabled=true;
 syncText('同步中…'+(lastTime?' 上次 '+lastTime:''));
 try{
 const data=await post('devices');
 paused=false;
 const snapshot=JSON.stringify(data);
 const stamp=new Date().toLocaleTimeString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false});
 const summary=(data.warnings?.length?'部分同步':'已同步')+' · '+stamp+' 北京时间 · 每 60 秒';
 if(auto===true&&snapshot===previous){lastTime=stamp;syncText(summary);return}
 const opened=new Map();
 for(const row of el('list').children){
  const panel=row.querySelector('.records:not([hidden])');
  if(panel&&row.dataset.ref)opened.set(row.dataset.ref,panel);
 }
 window.parkReset?.();el('list').replaceChildren();
 showChanges(data.changes);
 const {region,rows,families=[],warnings=[],passwordReady}=data;
 operatorSetup(passwordReady);
 el('actions').hidden=false;
 const line=text=>{const li=document.createElement('li');li.textContent=text;el('list').append(li)};
 const count=kind=>rows.filter(d=>d.kind===kind).length;
 say(`已授权 · ${region} 区 · 自有 ${count('自有')} · 共享 ${count('共享')} · 群组 ${count('群组')} · 其他 ${count('其他')}`);
 for(const f of families)line(`${f.name} · ${f.rooms} 个房间 · ${f.count} 个条目`);
 for(const d of rows.sort((a,b)=>Number(b.name==='示例探头')-Number(a.name==='示例探头'))){
  line([d.name,d.kind,d.online===true?'在线':d.online===false?'离线':'状态未知'].join(' · '));
  if(d.kind!=='共享')continue;
  const item=el('list').lastElementChild;
  d.card=item;
  const add=t=>{const div=document.createElement('div');div.textContent=t;item.append(div)};
  const details=d.inspection;
  if(!details){add('清单未提供可展示资料');continue}
  const pairs=obj=>Object.entries(obj).map(([k,v])=>k+' '+v).join(' · ');
  add(pairs(details.meta)||'品牌与型号尚未确认');
  add(details.check);
  if(Object.keys(details.values).length)add(details.source+' · '+pairs(details.values));
  else if(!details.check.includes('画面'))add('未显示可核对的开关或测量值');
  if(!d.ref)continue;
  item.dataset.ref=d.ref;
  switchPanel(item,d);
  const panel=document.createElement('div');panel.className='records';panel.hidden=true;panel.setAttribute('role','status');
  let current='',seq=0;
  for(const label of ['操作记录','定时任务']){
   const b=document.createElement('button');b.textContent=label;item.append(b);
   b.dataset.action=label;
   b.onclick=async()=>{
    const id=++seq;
    if(current===label){panel.hidden=true;current='';return}
    panel.dataset.open=label;current=label;panel.hidden=false;panel.textContent='查询中…';
    const logs=label==='操作记录';
    try{
     const lines=logs?(await post('history',{ref:d.ref})).lines:d.schedules;
     if(id!==seq)return;
     panel.textContent=logs?'最近最多 30 条 · 北京时间 · 操作记录不代表实际出水':'云端定时计划 · 不代表实际执行';
     for(const line of lines){const row=document.createElement('div');row.textContent=logs?line:planLabel(scheduleText(line));panel.append(row)}
    }catch(e){if(id===seq)panel.textContent=(logs?historyError(e.message):e.message)}
   };
  }
  item.append(panel);
  const old=opened.get(d.ref);
  if(old?.dataset.open==='定时任务')item.querySelector('[data-action="定时任务"]').click();
  if(old?.dataset.open==='操作记录'&&old.textContent!=='查询中…'){
   current='操作记录';panel.dataset.open=current;panel.hidden=false;
   panel.replaceChildren(...old.childNodes);
  }
 }
 for(const w of warnings)line('查询未完成 · '+w);
 if(!rows.length&&!warnings.length)line('默认清单和可查询的家庭均未返回条目，请确认园区管理员是否已共享设备。');
 window.parkRender?.(data);
 previous=snapshot;lastTime=stamp;syncText(summary);
 }catch(e){
  paused=e.status===401||e.status===403;
  previous='';
  window.parkReset?.();el('list').replaceChildren();el('security').hidden=true;
  el('actions').hidden=paused;
  if(paused){el('changeBox').hidden=true;el('changeLines').replaceChildren();lastTime=''}
  const msg=paused?'授权失效或尚未授权': '同步失败，稍后自动重试';
  window.parkError?.(msg);say(e.message);syncText(msg+(lastTime?' · 上次成功 '+lastTime:''));
 }finally{busy=false;el('refresh').disabled=false}
}
setInterval(()=>{if(Date.now()-started>=60000)load(true)},1000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&Date.now()-started>=60000)load(true)});
