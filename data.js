async function readStatic(url){
 const u=new URL(url,location.href),q=u.searchParams,z=q.get('zone'),m=q.get('metric'),day=q.get('day');
 if(u.pathname.endsWith('/api/history')){
  const scope=['soil','soil_c','meter'].includes(m)?z:'shared';
  const d=await (await fetch('data/'+scope+'-'+m+'.json')).json();
  if(day){
   d.points=d.days[day]||[];d.count=d.points.reduce((n,p)=>n+p[2],0);
   for(const k of ['falls','zeros'])d[k]=d[k].filter(t=>t.startsWith(day));
  }
  delete d.days;return Response.json(d);
 }
 if(u.pathname.includes('/api/')){
  const data=await (await fetch('replay.json')).json();
  return Response.json(data[m?m+z:'summary']);
 }
 return fetch(url);
}
