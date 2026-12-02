// Снимки «живого примера» каждой страницы компонента для галереи каталога.
// Запускается при публикации на Pages (.github/workflows/pages.yml) и пишет
// PNG прямо в собираемый сайт: в репозиторий картинки не попадают.
//   node tools/capture-previews.mjs --out _site/assets/previews
// Галерея (js/docs.js) читает manifest.json и показывает снимки только если он
// есть; без него остаются значки, локальный просмотр не ломается.
import {launch, findChrome} from './browser-harness.mjs';
import {mkdir, writeFile, readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {resolve, extname, sep, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const outArg = process.argv.indexOf('--out');
const out = resolve(outArg > 0 ? process.argv[outArg + 1] : join(root, 'assets/previews'));
const index = JSON.parse((await readFile(join(root, 'js/docs-index.js'), 'utf-8'))
  .replace(/^[\s\S]*?window\.dkDocsIndex = /, '').replace(/;\s*$/, ''));
const slugs = index.map(p => p.slug);
const THEMES = ['dark', 'light'];
const MAX_H = 360;   // CSS-пиксели: карточке нужен верх примера, не вся лента
// Пример рисуется в 0,4 размера с двойной плотностью: в карточке он стоит
// в натуральную величину (srcset 2x) — не растянут и не размыт, а широкий
// пример помещается заметно больше, чем при половине.
const SCALE = 0.4, DENSITY = 2;

const TYPES = {'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json',
  '.topojson':'application/json','.svg':'image/svg+xml','.woff2':'font/woff2','.png':'image/png'};
const server = createServer(async (request, response) => {
  try {
    const path = resolve(root, '.' + decodeURIComponent(new URL(request.url, 'http://local').pathname));
    if (!path.startsWith(resolve(root) + sep)) { response.writeHead(403); response.end(); return; }
    const data = await readFile(path);
    response.setHeader('Content-Type', TYPES[extname(path)] || 'application/octet-stream');
    response.end(data);
  } catch { response.writeHead(404); response.end(); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const base = 'http://127.0.0.1:' + server.address().port + '/';
await mkdir(out, {recursive: true});

const browser = await launch(findChrome());
const done = [], failed = [];
try {
  const {targetId} = await browser.send('Target.createTarget', {url: 'about:blank'});
  const {sessionId} = await browser.send('Target.attachToTarget', {targetId, flatten: true});
  const send = (method, params = {}) => browser.send(method, params, sessionId);
  const evaluate = async expression => (await send('Runtime.evaluate', {expression, returnByValue: true, awaitPromise: true})).result.value;
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', {width: 1280, height: 900, deviceScaleFactor: DENSITY, mobile: false});
  await send('Emulation.setEmulatedMedia', {features: [{name: 'prefers-reduced-motion', value: 'reduce'}]});
  for (const slug of slugs) {
    let ok = true;
    for (const theme of THEMES) {
      const url = new URL(`component-${slug}.html?theme=${theme}`, base).href;
      await send('Page.navigate', {url});
      let loaded = false;
      for (let i = 0; i < 100 && !loaded; i++) {
        loaded = await evaluate(`document.readyState==='complete'&&location.href===${JSON.stringify(url)}`);
        if (!loaded) await new Promise(r => setTimeout(r, 100));
      }
      await evaluate('document.fonts.ready.then(()=>new Promise(r=>setTimeout(r,1200)))');
      const box = await evaluate(`(()=>{const el=document.querySelector('.sc-playground__canvas');if(!el)return null;
        const r=el.getBoundingClientRect();return {x:r.left+scrollX,y:r.top+scrollY,width:r.width,height:r.height};})()`);
      if (!loaded || !box || box.width < 40 || box.height < 20) { ok = false; break; }
      const clip = {x: box.x, y: box.y, width: box.width, height: Math.min(box.height, MAX_H), scale: SCALE};
      const image = await send('Page.captureScreenshot', {format: 'png', clip, captureBeyondViewport: true});
      await writeFile(join(out, `${slug}-${theme}.png`), Buffer.from(image.data, 'base64'));
    }
    (ok ? done : failed).push(slug);
  }
} finally { await browser.close(); server.close(); }
await writeFile(join(out, 'manifest.json'), JSON.stringify({generated: new Date().toISOString(), themes: THEMES, density: DENSITY, slugs: done}, null, 1) + '\n');
console.log(`снимки: ${done.length} из ${slugs.length}` + (failed.length ? `; без снимка: ${failed.join(', ')}` : ''));
// Отсутствие части снимков не мешает сайту: у таких карточек остаётся значок.
