const el=id=>document.getElementById(id),canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
let model,sequence=0;
let encoder;
function quality(px){
 let sum=0,edges=0,visible=0,clipped=0;
 const gray=new Float32Array(256*256);
 for(let i=0;i<gray.length;i++){
  const j=i*4;
  gray[i]=px[j]*.299+px[j+1]*.587+px[j+2]*.114;
  visible+=Number(px[j+3]>128);
  sum+=gray[i];clipped+=Number(gray[i]>247);
 }
 if(visible<gray.length*.35)return '透明区域过多，请使用实拍照片';
 if(sum/gray.length<35)return '照片过暗，请增加光照后重拍';
 if(sum/gray.length>230||clipped>gray.length*.75)return '照片过曝，请避开强光后重拍';
 for(let y=32;y<224;y++)for(let x=32;x<224;x++){
  const i=y*256+x;
  edges+=(4*gray[i]-gray[i-1]-gray[i+1]-gray[i-256]-gray[i+256])**2;
 }
 if(edges/(192*192)<12)return '细节不足或画面模糊，请对焦叶片后重拍';
}
function extract(source){
 const vec=tf.tidy(()=>{
  const input=tf.image.resizeBilinear(tf.browser.fromPixels(source),[224,224],false,true).toFloat().div(127.5).sub(1).expandDims();
  const v=encoder.predict(input).flatten();
  return v.div(v.norm().maximum(1e-8)).dataSync();
 });
 return Array.from(vec);
}
function reset(){
 feedbackReset();
 el('answer').hidden=true;el('answer').open=false;el('reference').textContent='';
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
 reset();recognize(f,sequence,true);
};
async function recognize(f,token,local=false,example=null){
 if(local)countUpload();
 if(!['image/jpeg','image/png'].includes(f.type)||f.size>8388608){el('result').textContent='请选择 8 MB 以内的 JPEG 或 PNG';return}
 try{
  const image=await createImageBitmap(f);
  if(token!==sequence){image.close();return}
  if(Math.min(image.width,image.height)<128){image.close();el('result').textContent='图片尺寸过小，短边至少需要 128 像素';return}
  ctx.drawImage(image,0,0,256,256);image.close();canvas.hidden=false;el('tip').hidden=true;
  const issue=quality(ctx.getImageData(0,0,256,256).data);
  if(issue){el('result').textContent=issue;return}
  el('result').textContent='正在检查叶片…';
  await new Promise(resolve=>setTimeout(resolve,10));if(token!==sequence)return;
  let prediction;
  try{const vec=extract(canvas);prediction=score(vec,activeHead());if(local)await offer(f,vec,prediction,token);if(token!==sequence)return}catch{el('result').textContent='模型运行失败，请刷新页面重试';return}
  if(example && hold[example]){
   el('reference').textContent='PlantVillage 标注 · '+model.labels[hold[example].label]+'（仅供核对，不参与预测）';
   el('answer').hidden=false;
  }
  const {p,error}=prediction;
  if(error){el('result').textContent=error;return}
  const best=Math.max(...p);
  el('result').textContent=prediction.id<0?'未确认 · 以下为候选':'最高评分 · '+model.labels[p.indexOf(best)];
  if(prediction.id<0){
   const note=document.createElement('p');
   note.textContent='图片已通过画质检查。最高评分 '+(100*best).toFixed(1)+'%，低于 '+(model.minimum*100).toFixed(0)+'% 判定线。此图计为拒识。';
   el('scores').append(note);
  }
  p.map((v,i)=>({v,i})).sort((a,b)=>b.v-a.v).slice(0,3).forEach(({v,i})=>{const bar=document.createElement('progress');bar.value=v;bar.max=1;bar.setAttribute('aria-label',model.labels[i]);el('scores').append(model.labels[i]+'　'+(v*100).toFixed(1)+'%',bar)});
 }catch{if(token===sequence)el('result').textContent='图片无法读取，请重新选择'}
};
function activate(m){
 model=m;reset();
 el('scope').textContent='番茄、苹果、马铃薯、甜椒 · 11 种组合，显示评分前三项。低分只显示候选，画质或相似度不足时不分类。';
 el('matrix').replaceChildren();el('choices').replaceChildren();
 const refused=m.confusion.reduce((n,r)=>n+r.at(-1),0);
 const correct=m.confusion.reduce((n,r,i)=>n+r[i],0);
 el('eval').textContent='初始模型 · 留出 '+m.test+' 张 · 正确 '+correct+' · 错误 '+(m.test-refused-correct)+' · 拒识 '+refused;
 m.confusion.forEach((line,i)=>{
  const row=el('matrix').insertRow(),n=line.reduce((a,b)=>a+b,0);
  for(const v of [m.labels[i],n,line[i],line.at(-1),(100*line[i]/n).toFixed(1)+'%'])row.insertCell().textContent=v;
 });
 const files=m.gallery;
 const pages=Math.ceil(files.length/12);
 el('total').textContent='共 '+files.length+' 张';
 files.forEach((file,i)=>{
  const id=String(i+1).padStart(2,'0');
  const b=document.createElement('button'),img=new Image();
  img.dataset.src='/leaf-examples/'+file;img.alt='';b.append(img,'示例 '+id);
  b.onclick=async()=>{
   reset();const token=sequence;b.setAttribute('aria-pressed','true');
   try{
    const response=await fetch(img.dataset.src);
    if(!response.ok)throw Error();
    const file=await response.blob();
    if(token===sequence)await recognize(file,token,false,img.dataset.src.split('/').pop());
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
 await tf.setBackend('cpu');await tf.ready();
 const [net,head]=await Promise.all([tf.loadLayersModel('/vision/model.json'),fetch('/vision/head.json?v=2').then(r=>r.json())]);
 encoder=tf.model({inputs:net.inputs,outputs:net.getLayer('global_average_pooling2d_1').output});
 await setupFeedback(head);
 activate(head);
}
init().catch(()=>{el('result').textContent='无法加载本地模型，请检查服务并刷新。'});
