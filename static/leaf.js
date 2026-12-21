const el=id=>document.getElementById(id),canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
let model,sequence=0;
function features(pixels){
 const values=Array.from({length:9},()=>({sum:0,sq:0,n:0,hist:Array(24).fill(0)}));
 for(let y=32;y<224;y++)for(let x=32;x<224;x++){
  const pos=(y*256+x)*4,r=pixels[pos],g=pixels[pos+1],b=pixels[pos+2];
  const channels=[r,g,b,g-r,g-b,r-b,2*g-r-b];
  if(y<223)channels[7]=Math.abs(g-pixels[pos+1025]);
  if(x<223)channels[8]=Math.abs(g-pixels[pos+5]);
  channels.forEach((v,i)=>{const s=values[i];s.n++;s.sum+=v;s.sq+=v*v;s.hist[Math.min(23,Math.max(0,Math.floor(v/16)+8))]++});
 }
 return values.flatMap(s=>[s.sum/s.n,Math.sqrt(Math.max(0,s.sq/s.n-(s.sum/s.n)**2)),...s.hist.map(x=>x/s.n)]);
}
function predict(pixels){
 const x=features(pixels).map((v,i)=>(v-model.mean[i])/model.scale[i]);
 const z=model.weights.map((w,k)=>w.reduce((a,b,i)=>a+b*x[i],model.bias[k]));
 const exp=z.map(v=>Math.exp(v-Math.max(...z))),sum=exp.reduce((a,b)=>a+b);
 return exp.map(v=>v/sum);
}
function reset(){
 for(const b of el("choices").children)b.setAttribute("aria-pressed","false");
 sequence++;ctx.clearRect(0,0,256,256);canvas.hidden=true;el('tip').hidden=false;
 el('scores').replaceChildren();el('file').value='';el('result').textContent=model?'等待选择照片':'模型尚未就绪';
}
el('clear').onclick=reset;
document.querySelector('label').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();el('file').click()}};
el('examples').onclick=()=>{
 el('gallery').hidden=!el('gallery').hidden;
 el('examples').setAttribute('aria-expanded',String(!el('gallery').hidden));
};
el('file').onchange=e=>{
 const f=e.target.files[0];if(!f)return;
 reset();recognize(f,sequence);
};
async function recognize(f,token){
 if(!['image/jpeg','image/png'].includes(f.type)||f.size>8388608){el('result').textContent='请选择 8 MB 以内的 JPEG 或 PNG';return}
 try{
  const image=await createImageBitmap(f,{resizeWidth:256,resizeHeight:256});
  if(token!==sequence){image.close();return}
  ctx.drawImage(image,0,0,256,256);image.close();canvas.hidden=false;el('tip').hidden=true;
  const p=predict(ctx.getImageData(0,0,256,256).data);
  const best=Math.max(...p);
  el('result').textContent=(best<.65?'评分偏低，请复核 · ':'最高评分 · ')+model.labels[p.indexOf(best)];
  p.map((v,i)=>({v,i})).sort((a,b)=>b.v-a.v).slice(0,3).forEach(({v,i})=>{const bar=document.createElement('progress');bar.value=v;bar.max=1;bar.setAttribute('aria-label',model.labels[i]);el('scores').append(model.labels[i]+'　'+(v*100).toFixed(1)+'%',bar)});
 }catch{if(token===sequence)el('result').textContent='图片无法读取，请重新选择'}
};
function activate(m,multi){
 model=m;reset();
 el('multi').setAttribute('aria-pressed',String(multi));
 el('single').setAttribute('aria-pressed',String(!multi));
 el('scope').textContent=multi?'番茄、苹果、马铃薯、甜椒 · 11 种组合，显示评分前三项。最高分低于 65% 时提示复核。':'仅适用于番茄 · 健康、早疫病、晚疫病。';
 el('matrix').replaceChildren();el('choices').replaceChildren();
 el('eval').textContent='留出测试 · '+m.test+' 张 · '+(multi?'作物与状态联合':'番茄专项')+'准确率 '+(m.accuracy*100).toFixed(1)+'%';
 m.confusion.forEach((line,i)=>{
  const row=el('matrix').insertRow(),n=line.reduce((a,b)=>a+b,0);
  for(const v of [m.labels[i],n,line[i],(100*line[i]/n).toFixed(1)+'%'])row.insertCell().textContent=v;
 });
 const files=multi?m.gallery:Array.from({length:60},(_,i)=>'sample-'+String(i+1).padStart(2,'0')+'.jpg');
 const pages=Math.ceil(files.length/12);
 el('total').textContent='共 '+files.length+' 张';
 files.forEach((file,i)=>{
  const id=String(i+1).padStart(2,'0');
  const b=document.createElement('button'),img=new Image();
  img.dataset.src='/leaf-examples/'+file;img.alt='';b.append(img,'示例 '+id);
  b.onclick=async()=>{
   reset();const token=sequence;b.setAttribute('aria-pressed','true');
   try{
    const response=await fetch(img.src);
    if(!response.ok)throw Error();
    const file=await response.blob();
    if(token===sequence)await recognize(file,token);
   }catch{if(token===sequence)el('result').textContent='示例加载失败，请重试'}
  };
  el('choices').append(b);
 });
 let page=0;
 function turn(n){
  page=Math.min(pages-1,Math.max(0,n));
  [...el('choices').children].forEach((b,i)=>{
   b.hidden=Math.floor(i/12)!==page;
   const img=b.firstChild;
   if(!b.hidden&&!img.hasAttribute('src'))img.src=img.dataset.src;
  });
  el('page').textContent=(page+1)+' / '+pages;
  el('prev').disabled=page===0;el('next').disabled=page===pages-1;
 }
 el('prev').onclick=()=>turn(page-1);el('next').onclick=()=>turn(page+1);turn(0);
 el('examples').disabled=false;el('file').disabled=false;reset()
}
async function init(){
 const tomato=await fetch('/leaf-model.json').then(r=>r.json());
 try{
  const all=await fetch('/crop-model.json').then(r=>r.json());
  el('multi').onclick=()=>activate(all,true);
  el('single').onclick=()=>activate(tomato,false);
  activate(all,true);
 }catch{
  el('multi').disabled=true;activate(tomato,false);
 }
}
init().catch(()=>el('result').textContent='未能加载模型，请检查本机服务');
