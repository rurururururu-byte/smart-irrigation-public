(()=>{
 const endpoint='https://api.open-meteo.com/v1/forecast?latitude=31.23&longitude=121.47&timezone=Asia%2FShanghai&current=temperature_2m,relative_humidity_2m,wind_speed_10m&hourly=precipitation,precipitation_probability&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,et0_fao_evapotranspiration&forecast_days=7';
 const box=document.createElement('div');
 box.id='campusWeather';
 const paths={
  location:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0 M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  refresh:'M20 10a8 8 0 1 0-1 7 M20 4v6h-6',
  temp:'M9 13V5a3 3 0 0 1 6 0v8a5 5 0 1 1-6 0 M12 8v9 M11 17a1 1 0 1 0 2 0 1 1 0 1 0-2 0 M18 6h2 M18 10h2',
  drop:'M12 2C9 7 4.5 11 4.5 15a7.5 7.5 0 0 0 15 0C19.5 11 15 7 12 2Z M8 15q0 3 3 3.5',
  wind:'M3 8h9a3 3 0 1 0-3-3 M2 12h17a3 3 0 1 0-3-3 M4 16h10a3 3 0 1 1-3 3',
  rain:'M6 14a4.5 4.5 0 0 1 0-9 6 6 0 0 1 11 2 4 4 0 1 1 1 8 M9 13l-2 5 M14 13l-3 8 M17 18l-1 3',
  chance:'M3 13a9 9 0 1 1 18 0Q19 10 15 13Q12 10 9 13Q6 10 3 13Z M12 2v2 M12 12v7a2 2 0 0 0 4 0',
  vapor:'M2 19q2 2 5 0t5 0t5 0t5 0 M6 15V6m-3 3 3-3 3 3 M15 14V2m-4 4 4-4 4 4',
  down:'M6 9l6 6 6-6'
 };
 const icon=k=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[k]}"/></svg>`;
 box.innerHTML=`<div class="wxNow"><div class="wxLine"><b>${icon("location")}示例天气预报（上海）</b><span id="wxTime" role="status">获取中…</span><a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo ↗</a><button id="wxRefresh">${icon("refresh")}刷新天气</button></div>
 <div class="wxLine" id="wxMetrics"></div></div>
 <div id="wxMore" hidden><div class="wxLine"><b>${icon("rain")}未来 7 天</b><small>最高 / 最低 °C　·　降水 mm</small></div><div id="wxWeek"></div><details><summary>每日参考蒸散与预报说明</summary><div id="wxEt"></div><small>北京时间 · 本地网格预报，非园区实测。24 小时降水从当前整点起算，概率为逐小时最高值。</small></details></div>`;
 document.currentScript.before(box);
 const $=id=>document.getElementById(id);
 const apply=$('wxApply'),key='sample-weather-shanghai';
 let forecast;
 function render(d){
  const c=d.current,h=d.hourly,w=d.daily;
  const stamp=Date.parse(c.time+':00+08:00');
  if(!Number.isFinite(stamp)||Math.abs(Date.now()-stamp)>3600000)throw Error();
  const i=h.time.indexOf(c.time.slice(0,13)+':00')+1;
  const rain=h.precipitation.slice(i,i+24),prob=h.precipitation_probability.slice(i,i+24);
  if(!i||rain.length!==24||prob.length!==24||![...rain,...prob,c.temperature_2m,c.relative_humidity_2m,c.wind_speed_10m].every(Number.isFinite))throw Error();
  const total=+rain.reduce((a,b)=>a+b,0).toFixed(1);
  forecast={temp:c.temperature_2m,humidity:c.relative_humidity_2m,rain:total,stamp};
  $('wxTime').textContent=c.time.replace('T',' ')+' 北京时间';
  const metrics=[
   ['temp','气温',forecast.temp,'°C','#ffc479'],
   ['drop','空气湿度',forecast.humidity,'%','#6dd4ff'],
   ['wind','风速',c.wind_speed_10m,'km/h','#7de7cf'],
   ['rain','24 小时降水',total,'mm','#80baff'],
   ['chance','最高降水概率',Math.max(...prob),'%','#c6afff'],
   ['vapor','今日参考蒸散',w.et0_fao_evapotranspiration[0]??'—','mm','#f7db83']
  ];
  $('wxMetrics').replaceChildren(...metrics.map(([key,label,value,unit,color])=>{
   const item=document.createElement('div');
   item.style.setProperty('--tone',color);
   item.innerHTML=`${icon(key)}<span>${label}</span><strong></strong>`;
   const suffix=document.createElement('small');
   suffix.textContent=unit;
   item.lastChild.append(String(value),' ',suffix);
   return item;
  }));
  $('wxWeek').replaceChildren(...w.time.map((day,j)=>{
   const item=document.createElement('div');
   const mm=w.precipitation_sum[j];
   const peak=Math.max(1,...w.precipitation_sum);
   for(const text of [j?day.slice(5).replace('-','/'):'今天',
      (w.temperature_2m_max[j]??'—')+'°/'+(w.temperature_2m_min[j]??'—')+'°',mm??'—']){
    const cell=document.createElement('span');cell.textContent=text;item.append(cell);
   }
   item.style.setProperty('--rain',Math.max(0,mm/peak*26)+'px');
   return item;
  }));
  $('wxEt').textContent=w.time.map((day,j)=>day.slice(5)+'　'+(w.et0_fao_evapotranspiration[j]??'—')+' mm').join('　·　');
  $('wxMore').hidden=false;
  if(apply)apply.disabled=false;
 }
 async function refresh(force=false){
  if($('wxRefresh').disabled)return;
  $('wxRefresh').disabled=true;
  const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),15000);
  try{
   if(!force)try{
    const cached=JSON.parse(localStorage.getItem(key));
    if(cached&&Date.now()-cached.at<900000){render(cached.data);return}
   }catch{}
   const r=await fetch(endpoint,{signal:abort.signal,referrerPolicy:'no-referrer',credentials:'omit',cache:'no-store'});
   if(!r.ok)throw Error();
   const data=await r.json();render(data);
   try{localStorage.setItem(key,JSON.stringify({at:Date.now(),data}))}catch{}
  }catch{
   forecast=null;$('wxMore').hidden=true;$('wxMetrics').replaceChildren();
   $('wxTime').textContent='天气暂不可用 · 请稍后重试';
   if(apply)apply.disabled=true;
  }finally{clearTimeout(timer);$('wxRefresh').disabled=false}
 }
 $('wxRefresh').onclick=()=>refresh(true);
 if(apply){
  apply.onclick=()=>{
   if(!forecast||Math.abs(Date.now()-forecast.stamp)>3600000){refresh(true);return}
   if(forecast.rain>200||forecast.temp>55||forecast.temp< -20){$('wxNote').textContent='超出模拟范围，未代入';return}
   for(const k of ['temp','humidity','rain'])$(k).value=forecast[k];
   $('wxNote').textContent='已填入示例预报 · 点击下方应用模拟策略后生效，不会随预报自动改变';
   $('temp').scrollIntoView({block:'center'});
  };
  for(const k of ['temp','humidity','rain','bedName','waterMode'])$(k).addEventListener('input',()=>$('wxNote').textContent='');
 }
 refresh();setInterval(refresh,900000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
})();
