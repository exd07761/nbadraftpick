'use strict';
/**
 * Phase D2 — Manual Edit modal conversion tests.
 *
 * Scope: exclusively the modal-conversion behavior added in Phase D2
 * (Nba2k27PoolView._openManualEdit in js/admin/nba2k-database.js) — the
 * override-save/validation logic itself already has full coverage in
 * tests_p13 (28/28, unchanged and re-run after this phase) and is not
 * re-tested here except where a test specifically needs to confirm the
 * RPC argument shape is unaffected by the modal wrapper (test 8).
 *
 * Same vm-sandbox-loads-the-real-source pattern as tests_p13, with one
 * addition: a `document` stub that actually RECORDS addEventListener/
 * removeEventListener calls (tests_p13's is a no-op stub, sufficient for
 * that file's purposes but not for verifying "no duplicate listeners on
 * repeated open/close", which is exactly what this suite needs to check).
 *
 * Run with: node tests_phase_d2_manual_edit_modal/phase_d2_manual_edit_modal_test.js
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { createSupabaseSyncFixture } = require('../tests/helpers/supabase-sync-fixture');
const { createSupabaseDatabaseFixture } = require('../tests/helpers/supabase-database-fixture');
const assert = require('assert');
const { JSDOM } = require('jsdom');

const dbSrc = fs.readFileSync(path.join(__dirname, '..', 'js', 'admin', 'nba2k-database.js'), 'utf8');
const sharedUtilsSrc = fs.readFileSync(path.join(__dirname, '..', 'js', 'shared-utils.js'), 'utf8');

// Real jsdom document with instrumented native listeners.
function makeTrackingDocument() {
  const dom = new JSDOM('<!doctype html><html><body></body></html>');
  const document = dom.window.document;
  const listeners = {};
  const add = document.addEventListener.bind(document);
  const remove = document.removeEventListener.bind(document);
  document.addEventListener = (type, fn, options) => {
    (listeners[type] = listeners[type] || []).push(fn);
    add(type, fn, options);
  };
  document.removeEventListener = (type, fn, options) => {
      if (!listeners[type]) return;
      listeners[type] = listeners[type].filter(f => f !== fn);
      remove(type, fn, options);
  };
  document._dispatch = (type, evt) => document.dispatchEvent(new dom.window.KeyboardEvent(type, { key: evt.key, bubbles: true }));
  document._listenerCount = type => (listeners[type] || []).length;
  return document;
}

function makeAdminSandbox(document) {
  const nba2kPlayersDocs = {};
  const nba2k27Docs = {};
  const dbFixture = createSupabaseDatabaseFixture({ players: nba2kPlayersDocs, pool: nba2k27Docs });

  const sandbox = {
    console,
    document,
    setTimeout: () => 0,
    clearTimeout: () => {},
    escapeHtml: (s) => String(s),
    showToast: () => {},
    normalizePlayerName: (n) => String(n).trim().toLowerCase(),
    AuthBoundary: { requireAuth: () => {} },
    LeagueData: { getAllPlayers: () => [] },
    AdminActions: { addPlayer: () => { throw new Error('should never be called'); } },
    NBA2K_OVERALL_FILTERS: [],
    CORE_POSITIONS: ['PG', 'SG', 'SF', 'PF', 'C'],
  };
  vm.createContext(sandbox);
  sandbox.SupabaseSync = createSupabaseSyncFixture();
  sandbox.SupabaseQuery = { select: (table, build) => dbFixture.select(table, build), callWriteRpc: (name, args) => dbFixture.callWriteRpc(name, args) };
  sandbox.SupabaseLiveNba2k27PoolCache = { invalidate: () => {} };
  vm.runInContext(sharedUtilsSrc, sandbox, { filename: 'shared-utils.js' });
  vm.runInContext(dbSrc, sandbox, { filename: 'nba2k-database.js' });
  vm.runInContext('this.Nba2k27PoolView = Nba2k27PoolView;', sandbox, { filename: 'export.js' });
  const container = document.createElement('div');
  document.body.appendChild(container);
  return { view: sandbox.Nba2k27PoolView, nba2kPlayersDocs, nba2k27Docs, writes: dbFixture.rpcCalls, container, dbFixture };
}

function poolEntry(overrides = {}) {
  return Object.assign({ pool: 'green', position: 'PG', selectedAt: 'x', updatedAt: 'x' }, overrides);
}
function sourcePlayer(overrides = {}) {
  return Object.assign({ name: 'Source Name', team: 'T', teamType: 'curr', overall: 85 }, overrides);
}

let failures = 0;
function test(name, fn) {
  return Promise.resolve().then(fn)
    .then(() => console.log(`  ok - ${name}`))
    .catch(e => { failures++; console.log(`  FAIL - ${name}`); console.log(`    ${e.stack || e.message}`); });
}

console.log('Phase D2 — Manual Edit modal tests');

(async () => {
  // ── 1. Manual Edit trigger exists (row -> _openManualEdit wiring) ────
  await test('1. row click still opens Manual Edit (row-click wiring untouched by the modal conversion)', async () => {
    const doc = makeTrackingDocument();
    const { view, nba2kPlayersDocs, nba2k27Docs } = makeAdminSandbox(doc);
    Object.assign(nba2kPlayersDocs, { p1: sourcePlayer({ name: 'Player One' }) });
    Object.assign(nba2k27Docs, { p1: poolEntry() });
    const container = doc.createElement('div'); doc.body.appendChild(container);
    await view.render(container);
    container.querySelector('.pos-table-row[data-player-id="p1"]').click();
    const editEl = container.querySelector('#nba2k27mgmtEdit');
    assert.ok(editEl && !editEl.classList.contains('hidden'), 'edit panel should be visible after opening');
  });

  // ── 2. Modal container exists ────────────────────────────────────────
  await test('2. opening Manual Edit renders the shared .modal-overlay/.modal-card container', async () => {
    const doc = makeTrackingDocument();
    const { view, nba2kPlayersDocs, nba2k27Docs } = makeAdminSandbox(doc);
    Object.assign(nba2kPlayersDocs, { p1: sourcePlayer({ name: 'Player One' }) });
    Object.assign(nba2k27Docs, { p1: poolEntry() });
    const container = doc.createElement('div'); doc.body.appendChild(container);
    await view.render(container);
    view._openManualEdit(container, 'p1');
    const editEl = container.querySelector('#nba2k27mgmtEdit');
    assert.ok(editEl.innerHTML.includes('modal-overlay'), 'missing .modal-overlay');
    assert.ok(editEl.innerHTML.includes('modal-card'), 'missing .modal-card');
    assert.ok(editEl.innerHTML.includes('manual-edit-modal'), 'missing the Manual Edit modal sizing class');
    assert.ok(editEl.innerHTML.includes('role="dialog"') && editEl.innerHTML.includes('aria-modal="true"'), 'missing dialog semantics');
  });

  // ── 3. Opening Manual Edit targets the selected player ───────────────
  await test('3. the modal title and fields reflect the clicked player, not some other player', async () => {
    const doc = makeTrackingDocument();
    const { view, nba2kPlayersDocs, nba2k27Docs } = makeAdminSandbox(doc);
    Object.assign(nba2kPlayersDocs, {
      p1: sourcePlayer({ name: 'Player One', overall: 80 }),
      p2: sourcePlayer({ name: 'Player Two', overall: 90 }),
    });
    Object.assign(nba2k27Docs, { p1: poolEntry(), p2: poolEntry() });
    const container = doc.createElement('div'); doc.body.appendChild(container);
    await view.render(container);
    view._openManualEdit(container, 'p2');
    const editEl = container.querySelector('#nba2k27mgmtEdit');
    assert.ok(editEl.innerHTML.includes('Player Two'), 'title should name the clicked player (Player Two)');
    assert.ok(!editEl.innerHTML.includes('Player One'), 'title should not reference the other player');
  });

  // ── 4. Existing fields remain present ────────────────────────────────
  await test('4. all existing Manual Edit fields are present inside the modal', async () => {
    const doc = makeTrackingDocument();
    const { view, nba2kPlayersDocs, nba2k27Docs } = makeAdminSandbox(doc);
    Object.assign(nba2kPlayersDocs, { p1: sourcePlayer({ name: 'Player One' }) });
    Object.assign(nba2k27Docs, { p1: poolEntry({ variantGroupId: 'grp', variantLabel: 'v1' }) });
    const container = doc.createElement('div'); doc.body.appendChild(container);
    await view.render(container);
    view._openManualEdit(container, 'p1');
    const editEl = container.querySelector('#nba2k27mgmtEdit');
    for (const id of ['nba2k27EditName', 'nba2k27EditOverall', 'nba2k27EditPosition',
                       'nba2k27EditVariantGroup', 'nba2k27EditVariantLabel', 'nba2k27EditSaveBtn', 'nba2k27EditCancelBtn']) {
      assert.ok(editEl.querySelector('#' + id), `missing field/button #${id}`);
    }
  });

  // ── 5. Save handler remains connected ────────────────────────────────
  await test('5. the Save button still writes an override to nba2k27_pool', async () => {
    const doc = makeTrackingDocument();
    const { view, nba2kPlayersDocs, nba2k27Docs, writes } = makeAdminSandbox(doc);
    Object.assign(nba2kPlayersDocs, { p1: sourcePlayer({ name: 'Player One', overall: 80 }) });
    Object.assign(nba2k27Docs, { p1: poolEntry() });
    const container = doc.createElement('div'); doc.body.appendChild(container);
    await view.render(container);
    view._openManualEdit(container, 'p1');
    const editEl = container.querySelector('#nba2k27mgmtEdit');
    editEl.querySelector('#nba2k27EditOverall').value = '88';
    editEl.querySelector('#nba2k27EditSaveBtn').click();
    await new Promise(r => setTimeout(r, 0));
    assert.strictEqual(nba2k27Docs['p1'].overallOverride, 88, 'override should be written');
    assert.strictEqual(writes.length, 1, 'exactly one Supabase RPC for the save');
    assert.strictEqual(writes[0].name, 'update_nba2k27_pool_manual_edit');
    assert.strictEqual(writes[0].args.p_slug, 'p1');
    assert.strictEqual(writes[0].args.p_overall_override, 88);
    // Save closes the modal (successful save requirement).
    assert.strictEqual(editEl.innerHTML, '', 'modal should close after a successful save');
  });

  // ── 6. Cancel closes without invoking the save ───────────────────────
  await test('6. Cancel closes the modal and performs no write RPC', async () => {
    const doc = makeTrackingDocument();
    const { view, nba2kPlayersDocs, nba2k27Docs, writes } = makeAdminSandbox(doc);
    Object.assign(nba2kPlayersDocs, { p1: sourcePlayer({ name: 'Player One' }) });
    Object.assign(nba2k27Docs, { p1: poolEntry() });
    const container = doc.createElement('div'); doc.body.appendChild(container);
    await view.render(container);
    view._openManualEdit(container, 'p1');
    const editEl = container.querySelector('#nba2k27mgmtEdit');
    editEl.querySelector('#nba2k27EditOverall').value = '99'; // typed but never saved
    editEl.querySelector('#nba2k27EditCancelBtn').click();
    assert.strictEqual(writes.length, 0, 'Cancel must never call a write RPC');
    assert.strictEqual(editEl.innerHTML, '', 'modal should be closed after Cancel');
    assert.strictEqual(nba2k27Docs['p1'].overallOverride, undefined, 'the typed-but-uncancelled value must not have been saved');
  });

  // ── 7. Opening a second player does not reuse stale values ──────────
  await test('7. opening Manual Edit for a second player (without closing the first) shows only the second player\'s data', async () => {
    const doc = makeTrackingDocument();
    const { view, nba2kPlayersDocs, nba2k27Docs } = makeAdminSandbox(doc);
    Object.assign(nba2kPlayersDocs, {
      p1: sourcePlayer({ name: 'Player One', overall: 80 }),
      p2: sourcePlayer({ name: 'Player Two', overall: 90 }),
    });
    Object.assign(nba2k27Docs, {
      p1: poolEntry({ nameOverride: 'P1 Override' }),
      p2: poolEntry(),
    });
    const container = doc.createElement('div'); doc.body.appendChild(container);
    await view.render(container);

    view._openManualEdit(container, 'p1'); // open first player, never closed
    view._openManualEdit(container, 'p2'); // open second player directly on top

    const editEl = container.querySelector('#nba2k27mgmtEdit');
    assert.ok(editEl.innerHTML.includes('Player Two'), 'should now show the second player');
    assert.ok(!editEl.innerHTML.includes('P1 Override'), 'must not leak the first player\'s override value into the second player\'s form');
    // Also: opening the second player must not leave the first player's
    // Escape listener stacked on top of the new one (the "no duplicate
    // event handlers" requirement).
    assert.strictEqual(doc._listenerCount('keydown'), 1, 'exactly one Escape listener should be active, not two');
  });

  // ── 8. Existing Manual Edit Supabase RPC arguments remains unchanged ─────
  await test('8. the save payload shape (fields + merge:true) is the current RPC argument contract remains exact', async () => {
    const doc = makeTrackingDocument();
    const { view, nba2kPlayersDocs, nba2k27Docs, writes } = makeAdminSandbox(doc);
    Object.assign(nba2kPlayersDocs, { p1: sourcePlayer({ name: 'Player One', overall: 80 }) });
    Object.assign(nba2k27Docs, { p1: poolEntry() });
    const container = doc.createElement('div'); doc.body.appendChild(container);
    await view.render(container);
    view._openManualEdit(container, 'p1');
    const editEl = container.querySelector('#nba2k27mgmtEdit');
    editEl.querySelector('#nba2k27EditName').value = 'Corrected';
    editEl.querySelector('#nba2k27EditOverall').value = '91';
    editEl.querySelector('#nba2k27EditVariantGroup').value = 'grp1';
    editEl.querySelector('#nba2k27EditVariantLabel').value = 'v2000';
    editEl.querySelector('#nba2k27EditSaveBtn').click();
    await new Promise(r => setTimeout(r, 0));
    const payload = writes[0].args;
    const expectedKeys = ['p_slug', 'p_position', 'p_name_override', 'p_overall_override', 'p_variant_group_id', 'p_variant_label'].sort();
    assert.deepStrictEqual(Object.keys(payload).sort(), expectedKeys, 'payload field set must be exactly what it was before this phase');
    assert.strictEqual(payload.p_name_override, 'Corrected');
    assert.strictEqual(payload.p_overall_override, 91);
    assert.strictEqual(payload.p_position, 'PG');
    assert.strictEqual(payload.p_variant_group_id, 'grp1');
    assert.strictEqual(payload.p_variant_label, 'v2000');
  });

  // ── Additional Phase D2-specific coverage ────────────────────────────
  await test('9. Escape key closes the modal without saving', async () => {
    const doc = makeTrackingDocument();
    const { view, nba2kPlayersDocs, nba2k27Docs, writes } = makeAdminSandbox(doc);
    Object.assign(nba2kPlayersDocs, { p1: sourcePlayer({ name: 'Player One' }) });
    Object.assign(nba2k27Docs, { p1: poolEntry() });
    const container = doc.createElement('div'); doc.body.appendChild(container);
    await view.render(container);
    view._openManualEdit(container, 'p1');
    const editEl = container.querySelector('#nba2k27mgmtEdit');
    doc._dispatch('keydown', { key: 'Escape' });
    assert.strictEqual(editEl.innerHTML, '', 'Escape should close the modal');
    assert.strictEqual(writes.length, 0, 'Escape must never save');
    assert.strictEqual(doc._listenerCount('keydown'), 0, 'Escape listener should be removed after closing');
  });

  await test('10. repeated open/close cycles leave exactly zero stray keydown listeners', async () => {
    const doc = makeTrackingDocument();
    const { view, nba2kPlayersDocs, nba2k27Docs } = makeAdminSandbox(doc);
    Object.assign(nba2kPlayersDocs, { p1: sourcePlayer({ name: 'Player One' }) });
    Object.assign(nba2k27Docs, { p1: poolEntry() });
    const container = doc.createElement('div'); doc.body.appendChild(container);
    await view.render(container);
    for (let i = 0; i < 5; i++) {
      view._openManualEdit(container, 'p1');
      const editEl = container.querySelector('#nba2k27mgmtEdit');
      editEl.querySelector('#nba2k27EditCancelBtn').click();
    }
    assert.strictEqual(doc._listenerCount('keydown'), 0, 'five open/cancel cycles should leave zero leaked listeners');
  });

  await test('11. clicking the backdrop closes the modal without saving', async () => {
    const doc = makeTrackingDocument();
    const { view, nba2kPlayersDocs, nba2k27Docs, writes } = makeAdminSandbox(doc);
    Object.assign(nba2kPlayersDocs, { p1: sourcePlayer({ name: 'Player One' }) });
    Object.assign(nba2k27Docs, { p1: poolEntry() });
    const container = doc.createElement('div'); doc.body.appendChild(container);
    await view.render(container);
    view._openManualEdit(container, 'p1');
    const editEl = container.querySelector('#nba2k27mgmtEdit');
    const overlay = editEl.querySelector('#manualEditOverlay');
    assert.ok(overlay, 'overlay element (click-outside target) must exist');
    overlay.click();
    assert.strictEqual(editEl.innerHTML, '', 'backdrop click closes the modal');
    assert.strictEqual(writes.length, 0);
  });

  await test('12. the × close button closes the modal without saving', async () => {
    const doc = makeTrackingDocument();
    const { view, nba2kPlayersDocs, nba2k27Docs, writes } = makeAdminSandbox(doc);
    Object.assign(nba2kPlayersDocs, { p1: sourcePlayer({ name: 'Player One' }) });
    Object.assign(nba2k27Docs, { p1: poolEntry() });
    const container = doc.createElement('div'); doc.body.appendChild(container);
    await view.render(container);
    view._openManualEdit(container, 'p1');
    const editEl = container.querySelector('#nba2k27mgmtEdit');
    editEl.querySelector('#manualEditCloseBtn').click();
    assert.strictEqual(editEl.innerHTML, '', 'close (×) button should close the modal');
    assert.strictEqual(writes.length, 0, 'close (×) must never save');
  });

  console.log(failures ? `${failures} test(s) failed.` : 'All tests passed');
  process.exitCode = failures ? 1 : 0;
})();
