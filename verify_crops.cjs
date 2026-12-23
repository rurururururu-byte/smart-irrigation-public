const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[2]});
 try{
  const p=await browser.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(4000);
  for(const zone of ['B','C']){
   for(const width of [1440,1366,1024,820,390,360]){
    await p.setViewportSize({width,height:width===1366?768:900});
    await p.goto('http://127.0.0.1:'+process.argv[3]+'/greenhouse.html?zone='+zone+'&step=100&policy=分区阶段');
    await p.waitForSelector('#device4');
    await p.waitForTimeout(160);
    const state=await p.evaluate(()=>{
     const picture=document.getElementById('picture'),box=picture.getBoundingClientRect();
     const pins=[...picture.querySelectorAll('button')].map(x=>x.getBoundingClientRect());
     const overlap=pins.some((r,i)=>pins.slice(i+1).some(b=>r.left<b.right&&r.right>b.left&&r.top<b.bottom&&r.bottom>b.top));
     return {overlap,out:pins.some(b=>b.left<box.left||b.right>box.right||b.top<box.top||b.bottom>box.bottom),
      photo:getComputedStyle(picture).backgroundImage,w:document.body.scrollWidth,h:document.body.scrollHeight};
    });
    console.log(zone,width,state.h,state.overlap,state.out);
    assert(state.photo.includes('house-'+zone.toLowerCase()+'.jpg'));
    assert((await p.innerText('#crop')).includes(zone==='B'?'甜椒':'马铃薯'));
    if(zone==='C')assert((await p.innerText('#stages')).includes('块茎膨大'));
    await p.screenshot({path:process.argv[4]+'/'+zone+width+'.png',fullPage:true});
    assert(!state.overlap&&!state.out&&state.w<=width);
    for(let k=0;k<5;k++){await p.click('#device'+k);assert.equal(await p.getAttribute('#device'+k,'aria-pressed'),'true')}
    await p.fill('#ctrl0','90');assert.match(await p.innerText('#out0'),/90%/);await p.click('#auto');
   }
  }
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
