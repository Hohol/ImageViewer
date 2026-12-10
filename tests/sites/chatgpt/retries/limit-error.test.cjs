const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readSection } = require('../../../support/source.cjs');
const source = readSection('chatgpt/retries');
const detector = source.slice(source.indexOf('        const hasLimitError ='),
  source.indexOf('        const responseIds ='));
const retry = source.slice(source.indexOf('        async function retry(session)'),
  source.indexOf("        button.addEventListener('click'"));

test('limit fallback matches the actual alert and ignores ordinary response text', () => {
  const context = vm.createContext({});
  vm.runInContext(detector, context);
  context.turn = { textContent: "You've hit your limit. Please try again later.", querySelectorAll: () => [] };
  assert.equal(vm.runInContext('hasLimitError(turn)', context), false);
  context.turn.querySelectorAll = () => [{ textContent: "You've hit your limit. Please try again later. Retry" }];
  assert.equal(vm.runInContext('hasLimitError(turn)', context), true);
  context.turn.querySelectorAll = () => [{ textContent: 'Something went wrong. Retry' }];
  assert.equal(vm.runInContext('hasLimitError(turn)', context), false);
});

test('retry reply checks the assistant response prefix only', () => {
  const context = vm.createContext({});
  vm.runInContext(detector, context);
  for (const [text, expected] of [
    ['I can draw that.', 'ok draw'], ['  I can help.', 'ok draw'],
    ['I cannot draw that.', null], ['Sure, I can draw that.', null], ['', null],
  ]) {
    context.turn = { querySelectorAll: () => [], querySelector: () => ({ textContent: text }) };
    assert.equal(vm.runInContext('retryReply(turn)', context), expected, text);
  }
  context.turn = { textContent: 'I can draw that.', querySelectorAll: () => [], querySelector: () => null };
  assert.equal(vm.runInContext('retryReply(turn)', context), null);
});

for (const fallback of ['d', 'ok draw']) {
for (const succeeds of [false, true]) {
  test('new ' + fallback + ' fallback ' + (succeeds ? 'recognizes success' : 'obeys the attempt limit without editing'), async () => {
    let now = 100, sent = 0, outcome;
    let current = { id: 'original', text: 'Draw a tree', generated: [], querySelector: selector => selector === 'textarea' ? null : { textContent: 'I can draw that.' },
      querySelectorAll: () => fallback === 'd' ? [{ textContent: "You've hit your limit. Please try again later." }] : [] };
    const session = { conversation: 'chat', limit: 2 };
    const context = vm.createContext({
      latest: () => current, timeline: () => ({}), latestPosition: () => ({ atLatest: true }),
      key: t => t?.id, prompt: t => t.text, responseIds: t => 'response-' + t.id,
      state: () => 'complete', busy: () => false, images: t => t.generated,
      editButton: () => null, enabled: Boolean, editorSelector: 'textarea',
      recordRetryPosition() {}, debugLog() {}, status: {}, run: session,
      sessionTime: () => now,
      finish: (text, failed) => { outcome = { text, failed }; },
      async waitFor(s, predicate) {
        for (let i = 0; i < 30; i++) {
          if (predicate()) return;
          now += 1000;
        }
        throw new Error('Unexpected stalled wait');
      },
      async sendNewDraw(s, text) {
        assert.equal(text, fallback);
        s.previousTurn = current.id;
        sent++;
        current = { ...current, id: 'new-' + sent, text: fallback,
          generated: succeeds ? [{ src: 'new-image', complete: true, naturalWidth: 100 }] : [] };
      },
      click() { assert.fail('Limit banner must never use Edit'); },
    });
    vm.runInContext(detector + retry, context);
    await context.retry(session);
    assert.equal(sent, succeeds ? 1 : 2);
    assert.equal(outcome.text, succeeds ? 'Image generated (1 retries)' : 'Attempt limit reached (2)');
    assert.equal(outcome.failed, succeeds ? undefined : true);
  });
}
}

const autosend = source.slice(source.indexOf('        async function autosend(session)'),
  source.indexOf('        async function sendNewDraw('));
for (const [response, expected] of [['I can draw that.', 'ok draw'], ['Please try again.', 'd']]) {
  test(`queued draw sends ${expected} and hands that prompt to retries`, async () => {
    let now = 100, outcome, sends = 0;
    let current = { id: 'original', text: 'Draw a tree', generated: [],
      querySelector: selector => selector === 'textarea' ? null : { textContent: response },
      querySelectorAll: () => [] };
    const session = { conversation: 'chat', limit: 2, autosend: true };
    const context = vm.createContext({
      latest: () => current, timeline: () => ({}), latestPosition: () => ({ atLatest: true }),
      key: t => t?.id, prompt: t => t.text, responseIds: t => 'response-' + t.id,
      state: () => 'complete', busy: () => false, images: t => t.generated,
      editButton: () => null, enabled: Boolean, editorSelector: 'textarea',
      recordRetryPosition() {}, status: {}, run: session,
      autosendButton: {}, button: {}, setRetryButtonActive() {},
      sessionTime: () => now,
      finish: (text, failed) => { outcome = { text, failed }; },
      async waitFor(s, predicate) {
        for (let i = 0; i < 30; i++) {
          if (predicate()) return;
          now += 1000;
        }
        throw new Error('Unexpected stalled wait');
      },
      async sendNewDraw(s, text) {
        assert.equal(text, expected);
        s.previousTurn = current.id;
        sends++;
        current = { ...current, id: 'submitted', text,
          generated: [{ src: 'new-image', complete: true, naturalWidth: 100 }] };
      },
      click() { assert.fail('Successful queued draw must not edit'); },
    });
    vm.runInContext(detector + retry + autosend, context);
    await context.autosend(session);
    assert.equal(sends, 1);
    assert.equal(session.prompt, expected);
    assert.equal(outcome.text, 'Image generated (0 retries)');
    assert.equal(outcome.failed, undefined);
  });
}
