// Шапка, боковая панель и лист разделов документации (09.12.2026); без внешних зависимостей.
// Пять разделов — ссылки без всплывающих панелей; слева — страницы раздела; ниже
// 1024 px те же ссылки открываются листом «Разделы». Структура — js/docs-sitemap.js.
import {launch,findChrome,callPage} from './browser-harness.mjs';
import {createServer} from 'node:http';
import {readFile,writeFile,mkdir,mkdtemp} from 'node:fs/promises';
import {resolve,join,extname,sep} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url)).replace(/\/$/,'');
const searchCases=JSON.parse(await readFile(resolve(root,'tools/fixtures/docs-search.json'),'utf8'));
const out=(process.env.DK_EVIDENCE_DIR?resolve(process.env.DK_EVIDENCE_DIR):await mkdtemp(join(tmpdir(),'dashboard-kit-nav-')))+'/';
const server=createServer(async(req,res)=>{try{const f=resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://local').pathname));if(!f.startsWith(root+sep)){res.writeHead(403);res.end();return;}const b=await readFile(f);res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.topojson':'application/json','.svg':'image/svg+xml','.woff2':'font/woff2','.png':'image/png'})[extname(f)]||'application/octet-stream');res.end(b);}catch{res.writeHead(404);res.end();}});
await mkdir(out,{recursive:true});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try {
 browser=await launch(findChrome());
 const {targetId}=await browser.send('Target.createTarget',{url:'about:blank'});
 const {sessionId}=await browser.send('Target.attachToTarget',{targetId,flatten:true});
 const send=(m,p={})=>browser.send(m,p,sessionId);
 const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
 const assert=(yes,message)=>{if(!yes)throw Error(message);};
 await send('Page.enable');await send('Runtime.enable');
 const errors=[];browser.on(e=>{if(e.sessionId===sessionId&&e.method==='Runtime.exceptionThrown')errors.push(e.params.exceptionDetails.text);});
 const expected=['Начать','Примеры','Компоненты','Основы','Правила сборки'];
 async function settled(){await ev('document.fonts.ready');await ev('new Promise(r=>setTimeout(r,120))');}
 async function visit(file,width,theme='dark',height=900){
  await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
  await send('Emulation.setTouchEmulationEnabled',{enabled:width<=680,maxTouchPoints:5});
  const url=new URL(file,'http://127.0.0.1:'+server.address().port+'/');url.searchParams.set('theme',theme);
  await send('Page.navigate',{url:url.href});
  for(let i=0;i<100;i++){if(await ev(`document.readyState==='complete'&&!!document.querySelector('.sc-topnav')`))break;if(i===99)throw Error('Route failed: '+file);await new Promise(r=>setTimeout(r,60));}
  await settled();
  assert(JSON.stringify(await ev(`[...document.querySelectorAll('.sc-topnav__link')].map(x=>x.textContent)`))===JSON.stringify(expected),'Five primary sections: '+file);
  assert(await ev(`document.documentElement.scrollWidth<=innerWidth+1`),'No page overflow: '+file+' '+width);
  assert(await ev(`(()=>{const h=document.querySelector('.sc-bar').getBoundingClientRect();return [...document.querySelectorAll('.sc-bar a,.sc-bar button')].filter(x=>x.getClientRects().length).every(x=>{const r=x.getBoundingClientRect();return r.top>=h.top-1&&r.bottom<=h.bottom+1&&r.right<=innerWidth+1;});})()`),'One header row without overflow: '+file+' '+width);
 }
 async function key(k,code=k,virtual=0){await send('Input.dispatchKeyEvent',{type:'keyDown',key:k,code,windowsVirtualKeyCode:virtual});await send('Input.dispatchKeyEvent',{type:'keyUp',key:k,code,windowsVirtualKeyCode:virtual});await settled();}
 let count=0;
 for(const file of ['index.html','component-chips-input.html','showcase.html#ikonki','index.html#rules'])for(const theme of ['dark','light'])for(const width of [320,390,768,1023,1024,1280,1536]){
  await visit(file,width,theme);
  const wide=width>=1024, home=file==='index.html';
  const state=await ev(`(()=>{const n=document.querySelector('.sc-nav');return {side:!!n.getClientRects().length,menu:!document.querySelector('.sc-bar__menu').hidden,topnav:!!document.querySelector('.sc-topnav').getClientRects().length,current:(n.querySelector('.sc-nav__items a[aria-current="page"]')||{}).textContent||''};})()`);
  assert(state.topnav===wide&&state.menu===!wide,'Header mode at '+width+': '+JSON.stringify(state));
  assert(state.side===(wide&&!home),'Sidebar presence '+file+' '+width+': '+JSON.stringify(state));
  if(wide&&!home){
   assert(!!state.current,'Current page marked in sidebar: '+file);
   assert(await ev(`(()=>{const a=document.querySelector('.sc-nav .sc-nav__items a[aria-current="page"]').getBoundingClientRect(),n=document.querySelector('.sc-nav').getBoundingClientRect();return a.top>=n.top&&a.bottom<=n.bottom;})()`),'Current page visible in sidebar: '+file);
  }
  if(!wide){
   await ev(`document.querySelector('.sc-bar__menu').click()`);await settled();
   assert(await ev(`(()=>{const n=document.querySelector('.sc-nav'),r=n.getBoundingClientRect();return !n.hidden&&document.querySelector('.sc-shell>.dk-wrap').inert&&r.bottom<=innerHeight+1&&r.top>=0&&n.querySelectorAll('.sc-nav__sections a').length===5&&n.contains(document.activeElement);})()`),'Sheet opens over the page: '+file+' '+width);
   if(file==='index.html'&&width===390){const shot=await send('Page.captureScreenshot',{format:'png'});await writeFile(out+'nav-sheet-'+theme+'.png',Buffer.from(shot.data,'base64'));}
   await key('Escape','Escape',27);
   assert(await ev(`document.querySelector('.sc-nav').hidden&&!document.querySelector('.sc-shell>.dk-wrap').inert&&document.activeElement===document.querySelector('.sc-bar__menu')`),'Escape closes the sheet and restores focus');
  }
  if([390,1280].includes(width)&&theme==='dark'){const shot=await send('Page.captureScreenshot',{format:'png'});await writeFile(out+'nav-'+file.replace(/[.#]/g,'-')+'-'+width+'.png',Buffer.from(shot.data,'base64'));}
  count++;
 }
 // Пункт шапки ведёт на первую страницу раздела и подсвечивается.
 await visit('index.html',1280);
 for(const [section,href] of [['components','index.html#catalog'],['foundations','showcase.html#tri-principa'],['examples','index.html#examples']]){
  await ev(`document.querySelector('.sc-topnav__link[data-section="${section}"]').click()`);await new Promise(r=>setTimeout(r,400));await settled();
  assert(await ev(`location.href.endsWith(${JSON.stringify(href)})&&document.querySelector('.sc-topnav__link[aria-current]').dataset.section===${JSON.stringify(section)}`),'Section link opens its first page: '+section);
 }
 // Поиск открывается кнопкой и находит примеры, компоненты и правила.
 await visit('index.html',1280);
 await ev(`document.querySelector('.sc-search-trigger').click();const i=document.querySelector('.sc-search input');i.value='Семейная ипотека';i.dispatchEvent(new Event('input'));`);await settled();
 assert(await ev(`document.querySelector('.sc-search').open&&!!document.querySelector('.sc-search__results a[href="family-mortgage.html"]')`),'Search finds examples');
 await key('Escape','Escape',27);
 assert(await ev(`!!document.querySelector('.sc-footer a[href="product-console.html"]')`),'Team console is reachable from the footer');
 for(const width of [390,1280]){
  await visit('index.html',width);
  await ev(`document.querySelector('.sc-search-trigger').click()`);
  for(const [query,href] of searchCases){
   const links=await callPage(browser,sessionId,function(query){const input=document.querySelector('.sc-search input');
    input.value=query;input.dispatchEvent(new Event('input'));
    return Array.from(document.querySelectorAll('.sc-search__results a'),a=>a.getAttribute('href'));},query);
   assert(links[0]===href&&links.filter(link=>link===href).length===1,'Unique first result for '+query+' at '+width+': '+links);
  }
  await settled();
  if(width===390){
   const point=await ev(`(()=>{const r=document.querySelector('.sc-search__results a').getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};})()`);
   await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
   await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }else await key('Enter','Enter',13);
  for(let i=0;i<100;i++){
   if(await ev(`location.pathname==='/product-console.html'&&document.querySelector('#product-name')?.textContent.trim()==='dashboard-kit'`))break;
   if(i===99)throw Error('Search did not open the product console at '+width);
   await new Promise(r=>setTimeout(r,60));
  }
 }
 console.log('PASS: '+count+' views; five header sections as links, sidebar with the current page, sections sheet with Escape and focus return, search and footer');
 assert(errors.length===0,'Runtime errors: '+errors.join(', '));
} finally {if(browser)await browser.close();server.close();}
