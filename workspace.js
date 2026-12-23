// History and simulation share only the zone label. Observations and simulated values stay separate.
(() => {
  // Use crop-specific display names without changing the replay's strategy keys.
  window.stageLabel = (zone, stage) => zone==='C' && stage==='膨果' ? '块茎膨大' : stage;
  const pages = [
    ['/smart-irrigation-public/', '综合驾驶舱', '三区总览'],
    ['/smart-irrigation-public/decision.html', '智能灌溉', '分区管理 · 灌溉决策'],
    ['/smart-irrigation-public/alerts.html', '异常告警中心', '事件追踪 · 仿真'],
    ['/smart-irrigation-public/history.html', '历史监测', '帕尔马 · 历史实测'],
    ['/smart-irrigation-public/training.html', '墒情预测', '帕尔马 · 离线评估'],
    ['/smart-irrigation-public/demo.html', '分区回放', 'T02-A · 模拟事件'],
    ['/smart-irrigation-public/lab.html', '灌溉实验室', '24 小时仿真 · 无硬件控制'],
    ['/smart-irrigation-public/leaf.html', '叶片识别', '本地模型 · 课程实验'],
    ['/smart-irrigation-public/park.html', '示例设备', '模拟 · 设备与计划']
  ];
  const path = location.pathname.replace('index.html','').replace('/smart-irrigation-public/strategy.html','/smart-irrigation-public/decision.html');
  const bar = document.createElement('div');
  bar.className = 'ag-work';
  bar.id = 'systemNav';
  bar.innerHTML = '<div class="ag-brand"><b>智慧农业　/　监测与灌溉决策</b><span></span></div><div class="ag-links" role="navigation" aria-label="系统模块"></div>';
  const links = pages.map(([url, title, source]) => {
    const a = document.createElement('a');
    a.textContent = title;
    if (url === path) {
      a.setAttribute('aria-current','page');
      bar.querySelector('span').textContent = source;
    }
    bar.lastChild.append(a);
    return a;
  });
  window.chooseZone = value => {
    window.farmZone = ['A','B','C'].includes(value) ? value : 'A';
    const park=document.querySelector(".source-line a");
    if(park)park.href="/smart-irrigation-public/park.html?zone="+window.farmZone;
    links.forEach((a,i) => a.href = pages[i][0] + '?zone=' + window.farmZone);
  };
  chooseZone(new URLSearchParams(location.search).get('zone'));
  document.currentScript.before(bar);
  if(document.body.classList.contains('module')){
    const source=bar.querySelector('.ag-brand span');
    const strip=document.createElement('div');
    strip.className='source-line';
    strip.append(source);
    const park=document.createElement('a');
    park.href='/smart-irrigation-public/park.html?zone='+window.farmZone;
    park.textContent='示范园区 ↗';
    strip.append(park);
    bar.after(strip);
  }
  bar.firstChild.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M20 3C18 6 5 2 4 13a7 7 0 0 0 12 6C21 15 20 3 20 3ZM3 22 15 10M10 15v-4M10 15h5"/></svg><b>智慧农业 · 公开演示</b>';
  const full=document.createElement('button');
  full.id='full';
  full.type='button';
  full.title='切换全屏';
  full.setAttribute('aria-label',full.title);
  full.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M8 4H4v4M16 4h4v4M4 16v4h4M20 16v4h-4"/></svg>';
  full.hidden=!document.fullscreenEnabled;
  full.onclick=async()=>{
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    }catch{full.hidden=true}
  };
  bar.append(full);
})();
