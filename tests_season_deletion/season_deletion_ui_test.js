'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { JSDOM } = require('jsdom');

const source = fs.readFileSync(path.join(__dirname, '..', 'js', 'admin', 'seasons.js'), 'utf8');

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
}

function makeView(actionPromise, state = { seasonExists: true }) {
  const dom = new JSDOM('<div id="container"></div>');
  const container = dom.window.document.querySelector('#container');
  const toasts = [];
  const confirmations = [];
  let renders = 0;
  const sandbox = {
    document: dom.window.document,
    confirm: message => { confirmations.push(message); return true; },
    escapeHtml: value => String(value),
    formatStatus: value => value,
    LIVE_NBA2K27_POOL_SCOPE: '__LIVE_NBA2K27_POOL__',
    AuthBoundary: { requireAuth() {} },
    AdminActions: { deleteSeason: () => actionPromise },
    LeagueData: {
      getAllSeasons: () => state.seasonExists ? [{ id: 's1', name: 'Season One', status: 'setup' }] : [],
      getCurrentSeasonId: () => null,
      getParticipants: () => [],
      getSeason: () => state.seasonExists ? { id: 's1' } : null,
    },
    AdminApp: { renderView() { renders++; } },
    showToast: (message, type) => toasts.push({ message, type }),
  };
  vm.createContext(sandbox);
  vm.runInContext(`${source}\nthis.__view = AdminSeasonsView;`, sandbox, { filename: 'seasons.js' });
  sandbox.__view.render(container);
  const button = container.querySelector('[data-action="deleteSeason"]');
  const markButton = container.querySelector('[data-action="markTestSeason"]');
  return { container, button, markButton, toasts, confirmations, state, get renders() { return renders; } };
}

(async () => {
  const pending = deferred();
  const success = makeView(pending.promise);
  assert.ok(success.container.querySelector('#newSeasonIsTest'), 'new seasons expose an explicit test marker');
  const click = success.button.onclick();
  assert.equal(success.button.disabled, true);
  assert.deepEqual(success.toasts, [], 'no success toast while persistence is pending');
  pending.resolve();
  await click;
  assert.equal(success.toasts.length, 1);
  assert.equal(success.toasts[0].type, 'success');
  assert.match(success.toasts[0].message, /confirmed in the cloud/);
  assert.equal(success.renders, 1);
  console.log('ok - UI reports success only after the delete save resolves');

  assert.equal(success.markButton, null, 'existing seasons have no test reclassification action');
  console.log('ok - UI only offers test classification during season creation');

  const rejected = makeView(Promise.reject(Object.assign(new Error('auth denied'), { code: '42501' })));
  await rejected.button.onclick();
  assert.equal(rejected.toasts.length, 1);
  assert.equal(rejected.toasts[0].type, 'error');
  assert.match(rejected.toasts[0].message, /Commissioner authorization/);
  assert.equal(rejected.renders, 1, 'failed save rerenders from the restored server state');
  console.log('ok - UI shows a safe authorization error and rerenders after rejection');

  const committedState = { seasonExists: true };
  const uncertain = makeView(Promise.reject(new Error('RPC confirmation failed')), committedState);
  committedState.seasonExists = false; // SupabaseSync completed its read-after-failure reconciliation.
  await uncertain.button.onclick();
  assert.equal(uncertain.toasts.length, 1);
  assert.equal(uncertain.toasts[0].type, 'success');
  assert.match(uncertain.toasts[0].message, /confirmed cloud data/);
  console.log('ok - UI reflects deletion when read-after-failure confirms it');
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
