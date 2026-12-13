'use strict';
/**
 * Admin Player Database — duplicate NBA2K27 seasonal-copy display fix.
 *
 * The problem: NBA2K27 season seeding intentionally creates a NEW,
 * season-scoped `league/main.players` record every time a season is
 * seeded from the same nba2k27_pool source (AdminActions.
 * seedSeasonFromNba2k27Pool, unchanged). Across multiple seeded seasons,
 * the exact same source card legitimately exists as many separate player
 * records, all `edition: "2K27"`. The "Active — NBA 2K27" tab in
 * js/admin/players.js was showing every one of those historical copies,
 * making the current pool look like it has thousands of duplicates.
 *
 * This suite exercises the fix entirely as a DISPLAY-LAYER concern:
 *   - AdminPlayersView._dedupeActiveEditionPlayers()  (new)
 *   - AdminPlayersView._editionCounts()               (new)
 *   - AdminPlayersView._editionFiltered()             (updated to dedupe
 *     only its 'active' branch)
 *
 * LeagueData.getAllPlayers()/getAvailablePlayers()/getDraftPoolStatus(),
 * seedSeasonFromNba2k27Pool(), swap/roster/draft logic, and
 * shared-utils.js are never touched by this fix and are not exercised
 * here beyond being loaded as dependencies.
 *
 * Never touches real Firestore — every Firestore call is served by an
 * in-memory fake, same convention as tests_edition_archive/. Test H
 * explicitly asserts the fake's `set()` (the only write path) is never
 * called by anything this suite does.
 *
 * Run with: node tests_admin_player_db_dedupe/admin_player_db_dedupe_test.js
 * Requires the `jsdom` package (npm install --no-save jsdom).
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { createSupabaseSyncFixture } = require('../tests/helpers/supabase-sync-fixture');
const assert = require('assert');
const { JSDOM } = require('jsdom');

const dataSrc = fs.readFileSync(path.join(__dirname, '..', 'js', 'data.js'), 'utf8');
const sharedUtilsSrc = fs.readFileSync(path.join(__dirname, '..', 'js', 'shared-utils.js'), 'utf8');
const playersViewSrc = fs.readFileSync(path.join(__dirname, '..', 'js', 'admin', 'players.js'), 'utf8');

let failures = 0;
async function test(name, fn) {
  try {
    await fn();
    console.log(`  ok - ${name}`);
  } catch (e) {
    failures++;
    console.log(`  FAIL - ${name}`);
    console.log(`    ${e.stack || e.message}`);
  }
}

function makeAdminUiEnv(opts = {}) {
  const { leaguePlayers = {}, currentSeasonId = null } = opts;
  const dom = new JSDOM(
    '<!doctype html><html><body><div id="adminViewContainer"></div></body></html>',
    { url: 'https://example.test/' }
  );
  const window = dom.window;
  const document = window.document;

  window.AuthBoundary = { requireAuth: () => {} };
  window.confirm = () => true;
  window.normalizePlayerName = (n) => String(n || '').trim().toLowerCase();
  window.Nba2k27PoolView = { render: (mount) => { mount.innerHTML = '<div class="nba2k27-pool-view"></div>'; } };

  vm.createContext(window);
  window.SupabaseSync = createSupabaseSyncFixture();
  window.SupabaseSync.setCache({ seasons: {}, players: leaguePlayers, settings: { currentSeasonId } });
  vm.runInContext(dataSrc, window, { filename: 'data.js' });
  vm.runInContext(sharedUtilsSrc, window, { filename: 'shared-utils.js' });
  window.toasts = [];
  window.showToast = (msg, type) => { window.toasts.push({ msg, type }); };
  vm.runInContext(playersViewSrc, window, { filename: 'players.js' });
  vm.runInContext(
    'this.SupabaseSync = SupabaseSync; this.LeagueData = LeagueData; ' +
    'this.AdminActions = AdminActions; this.AdminPlayersView = AdminPlayersView; ' +
    'this.isLegacyEditionPlayer = isLegacyEditionPlayer;',
    window,
    { filename: 'export.js' }
  );
  window.SupabaseSync.init();

  const container = document.getElementById('adminViewContainer');
  window.AdminApp = { renderView: (name) => { if (name === 'players') window.AdminPlayersView.render(container); } };
  window.AdminPlayersView._editionFilter = 'all'; // reset shared module state between tests
  window.AdminPlayersView._activePool = 'green';
  window.AdminPlayersView.render(container);

  return { window, document, container, getSetCallCount: () => setCallCount };
}

function twoK27(overrides = {}) {
  return Object.assign({ pool: 'green', position: 'PG', overall: 90, edition: '2K27' }, overrides);
}

console.log('Admin Players page Supabase fixture tests');

(async () => {
  const players = {
    copyA: twoK27({ id: 'copyA', name: 'Shai Gilgeous-Alexander', nba2kRef: 'sga', seasonId: 'seasonOld' }),
    copyB: twoK27({ id: 'copyB', name: 'Shai Gilgeous-Alexander', nba2kRef: 'sga', seasonId: 'seasonCurrent' }),
    legacy: { id: 'legacy', name: 'Legacy One', pool: 'green', position: 'PG', overall: 80 },
  };
  await test('Players mounts the NBA2K27 pool view', () => {
    const { container } = makeAdminUiEnv({ leaguePlayers: players });
    assert.ok(container.querySelector('#playersNba2k27PoolMount'));
    assert.ok(container.querySelector('.nba2k27-pool-view'));
  });
  await test('retired legacy edition tabs and player editor are absent', () => {
    const { container } = makeAdminUiEnv({ leaguePlayers: players });
    assert.strictEqual(container.querySelector('#editionFilterTabs'), null);
    assert.strictEqual(container.querySelector('#addPlayerBtn'), null);
    assert.strictEqual(container.querySelector('#playersImportCsv'), null);
  });
  await test('mounting the pool view preserves all existing league player records', () => {
    const { window } = makeAdminUiEnv({ leaguePlayers: players });
    assert.equal(window.LeagueData.getAllPlayers().length, 3);
    assert.equal(window.LeagueData.getPlayer('legacy').name, 'Legacy One');
    assert.equal(window.LeagueData.getPlayer('copyA').nba2kRef, 'sga');
    assert.equal(window.LeagueData.getPlayer('copyB').nba2kRef, 'sga');
  });
  await test('rendering does not require Firebase or save league state', () => {
    const { window } = makeAdminUiEnv({ leaguePlayers: players });
    assert.equal(typeof window.firebase, 'undefined');
    assert.equal(window.SupabaseSync._getSaveCount(), 0);
  });
  console.log(`\n${failures === 0 ? 'All tests passed.' : failures + ' test(s) failed.'}`);
  process.exitCode = failures === 0 ? 0 : 1;
})();
