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
let upload=null;
function reset(){
 upload=null;el('photoModes').hidden=true;
 feedbackReset();
 el('answer').hidden=true;el('answer').open=false;el('reference').textContent='';
 for(const b of el("choices").children)b.setAttribute("aria-pressed","false");
 sequence++;ctx.clearRect(0,0,256,256);canvas.hidden=true;el('tip').hidden=false;
 el('scores').replaceChildren();el('file').value='';el('result').textContent=model?'等待选择照片':'模型尚未就绪';
}
el('clear').onclick=reset;
document.querySelector('label').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();el('file').click()}};
const gallery=el('gallery');
el('examples').onclick=()=>{
 gallery.showModal();
 el('examples').setAttribute('aria-expanded','true');
};
el('galleryClose').onclick=()=>gallery.close();
gallery.onclose=()=>el('examples').setAttribute('aria-expanded','false');
gallery.onclick=e=>{
 if(e.target!==gallery)return;
 const r=gallery.getBoundingClientRect();
 if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)gallery.close();
};
el('file').onchange=e=>{
 const f=e.target.files[0];if(!f)return;
 reset();countUpload();recognize(f,sequence,true);
};
function switchPhoto(auto){
 const file=upload;
 if(!file)return;
 reset();recognize(file,sequence,true,null,auto);
}
el('autoPhoto').onclick=()=>switchPhoto(true);
el('rawPhoto').onclick=()=>switchPhoto(false);
function explainScore(name,result){
 const line=document.createElement('p');
 const similarity='相似度 '+result.similarity.toFixed(4);
 line.textContent=name+' · '+similarity+(result.p?
  '，最高分类评分 '+(Math.max(...result.p)*100).toFixed(1)+'%'+(result.id<0?'，未达到判定线':''):
  '，低于 '+model.cutoff.toFixed(4)+'，未进入分类');
 el('scores').append(line);
}
async function recognize(f,token,local=false,example=null,auto=true){
 if(!['image/jpeg','image/png'].includes(f.type)||f.size>8388608){el('result').textContent='请选择 8 MB 以内的 JPEG 或 PNG';return}
 try{
  const image=await createImageBitmap(f);
  if(token!==sequence){image.close();return}
  if(Math.min(image.width,image.height)<128){image.close();el('result').textContent='图片尺寸过小，短边至少需要 128 像素';return}
  ctx.drawImage(image,0,0,256,256);canvas.hidden=false;el('tip').hidden=true;
  const issue=quality(ctx.getImageData(0,0,256,256).data);
  let processed=null;
  if(local&&!issue){
   upload=f;
   processed=auto?prepareLeaf(image):null;
   if(processed)ctx.drawImage(processed,0,0);
   el('photoModes').hidden=false;
   el('autoPhoto').setAttribute('aria-pressed',String(auto));
   el('rawPhoto').setAttribute('aria-pressed',String(!auto));
   el('photoNote').textContent=processed?'已提取叶片并等比例居中。若病斑或叶缘缺失，请切换到原图识别。':
    auto?'未能分离单片叶子，已使用原图识别。建议在素色背景下拍摄单片叶子。':'正在使用原图，未去除背景。';
  }
  if(issue){image.close();el('result').textContent=issue;return}
  el('result').textContent='正在检查叶片…';
  await new Promise(resolve=>setTimeout(resolve,10));if(token!==sequence){image.close();return}
  let prediction;
  try{
   let vec=extract(canvas);
   prediction=score(vec,activeHead());
   if(local)explainScore(processed?'预处理图':'原图',prediction);
   if(processed&&prediction.id<0){
    ctx.clearRect(0,0,256,256);
    ctx.drawImage(image,0,0,256,256);
    const rawVec=extract(canvas),raw=score(rawVec,activeHead());
    explainScore('原图',raw);
    if(raw.id>=0||(!prediction.p&&raw.p)){
     vec=rawVec;prediction=raw;
     el('photoNote').textContent='预处理图未通过判定，当前预览和评分来自原图。';
    }else{
     ctx.drawImage(processed,0,0);
     el('photoNote').textContent='两种方式均未确认类别，当前显示预处理图。可切换到原图查看。';
    }
   }
   if(local)await offer(f,vec,prediction,token);
   if(token!==sequence)return;
  }catch{if(token===sequence)el('result').textContent='模型运行失败，请刷新页面重试';return}
  finally{image.close()}
  if(example && hold[example]){
   el('reference').textContent='PlantVillage 标注 · '+model.labels[hold[example].label]+'（仅供核对，不参与预测）';
   el('answer').hidden=false;
  }
  const {p,error}=prediction;
  if(error){
   el('result').textContent=error;
   const hint=document.createElement('p');
   hint.textContent='仅支持番茄、苹果、马铃薯和甜椒的部分叶片状态。若属于这些作物，请在自然散射光下，用素色背景拍一片完整叶子，让叶片占画面大部分。';
   el('scores').append(hint);return;
  }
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

 el('total').textContent='共 '+files.length+' 张';
 files.forEach((file,i)=>{
  const id=String(i+1).padStart(2,'0');
  const b=document.createElement('button'),img=new Image();
  img.loading='lazy';img.src='/smart-irrigation-public/leaf-examples/'+file;img.alt='';b.append(img,'示例 '+id);
  b.onclick=async()=>{
   gallery.close();
   reset();const token=sequence;b.setAttribute('aria-pressed','true');
   try{
    const response=await fetch(img.src);
    if(!response.ok)throw Error();
    const file=await response.blob();
    if(token===sequence)await recognize(file,token,false,img.src.split('/').pop());
   }catch{if(token===sequence)el('result').textContent='示例加载失败，请重试'}
  };
  el('choices').append(b);
 });
 el('examples').disabled=false;el('file').disabled=false;reset()
}
async function init(){
 await tf.setBackend('cpu');await tf.ready();
 const [net,head]=await Promise.all([tf.loadLayersModel('/smart-irrigation-public/vision/model.json'),fetch('/smart-irrigation-public/vision/head.json?v=2').then(r=>r.json())]);
 encoder=tf.model({inputs:net.inputs,outputs:net.getLayer('global_average_pooling2d_1').output});
 await setupFeedback(head);
 activate(head);
}
init().catch(()=>{el('result').textContent='无法加载本地模型，请检查服务并刷新。'});
