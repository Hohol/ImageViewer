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

for (const succeeds of [false, true]) {
  test('new d fallback ' + (succeeds ? 'recognizes success' : 'obeys the attempt limit without editing'), async () => {
    let now = 100, sent = 0, outcome;
    let current = { id: 'original', text: 'Draw a tree', generated: [], querySelector: () => null,
      querySelectorAll: () => [{ textContent: "You've hit your limit. Please try again later." }] };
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
      async sendNewDraw(s) {
        s.previousTurn = current.id;
        sent++;
        current = { ...current, id: 'new-' + sent, text: 'd',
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
