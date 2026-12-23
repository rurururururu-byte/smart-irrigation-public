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
const bar=document.querySelector('.ag-work');
bar.querySelector('.ag-brand').innerHTML=icon('leaf')+'<b>智慧农业监测中心</b>';
bar.insertAdjacentHTML('beforeend','<button id="full" aria-label="切换全屏" title="切换全屏">'+icon('expand')+'</button>');
$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{$('full').hidden=true}};
if(!document.fullscreenEnabled)$('full').hidden=true;
const header=document.querySelector('header');
header.firstElementChild.innerHTML='<h1 id="heading"></h1>';
const timeline=document.querySelector('.timeline');
$('overview').innerHTML=`
 <div class="stage">
  <div class="side left">
   <section><h2>土壤含水率 <span id="region"></span></h2><div id="moisture"></div></section>
   <section><h2>阀门状态 <small>仿真</small></h2><div id="valves"></div></section>
   <section><h2>当前告警 <a id="center">全部记录 ↗</a></h2><div id="brief"></div></section>
  </div>
  <div id="campus"><div class="mapname">${icon('map')} 温室园区</div><div id="pins"></div><div id="timebox"></div></div>
  <div class="side right">
   <section><h2>分区监测 <span id="focusZone"></span></h2><div id="metrics"></div></section>
   <section><h2>智能决策 <a id="more">判断依据 ↗</a></h2><div id="summary"></div></section>
   <section><h2>最近动作 <a id="eventLink">查看回放 ↗</a></h2><div id="recent"></div></section>
  </div>
 </div>
 <div class="analytics">
  <section><h2>三区运行概况 <small>点击切换</small></h2><div id="zones"></div></section>
  <section class="water"><h2>灌溉用水 <small>单位 L</small></h2><div id="water"></div></section>
  <section class="curve"><h2><span id="trendTitle"></span><small><i></i>A　<i></i>B　<i></i>C　<em></em>启动线</small></h2><div id="trend"></div><small id="curveNote"></small></section>
  <section class="archive"><h2>历史监测与预测 <span id="sourceZone"></span></h2><div id="past"></div></section>
 </div>`;
$('timebox').append(timeline);
timeline.insertAdjacentHTML('beforebegin','<div class="ends"><span>00:00</span><span>24 小时回放</span><span>24:00</span></div>');
$('reset').textContent='重置';
const keys=['A','B','C'];
const menu=document.createElement('div');
menu.id='zoneMenu';
menu.hidden=true;
menu.setAttribute('role','group');
menu.setAttribute('aria-labelledby','zoneMenuTitle');
menu.innerHTML=`<div><b id="zoneMenuTitle"></b><button id="dismissZone" aria-label="关闭分区选项">×</button></div>
 <button id="showZone">在驾驶舱查看 <span>→</span></button>
 <a id="enterZone">进入温室详情 <span>↗</span></a>`;
