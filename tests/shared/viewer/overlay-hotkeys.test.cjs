const vm = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');
const { readSection } = require('../../support/source.cjs');

function setup() {
  const timers = new Map(), listeners = {}, steps = [];
  let nextTimer = 0;
  const context = {
    overlay: {}, document: {
      hidden: false,
      addEventListener(type, fn) { listeners[type] = fn; },
    },
    window: { addEventListener(type, fn) { listeners[type] = fn; } },
    viewerHotkeysModalEl: null, viewerHotkeysModalBlocksKeydown: () => false,
    navigate: delta => steps.push(delta), overlayFitNative: false,
    setTimeout(fn, delay) { timers.set(++nextTimer, { fn, delay }); return nextTimer; },
    clearTimeout(id) { timers.delete(id); },
  };
  vm.createContext(context);
  vm.runInContext(readSection('shared/viewer/overlay-hotkeys'), context);
  return {
    context, steps, timers, listeners,
    press(key, repeat = false) {
      context.handleOverlayKeydown({ key, repeat, preventDefault() {}, stopImmediatePropagation() {} });
    },
    tick(delay) {
      const [id, timer] = timers.entries().next().value;
      assert.equal(timer.delay, delay);
      timers.delete(id);
      timer.fn();
    },
  };
}

test('gallery Command and Alt repeat after a delay and stop on release', () => {
  for (const key of ['Meta', 'Alt']) {
    const h = setup();
    h.press(key);
    assert.deepEqual(h.steps, [-1]);
    h.press(key, true);
    assert.deepEqual(h.steps, [-1], 'native repeats must not double the timer repeat');
    h.tick(400);
    h.tick(50);
    assert.deepEqual(h.steps, [-1, -1, -1]);
    h.listeners.keyup({ key });
    assert.equal(h.timers.size, 0);
  }
});

test('gallery arrows and Space retain native repeats without extra timers', () => {
  const h = setup();
  for (const key of ['ArrowRight', ' ', 'ArrowLeft']) {
    h.press(key);
    h.press(key, true);
  }
  assert.deepEqual(h.steps, [1, 1, 1, 1, -1, -1]);
  assert.equal(h.timers.size, 0);
});

test('gallery modifier repeats stop when navigation loses its context', () => {
  for (const event of ['blur', 'pagehide', 'visibilitychange', 'other-key', 'closed', 'help']) {
    const h = setup();
    h.press('Alt');
    if (event === 'closed') { h.context.overlay = null; h.tick(400); }
    else if (event === 'help') { h.context.viewerHotkeysModalEl = {}; h.tick(400); }
    else if (event === 'other-key') h.press('ArrowRight');
    else {
      if (event === 'visibilitychange') h.context.document.hidden = true;
      h.listeners[event]();
    }
    assert.equal(h.timers.size, 0, event);
    assert.equal(h.steps.filter(step => step === -1).length, 1, event);
  }
});
