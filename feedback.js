// Only user-confirmed embeddings are used for gradients. The gallery is evaluation-only.
const STORE='leaf-feedback-v1',dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const emptyState=()=>({generation:2,uploads:0,samples:[],history:[],active:0,auto:false});
let state=emptyState(),base,hold,offerRow,current,busy=false,running=false,cancelled=false;
const version=i=>'V2.'+i, pct=(n,d)=>d?(100*n/d).toFixed(1)+'%':'—';
function persist(next){
 try{sessionStorage.setItem(STORE,JSON.stringify(next))}
 catch{el('training').textContent='浏览器存储不可用或已满，本次更改未保存。';return false}
 state=next;return true;
}
function activeHead(){return current}
function probabilities(x,h){
 const z=h.weights.map((w,k)=>dot(x,w)+h.bias[k]);
 const top=Math.max(...z),e=z.map(v=>Math.exp(v-top)),s=e.reduce((a,b)=>a+b,0);
 return e.map(v=>v/s);
}
function score(x,h){
 let similarity=-Infinity;
 for(const r of base.references)similarity=Math.max(similarity,dot(x,r));
 if(similarity<base.cutoff)return {id:-1,similarity,error:'无法可靠识别 · 与已知叶片差异较大'};
 const p=probabilities(x,h),best=Math.max(...p);
 return {id:best>=base.minimum?p.indexOf(best):-1,p,similarity};
}
function fitHead(n){
 const h={weights:base.weights.map(w=>w.slice()),bias:base.bias.slice()};
 for(let epoch=0;epoch<5;epoch++){
  for(let j=0;j<n;j++){
   const {vec,label}=state.samples[j],p=probabilities(vec,h);
   for(let k=0;k<p.length;k++){
    const step=.18*((k===label?1:0)-p[k]);
    h.bias[k]+=step*.05;
    for(let i=0;i<vec.length;i++)h.weights[k][i]+=step*vec[i];
   }
  }
 }
 return h;
}
function evaluate(h){
 const result={ok:0,bad:0,reject:0};
 for(const {vec,label} of Object.values(hold)){
  const id=score(vec,h).id;
  result[id<0?'reject':id===label?'ok':'bad']++;
 }
 return result;
}
function feedbackReset(){
 offerRow=null;el('feedback').hidden=true;el('fix').hidden=true;el('notice').textContent='';
}
function countUpload(){
 persist({...state,uploads:state.uploads+1});render();
}
async function offer(file,vec,prediction,token){
 const digest=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
 if(token!==sequence)return;
 const hash=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
 if(Object.values(hold).some(r=>r.hash===hash||dot(vec,r.vec)>.999)){
  el('notice').textContent='此图与留出样本相同或非常相似，仅用于测试。';return;
 }
 if(state.samples.some(r=>r.hash===hash||dot(vec,r.vec)>.9999)){
  el('notice').textContent='同图已标注，不重复计入。';return;
 }
 offerRow={hash,vec,pred:prediction.id,version:state.active};
 el('truth').value='';el('feedback').hidden=false;el('yes').disabled=prediction.id<0;
}
function record(label){
 if(!offerRow||label<0||label>=base.labels.length)return;
 const row={...offerRow,label},samples=[...state.samples,row];
 if(!persist({...state,samples}))return;
 feedbackReset();el('notice').textContent='已记录真实标签 · '+base.labels[label];render();
 if(state.auto&&pending()>=10)train();
}
function pending(){return state.samples.length-(state.history.at(-1)?.n||0)}
function activeMetrics(){return state.active?state.history[state.active-1]:initialScore}
let initialScore;
function eligible(r){return r.ok>activeMetrics().ok&&r.bad<=activeMetrics().bad}
function train(){
 if(busy||running||!pending())return;
 busy=true;render();el('training').textContent='正在更新分类层并验证…';
 setTimeout(()=>{
  try{
   const n=state.samples.length,entry={n,...evaluate(fitHead(n)),time:new Date().toLocaleString('zh-CN')};
   if(persist({...state,history:[...state.history,entry]})){
    el('training').textContent=version(state.history.length)+' 已验证。'+(eligible(entry)?'满足启用条件，请核对后手动启用。':'未超过当前版本，继续使用 '+version(state.active)+'。');
   }
  }finally{busy=false;render()}
 },30);
}
function makeTable(container,headers){
 const t=document.createElement('table');el(container).replaceChildren(t);
 const add=values=>{const row=t.insertRow();for(const v of values){const cell=row.insertCell();if(v instanceof Node)cell.append(v);else cell.textContent=v}return row};
 add(headers);return add;
}
function switchTo(i){
 if(busy||running)return;
 const next=i?fitHead(state.history[i-1].n):base;
 if(!persist({...state,active:i}))return;
 current=next;reset();render();el('training').textContent='当前使用 '+version(i)+'，请重新选图。';
}
function render(){
 const n=state.samples.length,ok=state.samples.filter(s=>s.label===s.pred).length,ref=state.samples.filter(s=>s.pred<0).length;
 el('stats').textContent='当前 '+version(state.active)+'　上传 '+state.uploads+' 次 · 标注 '+n+' 张 · 待训练 '+pending()+' 张 · 训练 '+state.history.length+' 次。标注前预测正确 '+ok+'，错误 '+(n-ok-ref)+'，拒识 '+ref+'，总体正确率 '+pct(ok,n)+'（跨版本，仅已确认样本）。';
 el('auto').checked=state.auto;
 el('train').disabled=!pending()||busy||running;
 el('auto').disabled=el('wipe').disabled=busy||running;
 el('runs').querySelectorAll('button:not(#cancel)').forEach(b=>b.disabled=busy||running);
 const add=makeTable('versions',['版本','新增库累计','正确 / 错误 / 拒识','总体正确率','状态']);
 const all=[initialScore,...state.history];
 all.forEach((r,i)=>{
  let action=i===state.active?'使用中':'保留';
  if(i!==state.active&&(eligible(r)||i===0||r.used)){
   action=document.createElement('button');action.disabled=busy||running;action.textContent=i===0||r.used?'恢复':'启用';
   action.onclick=()=>{if(i)r.used=true;switchTo(i)};
  }
  const row=add([version(i),r.n||0,[r.ok,r.bad,r.reject].join(' / '),pct(r.ok,125),action]);
  if(r.time)row.cells[0].append(document.createElement('br'),r.time);
 });
 const c=el('curve');c.hidden=all.length<2;
 if(!c.hidden){
  const g=c.getContext('2d');g.clearRect(0,0,c.width,c.height);g.font='16px sans-serif';g.fillStyle='#145747';g.strokeStyle='#207958';g.lineWidth=3;
  const last=all.slice(-10),lo=Math.min(...last.map(r=>r.ok))-1,hi=Math.max(...last.map(r=>r.ok))+1;
  g.beginPath();last.forEach((r,i)=>{const x=45+780*i/(last.length-1),y=30+85*(hi-r.ok)/(hi-lo);g.lineTo(x,y);g.fillText(pct(r.ok,125),x-21,y-9);g.fillText(version(all.length-last.length+i),x-20,147)});g.stroke()
 }
 const list=makeTable('attempts',['版本','识别时预测','确认标签']);
 for(const s of state.samples.slice().reverse())list([version(s.version),base.labels[s.pred]||'拒识',base.labels[s.label]]);
}
async function readSample(file){
 const response=await fetch('/smart-irrigation-public/leaf-examples/'+file);
 if(!response.ok)throw Error('图片读取失败');
 const image=await createImageBitmap(await response.blob());
 const c=document.createElement('canvas');c.width=c.height=256;
 const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(image,0,0,256,256);image.close();
 return quality(g.getImageData(0,0,256,256).data)?-1:score(extract(c),current).id;
}
async function batch(size){
 if(running||busy)return;
 running=true;cancelled=false;render();el('cancel').disabled=false;
 const files=base.gallery.slice(),v=version(state.active);
 for(let i=files.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[files[i],files[j]]=[files[j],files[i]]}
 let ok=0,bad=0,ref=0,done=0;
 const matrix=base.labels.map(()=>Array(base.labels.length+1).fill(0));
 el('meter').max=size;el('meter').value=0;el('errors').replaceChildren();
 const add=makeTable('matrixBox',['实际 / 预测',...base.labels.map((_,i)=>i+1),'拒识']);
 const cells=matrix.map((r,i)=>add([(i+1)+' '+base.labels[i],...r]).cells);
 function update(status){
  el('batchStats').textContent=v+' · '+status+' '+done+'/'+size+'　正确 '+ok+'（'+pct(ok,done)+'） 错误 '+bad+'（'+pct(bad,done)+'） 拒识 '+ref+'（'+pct(ref,done)+'）';
 }
 update('运行中');
 try{
  for(const file of files.slice(0,size)){
   if(cancelled)break;
   const id=await readSample(file),truth=hold[file].label,col=id<0?base.labels.length:id;
   cells[truth][col+1].textContent=++matrix[truth][col];
   if(id===truth)ok++;else{
    if(id<0)ref++;else bad++;
    const img=new Image(),btn=document.createElement('button');img.src='/smart-irrigation-public/leaf-examples/'+file;img.alt='';
    btn.append(img,'实际 '+base.labels[truth],document.createElement('br'),'预测 '+(base.labels[id]||'拒识'));
    btn.onclick=()=>{el('choices').children[base.gallery.indexOf(file)].click();el('view').scrollIntoView()};el('errors').append(btn);
   }
   el('meter').value=++done;update('运行中');await new Promise(r=>setTimeout(r,12));
  }
  update(done===size?'已完成':'已停止');
 }catch{update('中断，请检查图片与模型')}
 finally{running=false;el('cancel').disabled=true;render();if(state.auto&&pending()>=10)train()}
}
async function setupFeedback(head){
 base=head;hold=await fetch('/smart-irrigation-public/vision/holdout.json').then(r=>r.json());
 if(base.gallery.some(name=>!hold[name]))throw Error('图库不完整');
 try{state=JSON.parse(sessionStorage.getItem(STORE))||emptyState()}catch{}
 if(state.generation!==2){
  // The encoder and label order are unchanged. Revalidate on the new head.
  state={...state,generation:2,active:0,previousHistory:state.history,history:[]};
  if(state.samples.length)state.history.push({n:state.samples.length,...evaluate(fitHead(state.samples.length)),time:new Date().toLocaleString('zh-CN')});
  if(persist(state))el('training').textContent='已切换到扩容模型，原有标注已保留。旧版本成绩已归档。';
 }
 initialScore=evaluate(base);current=state.active?fitHead(state.history[state.active-1].n):base;
 el('truth').add(new Option('选择真实类别',''));base.labels.forEach((name,i)=>el('truth').add(new Option(name,i)));
 el('yes').onclick=()=>record(offerRow.pred);
 el('no').onclick=()=>{el('fix').hidden=false;el('truth').focus()};
 el('save').onclick=()=>{if(el('truth').value===''){el('notice').textContent='请先选择真实类别。';return}record(Number(el('truth').value))};
 el('skip').onclick=()=>{feedbackReset();el('notice').textContent='本图已跳过，不参与统计和训练。'};
 el('auto').onchange=()=>{persist({...state,auto:el('auto').checked});render();if(state.auto&&pending()>=10)train()};
 el('train').onclick=train;
 el('wipe').onclick=()=>{if(confirm('删除本浏览器所有标注、版本和统计，恢复初始模型？')&&persist(emptyState())){current=base;reset();render();el('training').textContent='本机记录已删除。'}};
 [10,30,125].forEach((n,i)=>el('runs').children[i].onclick=()=>batch(n));
 el('cancel').onclick=()=>cancelled=true;render();
}
