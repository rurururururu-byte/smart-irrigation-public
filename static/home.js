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
  <section><h2>三区运行概况</h2><div id="zones"></div></section>
 </div>
 <div id="campus"><div class="mapname">${icon('map')} 温室园区 <small>仿真示意</small></div>
  <div id="pins"></div><div id="timebox"></div>
 </div>
 <div class="side right">
  <section><h2>智能决策 <a id="more">判断依据 ↗</a></h2><div id="summary"></div></section>
  <section><h2>当前告警 <a id="center">全部记录 ↗</a></h2><div id="brief"></div></section>
 </div>
 <section class="water"><h2>灌溉用水 <small>三区合计</small></h2><div id="water"></div></section>
 <section class="curve"><h2>分区墒情趋势 <small><i></i>体积含水率　<em></em>启动线</small></h2><div id="trend"></div></section>
 <section class="archive"><h2>历史监测与预测</h2><div id="past"></div></section>`;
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
 const line=(k,t,v)=>'<div class="line">'+icon(k)+t+'<b>'+v+'</b></div>';
 $('metrics').innerHTML='<div class="big">'+icon('drop')+'<div>体积含水率<big>'+pct(r.v)+'</big></div><div class="ring" style="--level:'+((r.v||0)*100)+'%">'+icon('drop')+'</div></div>'+
 line('temp','模拟温度',r.temp==null?'缺测':r.temp+' °C')+line('growth','生长阶段',r.stage)+line('wave','读数状态',quality(r));
 $('zones').innerHTML=zones.map((x,i)=>{
 const b=x.rows[n],k=keys[i],pin=$('pin'+k);
 pin.setAttribute('aria-pressed',z===k);
 pin.classList.toggle('risk',bad.includes(x));
 pin.innerHTML='<span>'+k+' 区</span> '+pct(b.v);
 return '<a class="zoneRow" href="'+url('/',{zone:k})+'"><b>'+k+' 区</b><span>'+pct(b.v)+'</span><small class="'+(bad.includes(x)?'amber':b.active?'mint':'')+'">'+(bad.includes(x)?quality(b):status(b))+'</small></a>'
 }).join('');
 $('summary').innerHTML='<h3 class="'+(bad.includes(zones[keys.indexOf(z)])?'amber':'mint')+'">'+icon('valve')+headline+'</h3><p>'+advice+'</p><div class="pair"><div>启动阈值<b>'+pct(r.limit)+'</b></div><div>连续低墒<b>'+r.count+' 次</b></div></div>';
 $('brief').innerHTML=bad.length?bad.map(x=>'<a class="notice amber" href="'+url('/decision.html',{zone:x.id.split('/')[1]})+'">'+icon('alert')+x.id.split('/')[1]+' 区 · '+x.rows[n].reason+' ↗</a>').join(''):'<div class="notice">'+icon('check')+'三区均无异常</div><a class="try" href="'+url('/',{fault:'漂移',zone:'A',step:4})+'">演示 A 区漂移告警 →</a>';
 const total=zones.reduce((s,x)=>s+sum(x),0);
 $('water').innerHTML='<div class="total"><strong>'+total+' L</strong>累计确认</div>'+zones.map((x,i)=>'<div class="meter">'+keys[i]+' 区<div><i style="width:'+100*sum(x)/Math.max(1,x.litres)+'%"></i></div>'+sum(x)+' / '+x.litres+' L</div>').join('')+'<small>当前 / 全日确认量 · 未知回执除外</small>';
 $('step').style.setProperty('--progress',n/144*100+'%');
};
window.showPast=(z,h,b,m)=>{
 $('past').innerHTML='<small>帕尔马 · '+z+' 区　'+h[0]+'</small><div class="pair"><div>历史湿度<b>'+h[1].toFixed(2)+' %RH</b></div><div>土温<b>'+b.points.at(-1)[1].toFixed(2)+' °C</b></div></div><p>期末预测　'+m.predicted.at(-1).toFixed(2)+' %RH</p><small>'+m.name+' · MAE '+m.mae.toFixed(4)+'</small><div class="pastLinks"><a href="/history.html?zone='+z+'">历史曲线 ↗</a><a href="/training.html?zone='+z+'">模型对照 ↗</a></div>';
};
})();
