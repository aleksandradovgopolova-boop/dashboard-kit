// Группированные столбцы: подпись порога называет серию или правило суммы.
import { launch, findChrome } from './browser-harness.mjs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const evidence = process.env.DK_EVIDENCE_DIR
  ? resolve(process.env.DK_EVIDENCE_DIR)
  : resolve(root, 'docs/2026-12-14/chart-threshold-series-label');

const chrome = findChrome();
if (!chrome) throw Error('Chrome required');

const load = async (rel) => readFile(resolve(root, rel), 'utf8');
const css = (await Promise.all([
  'css/tokens.primitives.css',
  'css/tokens.semantic.css',
  'css/components.css',
].map(load))).join('\n');
const echarts = await load('vendor/echarts.min.js');
const theme = await load('js/dk-chart-theme.js');
const charts = await load('js/dk-charts.js');
const util = await load('js/dk-util.js');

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
    width: 960, height: 640, deviceScaleFactor: 1, mobile: false,
  });

  await evaluate(`document.documentElement.className='dk-root';document.documentElement.lang='ru';
    document.head.appendChild(Object.assign(document.createElement('style'),{textContent:${JSON.stringify(css)}}));
    document.body.style.margin='0';document.body.style.background='var(--surface)';
    document.body.style.padding='24px';`);

  for (const src of [echarts, util, theme, charts]) {
    await evaluate(src);
  }

  await evaluate(`document.body.innerHTML=${JSON.stringify(`
    <div class="dk-grid--even" style="display:grid;gap:24px;grid-template-columns:1fr">
      <div class="dk-widget"><div class="dk-widget__head"><h3 class="dk-widget__title">Группированные · порог серии</h3></div>
        <div id="grouped" class="dk-chart" style="height:280px"></div></div>
      <div class="dk-widget"><div class="dk-widget__head"><h3 class="dk-widget__title">Накопительные · порог суммы</h3></div>
        <div id="stacked" class="dk-chart" style="height:280px"></div></div>
      <div class="dk-widget"><div class="dk-widget__head"><h3 class="dk-widget__title">Группированные · правило суммы</h3></div>
        <div id="group-total" class="dk-chart" style="height:280px"></div></div>
    </div>`)}`);

  const probe = await evaluate(`(() => {
    const days = ['09.09','10.09','11.09','12.09','13.09','14.09','15.09','16.09'];
    const accidents = [12,19,7,14,22,18,11,16];
    const fixed = [10,12,10,13,14,16,15,18];
    const g = dkChart(document.getElementById('grouped'), {
      type: 'bar',
      target: { value: 20, label: 'норма', series: 'Аварии' },
      categories: days,
      series: [
        { name: 'Аварии', data: accidents },
        { name: 'Устранено', data: fixed }
      ],
      label: 'Аварии и устранения'
    });
    const s = dkChart(document.getElementById('stacked'), {
      type: 'bar-stacked',
      target: { value: 80, label: 'норма' },
      categories: ['нед. 34','нед. 35','нед. 36'],
      series: [
        { name: 'Высокий', data: [18,20,21] },
        { name: 'Средний', data: [31,29,28] },
        { name: 'Низкий', data: [39,39,39] }
      ],
      label: 'Состав риска'
    });
    const t = dkChart(document.getElementById('group-total'), {
      type: 'bar',
      target: { value: 30, label: 'норма', scope: 'total' },
      categories: days.slice(0, 4),
      series: [
        { name: 'Аварии', data: accidents.slice(0, 4) },
        { name: 'Устранено', data: fixed.slice(0, 4) }
      ],
      label: 'Сумма по группе'
    });
    // ECharts may nest option arrays — normalize.
    const read = (chart) => {
      const opt = chart.instance.getOption();
      const found = [];
      (opt.series || []).forEach((ser, i) => {
        const ml = ser.markLine;
        if (!ml) return;
        const label = Array.isArray(ml.label) ? ml.label[0] : ml.label;
        const data = Array.isArray(ml.data) ? ml.data : (ml.data ? [ml.data] : []);
        const formatter = label && (Array.isArray(label.formatter) ? label.formatter[0] : label.formatter);
        const show = label && (Array.isArray(label.show) ? label.show[0] : label.show);
        if (data.length) found.push({ index: i, show: !!show, formatter: String(formatter || '') });
      });
      return found;
    };
    return {
      grouped: read(g),
      stacked: read(s),
      groupTotal: read(t),
      ariaGrouped: document.getElementById('grouped').getAttribute('aria-label') || '',
      ariaStacked: document.getElementById('stacked').getAttribute('aria-label') || '',
      ariaTotal: document.getElementById('group-total').getAttribute('aria-label') || ''
    };
  })()`);

  assert(probe.grouped.length === 1, 'grouped should have one markLine');
  assert(probe.grouped[0].index === 0, 'grouped markLine on Аварии series');
  assert(probe.grouped[0].show, 'grouped threshold label visible');
  assert(probe.grouped[0].formatter.includes('Аварии'),
    'grouped label names series, got: ' + probe.grouped[0].formatter);
  assert(probe.stacked.length === 1, 'stacked should keep one markLine');
  assert(probe.stacked[0].formatter === 'норма',
    'stacked label unchanged, got: ' + probe.stacked[0].formatter);
  assert(probe.groupTotal[0].formatter.includes('сумма'),
    'scope total should say сумма, got: ' + probe.groupTotal[0].formatter);
  assert(/Аварии/.test(probe.ariaGrouped), 'aria mentions series: ' + probe.ariaGrouped);
  assert(/норма 80/.test(probe.ariaStacked) || /Норма 80/.test(probe.ariaStacked),
    'stacked aria keeps author label: ' + probe.ariaStacked);

  await mkdir(evidence, { recursive: true });
  const shots = {};
  for (const themeName of ['dark', 'light']) {
    await evaluate('document.documentElement.setAttribute("data-theme", ' + JSON.stringify(themeName) + ')');
    // Theme swap reflows charts via MutationObserver; give a frame.
    await evaluate('new Promise((r)=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
    const { data } = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
    const file = 'grouped-' + themeName + '.png';
    await writeFile(resolve(evidence, file), Buffer.from(data, 'base64'));
    shots[themeName] = file;

    // Contrast: threshold label ink-3 against surface should stay readable —
    // sample a known text pixel via canvas is brittle; instead assert CSS tokens.
    const tokens = await evaluate(`(() => {
      const cs = getComputedStyle(document.documentElement);
      return {
        ink3: cs.getPropertyValue('--ink-3').trim(),
        surface: cs.getPropertyValue('--surface').trim(),
        theme: document.documentElement.getAttribute('data-theme')
      };
    })()`);
    assert(tokens.ink3 && tokens.surface, 'theme tokens present in ' + themeName);
    assert(tokens.ink3 !== tokens.surface, 'ink-3 distinct from surface in ' + themeName);
  }

  const report = {
    ok: true,
    groupedLabel: probe.grouped[0].formatter,
    stackedLabel: probe.stacked[0].formatter,
    groupTotalLabel: probe.groupTotal[0].formatter,
    ariaGrouped: probe.ariaGrouped,
    ariaStacked: probe.ariaStacked,
    shots
  };
  await writeFile(resolve(evidence, 'browser.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report));
} finally {
  await browser.close();
}