$('campus').append(menu);
let trigger;
function closeMenu(restore=false){
 if(menu.hidden)return;
 menu.hidden=true;
 trigger.setAttribute('aria-expanded','false');
 if(restore)trigger.focus({preventScroll:true});
}
function placeMenu(){
 if(menu.hidden)return;
 const box=$('campus').getBoundingClientRect(),pin=trigger.getBoundingClientRect();
 const x=pin.left-box.left+(pin.width-menu.offsetWidth)/2;
 const y=pin.bottom-box.top+8;
 menu.style.left=Math.max(5,Math.min(x,box.width-menu.offsetWidth-5))+'px';
 menu.style.top=(y+menu.offsetHeight<box.height?y:Math.max(4,pin.top-box.top-menu.offsetHeight-8))+'px';
}
for(const key of keys){
 const b=document.createElement('button');b.id='pin'+key;b.className='pin';
 b.setAttribute('aria-expanded','false');b.setAttribute('aria-controls','zoneMenu');
 b.onclick=()=>{
  if(trigger===b&&!menu.hidden)return closeMenu(true);
  closeMenu();trigger=b;
  b.setAttribute('aria-expanded','true');
  $('zoneMenuTitle').textContent=key+' 区温室';
  menu.hidden=false;placeMenu();
  $('showZone').focus({preventScroll:true});
 };
 $('pins').append(b);
}
function selectZone(key){
 $('zone').value=key;
 $('zone').dispatchEvent(new Event('change'));
}
$('showZone').onclick=()=>{closeMenu(true);selectZone(trigger.id.slice(-1))};
$('dismissZone').onclick=()=>closeMenu(true);
document.addEventListener('pointerdown',e=>{if(!menu.contains(e.target)&&!$('pins').contains(e.target))closeMenu()});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeMenu(true)});
document.addEventListener('focusin',e=>{if(!menu.contains(e.target)&&!$('pins').contains(e.target))closeMenu()});
window.addEventListener('resize',placeMenu);
function updateDetailLink(){
 if(!trigger)return;
 const q=new URLSearchParams(location.search);
 q.set('fromZone',$('zone').value);q.set('zone',trigger.id.slice(-1));
 $('enterZone').href='/greenhouse.html?'+q;
}
menu.querySelector('a').addEventListener('click',updateDetailLink);
$('pins').addEventListener('click',updateDetailLink);
// Null readings break a line, including when the first sample is missing.
function spark(series,id,mark=-1){
 const values=series.flat().filter(Number.isFinite);
 if(!values.length)return '';
 const low=Math.min(...values),span=Math.max(.01,Math.max(...values)-low);
 const colors=['#6fe5bd','#f6bd72'];
 return `<svg class="spark" aria-hidden="true" viewBox="0 0 260 60" preserveAspectRatio="none">
   <defs><linearGradient id="${id}" x2="0" y2="1"><stop stop-color="#4ce6b1" stop-opacity=".4"/><stop offset="1" stop-color="#4ce6b1" stop-opacity=".01"/></linearGradient></defs>
   ${series.map((points,index)=>{
    let shapes='',part=[],cursor='';
    function flush(){
     if(!part.length)return;
     const line=part.map(([x,y])=>x+','+y).join(' ');
     if(!index)shapes+=`<polygon fill="url(#${id})" points="${part[0][0]},60 ${line} ${part.at(-1)[0]},60"/>`;
     shapes+=`<polyline points="${line}" stroke="${colors[index]}" fill="none" stroke-width="1.6" vector-effect="non-scaling-stroke"/>`;
     part=[];
    }
    points.forEach((v,i)=>{
     if(!Number.isFinite(v)){flush();return}
     const x=2+256*i/Math.max(1,points.length-1),y=53-46*(v-low)/span;
     part.push([x,y]);
     if(i===mark)cursor=`<path d="M${x} 0V60" stroke="#b4ffdf" stroke-dasharray="3 3"/><circle cx="${x}" cy="${y}" r="3" fill="#fff"/>`;
    });
    flush();return shapes+cursor;
   }).join('')}</svg>`;
}
window.updateHome=({zones,bad,z,n,r,sum,status,pct,quality,headline,advice,url,time})=>{
 updateDetailLink();
 $('region').textContent=z+' 区 · '+time(r.t);
 const selected=zones[keys.indexOf(z)];
 const risk=bad.includes(selected);
 $('trendTitle').textContent='三区墒情';
 $('sourceZone').textContent='帕尔马 · '+z+' 区';
 const reading=r.v==null?'缺测':pct(r.v);
 const delta=r.v==null?null:Math.round((r.v-r.limit)*10000)/100;
 const relative=delta===null?'暂无有效读数':delta===0?'达到启动线':(delta<0?'低于':'高于')+'启动线 '+Math.abs(delta).toFixed(2)+' 个百分点';
 $('focusZone').textContent=z+' 区';
 $('curveNote').textContent='虚线为 '+z+' 区启动阈值 · 点击曲线定位回放';
 const points=selected.rows.map(b=>b.v);
 const valid=points.filter(Number.isFinite);
 $('moisture').innerHTML=`<strong class="measure ${risk?'amber':''}">${reading}</strong>
  <div class="relative">${r.quality==='有效'?relative:'读数待核验，暂停判断'}</div>
  ${spark([points],'moistureFill',n)}
  <div class="range"><span>全日最低 ${valid.length?pct(Math.min(...valid)):'—'}</span><span>最高 ${valid.length?pct(Math.max(...valid)):'—'}</span></div>`;
 const open=zones.filter(x=>x.rows[n].active&&!x.rows[n].locked).length;
 const locked=zones.filter(x=>x.rows[n].locked).length;
 $('valves').innerHTML=`<div class="dial" style="--open:${open*120}deg;--locked:${locked*120}deg"><b>${open}<small> / 3</small></b></div>
   <div class="counts"><span>模拟开启<b>${open}</b></span><span>已关闭<b>${3-open-locked}</b></span><span>待核验<b>${locked}</b></span></div>`;
 const field=(key,label,value)=>`<div>${icon(key)}<span>${label}<b>${value}</b></span></div>`;
 $('metrics').innerHTML=field('temp','温度',r.temp==null?'缺测':r.temp+' °C')+field('growth','生长阶段',stageLabel(z,r.stage))+field('drop','启动阈值',pct(r.limit))+field('wave','读数质量',r.quality);
 $('eventLink').href=url('/lab.html');
 const actions=zones.flatMap((x,i)=>x.rows.slice(0,n+1).filter(b=>b.action!=='保持').map(b=>({...b,key:keys[i]})))
   .sort((a,b)=>b.t-a.t).slice(0,3);
 $('recent').innerHTML=actions.map(b=>`<a href="${url('/lab.html',{zone:b.key,step:b.t/10})}"><time>${time(b.t)}</time><span>${b.key} 区 · ${b.action}</span><small>${b.action==='未知'?'待核验':b.action==='关闭'?b.litres+' L':'模拟'}</small></a>`).join('')||'<small>截至 '+time(r.t)+' 暂无阀门动作</small>';
 if(actions.length<3)$('recent').insertAdjacentHTML('beforeend','<div class="rule">截至 '+time(r.t)+'<span>共 '+actions.length+' 次动作</span></div>');
 $('zones').innerHTML=zones.map((x,i)=>{
   const b=x.rows[n],k=keys[i],pin=$('pin'+k);
   pin.setAttribute('aria-pressed',z===k);
   pin.classList.toggle('risk',bad.includes(x));
   pin.innerHTML='<span>'+k+' 区</span> '+pct(b.v)+' ▾';
   pin.title='查看 '+k+' 区选项';
   const state=bad.includes(x)?quality(b):status(b);
   return `<a class="zoneRow" href="${url('/',{zone:k})}" data-zone="${k}" aria-current="${z===k}">
     <b>${k} 区</b><span>${pct(b.v)}</span><small class="${bad.includes(x)?'amber':b.active?'mint':''}">${state}</small></a>`;
 }).join('');
 $('summary').innerHTML=`<h3 class="${risk?'amber':'mint'}">${icon('valve')}${headline}</h3>
   <p>${advice}</p><div class="rule">连续低墒 <span>${r.count} 次</span></div>
   <div class="ticks" aria-label="连续三次低于启动阈值触发">${[1,2,3].map(i=>'<i class="'+(r.count>=i?'met':'')+'"></i>').join('')}</div>`;
 $('brief').innerHTML=bad.length?bad.map(x=>{
   const key=x.id.split('/')[1],row=x.rows[n];
   return `<a class="notice amber" href="${url('/decision.html',{zone:key})}">${icon('alert')}<div><b>${key} 区 · ${quality(row)}</b><small>${time(row.t)} · ${row.reason}</small></div></a>
   <a class="try" href="${url('/lab.html',{zone:key})}">定位异常时刻 ↗</a>`;
 }).join(''):`<div class="notice">${icon('check')}<div><b>三区均无异常</b><small>${time(r.t)} · 当前采样点</small></div></div>
   <a class="try" href="${url('/',{fault:'漂移',zone:'A',step:4})}">演示 A 区漂移告警 →</a>`;
 const total=zones.reduce((s,x)=>s+sum(x),0);
 const max=Math.max(1,...zones.map(x=>x.litres));
 $('water').innerHTML=`<div class="total"><strong>${total} L</strong>当前累计确认</div>
   ${zones.map((x,i)=>`<div class="meter"><b>${keys[i]} 区</b><div><i style="width:${100*x.litres/max}%"></i><i style="width:${100*sum(x)/max}%"></i></div><span>${sum(x)} / ${x.litres}</span></div>`).join('')}
   <div class="legend"><span>累计确认</span><span>全日确认</span><small>不含未知量</small></div>`;
 $('step').style.setProperty('--progress',n/144*100+'%');
};
$('zones').onclick=e=>{
 const link=e.target.closest('[data-zone]');
 if(!link||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
 e.preventDefault();
 selectZone(link.dataset.zone);
 $('zones').querySelector('[aria-current=true]').focus({preventScroll:true});
};
window.showPast=(z,h,b,m,x)=>{
 const predicted=m.predicted.at(-1);
 $('past').innerHTML=`<small>${h[0]}　土温 ${b.points.at(-1)[1].toFixed(2)} °C</small>
   <div class="pair"><div>实测湿度<b>${h[1].toFixed(2)} <small>%RH</small></b></div>
   <div>同期预测<b>${predicted.toFixed(2)} <small>%RH</small></b></div></div>
   ${spark([x.actual,m.predicted],'pastFill')}
   <div class="rule" title="测试期平均绝对误差">${m.name}<span>MAE ${m.mae.toFixed(4)}</span></div>
   <div class="pastLinks"><a href="/history.html?zone=${z}">历史曲线 ↗</a><a href="/training.html?zone=${z}">模型对照 ↗</a></div>`;
};
})();
