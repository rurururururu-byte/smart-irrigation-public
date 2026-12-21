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
  el('result').textContent='最高评分 · '+model.labels[p.indexOf(Math.max(...p))];
  p.forEach((v,i)=>{const bar=document.createElement('progress');bar.value=v;bar.max=1;bar.setAttribute('aria-label',model.labels[i]);el('scores').append(model.labels[i]+'　'+(v*100).toFixed(1)+'%',bar)});
 }catch{if(token===sequence)el('result').textContent='图片无法读取，请重新选择'}
};
fetch('/leaf-model.json').then(r=>r.json()).then(m=>{
 model=m;el('eval').textContent='留出测试 · '+m.test+' 张 · 准确率 '+(m.accuracy*100).toFixed(1)+'%';
 m.confusion.forEach((line,i)=>{const row=el('matrix').insertRow();row.insertCell().textContent=m.labels[i];line.forEach((v,j)=>{const cell=row.insertCell();cell.textContent=v;if(i===j)cell.className='good'})});
 Array.from({length:60},(_,i)=>String(i+1).padStart(2,'0')).forEach(id=>{
  const b=document.createElement('button'),img=new Image();
  img.dataset.src='/leaf-examples/sample-'+id+'.jpg';img.alt='';b.append(img,'示例 '+id);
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
  page=Math.min(4,Math.max(0,n));
  [...el('choices').children].forEach((b,i)=>{
   b.hidden=Math.floor(i/12)!==page;
   const img=b.firstChild;
   if(!b.hidden&&!img.hasAttribute('src'))img.src=img.dataset.src;
  });
  el('page').textContent=(page+1)+' / 5';
  el('prev').disabled=page===0;el('next').disabled=page===4;
 }
 el('prev').onclick=()=>turn(page-1);el('next').onclick=()=>turn(page+1);turn(0);
 el('examples').disabled=false;el('file').disabled=false;reset()
}).catch(()=>el('result').textContent='未能加载模型，请检查本机服务');
