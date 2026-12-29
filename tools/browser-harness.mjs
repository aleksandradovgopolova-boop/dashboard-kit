// Регрессия поиска dk-select в настоящем Chrome, без зависимостей.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile, readdir, mkdtemp, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, extname, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export function findChrome() {
  const c = [
    process.env.DK_CHROME,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium', '/usr/bin/chromium-browser',
  ];
  return c.find(p => p && existsSync(p)) || null;
}

// Full-document navigation only. Page/lifecycle events must be enabled first.
// Match the returned loader, including when its load event precedes the reply.
export async function navigateLoaded(browser, sessionId, url, timeout = 30000) {
  const loads = new Set();
  let expected, resolveLoad, timer;
  const started = Date.now();
  const listener = message => {
    if (message.sessionId !== sessionId || message.method !== 'Page.lifecycleEvent' || message.params.name !== 'load') return;
    const key = message.params.frameId + ':' + message.params.loaderId;
    loads.add(key);
    if (key === expected) resolveLoad?.();
  };
  browser.on(listener);
  try {
    const result = await browser.send('Page.navigate', {url}, sessionId);
    if (result.errorText) throw Error('Navigation failed: ' + result.errorText + '; ' + url);
    if (!result.frameId || !result.loaderId) throw Error('Full navigation has no loader: ' + url);
    expected = result.frameId + ':' + result.loaderId;
    if (!loads.has(expected)) {
      await new Promise((resolve, reject) => {
        resolveLoad = resolve;
        timer = setTimeout(() => reject(Error('Document load timed out: ' + url)), Math.max(1, timeout - (Date.now() - started)));
      });
    }
    return result;
  } finally {
    clearTimeout(timer);
    browser.off(listener);
  }
}

// Pass page data as CDP arguments, never as interpolated executable source.
export async function callPage(browser, sessionId, callback, ...values) {
  if (typeof callback !== 'function') throw TypeError('Page callback must be a function');
  const context = await browser.send('Runtime.evaluate', {expression:'globalThis'}, sessionId);
  const objectId = context.result.objectId;
  if (!objectId) throw Error('Page execution context is unavailable');
  try {
    const result = await browser.send('Runtime.callFunctionOn', {
      objectId, functionDeclaration:Function.prototype.toString.call(callback),
      arguments:values.map(value => ({value})), returnByValue:true, awaitPromise:true,
    }, sessionId);
    if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  } finally {
    await browser.send('Runtime.releaseObject', {objectId}, sessionId);
  }
}

export async function launch(chrome) {
  const profile = await mkdtemp(join(tmpdir(), 'dk-mobile-'));
  const proc = spawn(chrome, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--hide-scrollbars', 'about:blank'],
    { stdio: ['ignore', 'ignore', 'pipe'] });
  let ws;
  try {
  const url = await new Promise((ok, no) => {
    let buf = '';
    const t = setTimeout(() => no(new Error('Chrome не ответил за 30 с: ' + buf.slice(-2000))), 30000);
    proc.stderr.on('data', d => {
      buf += d;
      const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) { clearTimeout(t); ok(m[1]); }
    });
    proc.on('exit', c => no(new Error('Chrome вышел с кодом ' + c)));
  });
  ws = new WebSocket(url);
  await new Promise((ok, no) => {
    const timer = setTimeout(() => no(new Error('CDP WebSocket не открылся за 15 с')), 15000);
    ws.onopen = () => { clearTimeout(timer); ok(); };
    ws.onerror = () => { clearTimeout(timer); no(new Error('CDP WebSocket: ошибка подключения')); };
    ws.onclose = () => { clearTimeout(timer); no(new Error('CDP WebSocket закрыт до подключения')); };
  });
  let id = 0;
  const wait = new Map();
  const listeners = [];
  ws.onclose = () => {
    for (const [, no, timer] of wait.values()) { clearTimeout(timer); no(new Error('CDP соединение закрыто')); }
    wait.clear();
  };
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id && wait.has(m.id)) {
      const [ok, no, timer] = wait.get(m.id); wait.delete(m.id); clearTimeout(timer);
      m.error ? no(new Error(m.error.message)) : ok(m.result);
    } else if (m.method) listeners.forEach(f => f(m));
  };
  const send = (method, params = {}, sessionId) => new Promise((ok, no) => {
    const n = ++id;
    const timer = setTimeout(() => { wait.delete(n); no(new Error(method + ': Chrome не ответил за 30 с')); }, 30000);
    wait.set(n, [ok, no, timer]);
    try { ws.send(JSON.stringify({ id: n, method, params, sessionId })); }
    catch (e) { clearTimeout(timer); wait.delete(n); no(e); }
  });
  const close = async () => {
    // Browser.close может закрыть WebSocket до ответа — не ждать бесконечно.
    let timer;
    try {
      await Promise.race([send('Browser.close'), new Promise(ok => { timer = setTimeout(ok, 1500); })]);
    } catch { /* Chrome уже закрыт */ }
    finally {
      clearTimeout(timer);
      for (const [, no, pendingTimer] of wait.values()) { clearTimeout(pendingTimer); no(new Error('Chrome закрывается')); }
      wait.clear();
      ws.close();
      proc.kill();
      // Crashpad/updater can inherit Chrome's stderr after Chrome exits.
      // Release our pipe so those helpers cannot keep a finished test alive.
      proc.stderr.destroy();
    }
    await rm(profile, { recursive: true, force: true }).catch(() => {});
  };
  return { send, on: f => listeners.push(f), off: f => listeners.splice(listeners.indexOf(f), 1), close };
  } catch (e) {
    ws?.close();
    proc.kill();
    proc.stderr.destroy();
    await rm(profile, { recursive: true, force: true }).catch(() => {});
    throw e;
  }
}

export async function regression(files, test, setup = '') {
  let browser;
  try {
    const chrome=findChrome(); if(!chrome) throw Error('Chrome не найден');
    browser=await launch(chrome);
    const {targetId}=await browser.send('Target.createTarget',{url:'about:blank'});
    const {sessionId}=await browser.send('Target.attachToTarget',{targetId,flatten:true});
    const evaluate=async expression=>{
      const r=await browser.send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true},sessionId);
      if(r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);
      return r.result.value;
    };
    if(setup) await evaluate(setup);
    for(const file of files) await evaluate(await readFile(file,'utf8'));
    console.log(await evaluate(`(${test.toString()})()`));
  } finally { if(browser) await browser.close(); }
}
