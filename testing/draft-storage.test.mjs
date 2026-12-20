import test from 'node:test';
import assert from 'node:assert/strict';
import { canReplaceDraft, createDraftStore } from '../playground/shared.mjs';
import { createUnfinishedSlot, recoverySource } from '../frontend/src/draftStorage.js';

function memoryStorage(entries = {}) {
  const values = new Map(Object.entries(entries));
  const blocked = new Set();
  return {
    blocked,
    getItem: key => values.get(key) ?? null,
    setItem(key, value) {
      if (blocked.has(key)) throw new DOMException('Storage is full', 'QuotaExceededError');
      values.set(key, value);
    },
    removeItem: key => values.delete(key),
  };
}

/** @param {import('node:test').TestContext} context */
function installStorage(context, saved = {}, session = {}) {
  const localStorage = memoryStorage(saved);
  const sessionStorage = memoryStorage(session);
  const previous = { localStorage: Object.getOwnPropertyDescriptor(globalThis, 'localStorage'), window: globalThis.window };
  Object.defineProperty(globalThis, 'localStorage', { value: localStorage, configurable: true, writable: true });
  globalThis.window = { localStorage, sessionStorage };
  context.after(() => {
    if (previous.localStorage) Object.defineProperty(globalThis, 'localStorage', previous.localStorage);
    else delete globalThis.localStorage;
    globalThis.window = previous.window;
  });
  return { localStorage, sessionStorage };
}

test('the first save of another document keeps one previous draft through later edits', context => {
  const { localStorage } = installStorage(context, { draft: 'work' });
  const drafts = createDraftStore('draft', 'previous');
  drafts.begin('template');
  for (const text of ['edit', 'edit 2', 'edit 3']) assert.equal(drafts.save(text), true);
  assert.equal(localStorage.getItem('draft'), 'edit 3');
  assert.equal(localStorage.getItem('previous'), 'work');

  // Recovering the previous draft exchanges the two copies.
  drafts.begin('work');
  assert.equal(drafts.save('work'), true);
  assert.equal(localStorage.getItem('draft'), 'work');
  assert.equal(localStorage.getItem('previous'), 'edit 3');
});

test('editing a restored draft does not replace the previous one', context => {
  const { localStorage } = installStorage(context, { draft: 'work', previous: 'older' });
  const drafts = createDraftStore('draft', 'previous');
  drafts.begin('work');
  assert.equal(drafts.save('work, revised'), true);
  assert.equal(localStorage.getItem('previous'), 'older');
});

test('a save from another tab becomes the previous draft instead of disappearing', context => {
  const { localStorage } = installStorage(context);
  const first = createDraftStore('draft', 'previous');
  const second = createDraftStore('draft', 'previous');
  first.save('first tab');
  second.save('second tab');
  assert.equal(localStorage.getItem('previous'), 'first tab');
  first.save('first tab, revised');
  assert.equal(localStorage.getItem('draft'), 'first tab, revised');
  assert.equal(localStorage.getItem('previous'), 'second tab');
});

test('a storage failure leaves the saved draft and its backup unchanged', context => {
  const { localStorage } = installStorage(context, { draft: 'work', previous: 'older' });
  const drafts = createDraftStore('draft', 'previous');
  for (const key of ['previous', 'draft']) {
    localStorage.blocked.add(key);
    assert.equal(drafts.save('edit'), false);
    assert.equal(localStorage.getItem('draft'), 'work');
    assert.equal(localStorage.getItem('previous'), 'older');
    localStorage.blocked.clear();
  }
  assert.equal(drafts.save('edit'), true);
  assert.equal(localStorage.getItem('previous'), 'work');
});

test('a stored value without user work is not backed up', context => {
  const { localStorage } = installStorage(context, { draft: 'pristine:template' });
  const drafts = createDraftStore('draft', 'previous', value => value.startsWith('pristine:') ? null : value);
  assert.equal(drafts.save('edit'), true);
  assert.equal(localStorage.getItem('previous'), null);
});

test('an unrelated buffer neither clears nor overwrites an unfinished edit', context => {
  const { sessionStorage } = installStorage(context, {}, { unfinished: '{"earlier":' });
  const slot = createUnfinishedSlot('unfinished');
  assert.deepEqual(slot.keep(null), { text: '{"earlier":', own: false });
  assert.deepEqual(slot.keep('{"later":'), { text: '{"earlier":', own: false });

  // Once recovered, the buffer can update and clear its copy.
  assert.equal(slot.begin('{"earlier":').own, true);
  assert.deepEqual(slot.keep('{"earlier":1'), { text: '{"earlier":1', own: true });
  sessionStorage.blocked.add('unfinished');
  assert.deepEqual(slot.keep('{"earlier":12'), { text: '{"earlier":1', own: true });
  sessionStorage.blocked.clear();
  assert.deepEqual(slot.keep(null), { text: null, own: false });
  assert.deepEqual(slot.keep('{"later":'), { text: '{"later":', own: true });
  assert.equal(slot.begin('template').own, false);
});

test('recovery offers unfinished text first and keeps the previous draft reachable', () => {
  assert.equal(recoverySource({ text: null, own: false }, null), null);
  assert.equal(recoverySource({ text: '{', own: false }, 'work'), 'unfinished');
  assert.equal(recoverySource({ text: '{', own: true }, 'work'), 'previous');
  assert.equal(recoverySource({ text: '{', own: true }, null), 'unfinished');
  assert.equal(recoverySource({ text: null, own: false }, 'work'), 'previous');
});

test('the discard prompt says whether a recovery copy exists', context => {
  installStorage(context);
  const messages = [];
  window.confirm = message => { messages.push(message); return false; };
  assert.equal(canReplaceDraft(() => 'ready'), true);
  assert.equal(canReplaceDraft(() => 'invalid-source'), false);
  assert.equal(canReplaceDraft(() => 'invalid-source', () => true), false);
  assert.equal(canReplaceDraft(() => 'storage-unavailable', () => true), false);
  assert.equal(messages.length, 3);
  assert.match(messages[0], /could not be saved for recovery/);
  assert.doesNotMatch(messages[1], /could not/);
  assert.match(messages[1], /will keep a copy in this tab/);
  assert.match(messages[2], /Browser storage could not save.*will keep a copy in this tab/);
});
