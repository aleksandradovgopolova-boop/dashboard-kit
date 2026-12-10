import test from 'node:test';
import assert from 'node:assert/strict';
import {navigateLoaded} from './browser-harness.mjs';

function fixture(navigate) {
  const listeners = new Set();
  const browser = {on: f => listeners.add(f), off: f => listeners.delete(f), send: async () => navigate(emit)};
  function emit(loaderId, frameId = 'root', sessionId = 'session') {
    for (const f of listeners) f({sessionId, method:'Page.lifecycleEvent', params:{name:'load', frameId, loaderId}});
  }
  return {browser, emit, listeners};
}

test('a load delivered before the navigation reply is retained', async () => {
  const f = fixture(emit => {emit('new'); return {frameId:'root',loaderId:'new'};});
  await navigateLoaded(f.browser, 'session', 'about:blank', 100);
  assert.equal(f.listeners.size, 0);
});

test('previous documents, child frames and other sessions cannot satisfy the wait', async () => {
  const f = fixture(emit => {
    emit('old'); emit('new', 'child'); emit('new', 'root', 'other');
    return {frameId:'root',loaderId:'new'};
  });
  let completed = false;
  const loading = navigateLoaded(f.browser, 'session', 'https://example.test/docs', 200).then(() => {completed=true;});
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(completed, false);
  f.emit('new'); await loading;
  assert.equal(f.listeners.size, 0);
});

test('a missing load fails instead of accepting the old document', async () => {
  const f = fixture(emit => {emit('old');return {frameId:'root',loaderId:'new'};});
  await assert.rejects(navigateLoaded(f.browser, 'session', 'https://example.test/docs', 20), /Document load timed out/);
  assert.equal(f.listeners.size, 0);
});

test('navigation errors and missing loader identities fail and release their listener', async () => {
  for (const value of [{errorText:'net::ERR_FAILED'}, {frameId:'root'}]) {
    const f = fixture(() => value);
    await assert.rejects(navigateLoaded(f.browser, 'session', 'https://example.test/docs', 100));
    assert.equal(f.listeners.size, 0);
  }
});
