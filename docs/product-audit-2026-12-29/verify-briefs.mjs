// Replays two explicitly synthetic briefs through the shipped compiler and UI.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createServer} from 'node:http';
import {readFile,writeFile,mkdtemp} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {launch,findChrome,callPage} from '../../tools/browser-harness.mjs';
const root=fileURLToPath(new URL('../../',import.meta.url));
const output=await mkdtemp(resolve(tmpdir(),'dk-brief-verification-'));
console.log('Evidence: '+output);
const cases=[{id:'sales',expected:392,ratio:98,selected:'Север',filtered:173,filteredRatio:86.5,shown:['392','98,0%'],shownFiltered:['173','86,5%'],detail:['173','200','86,5%']},
 {id:'budget',expected:190,ratio:95,selected:'Продукт',filtered:90,filteredRatio:90,shown:['190','95,0%'],shownFiltered:['90','90,0%'],detail:['90','100','90,0%']}];
for(const item of cases){
 const started=performance.now();
 execFileSync('python3',['tools/build-screen.py',`docs/product-audit-2026-12-29/fixtures/${item.id}-screen.json`,'--out',resolve(output,item.id)],{cwd:root,stdio:'pipe'});
 item.compilerSeconds=Number(((performance.now()-started)/1000).toFixed(3));
}
const server=createServer(async(req,res)=>{
 let relative=decodeURIComponent(new URL(req.url,'http://local').pathname);
 const base=relative.startsWith('/site/')?resolve(root):output;
 if(base===resolve(root))relative=relative.slice(5);
 const path=resolve(base,'.'+relative);
 if(!path.startsWith(base+sep)){res.writeHead(403);res.end();return;}
 try{const data=await readFile(path);res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2','.svg':'image/svg+xml'})[extname(path)]||'application/octet-stream');res.end(data);}catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 browser=await launch(findChrome());
 const {targetId}=await browser.send('Target.createTarget',{url:'about:blank'}),{sessionId}=await browser.send('Target.attachToTarget',{targetId,flatten:true});
 const send=(method,params={})=>browser.send(method,params,sessionId);
 const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});assert(!r.exceptionDetails,JSON.stringify(r.exceptionDetails));return r.result.value;};
 const until=expression=>ev(`new Promise((resolve,reject)=>{let n=0;function poll(){if(${expression})return resolve();if(++n>200)return reject(Error('Not ready'));setTimeout(poll,30);}poll();})`);
 const click=async selector=>{const p=await callPage(browser,sessionId,function(selector){const element=document.querySelector(selector);element.scrollIntoView({block:'center'});const r=element.getBoundingClientRect();return {x:(r.left+r.right)/2,y:(r.top+r.bottom)/2};},selector);for(const type of ['mousePressed','mouseReleased'])await send('Input.dispatchMouseEvent',{type,...p,button:'left',clickCount:1});};
 const api="document.querySelector('[data-dk-screen-config]').dashboardScreen";
 const documentation=[];
 for(const width of [320,390,1365]){
  const height=width<768?844:900;
  await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<768});
  await send('Emulation.setTouchEmulationEnabled',{enabled:width<768,maxTouchPoints:5});
  await send('Page.navigate',{url:`http://127.0.0.1:${server.address().port}/site/index.html?theme=dark#start`});
  await until("document.querySelector('.sc-topnav')&&!document.querySelector('#start').hidden");await ev('document.fonts.ready');
  await ev(`sessionStorage.removeItem('dk-overview-task-v1');document.querySelector('#dashboard-task-form').reset();document.querySelector('.sc-task-options').open=false;document.querySelector('[data-task-result]').hidden=true;window.scrollTo(0,0);`);
  assert(await ev(`document.documentElement.scrollWidth<=innerWidth+1&&[...document.querySelectorAll('.sc-start-actions a')].every(el=>el.getBoundingClientRect().right<=innerWidth+1&&el.scrollWidth<=el.clientWidth+1)`),'Start actions fit '+width);
  const shot=async name=>{const image=await send('Page.captureScreenshot',{format:'png'});await writeFile(resolve(output,name),Buffer.from(image.data,'base64'));};
  await shot('docs-start-dark-'+width+'.png');
  await ev(`(()=>{const form=document.querySelector('#dashboard-task-form');for(const [name,value] of Object.entries({goal:'Сравнить план и факт продаж по регионам',data:'Учебные данные: Север 173 из 200, Юг 219 из 200, два дня декабря'})){form.elements[name].value=value;form.elements[name].dispatchEvent(new Event('input',{bubbles:true}));}})()`);
  await click('#dashboard-task-form button[type=submit]');await until("!document.querySelector('[data-task-result]').hidden");
  await ev('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
  assert(await ev(`(()=>{const r=document.querySelector('[data-download-task]').getBoundingClientRect(),h=document.querySelector('.sc-bar').getBoundingClientRect();return r.top>=h.bottom&&r.bottom<=innerHeight;})()`),'Visible result actions after actual submit');
  await shot('docs-result-dark-'+width+'.png');
  for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
  assert(await ev("document.activeElement.hasAttribute('data-copy-task')"),'Tab reaches the prepared request action');
  await click('#start a[href="plan-fact.html"]');await until("document.querySelector('[data-dk-screen-config]')?.dataset.status==='ready'");
  assert.equal((await ev(`${api}.getSnapshot().values`)).execution.value,50,'Actual public recipe entry');
  documentation.push({width,height,requiredInputs:2,workingExampleClicks:1,requestTransfer:'manual copy/paste to an agent'});
 }
 const records=[];
 for(const item of cases)for(const theme of ['dark','light'])for(const width of [390,1280,1365]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width===390});
  await send('Emulation.setTouchEmulationEnabled',{enabled:width===390,maxTouchPoints:5});
  await send('Page.navigate',{url:`http://127.0.0.1:${server.address().port}/${item.id}/index.html?theme=${theme}`});
  await until("document.querySelector('[data-dk-screen-config]')?.dataset.status==='ready'");await ev('document.fonts.ready');
  await until("[...document.querySelectorAll('.dk-screen .dk-chart')].every(el=>{const chart=echarts.getInstanceByDom(el);return chart&&chart.getZr().animation.isFinished();})");
  const values=await ev(`${api}.getSnapshot().values`);assert.equal(values.issued.value,item.expected);assert.equal(values.execution.value,item.ratio);
  assert.deepEqual(await ev(`[...document.querySelectorAll('[data-screen-kpis] .dk-metric-lg')].map(el=>el.textContent)`),item.shown,'Literal KPI text');
  assert(await ev(`document.querySelector('[data-screen-source]').textContent.includes('Учебные')&&document.documentElement.scrollWidth<=innerWidth+1`));
  if(item.id==='budget')assert(await ev(`(()=>{const h=document.querySelector('[data-screen-widget="daily-chart"] h2'),t=h.firstChild,start=t.textContent.indexOf('тыс.\\u00a0₽'),r=document.createRange();if(start<0)return false;r.setStart(t,start);r.setEnd(t,start+6);return r.getClientRects().length===1;})()`),'The currency unit stays on one line');
  // На телефоне thead — существующая прокручиваемая строка сортировок,
  // а значения и названия колонок находятся в карточках tbody.
  const geometry=await ev(`(()=>{const w=document.querySelector('.dk-screen__table'),b=w.getBoundingClientRect();return {width:w.clientWidth,scroll:w.scrollWidth,clipped:[...w.querySelectorAll(innerWidth<768?'tbody td':'th,td')].filter(el=>{if(!el.getClientRects().length)return false;const r=document.createRange();r.selectNodeContents(el);return r.getBoundingClientRect().right>b.right+1;}).map(el=>el.textContent)};})()`);
  const before=await send('Page.captureScreenshot',{format:'png'});await writeFile(resolve(output,`${item.id}-${theme}-${width}.png`),Buffer.from(before.data,'base64'));
  assert(geometry.scroll<=geometry.width+1,JSON.stringify({case:item.id,theme,width,geometry}));assert.deepEqual(geometry.clipped,[],JSON.stringify({case:item.id,theme,width,geometry}));
  await click('.dk-screen__filter .dk-select__trigger');
  const option=await ev(`[...document.querySelectorAll('.dk-screen__filter [data-value]')].find(el=>el.textContent.trim()===${JSON.stringify(item.selected)})?.dataset.value`);assert(option,'Visible filter option');
  await click('.dk-screen__filter [data-value="'+option+'"]');
  await until(`${api}.getSnapshot().values.issued.value===${item.filtered}`);
  assert.equal((await ev(`${api}.getSnapshot().values`)).execution.value,item.filteredRatio);
  assert.deepEqual(await ev(`[...document.querySelectorAll('[data-screen-kpis] .dk-metric-lg')].map(el=>el.textContent)`),item.shownFiltered,'Literal filtered KPI text');
  await click(`[data-open-details="${item.selected}"]`);await until("document.querySelector('dialog').open");
  const metrics=await ev(`[...document.querySelectorAll('dialog .dk-modal__metrics .dk-metric-lg')].map(x=>x.textContent)`);assert.deepEqual(metrics,item.detail,'Literal detail values');
  for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await until("!document.querySelector('dialog').open");
  assert(await ev(`document.activeElement.dataset.openDetails===${JSON.stringify(item.selected)}`));
  await click('[data-dk-reset]');await until(`${api}.getSnapshot().values.issued.value===${item.expected}`);
  records.push({case:item.id,theme,width,geometry,total:item.expected,ratio:item.ratio,filtered:item.filtered,filteredRatio:item.filteredRatio});
 }
 const sdkContentDigest=JSON.parse(await readFile(resolve(root,'kit-release.json'),'utf8')).contentDigest;
 const sourceDigests={};for(const file of ['index.html','showcase.html','plan-fact.html','js/docs.js','js/docs-sitemap.js','js/docs-overview.js','css/page.overview.css','css/docs.css','css/components.css','tools/browser-harness.mjs','tools/screen_spec.py','docs/product-audit-2026-12-29/verify-briefs.mjs',...cases.flatMap(item=>['source','metrics','screen'].map(kind=>'docs/product-audit-2026-12-29/fixtures/'+item.id+'-'+kind+'.json'))])sourceDigests[file]=createHash('sha256').update(await readFile(resolve(root,file))).digest('hex');
 await writeFile(resolve(output,'report.json'),JSON.stringify({sdkContentDigest,sourceDigests,cases,documentation,records,limits:'Synthetic sources only; browser emulation is not a physical device or screen-reader speech test.'},null,2));
 console.log('PASS: two compiler builds, three documentation journeys, 12 screen views, complete columns, linked filters, details, Escape/focus and reset. Evidence: '+output);
}finally{if(browser)await browser.close();server.close();}
