document.currentScript.insertAdjacentHTML('beforebegin', `<header><div><small>温室管理　 /　 24 小时仿真</small><h1 id="heading">综合驾驶舱</h1></div>
<div class="tools"><label>分区<select id="zone"></select></label><label>策略<select id="policy"></select></label><label>场景<select id="fault"></select></label></div></header>
<div id="loading" role="status">正在读取仿真数据…</div>
<div hidden id="content">
<section class="timeline"><strong id="clock"></strong><input type="range" aria-label="回放时间" id="step" min="0" max="144"><button id="play">播放</button><button id="reset">回到起点</button></section>
<div id="overview">
<div id="metrics" class="grid"></div>
<div class="split"><section><h2>分区墒情 <small>体积含水率 · %VWC</small></h2><div id="trend"></div><small>点击曲线定位时间，虚线为启动阈值。缺测处断开。</small></section>
<section class="deep"><small>当前分区　 /　 决策建议</small><div id="summary"></div><a id="more">查看判断依据 →</a></section></div>
<div class="split"><section><h2>三区运行概况</h2><div id="zones"></div></section><section><h2>当前告警 <a id="center">全部记录 →</a></h2><div id="brief"></div></section></div>
<section><h2>历史监测与预测 <small>帕尔马 · 离线评估</small></h2><div id="past"></div></section>
</div>
<div hidden id="decision"><section id="details"></section><section><h2>同场景策略对照 <small>全日仿真结果</small></h2><div id="compare"></div><p>确认水量不含未知回执。比较用水时还需核对低墒时长与期末储水，少灌水不一定节水。</p></section></div>
<section hidden id="alerts"><h2>异常事件 <small>所选分区与策略 · 跨场景全日记录</small></h2>
<div class="tools"><label>场景范围<select id="scope"><option>全部场景</option><option>当前场景</option></select></label><label>处理状态<select id="state"><option>全部状态</option><option>待核验</option><option>已恢复</option><option>已忽略</option></select></label><button id="export">导出 CSV</button></div>
<p id="totals"></p><div id="records"></div><p>连续异常合并为一条记录。恢复时间取首个正常采样点，超时锁定须人工核验。点击事件可回到对应场景。</p></section>
<footer>仿真仅用于课程验证，不连接阀门。<a id="lab">定位到灌溉实验室 →</a></footer>
</div>`);
