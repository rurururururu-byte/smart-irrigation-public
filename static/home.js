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
header.firstElementChild.innerHTML='<h1 id="heading"></h1><span class="live">教学仿真</span>';
const timeline=document.querySelector('.timeline');
$('overview').innerHTML=`
 <div class="side left">
  <section><h2>环境监测 <span id="region"></span></h2><div id="metrics"></div></section>
  <section><h2>三区运行概况 <small>点击切换</small></h2><div id="zones"></div></section>
 </div>
 <div id="campus"><div class="mapname">${icon('map')} 温室园区 <small>仿真示意</small></div>
  <div id="pins"></div><div id="timebox"></div>
 </div>
 <div class="side right">
  <section><h2>智能决策 <a id="more">判断依据 ↗</a></h2><div id="summary"></div></section>
  <section><h2>当前告警 <a id="center">全部记录 ↗</a></h2><div id="brief"></div></section>
 </div>
 <section class="water"><h2>灌溉用水 <small>单位 L</small></h2><div id="water"></div></section>
 <section class="curve"><h2><span id="trendTitle">分区墒情趋势</span> <small><i></i>体积含水率　<em></em>启动线</small></h2><div id="trend"></div></section>
 <section class="archive"><h2>历史监测与预测 <span id="sourceZone"></span></h2><div id="past"></div></section>`;
$('timebox').append(timeline);
timeline.insertAdjacentHTML('beforebegin','<div class="ends"><span>00:00</span><span>24 小时回放</span><span>24:00</span></div>');
$('reset').textContent='重置';
const keys=['A','B','C'];
for(const key of keys){
 const b=document.createElement('button');b.id='pin'+key;b.className='pin';
 b.onclick=()=>{$('zone').value=key;$('zone').dispatchEvent(new Event('change'))};
 $('pins').append(b);
}
window.updateHome=({zones,bad,z,n,r,sum,status,pct,quality,headline,advice,url,time})=>{
 $('region').textContent=z+' 区 · '+time(r.t);
 const selected=zones[keys.indexOf(z)];
 const risk=bad.includes(selected);
 $('trendTitle').textContent=z+' 区墒情趋势';
 $('sourceZone').textContent='帕尔马 · '+z+' 区';
 const reading=r.v==null?'缺测':pct(r.v);
 const delta=r.v==null?null:Math.round((r.v-r.limit)*10000)/100;
 const relative=delta===null?'暂无有效读数':delta===0?'达到启动线':(delta<0?'低于':'高于')+'启动线 '+Math.abs(delta).toFixed(2)+' 个百分点';
 const field=(key,label,value)=>`<div class="line">${icon(key)}${label}<b>${value}</b></div>`;
 $('metrics').innerHTML=`
   <div class="heroReading"><div><small>体积含水率</small><strong>${reading}</strong></div>
   <div class="ring" style="--level:${Math.min(100,Math.max(0,(r.v??0)*100))}%">${icon('drop')}</div></div>
   <div class="relative">${r.quality==='有效'?relative:'读数待核验，暂停判断'}</div>
   ${field('temp','模拟温度',r.temp==null?'缺测':r.temp+' °C')}
   ${field('growth','生长阶段',r.stage)}
   ${field('wave','读数质量',r.quality)}`;
 $('zones').innerHTML=zones.map((x,i)=>{
   const b=x.rows[n],k=keys[i],pin=$('pin'+k);
   pin.setAttribute('aria-pressed',z===k);
   pin.classList.toggle('risk',bad.includes(x));
   pin.innerHTML='<span>'+k+' 区</span> '+pct(b.v);
   const state=bad.includes(x)?quality(b):status(b);
   return `<a class="zoneRow" href="${url('/',{zone:k})}" data-zone="${k}" aria-current="${z===k}">
     <b>${k} 区</b><span>${pct(b.v)}</span><small class="${bad.includes(x)?'amber':b.active?'mint':''}">${state}</small></a>`;
 }).join('');
 $('summary').innerHTML=`<h3 class="${risk?'amber':'mint'}">${icon('valve')}${headline}</h3>
   <p>${advice}</p><div class="pair"><div>启动阈值<b>${pct(r.limit)}</b></div>
   <div>连续低墒<b>${r.count} 次</b></div></div>
   <div class="rule">启动条件<span>连续 3 次低于阈值</span></div>`;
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
 $('pin'+link.dataset.zone).click();
 $('zones').querySelector('[aria-current=true]').focus({preventScroll:true});
};
window.showPast=(z,h,b,m)=>{
 const predicted=m.predicted.at(-1);
 $('past').innerHTML=`<small>${h[0]}　土温 ${b.points.at(-1)[1].toFixed(2)} °C</small>
   <div class="pair"><div>实测湿度<b>${h[1].toFixed(2)} <small>%RH</small></b></div>
   <div>同期预测<b>${predicted.toFixed(2)} <small>%RH</small></b></div></div>
   <div class="rule">${m.name}<span>MAE ${m.mae.toFixed(4)}</span></div>
   <div class="pastLinks"><a href="/history.html?zone=${z}">历史曲线 ↗</a><a href="/training.html?zone=${z}">模型对照 ↗</a></div>`;
};
})();
