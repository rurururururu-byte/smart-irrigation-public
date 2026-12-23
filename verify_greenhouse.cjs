const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch({executablePath:process.argv[2]});try{
const p=await b.newPage({viewport:{width:1440,height:900}});const errors=[];p.on('pageerror',e=>{console.log(e);errors.push(e.message)});p.on('console',m=>{if(m.type()==='error')console.log(m.text())});p.setDefaultTimeout(4200);
const base='http://127.0.0.1:'+(process.argv[3]||8055);
await p.goto(base+'/?zone=B&step=2');await p.click('#pinA');await p.click('#enterZone');await p.waitForSelector('#ctrl4');
const snap=async w=>{await p.setViewportSize({width:w,height:w===1366?768:900});await p.waitForTimeout(300);console.log(w,await p.evaluate(()=>[document.body.scrollWidth,document.body.scrollHeight]));assert(await p.evaluate(()=>document.body.scrollWidth<=innerWidth));await p.screenshot({path:process.argv[4]+'/A'+w+'.png',fullPage:true})};
await snap(1440);assert(!/教学仿真|教学模拟/.test(await p.innerText('body')));
await p.selectOption('#period','7');await p.waitForFunction(()=>document.querySelector('#source').textContent.includes('2023-09-07'));
await p.click('[data-chart=soil]');await p.selectOption('#period','30');await p.waitForFunction(()=>document.querySelector('#source').textContent.includes('2023-08-15'));
await p.selectOption('#period','0');await p.click('[data-chart=climate]');
await p.click('#device0');const prev=await p.innerText('#gauges');await p.fill('#ctrl0','100');assert.notEqual(await p.innerText('#gauges'),prev);await p.click('#auto');assert.equal(await p.innerText('#gauges'),prev);
await p.click('#ctrl4');assert.match(await p.innerText('#out4'),/暂停/);await p.click('#ctrl4');
await p.click('#demo');assert(await p.isDisabled('#ctrl4'));await p.click('#ack');assert(await p.isDisabled('#ctrl4'));
await p.selectOption('#fault','回执超时');await p.fill('#step','2');assert(await p.isDisabled('#ctrl4'));
await p.selectOption('#fault','正常');await p.fill('#step','72');await p.click('[data-chart=soil]');await p.click('[data-chart=light]');
for(const w of [1366,1024,820,390,360])await snap(w);
await p.click('#back');await p.waitForSelector('#pinA');assert.equal(await p.inputValue('#zone'),'B');assert.equal(await p.inputValue('#step'),'2');await p.click('[data-zone=A]');assert.equal(await p.inputValue('#zone'),'A');assert.deepEqual(errors,[]);console.log('PASS');
}finally{await b.close()}})()
