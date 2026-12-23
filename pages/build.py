"""Generate the public GitHub Pages site in an empty directory."""
import re,json,sys,sqlite3,shutil
from pathlib import Path
from irrigation.replay import ROOT
from irrigation.api import samples,summary
from irrigation.history import history,FIELDS
from irrigation.crop_demo import profile
from irrigation.strategy import FORECAST

out=Path(sys.argv[1])
out.mkdir(parents=True,exist_ok=True)
if any(out.iterdir()):raise ValueError("Empty output directory required")
src=ROOT/'static'
base='/smart-irrigation-public/'
(out/'.nojekyll').touch()
(out/'data').mkdir()
def dump(name,obj):
    (out/name).write_text(json.dumps(obj,ensure_ascii=False,separators=(',',':'),allow_nan=False))
dump('simulation.json',dict(profile=profile(),forecast=FORECAST))
dump('replay.json',dict(summary=summary('T02-A'),**{m+z:samples(z,m,None,None) for m in ['moisture','soil_c'] for z in 'ABC'}))
with sqlite3.connect((ROOT/'parma_v2.sqlite').as_uri()+'?mode=ro',uri=True) as db:
    for m,(table,col) in FIELDS.items():
        for z in ('ABC' if table in ('meter','soil') else 'A'):
            d=history(z,m)
            days=d['days']={}
            for t,v in db.execute(f'SELECT local_time,{col} FROM {table}_local WHERE zone=? ORDER BY ts_generation',(d['scope'],)):
                days.setdefault(t[:10],[]).append([t[:23],v,int(v is not None)])
            dump('data/'+d['scope']+'-'+m+'.json',d)
for name in ['vision','leaf-examples']:
    shutil.copytree(src/name,out/name)
for name in 'campus.jpg house-a.jpg house-b.jpg house-c.jpg park-view.png echarts.min.js compare.csv forecast.csv forecast.json lab.json LICENSE NOTICE'.split():
    shutil.copy(src/name,out/name)
for name in ['data.js','simulation.js','park-demo.js']:
    shutil.copy(Path(__file__).with_name(name),out/name)
csp="""<meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; connect-src 'self'; form-action 'none'; object-src 'none'; base-uri 'none'">"""
for ext,names in {
 'html':'index alerts decision demo greenhouse history lab leaf park strategy training',
 'css':'greenhouse home hub modules park soil water workspace',
 'js':'workspace home hub hub-view greenhouse history leaf feedback leaf-preprocess module-chart soil water park'
}.items():
 for stem in names.split():
    name=stem+'.'+ext
    s=(src/name).read_text()
    if name=='park.html':
        s=s.split('<section id="details"')[0]+'''<section id="details"><h2>虚拟设备 · 仅演示</h2><span hidden id="security"></span><ul id="list"></ul></section></main><script src="echarts.min.js"></script><script src="soil.js"></script><script src="park-demo.js"></script><script src="park.js"></script></html>'''
        s=re.sub('<a href="https://web.coolkit.cn/".*?</a>','',s).replace('/cloud.html','#details')
    if name=='decision.html':
        s=re.sub('.*weather.css.*|<option value="live">.*?</option>|<button [^>]*id="wxApply".*?</button>','',s)
        s=re.sub('<label id="pwRow".*?</label>','<span id="pwRow" hidden></span>',s)
        s=s.replace('离开页面后仍运行，服务重启重置','刷新或离开此页即重置').replace('或代入示例预报快照','')
    if name=='water.js':
        s=s[:s.index(' const path=')]+""" let epoch=0,loaded=false,busy=false;
 const api=(suffix='',body)=>simulation.read(bed.value,suffix,body);
 """+s[s.index(' async function refresh()'):]
        s=re.sub(r'{source:mode.value,reason:.*?};','{};',s).replace("$('waterPw').value='';",'').replace("mode.value==='live'","false")
    if name=='soil.js':
        s=s[:s.index('   const res=await fetch')]+"""   const d=await simulation.read(zone,'curve');
"""+s[s.index('   if(token!==seq)return;'):]
        s=re.sub('const follow=.*',"const follow=()=>update('demo');",s).replace("update('live')","update('demo')")
    if name in ['history.js','greenhouse.js','hub.js','demo.html']:s=s.replace('fetch(','readStatic(')
    if ext=='html':
        scripts='<script src="data.js"></script>'+('<script src="simulation.js"></script>' if stem in ['park','decision'] else '')
        s=re.sub(r'(<meta charset=[^>]*>)',lambda m:m[1]+csp+scripts,s,count=1,flags=re.I)
    s=s.replace('id="soilLive"','hidden id="soilLive"').replace('真实园区','示范园区').replace('现场监测','模拟监测').replace('智慧农业监测中心','智慧农业 · 公开演示').replace('/cloud.html','/park.html').replace('设备查询','示例设备').replace('易微联','模拟').replace('localStorage','sessionStorage')
    s=s.replace("replace('/index.html','/')","replace('index.html','')").replace("['/',","['"+base+"',").replace("url('/',","url('"+base+"',").replace('href="/"','href="'+base+'"')
    s=re.sub(r"""(["'`(])/(?!smart-irrigation-public/|(?:start|stop|demo)\b(?!\.))(?=[a-zA-Z?])""",lambda m:m[1]+base,s)
    s=s.replace("url('/'+k","url('/"+base+"'+k")
    (out/name).write_text(s)
