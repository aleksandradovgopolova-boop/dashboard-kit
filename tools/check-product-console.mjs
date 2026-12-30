// Test the native public artifact: offline GitHub fallback, layout and dialogs.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createServer} from 'node:http';
import {mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {tmpdir} from 'node:os';
import {findChrome,launch,navigateLoaded} from './browser-harness.mjs';

// The metadata request reads the repository root; descendants share this boundary.
const githubRepoPath='/repos/aleksandradovgopolova-boop/dashboard-kit';
function isPublicGitHubRead(request){
 let url;try{url=new URL(request.url);}catch{return false;}
 return url.origin==='https://api.github.com'&&!url.username&&!url.password&&
  (url.pathname===githubRepoPath||url.pathname.startsWith(githubRepoPath+'/'))&&
  request.method==='GET'&&!Object.keys(request.headers||{}).some(k=>k.toLowerCase()==='authorization');
}
const evidenceRequest=(url,method='GET',headers={})=>({url,method,headers});
assert(isPublicGitHubRead(evidenceRequest('https://api.github.com'+githubRepoPath)),'Repository metadata GET is allowed');
assert(isPublicGitHubRead(evidenceRequest('https://api.github.com'+githubRepoPath+'/actions/runs?head_sha=abc')),'Repository descendant GET is allowed');
assert(!isPublicGitHubRead(evidenceRequest('https://api.github.com'+githubRepoPath+'-other')),'A repository prefix is not the same repository');
assert(!isPublicGitHubRead(evidenceRequest('https://api.github.com/repos/another/project')),'Another repository is forbidden');
assert(!isPublicGitHubRead(evidenceRequest('https://api.github.com.evil.example'+githubRepoPath)),'Another origin is forbidden');
assert(!isPublicGitHubRead(evidenceRequest('http://api.github.com'+githubRepoPath)),'HTTP is forbidden');
assert(!isPublicGitHubRead(evidenceRequest('https://user:password@api.github.com'+githubRepoPath)),'URL credentials are forbidden');
assert(!isPublicGitHubRead(evidenceRequest('https://api.github.com'+githubRepoPath,'POST')),'Mutations are forbidden');
assert(!isPublicGitHubRead(evidenceRequest('https://api.github.com'+githubRepoPath,'GET',{Authorization:'Bearer fixture'})),'Authorization is forbidden');
// Browser fixture.
const args=process.argv.slice(2);
assert(args.length===0||(args.length===2&&args[0]==='--artifact'),'Usage: check-product-console.mjs [--artifact verified-public.html]');
const providedArtifact=args.length?resolve(args[1]):null;
const root=decodeURIComponent(new URL('../',import.meta.url).pathname);
const artifact=await mkdtemp(join(tmpdir(),'dashboard-native-console-'));
const out=process.env.DK_EVIDENCE_DIR?resolve(process.env.DK_EVIDENCE_DIR):await mkdtemp(join(tmpdir(),'dashboard-console-evidence-'));
await mkdir(out,{recursive:true});
let browser,server;
try{
 if(!providedArtifact)execFileSync('python3',['tools/product-console.py','export',join(artifact,'public')],{cwd:root,stdio:'pipe'});
 const publicPage=providedArtifact||join(artifact,'public/index.html');
 // Accept only the exact installed public template with connected source guards.
 execFileSync('python3',['-c',"import sys;from pathlib import Path;sys.path.insert(0,'tools');from aiops_console import verify_console,verify_source_wiring;data=verify_console(Path(sys.argv[1]),public=True);verify_source_wiring(data)",publicPage],{cwd:root,stdio:'pipe'});
 const html=await readFile(publicPage,'utf8');
 const data=JSON.parse(html.match(/const SNAPSHOT = (.*?);\s*\/\* SNAPSHOT:END/s)[1]);
 const requests=[];
 server=createServer((req,res)=>{requests.push(req.url);if(req.url.startsWith('/product-console.html')){res.setHeader('Content-Type','text/html; charset=utf-8');res.end(html);}else{res.writeHead(404);res.end();}});
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 const base=`http://127.0.0.1:${server.address().port}`;
 browser=await launch(findChrome());
 const {targetId}=await browser.send('Target.createTarget',{url:'about:blank'});
 const {sessionId}=await browser.send('Target.attachToTarget',{targetId,flatten:true});
 const send=(method,params={})=>browser.send(method,params,sessionId);
 const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
 const errors=[],external=[];
 browser.on(m=>{if(m.sessionId!==sessionId)return;if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.text);if(m.method==='Network.requestWillBeSent'&&!m.params.request.url.startsWith(base))external.push({url:m.params.request.url,method:m.params.request.method,headers:m.params.request.headers});});
 await send('Page.enable');await send('Page.setLifecycleEventsEnabled',{enabled:true});await send('Runtime.enable');await send('Network.enable');await send('Network.setBlockedURLs',{urls:['https://api.github.com/*']});
 const settle=()=>ev('new Promise(r=>setTimeout(r,220))');
 let view=0;
 for(const width of [320,390,768,1280,1536]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:width===1280?720:1000,deviceScaleFactor:1,mobile:width<768});
  await send('Emulation.setTouchEmulationEnabled',{enabled:width<768,maxTouchPoints:5});
  await navigateLoaded(browser,sessionId,`${base}/product-console.html?view=${++view}`);await settle();
  assert.equal(await ev('document.querySelector("#product-name").textContent'),data.product_name);
  assert(await ev('document.documentElement.scrollWidth<=innerWidth+1'),'Page overflow '+width);
  assert(await ev('document.querySelector("#brief-rows [data-block=focus]").getClientRects().length>0'),'Shared focus is visible '+width);
  assert.equal(await ev('document.querySelector("#brief-rows [data-block=focus] h2").textContent'),data.brief.focus,'Current roadmap goal '+width);
  assert.equal(await ev('Array.from(document.querySelectorAll(".mapstrip .node")).filter(n=>n.getClientRects().length).length'),8,"Eight visible artifacts");
  if(width===1280)assert(await ev('document.documentElement.scrollHeight<=innerHeight+1'),"Desktop viewport");
  assert(data.brief.about?.trim(), 'README must provide the Dashboard Kit product description');
  assert(await ev('document.querySelector("#about").getClientRects().length > 0 && document.querySelector("#about").getBoundingClientRect().bottom <= innerHeight'), 'Product description in the first viewport '+width);
  assert.equal(await ev('document.querySelector("#about").innerText.trim()'),data.brief.about.trim(),'Current product description '+width);
  assert.equal(await ev('document.querySelector("#version").textContent'),data.version||'—','Do not display parent AI Ops version as product version');
  assert(await ev('document.querySelector("#src-text").textContent.length>0'),'Dated snapshot status');
  await ev('document.querySelector(".measure .eyebrow button").focus()');
  await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',text:'\r',windowsVirtualKeyCode:13});
  await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});await settle();
  assert(await ev('!document.querySelector("#backdrop").hidden&&document.activeElement.id==="modal-x"'),'Keyboard opens details '+width+' '+JSON.stringify(await ev('({active:document.activeElement.outerHTML,hidden:document.querySelector("#backdrop").hidden,button:document.querySelector(".measure .eyebrow button").outerHTML})')));
  assert(await ev('document.querySelector("[role=dialog]").getAttribute("aria-labelledby")==="modal-title"&&document.querySelector("#modal-title").textContent.length>0'),'Named dialog');
  assert(await ev('document.documentElement.scrollWidth<=innerWidth+1'),'Dialog overflow '+width);
  await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',modifiers:8,windowsVirtualKeyCode:9});
  await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',modifiers:8,windowsVirtualKeyCode:9});
  assert(await ev('document.querySelector("#backdrop").contains(document.activeElement)'),'Focus stays in dialog');
  await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await settle();
  assert(await ev('document.querySelector("#backdrop").hidden&&document.activeElement.matches(".measure .eyebrow button")'),'Escape returns focus');
  const shot=await send('Page.captureScreenshot',{format:'png'});await writeFile(resolve(out,`native-console-${width}.png`),Buffer.from(shot.data,'base64'));
 }
 assert(external.every(isPublicGitHubRead),'Only read-only public GitHub evidence is allowed; no hosted fonts or credentials');
 assert(!requests.some(url=>/data\.json|api\/|snapshot\.(js|json)/.test(url)),'Standalone console does not fetch stale data or local API');
 assert.deepEqual(errors,[],'No uncaught JavaScript exceptions');
 console.log('PASS: exact native public artifact, 5 viewports, project identity, keyboard details/focus trap/Escape, no external assets or local API; public GitHub failure keeps the snapshot');
 console.log('Evidence: '+out);
}finally{if(browser)await browser.close();if(server)await new Promise(ok=>server.close(ok));await rm(artifact,{recursive:true,force:true});}
