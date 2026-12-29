// Actual page pixels + computed geometry; this is a bounded audit, not a CI job.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {createServer} from 'node:http';
import {extname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {launch,findChrome,callPage} from '../../tools/browser-harness.mjs';
const root=fileURLToPath(new URL('../../',import.meta.url));
const mode=process.argv[2]||'before',live=mode==='before'||mode==='live';
const sourceSha=live?process.argv[3]:execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
if(!/^[a-f0-9]{40}$/.test(sourceSha||''))throw Error('Exact source SHA required');
const out=resolve(root,'docs/progressive-start-2026-12-29/evidence/padding-'+mode);
await mkdir(out,{recursive:true});
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const server=createServer(async(req,res)=>{try{const p=new URL(req.url,'http://localhost').pathname,file=resolve(root,'.'+p);if(!file.startsWith(root))throw Error('path');const body=await readFile(file);res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.woff2':'font/woff2','.svg':'image/svg+xml'})[extname(file)]||'application/octet-stream');res.end(body);}catch{res.writeHead(404);res.end();}});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const origin=live?'https://aleksandradovgopolova-boop.github.io/dashboard-kit':`http://127.0.0.1:${server.address().port}`;
const browser=await launch(findChrome()),records=[];
try{
 const {targetId}=await browser.send('Target.createTarget',{url:'about:blank'}),{sessionId}=await browser.send('Target.attachToTarget',{targetId,flatten:true});
 const send=(method,params={})=>browser.send(method,params,sessionId);
 const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
 const wait=condition=>ev(`new Promise((ok,no)=>{let n=0;function poll(){if(${condition})return ok();if(++n>500)return no(Error('Page not ready'));setTimeout(poll,30);}poll()})`);
 await send('Page.enable');
 for(const width of [1280,1440,390])for(const theme of ['dark','light']){
  await send('Emulation.setTouchEmulationEnabled',{enabled:width===390,maxTouchPoints:5});
  await send('Emulation.setDeviceMetricsOverride',{width,height:width===390?844:900,deviceScaleFactor:1,mobile:width===390});
  const url=origin+'/index.html?theme='+theme+'#start';
  await send('Page.navigate',{url});
  await wait("document.readyState==='complete'&&document.body.classList.contains('sc-routed')&&!!document.querySelector('#task-goal')");
  await ev('document.fonts.ready');
  await ev("document.querySelector('#task-goal').scrollIntoView({block:'center'})");
  await ev('new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)))');
  const geometry=await callPage(browser,sessionId,function(){
   const selectors=['.sc-start-actions .dk-btn','#dashboard-task-form button[type=submit]','#task-goal','#task-data','.sc-start-recipe','.sc-start-recipe .dk-btn'];
   return {theme:document.documentElement.dataset.theme,coarse:matchMedia('(pointer:coarse)').matches,overflow:document.documentElement.scrollWidth>innerWidth+1,controls:selectors.flatMap(selector=>{const el=document.querySelector(selector);if(!el)return [];const s=getComputedStyle(el),r=el.getBoundingClientRect();const text=[...el.childNodes].find(n=>n.nodeType===3&&n.textContent.trim());let textRect;if(text){const range=document.createRange();range.selectNodeContents(text);const b=range.getBoundingClientRect();textRect={left:b.left-r.left,right:r.right-b.right,top:b.top-r.top,bottom:r.bottom-b.bottom};}return [{selector,width:r.width,height:r.height,padding:[s.paddingTop,s.paddingRight,s.paddingBottom,s.paddingLeft],font:s.font,lineHeight:s.lineHeight,textRect}];})};
  });
  const filename=`start-${width}-${theme}.png`,png=Buffer.from((await send('Page.captureScreenshot',{format:'png'})).data,'base64');
  await writeFile(resolve(out,filename),png);
  // Hash and source are persisted with each capture, not reconstructed later.
  records.push({sourceSha,url,width,theme,capturedAt:new Date().toISOString(),png:filename,pngSha256:hash(png),...geometry});
  await writeFile(resolve(out,'report.json'),JSON.stringify({sourceSha,method:'Actual documentation page, real Chrome; 390 uses emulated coarse pointer. Screenshots are viewport-only. Local after source must be committed before capture.',records},null,2));
  console.log(mode,width,theme,JSON.stringify(geometry.controls.map(c=>[c.selector,c.padding])));
 }
 const css=await callPage(browser,sessionId,async function(){return Promise.all([...document.querySelectorAll('link[rel=stylesheet]')].map(async link=>({url:link.href,body:await (await fetch(link.href)).text()})));});
 const sourceStyles=css.map(({url,body})=>{const path=new URL(url).pathname.replace(/^.*dashboard-kit\//,'').replace(/^\//,'');let expected;try{expected=hash(execFileSync('git',['show',sourceSha+':'+path],{cwd:root}));}catch{}return {url,path,sha256:hash(body),expectedSha256:expected,matchesSource:expected===hash(body)};});
 await writeFile(resolve(out,'report.json'),JSON.stringify({sourceSha,method:'Actual documentation page, real Chrome; 390 uses emulated coarse pointer. Styles fetched from the same loaded page and compared to the stated commit. Viewport PNG hashes recorded at capture.',sourceStyles,records},null,2));
 console.log('Evidence:',out);
}finally{await browser.close();server.close();}
