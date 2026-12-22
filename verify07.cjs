const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[2]});
 try {
 const p=await browser.newPage({viewport:{width:1360,height:960}});
 p.setDefaultTimeout(10000);
 const errors=[];
 p.on('pageerror',e=>errors.push(String(e)));
 const base='http://127.0.0.1:'+process.argv[3];
 const shot=async name=>{await p.waitForTimeout(850);await p.screenshot({path:process.argv[4]+'/'+name+'.png',fullPage:true}); console.log('PASS',name,await p.title())};
 const move=async name=>{await p.getByRole('link',{name,exact:true}).first().click();await p.waitForSelector('.ag-links');assert.equal(await p.locator('.ag-links a').count(),9)};
 await p.goto(base+'/history.html');
 await p.click('#zones button:nth-child(3)'); await p.selectOption('#metric','meter');
 await p.waitForFunction(()=>document.querySelector('#warn').textContent.includes('3 次'));
 await shot('01-历史水表');
 await move('墒情预测');await p.waitForFunction(()=>document.querySelector('#summary').textContent.startsWith('C 区'));await shot('02-预测对照');
 await move('分区回放');await p.waitForFunction(()=>document.querySelector('#detail').textContent.includes('0 L'));await p.click('nav button:first-child');await p.waitForFunction(()=>document.querySelector('#detail').textContent.includes('20 L'));assert.match(await p.innerText('#samples'),/关阀已确认/);await shot('03-分区回放');
 await move('灌溉实验室');await p.waitForSelector('#trace button');assert.equal(await p.inputValue('#zone'),'A');
 await p.locator('#trace button').first().click();assert.equal(await p.inputValue('#step'),'2');await shot('04-灌溉核算');
 await p.selectOption('#fault','回执超时');await p.locator('#trace button').first().click();assert.match(await p.innerText('#event'),/锁定/);await shot('05-超时锁定');
 await p.selectOption('#fault','缺测');await p.locator('#trace button').first().click();assert.match(await p.innerText('#event'),/缺测/);await shot('06-缺测隔离');
 await p.selectOption('#fault','漂移');
 await p.locator('#trace button',{hasText:'00:40'}).click();
 assert.match(await p.innerText('#event'),/疑似漂移/);
 assert.match(await p.innerText('#offset'),/\+1.80/);
 await shot('09-疑似漂移');
 await p.locator('#trace button',{hasText:'01:00'}).click();
 assert.match(await p.innerText('#event'),/恢复观察/);
 await p.locator('#trace button',{hasText:'01:10'}).click();
 assert.match(await p.innerText('#event'),/连续低墒 1 次/);
 await p.locator('#trace button',{hasText:'01:30'}).click();
 assert.match(await p.innerText('#event'),/阀门开启/);
 await shot('10-恢复后重开');
 await move('叶片识别');await p.click('#examples');await p.locator('#choices button').nth(1).click();await p.waitForSelector('#scores progress');console.log(await p.innerText('#scores'));await shot('07-识别候选');
 await move('设备查询');
 if(process.argv[3]!=='8055'){
   await p.waitForFunction(()=>document.querySelector('#status').textContent.includes('127.0.0.1:8055'));
   console.log('PASS 非指定端口拒绝设备访问');
   await p.goto('http://127.0.0.1:8055/cloud.html');
 }
 await p.waitForFunction(()=>document.querySelector('#status').textContent.includes('尚未授权'));await shot('08-设备未授权');
 for(const [url,status] of [['/api/history?zone=A&day=2025-01-01',422],['/api/history?zone=A&metric=soil&day=2023-08-01',200],['/api/runs/invalid/summary',404],['/api/samples?zone=A&metric=soil_c&from=2026-12-18T08:00:00%2B08:00&to=2026-12-18T08:20:00%2B08:00',200]]){
 const r=await p.request.get(base+url);assert.equal(r.status(),status);if(url.includes('from='))assert.equal((await r.json()).length,2);console.log('PASS',status,url)}
 assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
