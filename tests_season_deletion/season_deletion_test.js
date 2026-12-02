'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const syncSource = fs.readFileSync(path.join(__dirname, '..', 'js', 'supabase-sync.js'), 'utf8');
const dataSource = fs.readFileSync(path.join(__dirname, '..', 'js', 'data.js'), 'utf8');

function leagueFixture({ isTestSeason = false, privileges = {}, picks = [] } = {}) {
  return {
    seasons: {
      s_delete: {
        id: 's_delete', name: 'Season to delete', status: 'setup',
        ...(isTestSeason ? { isTestSeason: true } : {}),
        playerPoolScope: 's_delete', playerDraftPicks: picks, draftPrivileges: privileges,
      },
      s_keep: {
        id: 's_keep', name: 'Season to keep', status: 'setup', playerDraftPicks: [],
        draftPrivileges: {
          p_keep: {
            type: 'joker', status: 'available', source: 'direct',
            history: [{ type: 'assigned', privilege: 'joker', source: 'direct', status: 'available' }],
          },
        },
      },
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
        const reclassifiedSeason = Object.entries(row.data.seasons).some(([seasonId, season]) =>
          Object.prototype.hasOwnProperty.call(args.p_data.seasons, seasonId)
          && season.isTestSeason !== true
          && args.p_data.seasons[seasonId].isTestSeason === true
        );
        const removedTestMarker = Object.entries(row.data.seasons).some(([seasonId, season]) =>
          season.isTestSeason === true
          && Object.prototype.hasOwnProperty.call(args.p_data.seasons, seasonId)
          && args.p_data.seasons[seasonId].isTestSeason !== true
        );
        const protectedDeletion = Object.entries(row.data.seasons).some(([seasonId, season]) =>
          !Object.prototype.hasOwnProperty.call(args.p_data.seasons, seasonId)
          && Object.keys(season.draftPrivileges || {}).length > 0
          && season.isTestSeason !== true
        );
        const rpcError = error || (reclassifiedSeason || removedTestMarker
          ? { code: '23514', message: 'test-season classification is immutable after creation' }
          : protectedDeletion
          ? { code: '23514', message: 'seasons with draft privilege history cannot be removed' }
          : null);
        if (commitBeforeError || !rpcError) {
          row = { id: 'main', data: structuredClone(args.p_data), updated_at: 'v1' };
        }
        return rpcError
          ? { data: null, error: rpcError }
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
    setRow(value) { row = structuredClone(value); },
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
    assert.deepEqual(persisted.seasons.s_keep.draftPrivileges, leagueFixture().seasons.s_keep.draftPrivileges,
      'other seasons\' privilege history is untouched');
    assert.equal(persisted.seasons.s_keep.isTestSeason, undefined,
      'unmarked existing seasons remain unmarked');
  });

  const privilegeCases = [
    ['without privilege history', {}, []],
    ['with Ace privilege history', {
      p_ace: {
        type: 'ace', status: 'consumed', source: 'direct',
        history: [
          { type: 'assigned', privilege: 'ace', source: 'direct', status: 'available' },
          { type: 'used', privilege: 'ace', pick: 1, playerId: 'p_ace_player' },
        ],
      },
    }, [{ pick: 1, participantId: 'p_ace', playerId: 'p_ace_player', privilegeType: 'ace' }]],
    ['with Joker privilege history', {
      p_joker: {
        type: 'joker', status: 'available', source: 'direct',
        history: [{ type: 'assigned', privilege: 'joker', source: 'direct', status: 'available' }],
      },
    }, []],
    ['with both Ace and Joker history', {
      p_ace: {
        type: 'ace', status: 'consumed', source: 'direct',
        history: [
          { type: 'assigned', privilege: 'ace', source: 'direct', status: 'available' },
          { type: 'used', privilege: 'ace', pick: 1, playerId: 'p_ace_player' },
        ],
      },
      p_joker: {
        type: 'joker', status: 'available', source: 'direct',
        history: [{ type: 'assigned', privilege: 'joker', source: 'direct', status: 'available' }],
      },
    }, [{ pick: 1, participantId: 'p_ace', playerId: 'p_ace_player', privilegeType: 'ace' }]],
  ];

  for (const [label, privileges, picks] of privilegeCases) {
    await test(`marked test season deletes completely ${label}`, async () => {
      const env = makeEnv();
      // Seed a valid old row in the isolated test harness, including the marker
      // that must exist before the delete update reaches the database guard.
      const initial = env.row;
      initial.data.seasons.s_delete.isTestSeason = true;
      initial.data.seasons.s_delete.draftPrivileges = structuredClone(privileges);
      initial.data.seasons.s_delete.playerDraftPicks = structuredClone(picks);
      // Keep the sync's initial read aligned with the prepared server row.
      env.setRow(initial);
      await env.init();
      await env.sandbox.__actions.deleteSeason('s_delete');
      const persisted = env.row.data;
      assert.equal(persisted.seasons.s_delete, undefined);
      assert.equal(persisted.players.p_delete, undefined);
      assert.ok(persisted.seasons.s_keep);
      assert.ok(persisted.players.p_keep);
      assert.deepEqual(persisted.seasons.s_keep.draftPrivileges, leagueFixture().seasons.s_keep.draftPrivileges);
    });
  }

  await test('test deletion removes only player records tagged to it in any pool mode', async () => {
    const env = makeEnv();
    const initial = env.row;
    initial.data.seasons.s_delete.isTestSeason = true;
    initial.data.seasons.s_delete.playerPoolScope = '__LIVE_NBA2K27_POOL__';
    env.setRow(initial);
    await env.init();
    await env.sandbox.__actions.deleteSeason('s_delete');
    assert.equal(env.row.data.players.p_delete, undefined);
    assert.ok(env.row.data.players.p_keep);
  });

  await test('ordinary saves cannot reclassify an existing real season', async () => {
    const env = makeEnv();
    await env.init();
    const changed = structuredClone(env.row.data);
    changed.seasons.s_delete.isTestSeason = true;
    await assert.rejects(env.sandbox.__sync.saveAndConfirm(changed), error => error.code === '23514');
    assert.equal(env.row.data.seasons.s_delete.isTestSeason, undefined);
    assert.equal(env.sandbox.__sync.getCache().seasons.s_delete.isTestSeason, undefined);
    assert.equal(typeof env.sandbox.__actions.markSeasonAsTest, 'undefined');
  });

  await test('ordinary saves preserve an existing test-season marker', async () => {
    const env = makeEnv();
    const initial = env.row;
    initial.data.seasons.s_delete.isTestSeason = true;
    env.setRow(initial);
    await env.init();
    const changed = structuredClone(env.row.data);
    delete changed.seasons.s_delete.isTestSeason;
    await assert.rejects(env.sandbox.__sync.saveAndConfirm(changed), error => error.code === '23514');
    assert.equal(env.row.data.seasons.s_delete.isTestSeason, true);
    assert.equal(env.sandbox.__sync.getCache().seasons.s_delete.isTestSeason, true);
  });

  await test('new seasons are marked as test only when the caller explicitly opts in', async () => {
    const env = makeEnv();
    await env.init();
    const testSeason = env.sandbox.__actions.createSeason('Temporary Test', null, false, true);
    const realSeason = env.sandbox.__actions.createSeason('Regular Season', null, false, false);
    assert.equal(testSeason.isTestSeason, true);
    assert.equal(realSeason.isTestSeason, undefined);
    await env.sandbox.__sync.waitForPendingSave();
    assert.equal(env.row.data.seasons[testSeason.id].isTestSeason, true);
    assert.equal(env.row.data.seasons[realSeason.id].isTestSeason, undefined);
  });

  await test('real season with privilege history remains protected and other state rolls back', async () => {
    const env = makeEnv();
    const initial = env.row;
    initial.data.seasons.s_delete.draftPrivileges = {
      p_joker: {
        type: 'joker', status: 'available', source: 'direct',
        history: [{ type: 'assigned', privilege: 'joker', source: 'direct', status: 'available' }],
      },
    };
    env.setRow(initial);
    await env.init();
    const before = env.row.data;
    await assert.rejects(env.sandbox.__actions.deleteSeason('s_delete'), error => error.code === '23514');
    assert.deepEqual(env.row.data, before);
    assert.deepEqual(env.sandbox.__sync.getCache(), before);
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
