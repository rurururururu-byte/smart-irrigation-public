let ready=false;
function operatorSetup(value){
 ready=value===true;
 el('security').hidden=typeof value!=='boolean';
 el('passwordBtn').textContent=ready?'验证控制密码':'设置控制密码';
 el('passwordBtn').onclick=()=>promptOperator(ready?'verify':'setup');
}
function promptOperator(mode,target={},title=''){
 const modal=el('opDialog'),form=el('opForm'),pw=el('opPassword'),again=el('opAgain');
 form.reset();el('opError').textContent='';
 el('opTitle').textContent=title||el('passwordBtn').textContent;
 el('opNotice').textContent=mode==='switch'?'将操作现场设备，请核对通道及动作。':'本机独立密码，10–128 位。请勿使用易微联密码或 APP SECRET。';
 again.hidden=mode!=='setup';again.required=!again.hidden;
 el('opSubmit').textContent=mode==='switch'?'确认下发':mode==='setup'?'保存密码':'仅验证';
 modal.onclose=()=>form.reset();
 form.onsubmit=async e=>{
  e.preventDefault();
  if(mode==='setup'&&pw.value!==again.value){el('opError').textContent='两次密码不一致';return}
  const btn=el('opSubmit');btn.disabled=true;
  try{
   const pending=post('operator',{mode,...target,password:pw.value});
   form.reset();
   const result=await pending;
   modal.close();if(mode==='setup')operatorSetup(true);
   if(mode==='switch')await load();
   el('opResult').textContent=result.message;
  }catch(err){el('opError').textContent=err.message;pw.focus()}
  finally{btn.disabled=false}
 };
 modal.showModal();pw.focus();
}
function switchPanel(item,d){
 const card=document.createElement('div');card.className='switchCard';
 const title=document.createElement('strong');
 title.textContent=d.online!==true?'现场控制已锁定 · 设备未在线，离线不补发':Object.keys(d.approved||{}).length?'现场控制 · 仅限已确认通道':'现场控制已锁定 · 待确认接线与授权';
 card.append(title);
 const grid=document.createElement('div');grid.className='channels';card.append(grid);
 for(let channel=1;channel<=4;channel++){
  const key='通道 '+channel,state=d.inspection.values[key],loadName=d.approved?.[channel];
  const b=document.createElement('button');b.className='channel';
  b.disabled=d.online!==true||!loadName||!['开','关'].includes(state);
  const action=state==='开'?'关闭':'开启';
  b.textContent=key+(loadName?' · '+loadName:'')+'　'+(b.disabled?'锁定':action);
  b.onclick=()=>ready?promptOperator('switch',{channel,desired:state==='开'?'off':'on',ref:d.ref,confirm:true},action+' · '+d.name+' · '+key+' · '+loadName):promptOperator('setup');
  grid.append(b);
 }
 item.append(card);
}
