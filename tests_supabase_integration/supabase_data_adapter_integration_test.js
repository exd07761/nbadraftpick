'use strict';

/**
 * Integration test for the production SupabaseSync + data.js adapter.
 * No network, Firebase SDK, Firestore global, or Supabase project is used.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');

const root = path.join(__dirname, '..');
const syncSource = fs.readFileSync(path.join(root, 'js/supabase-sync.js'), 'utf8');
const dataSource = fs.readFileSync(path.join(root, 'js/data.js'), 'utf8');
const adminHtml = fs.readFileSync(path.join(root, 'admin.html'), 'utf8');
const supabaseConfigSource = fs.readFileSync(path.join(root, 'js/supabase-config.js'), 'utf8');

async function main() {
  const initialData = {
    seasons: { s1: { id: 's1', name: 'Season 1' } },
    players: {},
    settings: { currentSeasonId: 's1' },
  };
  let row = {
    id: 'main',
    data: structuredClone(initialData),
    updated_at: '2026-12-05T01:02:03.000000+00:00',
  };
  const reads = [];
  const writes = [];
  const client = {
    from(table) {
      assert.equal(table, 'league_state', 'only the canonical state table is read during bootstrap');
      return {
        select(columns) {
          reads.push({ table, columns });
          let id;
          const query = {
            eq(column, value) {
              assert.equal(column, 'id');
              id = value;
              return query;
            },
            async maybeSingle() {
              assert.equal(id, 'main');
              return { data: structuredClone(row), error: null };
            },
          };
          return query;
        },
      };
    },
    async rpc(name, args) {
      writes.push({ name, args: structuredClone(args) });
      assert.equal(name, 'save_league_state');
      assert.equal(args.p_expected_updated_at, row.updated_at);
      row = {
        id: 'main',
        data: structuredClone(args.p_data),
        updated_at: '2026-12-05T01:03:04.000000+00:00',
      };
      return { data: { updated_at: row.updated_at }, error: null };
    },
    channel() {
      return {
        on(_event, _filter, _callback) { return this; },
        subscribe() { return this; },
      };
    },
  };

  const context = {
    window: { location: { hostname: 'example.test' } },
    SupabaseClient: client,
    console,
    crypto,
    setTimeout,
    clearTimeout,
    structuredClone,
    Date,
    Promise,
    JSON,
    Math,
    Object,
    Array,
    Set,
    Map,
    Error,
    TypeError,
  };
  vm.createContext(context);
  vm.runInContext(syncSource, context, { filename: 'js/supabase-sync.js' });
  vm.runInContext(dataSource, context, { filename: 'js/data.js' });

  assert.equal(vm.runInContext('typeof firebase', context), 'undefined',
    'data adapter must initialize without a Firebase or Firestore global');

  await vm.runInContext('ActiveSync.init()', context);
  assert.deepEqual(reads, [{ table: 'league_state', columns: 'id, data, updated_at' }]);
  assert.equal(vm.runInContext('ActiveSync.getCache().settings.currentSeasonId', context), 's1');

  await vm.runInContext(`(() => {
    const next = loadData();
    next.settings.currentSeasonId = 's2';
    saveData(next);
    return ActiveSync.waitForPendingSave();
  })()`, context);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].name, 'save_league_state');
  assert.equal(writes[0].args.p_expected_updated_at, '2026-12-05T01:02:03.000000+00:00');
  assert.equal(writes[0].args.p_data.settings.currentSeasonId, 's2');

  assert.match(adminHtml, /firebase-auth-compat\.js/,
    'admin login must continue to load Firebase Auth');
  assert.doesNotMatch(adminHtml, /firebase-firestore-compat\.js/,
    'admin page must not load Firestore');

  let accessTokenProvider;
  const authClient = {
    auth: () => ({ currentUser: { getIdToken: async () => 'firebase-test-token' } }),
  };
  const authContext = {
    window: {
      firebase: { createClient: (_url, _key, options) => { accessTokenProvider = options.accessToken; return {}; } },
      supabase: { createClient: (_url, _key, options) => { accessTokenProvider = options.accessToken; return {}; } },
    },
    firebase: authClient,
    console,
  };
  vm.createContext(authContext);
  vm.runInContext(supabaseConfigSource, authContext, { filename: 'js/supabase-config.js' });
  assert.equal(await accessTokenProvider(), 'firebase-test-token',
    'Supabase client must continue forwarding the Firebase Auth ID token');

  // Exercise the real router boot handlers with small DOM/view doubles. The
  // shared adapter above is initialized from the mocked canonical row; no
  // Firestore SDK/global is introduced for either page startup.
  const makeElement = () => ({
    innerHTML: '',
    textContent: '',
    dataset: {},
    classList: {
      values: new Set(['hidden']),
      add(value) { this.values.add(value); },
      remove(value) { this.values.delete(value); },
      contains(value) { return this.values.has(value); },
      toggle() {},
    },
    addEventListener() {},
  });
  const boot = makeElement();
  const viewContainer = makeElement();
  const publicEvents = {};
  context.document = {
    addEventListener(name, callback) { publicEvents[name] = callback; },
    querySelectorAll() { return []; },
    getElementById(id) { return id === 'bootLoading' ? boot : viewContainer; },
  };
  context.history = { replaceState() {} };
  context.location = { hash: '' };
  context.SupabaseReadsCore = { getLiveNba2k27Players: async () => [] };
  vm.runInContext(`
    var _publicRenderCount = 0;
    var _publicView = { render: function () { _publicRenderCount++; } };
    var HomeView = ScheduleView = StandingsView = PlayoffsView = PublicRosterView =
      PublicPlayersView = PublicDraftView = PublicNba2k27View =
      PublicRosterSimulatorView = HallOfFameView = _publicView;
  `, context);
  vm.runInContext(fs.readFileSync(path.join(root, 'js/public-router.js'), 'utf8'), context,
    { filename: 'js/public-router.js' });
  await publicEvents.DOMContentLoaded();
  assert.equal(vm.runInContext('_publicRenderCount', context), 1,
    'public startup should render the home route after Supabase initialization');
  assert.equal(boot.classList.contains('hidden'), true,
    'public startup should dismiss its boot screen');

  const adminEvents = {};
  const loginScreen = makeElement();
  const adminShell = makeElement();
  const adminContainer = makeElement();
  const username = makeElement();
  let adminRenderCount = 0;
  context.document = {
    addEventListener(name, callback) { adminEvents[name] = callback; },
    querySelectorAll() { return []; },
    getElementById(id) {
      return ({ bootLoading: boot, loginScreen, adminShell, adminViewContainer: adminContainer,
        adminUsername: username })[id] || null;
    },
  };
  context.AuthBoundary = {
    onAuthStateChanged() {},
    ready: async () => true,
    getCurrentUser: () => ({ username: 'Test Admin' }),
  };
  const adminNames = ['AdminSeasonsView', 'AdminParticipantsView', 'AdminPlayersView',
    'AdminDraftOrderView', 'AdminDraftView', 'AdminTeamAssignmentView', 'AdminRosterView',
    'AdminScheduleView', 'AdminPlayoffsView', 'AdminTradesView', 'AdminFinancialView',
    'AdminBackupView', 'Nba2kImport', 'Nba2kDatabaseView', 'Nba2k27PoolView',
    'AdminHallOfFameView'];
  context._adminStubView = { render() { adminRenderCount++; } };
  vm.runInContext(adminNames.map((name) => `var ${name} = _adminStubView;`).join('\n'), context);
  vm.runInContext(fs.readFileSync(path.join(root, 'js/admin.js'), 'utf8'), context,
    { filename: 'js/admin.js' });
  await adminEvents.DOMContentLoaded();
  assert.equal(adminRenderCount, 1, 'signed-in admin startup should render its initial view');
  assert.equal(username.textContent, 'Test Admin');
  assert.equal(adminShell.classList.contains('hidden'), false,
    'signed-in admin startup should show the admin shell');
  assert.equal(boot.classList.contains('hidden'), true,
    'admin startup should dismiss its boot screen');
  assert.equal(vm.runInContext('typeof firebase', context), 'undefined',
    'neither public nor admin runtime should require a Firebase/Firestore global');

  console.log('PASS - actual SupabaseSync/data.js bootstrap reads league_state/main without Firebase Firestore');
  console.log('PASS - application save uses save_league_state with the loaded CAS version');
  console.log('PASS - admin Firebase Auth script and Supabase Third-Party Auth token bridge remain available');
  console.log('PASS - actual public and signed-in admin routers start from Supabase state without Firestore');
}

main().catch((error) => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
