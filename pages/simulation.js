// Public demo. State is per document and cannot reach a device or server.
const simulation=(()=>{
 const zones=['桑树示范区','蓝莓示范区','花卉甲区','花卉乙区'];
 const source=fetch('simulation.json').then(r=>r.json());
 const beds=zones.map((name,i)=>({name,i,last:0,run:null,history:[],logs:[],samples:[],settings:{
 moisture:[16,24,29,19][i],low:18,high:35,stage:'生长期',temp:28,humidity:60,rain:0,scenario:'A',dayIndex:0,adaptive:true,auto:false,daily:false,at:'06:00',minutes:5}}));
 const round=x=>+x.toFixed(2);
 function plan(b,db){
  const s=b.settings,stage=({'开花期':1.2,'幼苗期':.85})[s.stage]||1;
  const low=s.adaptive?Math.min(s.high-1,Math.round([18,23,15,20][b.i]+10*(stage-1))):s.low;
  const f=db.forecast['ABC'.indexOf(s.scenario)],m=f.models[f.selected],i=s.dayIndex;
  const delta=m.predicted[i]-f.models[0].predicted[i],loss=Math.max(0,1.5+(s.temp-25)*.12+(60-s.humidity)*.025)*stage*[1,1.68,.4,1][b.i];
  const moisture=round(s.moisture),rain=s.rain*.6,target=Math.min(low+5,s.high),gain=.5;
  const future=round(Math.max(0,Math.min(100,moisture+delta-loss+rain)));
  const reason=moisture>=s.high?'达到湿度上限':rain&&future>=low?'预计降雨可补足':moisture<low?'当前缺水':future<low?'次日预计缺水':'水分充足';
  const seconds=reason.endsWith('缺水')?Math.min(s.minutes*60,Math.ceil(Math.max(0,Math.min(target-future,s.high-moisture))*30/gain)):0;
  return {low,target,future,seconds,reason,gain,loss:round(loss),rain:round(rain),delta:round(delta),date:f.dates[i],model:m.name,active:!!b.run,auto:s.auto,moisture};
 }
 function log(b,time,text){b.logs.unshift({time,text});b.logs.length=Math.min(50,b.logs.length)}
 function start(b,t,durationSec,reason){
  if(b.run||b.settings.moisture>=b.settings.high)throw Error('正在模拟或已达上限');
  b.last=t;b.run={start:t,end:t+durationSec,durationSec,before:b.settings.moisture,reason};
  log(b,t,reason+' · 模拟开阀 '+durationSec+' 秒');
 }
 function finish(b,t){
  if(!b.run)return;
  const {before,reason,start,end}=b.run,litres=Math.max(0,Math.min(t,end)-start)/30;
  const after=round(Math.min(b.settings.high,before+litres*.5));
  b.settings.moisture=after;b.history.push({before,after,litres,reason,baseline:b.settings.minutes*2});
  if(b.history.length>100)b.history.shift();b.run=null;log(b,t,'模拟关阀 · '+litres.toFixed(2)+' L');
 }
 function tick(b,t,db){
  if(b.tick===t)return;
  const s=b.settings,p=db.profile;
  const value=u=>p[Math.floor(u/10)%144].map((v,i)=>v+(p[(Math.floor(u/10)+1)%144][i]-v)*(u%10)/10);
  const [m,temp]=value(t);
  if(b.run){
   s.moisture=Math.min(s.high,b.run.before+(t-b.run.start)/60);
   if(t>=b.run.end||s.moisture>=s.high)finish(b,Math.min(b.run.end,b.run.start+60*(s.high-b.run.before)));
  }else if(b.tick)s.moisture=Math.max(0,Math.min(100,s.moisture+(m-value(b.tick)[0])*.55*[1,1.68,.4,1][b.i]));
  b.tick=t;
  const dt=new Date(t*1000+28800000).toISOString(),day=dt.slice(0,10);
  if(!b.run&&s.moisture<s.high){
   if(s.daily&&dt.slice(11,16)===s.at&&day!==b.day&&t-b.last>=600){b.day=day;start(b,t,s.minutes*60,'每日定时')}
   else if(s.auto&&t-b.last>=3600){const p=plan(b,db);if(p.seconds)start(b,t,p.seconds,p.reason)}
  }
  b.samples.push([t,{'soil.moisture':round(s.moisture),'soil.temp':round(temp+.25*(s.temp-28))}]);
  if(b.samples.length>120)b.samples.shift();
 }
 async function read(zone,action='',body={}){
  const db=await source,now=Math.floor(Date.now()/1000),b=beds.find(x=>x.name===zone)||beds[0];
  for(const z of beds){if(!z.tick)for(let i=5;i>0;i--)tick(z,now-i,db);tick(z,now,db)}
  if(action==='/demo'){
   if(b.run||body.low>=body.high)throw Error('请先结束模拟并核对上下限');
   b.settings={...body};log(b,now,'应用本页模拟策略');
  }else if(action==='/start')start(b,now,body.durationSec,'手动模拟');
  else if(action==='/stop'){finish(b,now);b.settings.auto=b.settings.daily=false;log(b,now,'暂停模拟计划')}
  const plans=Object.fromEntries(beds.map(x=>[x.name,plan(x,db)]));
  if(action==='curve')return {plot:b.name,status:'模拟',ts:now,values:b.samples.at(-1)[1],history:b.samples.slice(),advice:plans[b.name].reason,points:{'soil.moisture':['土壤含水量','%VWC'],'soil.temp':['土壤温度','°C']}};
  return {plans,demo:b,ready:false,now};
 }
 return {read,zones};
})();
