// Bounded progressive-entry regression; no new CI job or dispatcher entry.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createServer} from 'node:http';
import {readFile,writeFile,mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {launch,findChrome,callPage} from '../../tools/browser-harness.mjs';
const root=fileURLToPath(new URL('../../',import.meta.url));
const base='2030ced2eb7c8e2b39e0b08b5e51f7673a9673cd';
const output=await mkdtemp(resolve(tmpdir(),'dk-progressive-'));
console.log('Evidence: '+output);
const baseline=new Map();
for(const file of ['index.html','css/docs.css','js/docs.js','js/docs-overview.js'])baseline.set(file,execFileSync('git',['show',base+':'+file],{cwd:root}));
let gate;
const server=createServer(async(req,res)=>{
 const path=new URL(req.url,'http://local').pathname;
 if(path==='/blank.html'){res.setHeader('Content-Type','text/html');res.end('<!doctype html><title>Fixture origin</title>');return;}
 const before=path.startsWith('/before/'),relative=decodeURIComponent(path.replace(/^\/(before|after)\//,''));
 const file=resolve(root,relative);
 if(!file.startsWith(resolve(root)+sep)){res.writeHead(403);res.end();return;}
 try{
  const data=before&&baseline.has(relative)?baseline.get(relative):await readFile(file);
  res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.woff2':'font/woff2','.svg':'image/svg+xml','.png':'image/png','.json':'application/json'})[extname(file)]||'application/octet-stream');
  const respond=()=>res.end(data);
  if(['js/docs.js','js/docs-overview.js'].includes(relative)&&!gate.open)gate.pending.push(respond);
  else respond();
 }catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 browser=await launch(findChrome());
 const {targetId}=await browser.send('Target.createTarget',{url:'about:blank'}),{sessionId}=await browser.send('Target.attachToTarget',{targetId,flatten:true});
 const send=(method,params={})=>browser.send(method,params,sessionId);
 const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
 const until=expression=>ev(`new Promise((resolve,reject)=>{let n=0;function poll(){if(${expression})return resolve();if(++n>300)return reject(Error('Fixture not ready'));setTimeout(poll,20);}poll();})`);
 const click=async selector=>{
  const p=await callPage(browser,sessionId,function(selector){const e=document.querySelector(selector);e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};},selector);
  for(const type of ['mousePressed','mouseReleased'])await send('Input.dispatchMouseEvent',{type,...p,button:'left',clickCount:1});
 };
 const shot=async name=>{const r=await send('Page.captureScreenshot',{format:'png'});await writeFile(resolve(output,name+'.png'),Buffer.from(r.data,'base64'));};
 const records=[];
 for(const item of [{variant:'before',width:1365,theme:'dark'},{variant:'before',width:390,theme:'light'},
  {variant:'after',width:390,theme:'light',focus:'input'},{variant:'after',width:320,theme:'dark',focus:'search'},
  {variant:'after',width:1365,theme:'dark',focus:'nav'},{variant:'after',width:1365,theme:'light',focus:'input'},
  {variant:'before',width:1365,theme:'dark',entry:'start'},{variant:'before',width:390,theme:'light',entry:'catalog'},
  {variant:'after',width:1365,theme:'dark',focus:'nav',entry:'start'},{variant:'after',width:390,theme:'light',focus:'input',entry:'catalog'}]){
  console.log('CASE: '+item.variant+' '+item.width+' '+item.theme);
  gate={open:false,pending:[]};
  await send('Page.navigate',{url:`http://127.0.0.1:${server.address().port}/blank.html`});
  await until("document.title==='Fixture origin'");
  await ev(`sessionStorage.setItem('dk-overview-task-v1',JSON.stringify({goal:'Старый черновик',data:'Старый источник'}));`);
  await send('Emulation.setDeviceMetricsOverride',{width:item.width,height:900,deviceScaleFactor:1,mobile:item.width<768});
  const url=`http://127.0.0.1:${server.address().port}/${item.variant}/index.html?theme=${item.theme}${item.entry?'#'+item.entry:''}`;
  await send('Page.navigate',{url});
  await until("document.readyState==='interactive'&&!!document.querySelector('.sc-hero--overview')&&getComputedStyle(document.querySelector('.sc-bar')).position==='sticky'");
  await ev('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
  await until("Array.from(document.fonts).every(face=>face.status!=='loading')");
  assert(await ev("!document.body.classList.contains('sc-routed')"),'Deferred scripts must still be held');
  const label=`${item.variant}-${item.width}-${item.theme}${item.entry?'-direct-'+item.entry:''}`;
  await shot(label+'-initial');
  if(item.entry){
   const initial=await callPage(browser,sessionId,function(id){const el=document.getElementById(id),r=el.getBoundingClientRect();return {visible:getComputedStyle(el).display!=='none',inViewport:r.bottom>64&&r.top<innerHeight};},item.entry);
   assert.equal(initial.visible,item.variant==='after','Direct fragment visibility before any click: '+JSON.stringify({item,initial}));
   if(item.variant==='after')assert(initial.inViewport,'Direct fragment scroll before deferred scripts');
  }

  if(item.variant==='before'){
   assert.equal(await ev("document.querySelectorAll('.sc-topnav a').length"),0,'Reproduce missing navigation');
   await click('.sc-hero--overview a[href="#start"]');
   assert(await ev("location.hash==='#start'&&getComputedStyle(document.querySelector('#start')).display==='none'"),'Reproduce the inactive native Start anchor');
   records.push({...item,missingNavigation:true,nativeStartWorks:false});
  }else{
   assert.equal(await ev("document.querySelectorAll('.sc-topnav a').length"),5);
   assert(await ev("Array.from(document.querySelectorAll('[data-theme-set]')).every(button=>button.getAttribute('aria-pressed')===String(button.dataset.themeSet===document.documentElement.dataset.style))"),'Initial theme controls reflect the chosen tone before DOMContentLoaded');
   assert(await ev("document.querySelector('.sc-start-recipe a[href*=\"examples/spec/plan-fact.json\"]').hostname==='github.com'"),'Recipe JSON points to the public repository rather than an uncopied Pages directory');
   assert(await ev("document.querySelector('.sc-search-fallback').getClientRects().length>0&&document.documentElement.scrollWidth<=innerWidth+1"),'Real catalog alternative and no overflow');
   await click('.sc-search-fallback');await until("location.hash==='#catalog'");
   assert(await ev("getComputedStyle(document.querySelector('#catalog')).display!=='none'&&document.querySelectorAll('#catalog .sc-gallery>li').length===62&&getComputedStyle(document.querySelector('.sc-catalog-filter')).visibility==='hidden'"),'Catalog links work before the search engine');
   await click('.sc-hero--overview a[href="#start"]');await until("location.hash==='#start'");
   assert(await ev("getComputedStyle(document.querySelector('#start')).display!=='none'&&document.querySelector('#dashboard-task-form button[type=submit]').disabled&&document.querySelector('[data-task-loading]').getClientRects().length>0"),'Native Start works; submit is honestly unavailable before its handler');
   await click('#task-goal');await send('Input.insertText',{text:'Новая задача до загрузки скриптов'});
   await ev("window.focusTrail=[];document.addEventListener('focusin',event=>window.focusTrail.push({tag:event.target.tagName,id:event.target.id,kind:event.target.className}));document.addEventListener('focusout',event=>window.focusTrail.push({out:event.target.tagName,kind:event.target.className,connected:event.target.isConnected,display:getComputedStyle(event.target).display,stack:new Error().stack}),true);");
   if(item.focus==='nav')await ev("document.querySelector('.sc-topnav [data-section=start]').focus();window.nativeStart=document.activeElement;");
   if(item.focus==='search')await ev("document.querySelector('.sc-search-fallback').focus();");
   await shot(label+'-start');
  }
  gate.open=true;gate.pending.splice(0).forEach(respond=>respond());
  await until("document.body.classList.contains('sc-routed')&&!document.querySelector('#dashboard-task-form button[type=submit]').disabled");
  await until("document.readyState==='complete'");
  await ev('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
  assert.equal(await ev("document.querySelectorAll('.sc-topnav').length"),1);
  assert.equal(await ev("document.querySelectorAll('.sc-skip').length"),1);
  if(item.variant==='after'){
   assert(await ev("document.querySelector('#task-goal').value==='Новая задача до загрузки скриптов'&&document.querySelector('#task-data').value===''&&document.querySelector('[data-task-loading]').hidden"),'Early input survives without mixing in the old draft');
   const focus=await ev("({input:document.activeElement.id==='task-goal',nav:document.activeElement===window.nativeStart,search:document.activeElement.matches('button.sc-search-trigger')})");
   assert(focus[item.focus],'Hydration preserves the active task/control: '+JSON.stringify({focus,trail:await ev("window.focusTrail"),active:await ev("({tag:document.activeElement.tagName,id:document.activeElement.id,kind:document.activeElement.className})")}));
   await click('#task-data');await send('Input.insertText',{text:'Учебные данные, без реального источника'});
   await click('#dashboard-task-form button[type=submit]');
   await until("!document.querySelector('[data-task-result]').hidden");
   assert(await ev("document.querySelector('#dashboard-task-prompt').textContent.includes('Новая задача до загрузки скриптов')"));
   await click('button.sc-search-trigger');await send('Input.insertText',{text:'КПЭ'});
   assert(await ev("document.querySelector('.sc-search__results a').getAttribute('href')==='component-tile.html'"),'Enhanced search works after hydration');
   for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
   records.push({...item,nativeStartWorks:true,nativeCatalogWorks:true,earlyInputPreserved:true,focusPreserved:true,formAndSearchEnhanced:true});
  }
 }
 const sourceDigests={};
 for(const file of ['index.html','js/docs.js','js/docs-overview.js','css/docs.css','tools/docs_guide.py','tools/build-component-pages.py','docs/progressive-start-2026-12-29/verify.mjs'])sourceDigests[file]=createHash('sha256').update(await readFile(resolve(root,file))).digest('hex');
 await writeFile(resolve(output,'report.json'),JSON.stringify({base,method:'Real Chrome and native pointer/input events; the two deferred docs-script responses are held, then released. A deterministic functional regression, not a network benchmark.',records,sourceDigests},null,2));
 console.log('PASS: baseline/direct-fragment failures reproduced; native Start/catalog, truthful pending state, early typing and keyboard focus, enhanced form/search at320/390/1365 in both themes. '+output);
}finally{gate?.pending.splice(0).forEach(respond=>respond());if(browser)await browser.close();server.close();}
