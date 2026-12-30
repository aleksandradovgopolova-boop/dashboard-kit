// Регрессия документации: маршруты, меню и нативная прокрутка таблиц.
import {launch, findChrome, navigateLoaded, callPage} from './browser-harness.mjs';
import {createServer} from 'node:http';
import {readFile, readdir, mkdir, writeFile, mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {resolve, extname, sep} from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const searchCases=JSON.parse(await readFile(resolve(root,'tools/fixtures/docs-search.json'),'utf8'));
const server = createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://local').pathname);
    const path = resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!path.startsWith(resolve(root) + sep)) { res.writeHead(403); res.end(); return; }
    const data = await readFile(path);
    res.setHeader('Content-Type', ({'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.woff2':'font/woff2','.png':'image/png'})[extname(path)] || 'application/octet-stream');
    res.end(data);
  } catch { res.writeHead(404); res.end(); }
});
server.on('error', error => { console.error(error); process.exit(1); });
await new Promise(done => server.listen(0, '127.0.0.1', done));
let browser;
try {
  const chrome = findChrome();
  if (!chrome) throw Error('Chrome required');
  browser = await launch(chrome);
  const openView = async (options = {}) => {
    const {targetId} = await browser.send('Target.createTarget', {url:'about:blank', ...options});
    const {sessionId} = await browser.send('Target.attachToTarget', {targetId, flatten:true});
    const send = (method, params = {}) => browser.send(method, params, sessionId);
    let currentView = 'startup';
    const evaluate = async expression => {
      let result;
      try { result=await send('Runtime.evaluate', {expression, returnByValue:true, awaitPromise:true}); }
      catch(error){throw Error(error.message+'; view: '+currentView);}
      if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
      return result.result.value;
    };
    const settle = () => evaluate('new Promise(r=>setTimeout(r,150))');
    const visit = async (file, width, theme = 'light') => {
      currentView=file+' '+width+' '+theme;
      // Dispose the previous chart-heavy page before changing emulated dimensions.
      await navigateLoaded(browser, sessionId, 'about:blank');
      await send('Emulation.setDeviceMetricsOverride', {width,height:900,deviceScaleFactor:1,mobile:false});
      const url = new URL(file, `http://127.0.0.1:${server.address().port}/`);
      url.searchParams.set('theme', theme);
      await navigateLoaded(browser, sessionId, url.href);
      for (let i = 0; i < 100; i++) {
        if (await evaluate(`location.pathname===${JSON.stringify(new URL(url).pathname)}&&document.readyState==='complete'&&!!document.querySelector('.sc-topnav')`)) break;
        if (i === 99) throw Error('Documentation did not load: ' + file);
        await settle();
      }
      await evaluate('document.fonts.ready'); await settle();
    };
    await send('Page.enable');
    await send('Page.setLifecycleEventsEnabled', {enabled:true});
    return {sessionId, send, evaluate, settle, visit};
  };
  const dark = await openView();
  const {browserContextId} = await browser.send('Target.createBrowserContext');
  const light = await openView({browserContextId});
  const assert = (condition, message) => { if (!condition) throw Error(message); };
  const evidence = process.env.DK_EVIDENCE_DIR ? resolve(process.env.DK_EVIDENCE_DIR) : await mkdtemp(resolve(tmpdir(), 'dashboard-kit-docs-'));
  await mkdir(evidence, {recursive:true});
  const publicRecipe=await readFile(resolve(root,'plan-fact.html'),'utf8');
  assert(publicRecipe.includes('href="index.html#start--task">Подготовить своё задание</a>'),'Public plan/fact links directly to a personal task');
  const pages = (await readdir(root)).filter(name => name.startsWith('component-') && name.endsWith('.html'));
  // Обе темы покрывают все страницы и ширины, но ждут отрисовки независимо.
  const checkTheme = async (theme, {send, evaluate, visit}) => {
    const failures = [];
    for (const width of [320,768,1280,1536]) {
      for (const file of ['index.html', ...pages]) {
        await visit(file, width, theme);
        const state = await evaluate(`(()=>{
          const nav=document.querySelector('.sc-nav'), active=nav.querySelector('.sc-nav__items a[aria-current="page"]');
          return {overflow:document.documentElement.scrollWidth>innerWidth+1,
            sections:[...document.querySelectorAll('.sc-topnav__link')].map(x=>x.textContent).join('|'),
            section:(document.querySelector('.sc-topnav__link[aria-current]')||{}).textContent||'',
            nested:!!nav.querySelector('details details'),
            visible:[...document.querySelectorAll('h1')].filter(x=>x.getClientRects().length).map(x=>x.textContent),
            side:!!nav.getClientRects().length, current:active?active.getAttribute('href'):'',
            inert:!!document.querySelector('.sc-shell>.dk-wrap').inert,
            toc:!!document.querySelector('.sc-toc:not([hidden])')&&getComputedStyle(document.querySelector('.sc-toc')).display!=='none',
            focus:[...document.querySelectorAll('.dk-tablewrap')].every(x=>!x.clientWidth||x.scrollWidth<=x.clientWidth+1||x.tabIndex===0)};
        })()`);
        const home = file === 'index.html', wide = width >= 1024;
        if (state.overflow || state.nested || state.inert || state.sections !== 'Начать|Примеры|Компоненты|Основы|Правила сборки' || state.visible.length !== 1 || !state.focus
          || (home ? state.side || state.section || state.visible[0] !== 'Опишите задачу — получите рабочий дашборд'
                   : state.section !== 'Компоненты' || state.side !== wide || (wide && state.current !== file))
          || (width < 1440 && state.toc)) failures.push({file,width,theme,...state});
        if ((width===1280 && theme==='dark') || (['index.html','component-table.html'].includes(file) && [320,1280].includes(width))) {
          const shot = await send('Page.captureScreenshot', {format:'png'});
          await writeFile(resolve(evidence, `docs-${file.replace('.html','')}-${theme}-${width}.png`), Buffer.from(shot.data,'base64'));
        }
      }
    }
    return failures;
  };
  const failures = (await Promise.all([checkTheme('light', light), checkTheme('dark', dark)])).flat();
  await browser.send('Target.disposeBrowserContext', {browserContextId});
  const {sessionId, send, evaluate, settle, visit} = dark;
  assert(!failures.length, 'Docs layout: ' + JSON.stringify(failures.slice(0,12)));

  await visit('index.html',1280);
  assert(await evaluate(`document.querySelectorAll('.sc-hero--overview .sc-overview-steps > li').length===3&&!!document.querySelector('.sc-hero--overview a[href="#start"]')`), 'Overview must expose the accepted task/data/dashboard flow');
  assert(await evaluate(`(()=>{const b=document.querySelector('.sc-search-trigger'),t=b.querySelector('.sc-search-trigger__text'),c=document.querySelector('.sc-bar__tools .sc-ctl');return b.getBoundingClientRect().width>=200&&t.getBoundingClientRect().right<=b.getBoundingClientRect().right&&b.getBoundingClientRect().right<=c.getBoundingClientRect().left;})()`),'Search trigger keeps its label inside and does not run under the theme switch');
  assert(await evaluate(`!document.querySelector('.sc-topnav button,.sc-mega,.sc-nav__emoji')&&[...document.querySelectorAll('.sc-topnav a')].every(a=>a.getAttribute('href'))`),'Header sections are plain links, without hover panels or emoji');
  await visit('showcase.html#principy-teksta',1280);
  assert(await evaluate(`(()=>{const nav=document.querySelector('.sc-nav');return document.querySelector('.sc-topnav__link[aria-current]').textContent==='Основы'&&nav.querySelectorAll('.sc-nav__subhead').length===3&&!!nav.querySelector('a[aria-current="page"][href="showcase.html#principy-teksta"]')&&!!nav.querySelector('a[href="showcase.html#dostupnost"]');})()`),'Foundations sidebar combines visual language, text and interface quality');
  await visit('index.html',1280);
  // The primary journey must produce a usable, safe task rather than a demo link.
  assert(await evaluate(`(()=>{const img=document.querySelector('.sc-overview-art img');return img.complete&&img.naturalWidth>0&&!document.querySelector('.sc-live-preview')&&!document.querySelector('.sc-overview-intro canvas');})()`),'Hero must use the accepted static illustration, without live preview');
  assert(await evaluate(`!document.querySelector('script[src*="echarts"]')&&!document.querySelector('script[src*="dk-map"]')`),'Static overview must not load live chart/map dependencies');
  assert(await evaluate(`[...document.querySelectorAll('[data-example-image]')].filter(x=>x.getClientRects().length).every(x=>x.complete&&x.naturalWidth>0)&&document.querySelectorAll('.sc-hero--overview [data-example-image]').length===5`),'Example screenshots on the home page must load');
  assert(await evaluate(`document.querySelectorAll('.sc-hero--overview .sc-example-cards>a').length===4&&document.querySelectorAll('#examples .sc-example-card').length===8&&!!document.querySelector('#examples a[href="plan-fact.html"]')&&!document.querySelector('[data-more-examples],#overview-more-examples,.sc-overview-catalog')`),'Overview keeps four examples; all examples include the executable recipe');
  await evaluate(`location.hash='start'`); await settle();
  await evaluate(`document.querySelector('#dashboard-task-form button[type="submit"]').click()`);
  assert(await evaluate(`document.querySelector('[data-task-result]').hidden && document.querySelector('#task-goal').getAttribute('aria-invalid')==='true'`),'Blank task must be rejected without losing entered values');
  await evaluate(`(()=>{const values={goal:'Сравнить план и факт <img src=x onerror=alert(1)>',audience:'Руководители регионов',data:'Данных пока нет, предложи структуру',context:'Телефон и компьютер; полный месяц'};Object.keys(values).forEach(name=>{const el=document.querySelector('#dashboard-task-form').elements[name];el.value=values[name];el.dispatchEvent(new Event('input',{bubbles:true}));});document.querySelector('#dashboard-task-form button[type="submit"]').click();})()`); await settle();
  assert(await evaluate(`(()=>{const x=document.querySelector('#dashboard-task-prompt');return !document.querySelector('[data-task-result]').hidden && !x.querySelector('img') && x.textContent.includes('Руководители регионов') && x.textContent.includes('Данных пока нет') && x.textContent.includes('skill/dashboard-build/SKILL.md') && x.textContent.includes('Публикацию согласуй отдельно') && document.activeElement.matches('[data-task-result-title]');})()`),'Task must include inputs, kit instructions, demo boundary, safe text and focus');
  assert(await evaluate(`(()=>{const result=document.querySelector('[data-task-result]'),title=result.querySelector('h3'),button=result.querySelector('[data-copy-task]');return !result.querySelector('details').open&&button.getBoundingClientRect().top<title.getBoundingClientRect().bottom+80&&document.querySelector('#dashboard-task-prompt').textContent.includes('tools/build-screen.py');})()`),'Result actions precede the folded prompt and name the existing compiler');
  for(const width of [390,1280]){
    await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width===390});
    await evaluate(`document.querySelector('#dashboard-task-form button[type=submit]').click()`);await settle();
    assert(await evaluate(`(()=>{const r=document.querySelector('[data-download-task]').getBoundingClientRect(),bar=document.querySelector('.sc-bar').getBoundingClientRect();return r.top>=bar.bottom&&r.bottom<innerHeight&&document.documentElement.scrollWidth<=innerWidth+1;})()`),'Copy/download are visible immediately after submit at '+width);
    const shot=await send('Page.captureScreenshot',{format:'png'});await writeFile(resolve(evidence,'docs-task-result-'+width+'.png'),Buffer.from(shot.data,'base64'));
  }
  await evaluate(`Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.copiedTask=text;}}});document.querySelector('[data-copy-task]').click()`); await settle();
  assert(await evaluate(`window.copiedTask===document.querySelector('#dashboard-task-prompt').textContent&&document.querySelector('[data-copy-task-status]').textContent.includes('скопирован')`),'Copy must use the prepared task');
  await evaluate(`Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw Error('denied');}}});document.querySelector('[data-copy-task]').click()`); await settle();
  assert(await evaluate(`(()=>{const p=document.querySelector('#dashboard-task-prompt'),r=p.getBoundingClientRect();return p.closest('details').open&&document.activeElement===p&&getSelection().toString()===p.textContent&&r.top>=document.querySelector('.sc-bar').getBoundingClientRect().bottom&&r.top<innerHeight&&document.querySelector('[data-copy-task-status]').textContent.includes('вручную');})()`),'Clipboard denial opens, focuses and selects the prompt for manual recovery');
  // Revise the existing answers; a late clipboard operation belongs to its own generation.
  const originalTaskAnswers=await evaluate(`[...document.querySelectorAll('#dashboard-task-form [name]')].map(x=>[x.name,x.value])`);
  const taskUrl=await evaluate('location.href');
  await evaluate(`document.querySelector('[data-edit-task]').click()`);await settle();
  assert(await evaluate(`document.activeElement.id==='task-goal'&&!document.querySelector('[data-task-result]').hidden`),'Edit returns to the goal without discarding a ready task');
  assert(await evaluate('location.href')===taskUrl&&JSON.stringify(await evaluate(`[...document.querySelectorAll('#dashboard-task-form [name]')].map(x=>[x.name,x.value])`))===JSON.stringify(originalTaskAnswers),'Edit preserves all four answers and URL');
  await evaluate(`Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:()=>new Promise((resolve,reject)=>{window.failReturnedTaskCopy=reject;})}});document.querySelector('[data-copy-task]').click();document.querySelector('[data-edit-task]').click();window.failReturnedTaskCopy(Error('late denial after return'));`);await settle();
  assert(await evaluate(`document.activeElement.id==='task-goal'&&!document.querySelector('[data-task-result]').hidden&&!document.querySelector('[data-copy-task-status]').textContent`),'Late clipboard denial after Edit without input preserves goal focus and the ready task');
  for(const outcome of ['resolve','reject']){
    await evaluate(`Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:()=>new Promise((resolve,reject)=>{window.finishOldTaskCopy=resolve;window.failOldTaskCopy=reject;})}});document.querySelector('[data-copy-task]').click();document.querySelector('#task-goal').dispatchEvent(new Event('input',{bubbles:true}));`);
    assert(await evaluate(`document.querySelector('[data-task-result]').hidden&&!document.querySelector('#dashboard-task-prompt').textContent&&!document.querySelector('[data-copy-task-status]').textContent`),'First input invalidates the old text and copy status');
    await evaluate(`document.querySelector('#dashboard-task-form').requestSubmit()`);await settle();
    await evaluate(outcome==='resolve'?'window.finishOldTaskCopy()':"window.failOldTaskCopy(Error('old clipboard denial'))");await settle();
    assert(await evaluate(`!document.querySelector('[data-copy-task-status]').textContent&&document.activeElement.matches('[data-task-result-title]')&&!document.querySelector('#dashboard-task-prompt').closest('details').open`),'Late '+outcome+' neither claims the new task was copied nor steals its focus');
  }
  // A blur error must not move the submit target out from under the first click/tap.
  for(const width of [1280,390]){
    await visit('index.html#start--task',width);
    await send('Emulation.setTouchEmulationEnabled',{enabled:width===390,maxTouchPoints:5});
    await evaluate(`document.querySelector('#dashboard-task-form').requestSubmit();document.querySelector('[data-edit-task]').click();document.querySelector('#task-goal').select();window.taskPointerSubmits=0;document.querySelector('#dashboard-task-form').addEventListener('submit',()=>window.taskPointerSubmits++,true)`);
    await send('Input.insertText',{text:''});
    const keptAnswers=await evaluate(`['data','audience','context'].map(n=>document.querySelector('#dashboard-task-form').elements[n].value)`);
    await evaluate(`document.querySelector('#dashboard-task-form button[type=submit]').scrollIntoView({block:'center'})`);await settle();
    const point=await evaluate(`(()=>{const b=document.querySelector('#dashboard-task-form button[type=submit]').getBoundingClientRect();return{x:b.x+b.width/2,y:b.y+b.height/2,documentY:b.y+scrollY}})()`);
    if(width===390)await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:point.x,y:point.y,id:1}]});
    else await send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,x:point.x,y:point.y});
    assert(Math.abs(await evaluate(`document.querySelector('#dashboard-task-form button[type=submit]').getBoundingClientRect().y+scrollY`)-point.documentY)<1,'Submit geometry stays stable while pressed at '+width);
    if(width===390)await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    else await send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,x:point.x,y:point.y});
    await settle();
    assert(await evaluate(`window.taskPointerSubmits===1&&document.activeElement.id==='task-goal'&&document.querySelector('#task-goal').getAttribute('aria-invalid')==='true'&&!document.querySelector('.sc-task-form .dk-form__alarm').hidden&&document.querySelector('[data-task-result]').hidden`),'First real pointer activation submits once and focuses the invalid goal at '+width);
    assert(JSON.stringify(await evaluate(`['data','audience','context'].map(n=>document.querySelector('#dashboard-task-form').elements[n].value)`))===JSON.stringify(keptAnswers),'First failed submit preserves other answers');
    await callPage(browser,sessionId,function(value){const g=document.querySelector('#task-goal');g.value=value;g.dispatchEvent(new Event('input',{bubbles:true}));},originalTaskAnswers.find(([name])=>name==='goal')[1]);
  }
  await send('Emulation.setTouchEmulationEnabled',{enabled:false});
  await visit('index.html#start',1280);
  assert(await evaluate(`document.querySelector('#task-goal').value.includes('Сравнить план и факт')&&document.querySelector('#task-data').value.includes('Данных пока нет')`),'Task draft must survive reload in the current session');
  assert(await evaluate(`document.querySelector('.sc-task-options').open`),'Saved optional task details remain discoverable');
  for(const width of [390,1280]){
    await visit('index.html#start',width);
    await evaluate(`document.querySelector('#dashboard-task-form').reset();document.querySelector('.sc-task-options').open=false;document.querySelector('#start h1').scrollIntoView({block:'start'});`);await settle();
    assert(await evaluate(`!!document.querySelector('#start a[href="plan-fact.html"]')&&document.querySelectorAll('#dashboard-task-form :is(input,textarea)[required]').length===2&&!document.querySelector('.sc-task-options').open`),'Two required inputs and a direct working recipe');
    const shot=await send('Page.captureScreenshot',{format:'png'});await writeFile(resolve(evidence,'docs-start-'+width+'.png'),Buffer.from(shot.data,'base64'));
  }
  await evaluate(`sessionStorage.removeItem('dk-overview-task-v1')`);
  await visit('index.html',1280);
  await evaluate(`document.querySelector('.sc-topnav__link[data-section="rules"]').click()`); await settle();
  assert(await evaluate(`document.querySelector('#rules').hidden===false&&document.querySelector('.sc-hero').hidden&&document.querySelector('#catalog').hidden&&document.querySelectorAll('#rules .sc-rules-summary a').length===8&&!/уточнени[ея] (управления|владельца)/i.test(document.querySelector('#rules').textContent)`), 'Rules route must show one article with an eight-rule summary and no edit history');
  await evaluate('history.back()'); await settle();
  assert(await evaluate(`!document.querySelector('.sc-hero').hidden&&[...document.querySelectorAll('.sc-sec')].every(x=>x.hidden)`), 'Back must restore overview');
  await evaluate(`location.hash='catalog'`); await settle();
  assert(await evaluate(`!document.querySelector('#catalog').hidden&&!!document.querySelector('.sc-nav a[aria-current="page"][href="index.html#catalog"]')`), 'Catalog deep link and active navigation');
  await evaluate(`document.querySelector('.sc-catalog-filter [data-status="experimental"]').click()`); await settle();
  assert(await evaluate(`(()=>{const cards=[...document.querySelectorAll('#catalog .sc-gallery>li')].filter(x=>x.getClientRects().length);return cards.length===12&&cards.every(x=>x.dataset.status==='experimental');})()`), 'Catalog status filter shows only experimental components');
  await evaluate(`document.querySelector('.sc-catalog-filter [data-status="all"]').click()`); await settle();
  assert(await evaluate(`[...document.querySelectorAll('#catalog .sc-gallery>li')].filter(x=>x.getClientRects().length).length===document.querySelectorAll('#catalog .sc-gallery>li').length`), 'Catalog filter restores every component');
  await visit('index.html',390);
  await evaluate(`document.querySelector('.sc-bar__menu').click()`); await settle();
  assert(await evaluate(`!document.querySelector('.sc-nav').hidden&&document.querySelector('.sc-shell>.dk-wrap').inert&&document.querySelectorAll('.sc-nav__sections a').length===5`), 'Mobile sections sheet must isolate background and list five sections');
  await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  assert(await evaluate(`document.querySelector('.sc-nav').hidden&&!document.querySelector('.sc-shell>.dk-wrap').inert&&!document.body.classList.contains('sc-menu-open')`), 'Escape must release page scrolling and restore focus');
  await evaluate(`document.querySelector('.sc-search-trigger').click();const q=document.querySelector('.sc-search input');q.value='Таблица';q.dispatchEvent(new Event('input'))`); await settle();
  assert(await evaluate(`document.querySelector('.sc-search').open&&!!document.querySelector('.sc-search__results a[href="component-table.html"]')`), 'Component search must work with folded groups');
  for(const width of [390,1280]){
    await visit('index.html',width);await evaluate(`document.querySelector('.sc-search-trigger').click()`);
    for(const [query,href] of searchCases){
      const links=await callPage(browser,sessionId,function(query){const q=document.querySelector('.sc-search input');q.value=query;q.dispatchEvent(new Event('input'));return [...document.querySelectorAll('.sc-search__results a')].map(a=>a.getAttribute('href'));},query);
      assert(links[0]===href&&links.filter(x=>x===href).length===1,'Unique first search result for '+query+' at '+width);
    }
    await evaluate(`const q=document.querySelector('.sc-search input');q.value='график';q.dispatchEvent(new Event('input'));`);
    assert(await evaluate(`![...document.querySelectorAll('.sc-search__results a')].some(a=>/tipograf|ikonki/.test(a.href))`),'A chart query does not match typography or icons by substring');
    await evaluate(`document.querySelector('.sc-search input').value='zzzz-unavailable';document.querySelector('.sc-search input').dispatchEvent(new Event('input'));`);
    assert(await evaluate(`!document.querySelector('.sc-search__results a')&&document.querySelector('.sc-search [role=status]').textContent.includes('Ничего не найдено')`),'Search empty state remains explicit');
  }
  // Реальный первый переход из инструкции в страницу того же compiler.
  await visit('index.html#start',1280);
  assert(await evaluate(`document.querySelector('#start--task').tabIndex===-1`),'Task fragment is a named keyboard landing point');
  await evaluate(`document.querySelector('#start a[href="plan-fact.html"]').click()`);
  for(let i=0;i<100;i++){
    if(await evaluate(`document.querySelector('[data-dk-screen-config]')?.dataset.status==='ready'`))break;
    if(i===99)throw Error('Executable quick-start recipe did not load');
    await settle();
  }
  assert(await evaluate(`document.querySelector('[data-dk-screen-config]').dashboardScreen.getSnapshot().values.execution.value===50&&document.querySelector('[data-screen-source]').textContent.includes('Учебные')`),'The quick-start link opens a computed, labelled demo');
  await evaluate(`document.querySelector('.dk-screen__filter .dk-select__trigger').click();document.querySelector('.dk-screen__filter [data-value="value-0"]').click()`);await settle();
  assert(await evaluate(`document.querySelector('[data-dk-screen-config]').dashboardScreen.getSnapshot().values.execution.value===80`),'The published recipe path has working linked filters');
  await visit('component-table.html',1280);
  assert(await evaluate(`document.querySelectorAll('.sc-page-tabs a').length===4&&[...document.querySelectorAll('.sc-page-tabs a')].every(a=>document.getElementById(a.hash.slice(1)))&&!!document.querySelector('.sc-pager-docs a[rel="next"]')&&!!document.querySelector('.sc-hero .sc-status')`), 'Component page has block bar, neighbours and status');
  await visit('component-table.html',390);
  await evaluate(`document.querySelector('.sc-bar__menu').click()`); await settle();
  assert(await evaluate(`!!document.querySelector('.sc-nav--sheet a[aria-current="page"][href="component-table.html"]')&&document.querySelector('.sc-nav').getBoundingClientRect().bottom<=innerHeight+1`), 'Sections sheet shows the current component');
  await visit('component-density-controls.html',1280);
  const comfortableHeight=await evaluate(`document.querySelector('#zhivoy-primer tbody tr').getBoundingClientRect().height`);
  await evaluate(`const density=document.querySelector('#advanced-density select');density.value='compact';density.dispatchEvent(new Event('change',{bubbles:true}))`); await settle();
  assert(await evaluate(`document.querySelector('#zhivoy-primer tbody tr').getBoundingClientRect().height`) < comfortableHeight,'Density example must visibly change its sample rows');
  await visit('component-saved-views.html',1280);
  await evaluate(`localStorage.removeItem('dk-demo-views')`);
  await visit('component-saved-views.html',1280);
  await evaluate(`document.querySelector('#view-service').value='water';document.querySelector('#view-period').value='30d';document.querySelector('#view-service').dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('#advanced-views [data-name]').value='Вода за месяц';document.querySelector('#advanced-views [data-action="create"]').click();document.querySelector('#view-service').value='heat';document.querySelector('#view-period').value='14d';document.querySelector('#view-service').dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('#advanced-views [data-action="apply"]').click()`); await settle();
  assert(await evaluate(`document.querySelector('#view-service').value==='water'&&document.querySelector('#view-period').value==='30d'`),'Saved-view example must restore visible parameters');
  await evaluate(`localStorage.removeItem('dk-demo-views')`);
  await visit('showcase.html',1280);
  await evaluate(`location.hash='tipografika'`); await settle();
  assert(await evaluate(`!document.querySelector('#tipografika').hidden&&[...document.querySelectorAll('.sc-sec:not([hidden])')].length===1`), 'Legacy showcase anchors');

  // Все статьи проходят через маршрутизацию, включая ранее выпадавший SDK-блок.
  for (const file of ['index.html','showcase.html']) for (const theme of ['light','dark']) for (const width of [320,1280]) {
    await visit(file,width,theme);
    const ids = await evaluate(`[...document.querySelectorAll('.sc-shell>.dk-wrap>section')].map(x=>x.id)`);
    for (const id of ids) {
      await evaluate(`location.hash=${JSON.stringify(id)}`); await settle();
      const state = await evaluate(`(()=>{const main=document.querySelector('.sc-shell>.dk-wrap');return {
        visible:[...main.querySelectorAll(':scope>section')].filter(x=>x.getClientRects().length).map(x=>x.id),
        headings:[...main.querySelectorAll('h1')].filter(x=>x.getClientRects().length).length,
        overflow:document.documentElement.scrollWidth>innerWidth+1
      };})()`);
      const expectedId = id === 'redpolitika' ? 'principy-teksta' : id; // Preserved legacy anchor.
      assert(state.visible.length===1&&state.visible[0]===expectedId&&state.headings===1&&!state.overflow, `Article ${file}#${id} ${theme} ${width}: `+JSON.stringify(state));
    }
  }
  await visit('showcase.html#sdk-extensions',1280);
  assert(await evaluate(`!document.querySelector('#sdk-extensions').hidden&&!!document.querySelector('.sc-nav a[href="showcase.html#sdk-extensions"][aria-current="page"]')`), 'Scenarios direct link must open its article and navigation');
  await evaluate(`location.hash='tipografika'`); await settle();
  assert(await evaluate(`document.querySelector('#sdk-extensions').hidden`), 'Scenarios must not repeat below another article');
  await evaluate('history.back()'); await settle();
  assert(await evaluate(`!document.querySelector('#sdk-extensions').hidden`), 'Back must restore scenarios');
  await visit('index.html#development--connect',390);
  assert(await evaluate(`!document.querySelector('#development').hidden&&document.activeElement.id==='development--connect'`), 'Developer deep link and focus');

  // Колесо над таблицей двигает её, а у вертикального края — страницу.
  await visit('component-table.html',768);
  const point = async (selector, bottom = false) => evaluate(`(()=>{
    const x=document.querySelector(${JSON.stringify(selector)});x.scrollIntoView({block:'center'});x.scrollTop=${bottom ? 'x.scrollHeight' : '0'};
    const r=x.getBoundingClientRect();return {x:r.left+Math.min(120,r.width/2),y:Math.max(80,Math.min(innerHeight-80,r.top+r.height/2)),page:scrollY,left:x.scrollLeft,top:x.scrollTop};
  })()`);
  const wheel = async (p, deltaX, deltaY) => {
    await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y});
    await send('Input.dispatchMouseEvent',{type:'mouseWheel',x:p.x,y:p.y,deltaX,deltaY}); await settle();
  };
  let p = await point('.sc-playground .dk-tablewrap');
  await wheel(p,240,0);
  assert(await evaluate('document.querySelector(".sc-playground .dk-tablewrap").scrollLeft>0'), 'Horizontal wheel must scroll live table');
  p = await point('.sc-playground .dk-tablewrap'); await wheel(p,0,180);
  assert(await evaluate('document.querySelector(".sc-playground .dk-tablewrap").scrollTop>0'), 'Vertical wheel must scroll tall table');
  p = await point('.sc-playground .dk-tablewrap',true); await wheel(p,0,240);
  assert(await evaluate('scrollY') > p.page, 'At table bottom vertical wheel must continue page');
  p = await point('#varianty-i-razmery .dk-tablewrap'); await wheel(p,0,240);
  assert(await evaluate('scrollY') > p.page, 'Horizontal-only table must not trap page scroll');
  await visit('component-table.html',320);
  await point('#varianty-i-razmery .dk-tablewrap');
  await evaluate('document.querySelector("#varianty-i-razmery .dk-tablewrap").focus()');
  await send('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowRight',code:'ArrowRight',windowsVirtualKeyCode:39});
  await send('Input.dispatchKeyEvent',{type:'keyUp',key:'ArrowRight',code:'ArrowRight',windowsVirtualKeyCode:39}); await settle();
  assert(await evaluate('document.querySelector("#varianty-i-razmery .dk-tablewrap").scrollLeft>0'), 'Keyboard must scroll overflow table');
  // A real deferred task-script request must not erase or defocus early input.
  const coldTask=await openView();
  await coldTask.send('Emulation.setDeviceMetricsOverride',{width:390,height:900,deviceScaleFactor:1,mobile:false});
  await coldTask.send('Network.enable');
  await coldTask.send('Network.setCacheDisabled',{cacheDisabled:true});
  await coldTask.send('Page.addScriptToEvaluateOnNewDocument',{source:"try{sessionStorage.setItem('dk-overview-task-v1',JSON.stringify({goal:'Старый черновик',data:'Старые данные'}))}catch(_){}"});
  let deferredTaskRequest;
  const pauseTask=message=>{if(message.sessionId===coldTask.sessionId&&message.method==='Fetch.requestPaused')deferredTaskRequest=message.params.requestId;};
  browser.on(pauseTask);
  await coldTask.send('Fetch.enable',{patterns:[{urlPattern:'*js/docs-overview.js*',requestStage:'Request'}]});
  try{
    await coldTask.send('Page.navigate',{url:`http://127.0.0.1:${server.address().port}/index.html#start--task`});
    for(let i=0;i<100&&!await coldTask.evaluate("!!document.querySelector('#task-goal')");i++)await coldTask.settle();
    assert(await coldTask.evaluate("document.querySelector('#task-goal').getBoundingClientRect().height>0&&document.querySelector('#dashboard-task-form button[type=submit]').disabled"),'Cold task form is visible before its deferred script');
    await coldTask.evaluate("document.querySelector('#task-goal').focus()");
    await coldTask.send('Input.insertText',{text:'Ранний ввод пользователя'});
    assert(deferredTaskRequest,'Actual task script request is paused');
    await coldTask.send('Fetch.continueRequest',{requestId:deferredTaskRequest});deferredTaskRequest=null;
    await coldTask.send('Fetch.disable');
    for(let i=0;i<100&&await coldTask.evaluate("document.readyState!=='complete'||document.querySelector('#dashboard-task-form button[type=submit]').disabled");i++)await coldTask.settle();
    await coldTask.settle();
    assert(await coldTask.evaluate("document.querySelector('#task-goal').value==='Ранний ввод пользователя'&&document.activeElement.id==='task-goal'"),'Late fragment focus and old session draft do not interrupt early form input');
  }finally{
    if(deferredTaskRequest)await coldTask.send('Fetch.continueRequest',{requestId:deferredTaskRequest}).catch(()=>{});
    await coldTask.send('Fetch.disable');browser.off(pauseTask);
  }
  console.log(`PASS: overview/routes/sections, sidebar, sheet, catalog filter, ${pages.length} component pages, both themes at 320/768/1280/1536px, native wheel chaining and keyboard table scroll`);
} finally { if (browser) await browser.close(); server.close(); }
