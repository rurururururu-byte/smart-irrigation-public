const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[2]});
 try{
 const p=await browser.newPage({viewport:{width:1380,height:990}}),errors=[];
 const base='http://127.0.0.1:'+(process.argv[3]||8055);
 p.on('pageerror',e=>{console.log(e.message);errors.push(e.message)});
 p.on('console',m=>{if(m.type()==='error')console.log(m.text())});
 p.setDefaultTimeout(4500);
 const shot=async n=>{await p.waitForTimeout(400);await p.screenshot({path:process.argv[4]+'/'+n+'.png',fullPage:true});console.log('PASS',n)};
 await p.goto(base+'/');console.log(await p.title());
 await p.waitForSelector('#past a');await shot('11-综合驾驶舱');
 await p.selectOption('#fault','漂移');await p.locator('#step').fill('4');await p.click('#more');
 await p.waitForSelector('#details h3');assert.match(await p.innerText('#details'),/疑似漂移/);await shot('12-智能决策建议');
 await p.locator('.ag-links a').getByText('异常告警中心').click();await p.waitForSelector('#records a');await shot('13-异常告警中心');
 await p.selectOption('#state','待核验');assert.match(await p.innerText('#records'),/回执超时/);
 const file=p.waitForEvent('download');await p.click('#export');assert.match(require('fs').readFileSync(await (await file).path(),'utf8'),/回执超时/);
 await p.selectOption('#state','全部状态');
 await p.locator('tr').filter({hasText:'漂移'}).getByText(/回放/).first().click();await p.waitForFunction(()=>document.querySelector('#event')?.textContent.includes('00:40'));assert.equal(await p.inputValue('#fault'),'漂移');
 await p.goto(base+'/decision.html?fault=回执超时&step=2');await p.waitForSelector('#details h3');assert.match(await p.innerText('#details'),/核验回执/);
 await p.setViewportSize({width:390,height:844});
 for(const path of ['/','/decision.html','/alerts.html']){
 await p.goto(base+path);await p.waitForSelector('#content');assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
 assert.deepEqual(errors,[]);console.log('PASS 导出、回放定位、超时锁定、移动端宽度');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
