// History and simulation share only the zone label. Observations and simulated values stay separate.
(() => {
  // Use crop-specific display names without changing the replay's strategy keys.
  window.stageLabel = (zone, stage) => zone==='C' && stage==='膨果' ? '块茎膨大' : stage;
  const pages = [
    ['/', '综合驾驶舱', '三区总览'],
    ['/decision.html', '智能决策建议', '规则解释 · 不执行控制'],
    ['/alerts.html', '异常告警中心', '事件追踪 · 仿真'],
    ['/history.html', '历史监测', '帕尔马 · 历史实测'],
    ['/training.html', '墒情预测', '帕尔马 · 离线评估'],
    ['/demo.html', '分区回放', 'T02-A · 模拟事件'],
    ['/lab.html', '灌溉实验室', '24 小时仿真 · 无硬件控制'],
    ['/leaf.html', '叶片识别', '本地模型 · 课程实验'],
    ['/cloud.html', '设备查询', '易微联 · 只读查询']
  ];
  const path = location.pathname.replace('/index.html','/');
  const bar = document.createElement('div');
  bar.className = 'ag-work';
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
    links.forEach((a,i) => a.href = pages[i][0] + '?zone=' + window.farmZone);
  };
  chooseZone(new URLSearchParams(location.search).get('zone'));
  document.currentScript.before(bar);
})();
