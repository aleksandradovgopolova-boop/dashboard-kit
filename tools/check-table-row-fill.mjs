// Закреплённая колонка и зебра должны совпадать по пикселю: оба читают --row-fill.
import { launch, findChrome } from './browser-harness.mjs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const css = (await Promise.all([
  'css/tokens.primitives.css',
  'css/tokens.semantic.css',
  'css/components.css',
].map((file) => readFile(root + file, 'utf8')))).join('\n');
const evidence = process.env.DK_EVIDENCE_DIR
  ? resolve(process.env.DK_EVIDENCE_DIR)
  : resolve(root, 'docs/2026-12-14/table-row-fill');

const markup = `<div class="dk-widget" id="host" style="padding:24px;background:var(--surface)">
  <div class="dk-tablewrap" style="--table-min:640px">
    <table class="dk-table dk-table--zebra dk-table--sticky-col" id="rows">
      <thead><tr>
        <th class="dk-th-pick"> </th>
        <th style="width:40%">Регион</th>
        <th style="width:30%">Состояние</th>
        <th class="dk-td-num" style="width:30%">Балл</th>
      </tr></thead>
      <tbody>
        <tr><td class="dk-td-pick"> </td><td>Крым</td><td>Норма</td><td class="dk-td-num">82</td></tr>
        <tr><td class="dk-td-pick"> </td><td>Томская область</td><td>Норма</td><td class="dk-td-num">73</td></tr>
        <tr><td class="dk-td-pick"> </td><td>Алтай</td><td>Норма</td><td class="dk-td-num">61</td></tr>
        <tr><td class="dk-td-pick"> </td><td>Хакасия</td><td>Норма</td><td class="dk-td-num">55</td></tr>
      </tbody>
    </table>
  </div>
</div>`;

const chrome = findChrome();
if (!chrome) throw Error('Chrome required');
const browser = await launch(chrome);
try {
  const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true });
  const send = (method, params) => browser.send(method, params, sessionId);
  const evaluate = async (expression) => {
    const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) {
      throw Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    }
    return result.result.value;
  };
  const assert = (value, message) => { if (!value) throw Error(message); };
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', {
    width: 800, height: 420, deviceScaleFactor: 1, mobile: false,
  });
  await evaluate(`document.documentElement.className='dk-root';document.documentElement.lang='ru';
    document.head.appendChild(Object.assign(document.createElement('style'),{textContent:${JSON.stringify(css)}}));
    document.body.style.margin='0';document.body.style.background='var(--surface)';`);
  await evaluate(`document.body.innerHTML=${JSON.stringify(markup)}`);

  const sample = async (shot, label) => evaluate(`(async()=>{
    const image=new Image(); image.src='data:image/png;base64,${shot.data}'; await image.decode();
    const surface=document.createElement('canvas'); surface.width=image.width; surface.height=image.height;
    const pixels=surface.getContext('2d'); pixels.drawImage(image,0,0);
    const at=(el)=>{
      const r=el.getBoundingClientRect();
      const scale=image.width/innerWidth;
      // Поле ячейки, не глиф: центр колонки попадает в число или название.
      const x=Math.floor((r.left+8)*scale), y=Math.floor((r.top+r.height*0.5)*scale);
      if(x<0||y<0||x>=image.width||y>=image.height) throw Error('sample outside '+${JSON.stringify(label)});
      const px=[...pixels.getImageData(x,y,1,1).data];
      if(px[3]!==255) throw Error('non-opaque '+${JSON.stringify(label)});
      return px.slice(0,3);
    };
    const close=(a,b)=>a.every((v,i)=>Math.abs(v-b[i])<=2);
    const rows=[...document.querySelectorAll('#rows tbody tr')];
    const cells=(tr)=>[tr.querySelector('td:first-child'), tr.querySelector('.dk-td-pick + td'), tr.querySelector('td:last-child')];
    const even=cells(rows[1]).map(at);
    const odd=cells(rows[0]).map(at);
    const token=getComputedStyle(document.documentElement).getPropertyValue('--row-fill').trim();
    return {
      even, odd, token,
      evenMatch: close(even[0], even[1]) && close(even[1], even[2]),
      stickyOddMatch: close(odd[0], odd[1]),
      evenDiffers: !close(even[0], odd[0]),
    };
  })()`);

  await mkdir(evidence, { recursive: true });
  const reports = [];
  for (const theme of ['dark', 'light']) {
    await evaluate(`document.documentElement.style.removeProperty('--row-fill');
      document.documentElement.dataset.theme=${JSON.stringify(theme)};
      document.body.innerHTML=${JSON.stringify(markup)};`);
    await evaluate(`document.fonts.ready.then(()=>new Promise((r)=>requestAnimationFrame(()=>requestAnimationFrame(r))))`);
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    await writeFile(resolve(evidence, `zebra-${theme}.png`), Buffer.from(shot.data, 'base64'));
    const base = await sample(shot, theme);
    assert(base.token.includes('ink-3') || base.token.includes('color-mix') || base.token.length > 0,
      `${theme}: --row-fill resolved`);
    assert(base.evenMatch, `${theme}: sticky even cells must match the rest of the striped row ${JSON.stringify(base.even)}`);
    assert(base.stickyOddMatch, `${theme}: two sticky cells of an unstriped row must match ${JSON.stringify(base.odd)}`);
    assert(base.evenDiffers, `${theme}: zebra even row must differ from odd ${JSON.stringify({even:base.even,odd:base.odd})}`);

    await evaluate(`document.documentElement.style.setProperty('--row-fill','color-mix(in srgb, rgb(220, 40, 40) 45%, transparent)')`);
    await evaluate(`new Promise((r)=>requestAnimationFrame(()=>requestAnimationFrame(r)))`);
    const retinted = await send('Page.captureScreenshot', { format: 'png' });
    await writeFile(resolve(evidence, `zebra-${theme}-retint.png`), Buffer.from(retinted.data, 'base64'));
    const next = await sample(retinted, theme + '-retint');
    assert(next.evenMatch, `${theme}: after --row-fill change sticky still matches the row ${JSON.stringify(next.even)}`);
    assert(next.even[0].some((v, i) => Math.abs(v - base.even[0][i]) > 8),
      `${theme}: changing --row-fill must retint both sticky and the rest of the row`);
    reports.push({ theme, even: base.even, odd: base.odd, retint: next.even });
  }
  await writeFile(resolve(evidence, 'browser.json'), JSON.stringify({ ok: true, reports }, null, 2));
  console.log('PASS: sticky zebra matches row fill; --row-fill retints both cells in dark and light');
} finally {
  await browser.close();
}
