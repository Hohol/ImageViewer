const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readSection } = require('../../../support/source.cjs');
const source = readSection('chatgpt/retries');
const block = source.slice(source.indexOf('        function latestPosition('),
  source.indexOf('        const key ='));

test('visible confirmed latest turn accepts trailing space, but older history and offscreen turns do not', () => {
  let visible = true, blockBottom = 600;
  const transcript = {};
  const extent = {
    style: { height: '2000px' }, closest: () => transcript,
    getBoundingClientRect: () => ({ bottom: 600, height: 2000 }),
  };
  const mounted = {
    parentElement: extent, style: { marginTop: '1000px' },
    getBoundingClientRect: () => ({ bottom: blockBottom, height: 1000 }),
    querySelectorAll: () => [turn], children: [],
  };
  const row = { parentElement: mounted };
  mounted.children = [row];
  const turn = {
    parentElement: row,
    getBoundingClientRect: () => ({ top: visible ? 100 : -500, bottom: visible ? 500 : -100, height: 400 }),
  };
  const root = {
    contains: node => node === transcript,
    getBoundingClientRect: () => ({ top: 0, bottom: 738 }),
    parentElement: { querySelectorAll: () => [{ getAttribute: () => 'false' }] },
  };
  const context = vm.createContext({ distanceFromLatest: () => 232, turnSelector: '[data-turn-key]' });
  vm.runInContext(block, context);
  assert.equal(context.latestPosition(root, turn).reason, 'visible-confirmed-last-turn');
  blockBottom = 400;
  assert.equal(context.latestPosition(root, turn).atLatest, false, 'unmounted content below is not the tail');
  blockBottom = 600;
  visible = false;
  assert.equal(context.latestPosition(root, turn).atLatest, false);
  extent.closest = () => null;
  visible = true;
  assert.equal(context.latestPosition(root, turn).atLatest, false, 'unknown structure does not prove the tail');
});
