'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const syncSource = fs.readFileSync(path.join(__dirname, '..', 'js', 'supabase-sync.js'), 'utf8');
const dataSource = fs.readFileSync(path.join(__dirname, '..', 'js', 'data.js'), 'utf8');

function leagueFixture() {
  return {
    seasons: {
      s_delete: {
        id: 's_delete', name: 'Season to delete', status: 'setup',
        playerPoolScope: 's_delete', playerDraftPicks: [], draftPrivileges: {},
      },
      s_keep: { id: 's_keep', name: 'Season to keep', status: 'setup', playerDraftPicks: [] },
    },
    players: {
      p_delete: { id: 'p_delete', name: 'Scoped player', seasonId: 's_delete' },
      p_keep: { id: 'p_keep', name: 'Unrelated player', seasonId: 's_keep' },
    },
    settings: { currentSeasonId: 's_delete', keepThisSetting: true },
  };
}

function makeEnv({ error = null, commitBeforeError = false, gateRpc = false } = {}) {
  let row = { id: 'main', data: leagueFixture(), updated_at: 'v0' };
  let rpcGate;
  let rpcStarted;
  const started = new Promise(resolve => { rpcStarted = resolve; });
  const rpcCalls = [];
  let realtime;
  const client = {
    from() {
      return { select() { return { eq() { return { maybeSingle: async () => ({ data: structuredClone(row), error: null }) }; } }; } };
    },
    rpc(name, args) {
      rpcCalls.push({ name, args });
      rpcStarted();
      const finish = () => {
        if (commitBeforeError || !error) {
          row = { id: 'main', data: structuredClone(args.p_data), updated_at: 'v1' };
        }
        return error
          ? { data: null, error }
          : { data: { updated_at: row.updated_at }, error: null };
      };
      if (!gateRpc) return Promise.resolve(finish());
      return new Promise(resolve => { rpcGate = () => resolve(finish()); });
    },
    channel() {
      return { on(_type, _filter, callback) { realtime = callback; return this; }, subscribe() { return this; } };
    },
  };
  const sandbox = {
    window: { USE_SUPABASE_SYNC: true, location: { hostname: 'app.example.com' } },
    SupabaseClient: client,
    firebase: { firestore: () => ({ collection: () => ({ doc: () => ({}) }) }) },
    console,
    structuredClone,
    setTimeout,
    clearTimeout,
  };
  vm.createContext(sandbox);
  vm.runInContext(`${syncSource}\nthis.__sync = SupabaseSync;`, sandbox, { filename: 'supabase-sync.js' });
  vm.runInContext(`${dataSource}\nthis.__actions = AdminActions; this.__league = LeagueData;`, sandbox, { filename: 'data.js' });
  return {
    sandbox,
    rpcCalls,
    get row() { return structuredClone(row); },
    async init() { await sandbox.__sync.init(); },
    waitForRpc: () => started,
    releaseRpc: () => rpcGate(),
  };
}

async function test(name, fn) {
  await fn();
  console.log(`ok - ${name}`);
}

(async () => {
  await test('successful deletion waits for CAS confirmation and preserves unrelated data', async () => {
    const env = makeEnv({ gateRpc: true });
    await env.init();
    const deletion = env.sandbox.__actions.deleteSeason('s_delete');
    await env.waitForRpc();
    assert.ok(env.sandbox.__league.getSeason('s_delete'), 'cache remains unchanged while RPC is pending');
    assert.equal(env.rpcCalls[0].name, 'save_league_state');
    assert.equal(env.rpcCalls[0].args.p_expected_updated_at, 'v0');
    env.releaseRpc();
    await deletion;

    const persisted = env.row.data;
    assert.equal(persisted.seasons.s_delete, undefined);
    assert.ok(persisted.seasons.s_keep);
    assert.equal(persisted.players.p_delete, undefined, 'season-scoped player cleanup remains intact');
    assert.ok(persisted.players.p_keep, 'unrelated player is preserved');
    assert.equal(persisted.settings.currentSeasonId, 's_keep');
    assert.equal(persisted.settings.keepThisSetting, true);
  });

  for (const [label, failure, code] of [
    ['authorization rejection', { code: '42501', message: 'not authorized' }, '42501'],
    ['compare-and-swap conflict', { code: 'PT409', message: 'stale version' }, 'PT409'],
    ['draft privilege deletion rejection', { code: '23514', message: 'seasons with draft privilege history cannot be removed' }, '23514'],
    ['failed cloud confirmation', { code: 'XX000', message: 'temporary RPC failure' }, 'XX000'],
  ]) {
    await test(`${label} rejects and restores the server-confirmed season state`, async () => {
      const env = makeEnv({ error: failure });
      await env.init();
      await assert.rejects(env.sandbox.__actions.deleteSeason('s_delete'), error => error.code === code);
      const cache = env.sandbox.__sync.getCache();
      assert.ok(cache.seasons.s_delete, 'failed deletion is removed from neither cache nor server');
      assert.ok(cache.players.p_delete, 'failed deletion does not leave partial player cleanup');
      assert.deepEqual(env.row.data, leagueFixture(), 'the database transaction is atomic');
    });
  }

  await test('a lost confirmation reconciles the cache to the committed server state', async () => {
    const env = makeEnv({ error: { code: 'XX000', message: 'response could not be confirmed' }, commitBeforeError: true });
    await env.init();
    await assert.rejects(env.sandbox.__actions.deleteSeason('s_delete'));
    const cache = env.sandbox.__sync.getCache();
    assert.equal(cache.seasons.s_delete, undefined);
    assert.equal(cache.players.p_delete, undefined);
    assert.deepEqual(cache, env.row.data, 'read-after-failure replaces optimistic/stale state with the committed row');
  });
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
