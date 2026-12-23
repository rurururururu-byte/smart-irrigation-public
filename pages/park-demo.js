const planLabel=s=>s.replace('通道 1','演示阀门'),scheduleText=s=>s;
async function post(){return {lines:['示例记录 · 已结束模拟灌溉','本页不连接实际设施']}}
function load(){
 window.parkReset();
 const list=document.getElementById('list');list.replaceChildren();
 const rows=simulation.zones.map((name,i)=>{
  const card=document.createElement('li'),a=document.createElement('a');
  card.textContent=name+' · 虚拟阀门　';a.href='decision.html?bed='+encodeURIComponent(name);a.textContent='进入灌溉模拟 →';a.style.color='#91ffce';card.append(a);list.append(card);
  const schedules=['00','15'].map((v,j)=>'每天 0'+(5+i)+':'+v+'（北京时间） · 示例 · 通道 1 '+(j?'关闭':'开启'));
  return {name,kind:'共享',ref:i+1,online:i!==2,card,inspection:{values:{'通道 1':'关'},meta:{品牌:'模拟',型号:'教学示例',UIID:'—',固件:'—'}},schedules}
 });
 window.parkRender({rows});document.getElementById('stamp').textContent='演示数据 · 未连接实际设备';
}
