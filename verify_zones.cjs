const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[2]});
 try{
 const p=await b.newPage(),errors=[];
 p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
 p.setDefaultTimeout(4000);
 const base='http://127.0.0.1:'+process.argv[3];
 for(const width of [1440,390]){
  await p.setViewportSize({width,height:900});
  await p.goto(base+'/?zone=C&step=5&policy=短脉冲&fault=正常');
  for(const z of 'ABC'){
   await p.waitForSelector('#past a');
   await p.click('#pin'+z);
   if(z==='A')await p.screenshot({path:process.argv[4]+'/menu'+width+'.png',fullPage:true});
   await p.keyboard.press('Escape');assert(await p.isHidden('#zoneMenu'));
   const before=await p.inputValue('#zone');
   const value=(await p.innerText('#pin'+z)).match(/[\d.]+%/)[0];
   await p.click('#pin'+z);await p.click('#enterZone');await p.waitForSelector('#ctrl4');
   assert((await p.innerText('h1')).includes(z+' 区'));
   assert.equal(await p.inputValue('#step'),'5');assert.equal(await p.inputValue('#policy'),'短脉冲');
   assert((await p.textContent('#gauges')).includes(value));
   await p.selectOption('#period','7');await p.click('[data-chart=soil]');
   await p.waitForFunction(zone=>document.querySelector('#source').innerText.includes(zone+' 区土壤'),z);
   await p.click('#back');await p.waitForSelector('#past a');
   assert.equal(await p.inputValue('#zone'),before);
   await p.click('#pin'+z);await p.click('#showZone');
   assert.equal(await p.inputValue('#zone'),z);assert.equal(await p.inputValue('#step'),'5');
   assert(await p.isHidden('#zoneMenu'));console.log('PASS',width,z);
  }
 }
 assert.deepEqual(errors,[]);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
