'use strict';

/**
 * In-memory relational/Supabase RPC fixture shared by NBA2K admin tests.
 * Inputs are mutable slug-keyed maps so a test can seed or inspect the same
 * rows the production module reads. Results use the actual snake_case
 * PostgREST/RPC contract and table reads honor the requested page range.
 */
function clone(value) {
  return value == null ? value : JSON.parse(JSON.stringify(value));
}

function playerRow(slug, player) {
  return {
    slug,
    name: player.name,
    team: player.team,
    team_type: player.team_type ?? player.teamType,
    overall: player.overall,
    positions: clone(player.positions || []),
    attributes: clone(player.attributes || {}),
    badges: clone(player.badges || { list: [] }),
    variant_group_id: player.variant_group_id ?? player.variantGroupId,
    height: player.height,
    weight: player.weight,
    wingspan: player.wingspan,
    build: player.build,
    player_url: player.player_url ?? player.playerUrl,
    player_image: player.player_image ?? player.playerImage,
    team_img: player.team_img ?? player.teamImg,
    last_updated: player.last_updated ?? player.lastUpdated,
  };
}

function poolRow(slug, entry) {
  return {
    nba2k_ref: slug,
    pool: entry.pool,
    position: entry.position,
    selected_at: entry.selected_at ?? entry.selectedAt,
    updated_at: entry.updated_at ?? entry.updatedAt,
    overall_override: entry.overall_override ?? entry.overallOverride ?? null,
    name_override: entry.name_override ?? entry.nameOverride ?? null,
    variant_group_id: entry.variant_group_id ?? entry.variantGroupId ?? null,
    variant_label: entry.variant_label ?? entry.variantLabel ?? null,
  };
}

function createSupabaseDatabaseFixture({ players = {}, pool = {}, handleRpc = null, now = 'fixture-time' } = {}) {
  const selectCalls = [];
  const rpcCalls = [];
  const rpcFailures = new Map();
  const rpcWrites = [];

  const fixture = {
    players,
    pool,
    selectCalls,
    rpcCalls,
    rpcWrites,
    failRpc(name, error) { rpcFailures.set(name, error); },

    select(table, buildQuery) {
      selectCalls.push({ table });
      let rows;
      if (table === 'nba2k_players') rows = Object.entries(players).map(([slug, row]) => playerRow(slug, row));
      else if (table === 'nba2k27_pool') rows = Object.entries(pool).map(([slug, row]) => poolRow(slug, row));
      else return Promise.reject(new Error(`Unexpected Supabase table: ${table}`));

      const query = {
        order(column, options = {}) {
          rows = [...rows].sort((a, b) => String(a[column] ?? '').localeCompare(String(b[column] ?? '')) * (options.ascending === false ? -1 : 1));
          return query;
        },
        in(column, values) { rows = rows.filter(row => values.includes(row[column])); return query; },
        range(from, to) { return Promise.resolve(rows.slice(from, to + 1)); },
        then(resolve, reject) { return Promise.resolve(rows).then(resolve, reject); },
      };
      try { return Promise.resolve(buildQuery(query)); }
      catch (error) { return Promise.reject(error); }
    },

    async callWriteRpc(name, args) {
      rpcCalls.push({ name, args: clone(args) });
      if (rpcFailures.has(name)) {
        const error = rpcFailures.get(name);
        rpcFailures.delete(name);
        throw error;
      }
      if (handleRpc) {
        const handled = await handleRpc(name, clone(args), fixture);
        if (handled !== undefined) return handled;
      }

      if (name === 'add_nba2k27_pool_player') {
        const slug = args.p_slug;
        const source = players[slug];
        if (!source) throw new Error('PLAYER_NOT_FOUND');
        const teamType = source.team_type ?? source.teamType;
        const derivedPool = teamType === 'curr' ? 'green' : teamType === 'allt' ? 'blue' : teamType === 'class' ? 'white' : null;
        if (!derivedPool) throw new Error('POOL_UNDETERMINED');
        const entry = pool[slug] || { pool: derivedPool, position: 'UNASSIGNED', selectedAt: now };
        entry.nba2kRef = slug;
        entry.pool = derivedPool;
        entry.position = entry.position || 'UNASSIGNED';
        entry.selectedAt = entry.selectedAt || now;
        entry.updatedAt = now;
        pool[slug] = entry;
        rpcWrites.push({ table: 'nba2k27_pool', operation: 'add', slug });
        return poolRow(slug, entry);
      }

      if (name === 'remove_nba2k27_pool_player') {
        const slug = args.p_slug;
        delete pool[slug];
        rpcWrites.push({ table: 'nba2k27_pool', operation: 'remove', slug });
        return null;
      }

      if (name === 'update_nba2k27_pool_manual_edit') {
        const slug = args.p_slug;
        const entry = pool[slug];
        if (!entry) throw new Error('PLAYER_NOT_FOUND');
        const fields = {
          position: args.p_position,
          nameOverride: args.p_name_override,
          overallOverride: args.p_overall_override,
          variantGroupId: args.p_variant_group_id,
          variantLabel: args.p_variant_label,
        };
        for (const [key, value] of Object.entries(fields)) entry[key] = value;
        entry.updatedAt = now;
        rpcWrites.push({ table: 'nba2k27_pool', operation: 'manual-edit', slug });
        return poolRow(slug, entry);
      }

      if (name === 'initialize_nba2k27_pool') {
        let created = 0;
        let corrected = 0;
        for (const item of args.p_players || []) {
          const existing = pool[item.slug];
          if (!existing) created++;
          else corrected++;
          pool[item.slug] = {
            ...(existing || {}), nba2kRef: item.slug, pool: item.pool,
            position: item.position,
            selectedAt: existing?.selectedAt || now,
            updatedAt: now,
          };
        }
        rpcWrites.push({ table: 'nba2k27_pool', operation: 'initialize', count: (args.p_players || []).length });
        return { created, corrected };
      }

      if (name === 'bulk_upsert_nba2k_players') {
        for (const row of args.p_players || []) players[row.slug] = clone(row);
        rpcWrites.push({ table: 'nba2k_players', operation: 'bulk-upsert', count: (args.p_players || []).length });
        return { processed: (args.p_players || []).length };
      }

      if (name === 'sync_nba2k27_green_positions') {
        for (const item of args.p_updates || []) {
          if (pool[item.nba2k_ref]?.pool === 'green') pool[item.nba2k_ref].position = item.position;
        }
        rpcWrites.push({ table: 'nba2k27_pool', operation: 'sync-green-positions', count: (args.p_updates || []).length });
        return { processed: (args.p_updates || []).length };
      }

      if (name === 'save_nba2k_player_positions') {
        const current = players[args.p_slug];
        if (!current) throw new Error('PLAYER_NOT_FOUND');
        const canonical = (values) => ['PG', 'SG', 'SF', 'PF', 'C'].filter((position) => (values || []).includes(position));
        if (JSON.stringify(canonical(current.positions)) !== JSON.stringify(canonical(args.p_expected_previous))) throw new Error('CONFLICT');
        current.positions = clone(args.p_positions);
        rpcWrites.push({ table: 'nba2k_players', operation: 'save-positions', slug: args.p_slug });
        return playerRow(args.p_slug, current);
      }

      throw new Error(`Unexpected Supabase RPC: ${name}`);
    },
  };

  return fixture;
}

module.exports = { createSupabaseDatabaseFixture };
