const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readSection } = require('../../../support/source.cjs');
const source = readSection('chatgpt/gallery');
const block = source.slice(source.indexOf('        let reconciliationSample;'),
  source.indexOf('        function openCacheDatabase('));

const imageKey = (turn, message = 'old') => JSON.stringify([turn, message, 0]);

function fixture() {
  let now = 0, atStart = false, incomplete = false, replacement = false, keepOldResponse = false;
  const deleted = [], revoked = [];
  const transcript = { matches: () => true };
  const container = { parentElement: { parentElement: { parentElement: transcript } }, children: [] };
  const turns = ['a', 'b'].map(id => ({
    id, querySelectorAll: () => [{ getAttribute: () => replacement && id === 'a'
      ? keepOldResponse ? 'old new' : 'new' : 'old' }],
    querySelector: selector => selector.includes('complete') ? {} : incomplete ? {} : null,
    parentElement: {},
  }));
  for (const turn of turns) turn.parentElement.parentElement = container;
  container.children = turns.map(turn => turn.parentElement);
  const records = new Map(['before', 'a', 'missing', 'b', 'after'].map(key =>
    [imageKey(key), { key: imageKey(key), turn: key, url: 'blob:' + key, size: 10 }]));
  const context = vm.createContext({
    Date: { now: () => now }, generation: 0, diskLoad: { pending: false },
    timeline: () => ({ querySelectorAll: () => turns, contains: node => node === transcript }),
    turnSelector: 'turn', turnKey: turn => turn.id,
    turnOrder: ['before', 'a', 'missing', 'b', 'after'], records,
    mountedTurnBoundary: () => atStart, bytes: 50, knownEnds: new Map(),
    URL: { revokeObjectURL: url => revoked.push(url) }, overlay: null, imgs: [], currentIndex: -1,
    imageKeys: new WeakMap(), savedChatId: () => 'chat',
    withDiskCache: (mode, action) => action({ delete: key => deleted.push(Array.from(key)) }),
    traceCache() {}, galleryCacheTraceKey: 'cache',
    setTimeout() {}, scheduleCapture() {},
  });
  vm.runInContext(block + source.slice(source.indexOf('        function transcriptAncestor('),
    source.indexOf('        async function findNext(')), context);
  const items = () => ['a', 'b'].map(turn => ({ turn, key: imageKey(turn, replacement && turn === 'a' ? 'new' : 'old'),
    img: { complete: true, naturalWidth: 100, getAttribute: () => 'Generated image 1' } }));
  return { context, records, deleted, revoked,
    step(ms = 600) { now += ms; context.reconcileMountedImages(items()); },
    incomplete(value) { incomplete = value; },
    start() { atStart = true; },
    replace() { replacement = true; },
    keepOldResponse() { keepOldResponse = true; },
  };
}

test('scrolling through gaps and the chat start preserves unloaded cached images', () => {
  const f = fixture();
  f.step();
  f.step();
  f.start();
  f.step();
  assert.equal(f.records.size, 5);
  assert.deepEqual(f.deleted, []);
  assert.deepEqual(f.revoked, []);
});

test('a loaded replacement in the same completed turn removes only its obsolete response from disk', () => {
  const f = fixture();
  f.replace();
  f.step();
  assert.equal(f.deleted.length, 0);
  f.step();
  assert.deepEqual(f.deleted, [['chat', imageKey('a')]]);
  assert.equal(f.records.has(imageKey('missing')), true);
  assert.deepEqual(f.revoked, ['blob:a']);
});

test('a response that is still in the message markup survives a temporarily absent image', () => {
  const f = fixture();
  f.replace();
  f.keepOldResponse();
  f.step();
  f.step();
  assert.deepEqual(f.deleted, []);
});

test('incomplete content and delayed disk restoration cannot cause removal', () => {
  const f = fixture();
  f.replace();
  f.incomplete(true);
  f.step();
  f.step();
  assert.equal(f.deleted.length, 0);
  f.incomplete(false);
  f.context.diskLoad.pending = true;
  f.step();
  f.step();
  assert.equal(f.deleted.length, 0);
  f.context.diskLoad.pending = false;
  f.step();
  assert.equal(f.deleted.length, 0, 'settle period starts after disk restoration');
  f.step();
  assert.deepEqual(f.deleted, [['chat', imageKey('a')]]);
});
