# Supabase Migration History Reconciliation

**Audit date:** 2026-12-05
**Repository:** `exd07761/nbadraftpick`
**Branch / audited source:** `migration/finish-supabase-runtime` at `9ae52b1036bb1e64fa663e0fbd8c74d5728eab37`
**Target:** active production Supabase project `hsazfgivpxmdueyxmjpp` (Postgres 17.6, ap-northeast-2).
**Mode:** read-only metadata and migration-ledger audit.

## Summary

| Measure | Count |
|---|---:|
| Local migration SQL files | 15 |
| Deployed migration ledger entries | 69 |
| Matching exact version and name | 8 |
| Local-only versions | 7 |
| Deployed-only versions | 61 |
| Unique versions in the combined inventory | 76 |

Eight local files match deployed ledger versions and names. The repository therefore provides version/name-correlated SQL and Git provenance for 8 of 69 deployed entries; this does **not** constitute a byte-for-byte verification of deployed SQL because the migration ledger does not provide source checksums or executed SQL bodies. The exact SQL for the 61 deployed-only entries remains unverified. All 15 local SQL files are present in Git; their source commits are listed in the inventory.

## Scope and method

The active project ledger was read using the Supabase migration-list tool. Catalog inspection used read-only `SELECT` queries against PostgreSQL system catalogs and `information_schema`. No application row data was queried; in particular, the contents of `public.league_state` and `id='main'` were not read. No migration, DDL, DML, function, or RPC was executed. No production data, schema, or migration ledger was changed.

All reachable repository refs and SQL artifacts were searched for migration provenance. The current local migration directory contains 15 files; no exact source SQL for the 61 deployed-only versions was found in reachable Git history or repository SQL artifacts. The separate inactive development project (`xrorluukmizmhizftjwx`) could not be inventoried because its migration-list request timed out. Counts below refer only to the active production project.

## Complete migration inventory

“Deployed” reflects the active project’s migration ledger. “Matching” is an exact version/name match only, not a deployed-body checksum comparison. “Unverified” means exact deployed SQL and source provenance could not be established from evidence available in this audit.

| Version | Migration name | Local source file | Source commit | Deployed status | Evidence / provenance |
|---|---|---|---|---|---|
| 20260901101957 | 001_initial_nbadraftpick_schema | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260901102615 | 002_drop_schema_for_rebuild_test | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260901102705 | 003_rebuild_nbadraftpick_schema | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260901200413 | 004_enable_rls_and_public_read_policies | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260902010539 | phase5_00_auth_and_helpers | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260902010736 | phase5_01_draft_rpcs | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260902010818 | phase5_02_season_participant_team_rpcs | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260902010845 | phase5_03_schedule_rpcs | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260902011012 | phase5_04_playoff_rpcs | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260902011042 | phase5_04b_fix_playoff_game_upsert | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260902011134 | phase5_05_trades_swaps_joker | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260902011211 | phase5_05b_fix_commit_trade_roster_move | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260902011245 | phase5_06_swap_joker_rpcs | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260902060452 | phase5_07_manual_roster_rpcs | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260902060604 | phase5_08_financial_rpcs | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260902060801 | phase5_09_fix_privilege_leak | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260902061021 | phase5_10_fix_compute_draft_schedule_empty_case | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260902061706 | phase5_11_fix_schedule_bye_drop_bug | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260902111921 | phase5_12_drop_duplicate_playoff_games_index | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260902112642 | phase55_01_group_stage_helpers | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260902112731 | phase55_02_group_stage_round1_round2 | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260902112800 | phase55_03_streamer_salary_rpc | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260902112855 | phase55_04_bulk_import_players_rpc | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260902113117 | phase55_05_fix_blue_composition_constant_and_reuse | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260902202227 | phase55_06_fix_round2_series_identity_bug | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260903011537 | phase55_07_fix_tenth_pick_blue_fee_insert_bug | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260903011707 | phase55_08_fix_roster_snapshot_ordering | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260903011735 | phase55_09_fix_check_blue_composition_syntax | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260903011754 | phase55_10_fix_roster_snapshot_add_name | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260903011826 | phase55_11_fix_commit_trade_after_entries | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260903011851 | phase55_12_fix_commit_swap_after_entries | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260904032332 | phase55_13_add_draft_picks_joker_columns | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260904032342 | phase55_14_add_effective_position_helper | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260904032355 | phase55_15_fix_roster_snapshot_joker_fields | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260904032409 | phase55_16_fix_check_resulting_positions_joker | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260904081202 | phase55_17_fix_get_player_classification_base | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260904081235 | phase55_17b_update_commit_trade_classification_call | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260904081351 | phase55_18a_fix_compute_position_state_joker_aware | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260904081434 | phase55_18_rewrite_make_draft_pick_phased_blue_joker | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260904081524 | phase55_19_add_swap_classification_match | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260904081538 | phase55_20_fix_initialize_rosters_joker_carry | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260904181109 | phase55_21_fix_swap_classification_null_comparison | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260905012827 | phase6_01_is_current_season_column | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260905012839 | phase6_02_set_current_season_rpc | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260905012855 | phase6_03_delete_season_rpc | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260905012915 | phase6_04_safe_delete_players_rpcs | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260917054314 | phase6_07a_live_nba2k27_player_layer | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260920000000 | phase6_09_widen_schedule_format_check | `20260920000000_phase6_09_widen_schedule_format_check.sql` | `dd3b79f9648dc218956c020bd668e04907bc5bee` | Deployed · version/name match | Ledger version/name agrees with Git source; deployed SQL checksum was not available. |
| 20260920134832 | phase6_09_widen_schedule_format_check | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260921123155 | phase6_12d_add_batch_player_classification_rpc | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260921123232 | phase6_12d_fix_default_authenticated_grant | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260924000000 | phase6_10_revoke_anon_authenticated_write_grants | `20260924000000_phase6_10_revoke_anon_authenticated_write_grants.sql` | `34d0d9aeff6ae1034aae60639e8f83c5ce05cf1d` | Deployed · version/name match | Ledger version/name agrees with Git source; deployed SQL checksum was not available. |
| 20260924224737 | phase6_11_create_hall_of_fame_table | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260924225439 | phase6_13_hall_of_fame_write_rpcs | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260925093834 | phase6_17_firebase_third_party_auth_commissioners | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260927155422 | phase8_1d_nba2k27_effective_players_ovr75 | `20260927155422_phase8_1d_nba2k27_effective_players_ovr75.sql` | `a9d8c6c6006907245b69343f254174c5d04d597a` | Deployed · version/name match | Ledger version/name agrees with Git source; deployed SQL checksum was not available. |
| 20260928120000 | phase8_1f_nba2k27_pool_add_remove_rpcs | `20260928120000_phase8_1f_nba2k27_pool_add_remove_rpcs.sql` | `d46bdcb80224249a82a4fa62f6c36185b98df2ee` | Deployed · version/name match | Ledger version/name agrees with Git source; deployed SQL checksum was not available. |
| 20260928130000 | fix_nba2k_players_firebase_uid_rls | `20260928130000_fix_nba2k_players_firebase_uid_rls.sql` | `d46bdcb80224249a82a4fa62f6c36185b98df2ee` | Deployed · version/name match | Ledger version/name agrees with Git source; deployed SQL checksum was not available. |
| 20260928140000 | phase8_2_nba2k27_pool_manual_edit_rpc | `20260928140000_phase8_2_nba2k27_pool_manual_edit_rpc.sql` | `5ad3f4a4c3a6d0f0dbcccfb807d9543dd1bf89f2` | Deployed · version/name match | Ledger version/name agrees with Git source; deployed SQL checksum was not available. |
| 20260928150000 | phase8_3_nba2k_players_bulk_import_rpc | `20260928150000_phase8_3_nba2k_players_bulk_import_rpc.sql` | `33ca0dd7ee857bdadcf3499b9773555008808a49` | Deployed · version/name match | Ledger version/name agrees with Git source; deployed SQL checksum was not available. |
| 20261002120000 | phase8_6_nba2k27_pool_initialize_rpc | `20261002120000_phase8_6_nba2k27_pool_initialize_rpc.sql` | `d980cd4721bd3fe76c499fcf372b330d0749e341` | Deployed · version/name match | Ledger version/name agrees with Git source; deployed SQL checksum was not available. |
| 20261108034411 | phase9_4_league_state_cas_pt409_conflict | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20261109072323 | firebase_uid_admin_mapping_prod | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20261109073102 | get_my_admin_role_firebase_mapping | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20261124223539 | secure_nba2k27_effective_players_view | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20261201025024 | ace_pick_predeployment_recovery_snapshot_20261201 | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20261201025204 | draft_privilege_guard | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20261202041555 | mark_disposable_test_seasons_20261202 | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20261202044306 | allow_delete_classified_test_seasons | — | Unverified | Deployed only | Active project migration ledger entry; no exact SQL source found in reachable repository history/artifacts. |
| 20260927010000 | phase8_1b_nba2k_positions_rpc | `20260927010000_phase8_1b_nba2k_positions_rpc.sql` | `92d7e4abc908479556f6f3863af18ca0d62d8111` | Local only | Git file provenance verified; no same-version active ledger entry. Current effects may exist through another version or out-of-band deployment; mapping unverified. |
| 20261003120000 | phase9_1_league_state_storage | `20261003120000_phase9_1_league_state_storage.sql` | `aa17fd64a6f34170192d5c62393eedb945430611` | Local only | Git file provenance verified; no same-version active ledger entry. Current effects may exist through another version or out-of-band deployment; mapping unverified. |
| 20261006010300 | phase9_2_nba2k27_cleanup_ovr73_rpc | `20261006010300_phase9_2_nba2k27_cleanup_ovr73_rpc.sql` | `e6a2ab28ed3cbf1528e175a009525fcc4542c796` | Local only | Git file provenance verified; no same-version active ledger entry. Current effects may exist through another version or out-of-band deployment; mapping unverified. |
| 20261112172252 | add_positions_to_nba2k27_effective_players | `20261112172252_add_positions_to_nba2k27_effective_players.sql` | `f5f8418d027775e8158120aa2f7cc1e7606c7c24` | Local only | Git file provenance verified; no same-version active ledger entry. Current effects may exist through another version or out-of-band deployment; mapping unverified. |
| 20261122130000 | sync_nba2k27_green_positions | `20261122130000_sync_nba2k27_green_positions.sql` | `bb91025373b93d4041dc75a539e17ae154dfbb44` | Local only | Git file provenance verified; no same-version active ledger entry. Current effects may exist through another version or out-of-band deployment; mapping unverified. |
| 20261201120000 | draft_privilege_guard | `20261201120000_draft_privilege_guard.sql` | `6dae4851007815e1cfdc9e4f5477cee29016d1dc` | Local only | Git file provenance verified; no same-version active ledger entry. Current effects may exist through another version or out-of-band deployment; mapping unverified. |
| 20261201154028 | allow_test_season_privilege_deletion | `20261201154028_allow_test_season_privilege_deletion.sql` | `4411b385b2667576b3db427a257195393a78ae9d` | Local only | Git file provenance verified; no same-version active ledger entry. Current effects may exist through another version or out-of-band deployment; mapping unverified. |

## Local-only versions and live-effect observations

A local-only version means that exact version is absent from the active ledger. It does not prove the SQL effect is absent: a function, table, trigger, or view can have been installed by another migration version or out-of-band. The catalog evidence below shows some effects currently exist but cannot establish the version or exact SQL that produced them.

| Local version | File / source commit | Relevant live catalog observation | Reconciliation status |
|---|---|---|---|
| `20260927010000` | `20260927010000_phase8_1b_nba2k_positions_rpc.sql` / `92d7e4abc908479556f6f3863af18ca0d62d8111` | `save_nba2k_player_positions(text,text[],text[])` exists; SECURITY DEFINER; commissioner authorization and optimistic concurrency observed; authenticated execute, anon denied. | Effect present; ledger provenance/version mapping unresolved. |
| `20261003120000` | `20261003120000_phase9_1_league_state_storage.sql` / `aa17fd64a6f34170192d5c62393eedb945430611` | `league_state` table and `initialize_league_state(jsonb)` exist. Two `save_league_state` overloads exist: legacy `(jsonb)` and CAS `(jsonb,timestamptz)`; authenticated execute on legacy overload is revoked, CAS overload is granted. | Storage effect present; initial creation provenance unresolved. CAS change is separately recorded under deployed version `20261108034411`. |
| `20261006010300` | `20261006010300_phase9_2_nba2k27_cleanup_ovr73_rpc.sql` / `e6a2ab28ed3cbf1528e175a009525fcc4542c796` | `cleanup_nba2k27_players_ovr73()` exists as SECURITY DEFINER with commissioner checks; authenticated execute, anon denied. | Function effect present; exact deployed SQL/version provenance unresolved. It is destructive if invoked; it was not invoked. |
| `20261112172252` | `20261112172252_add_positions_to_nba2k27_effective_players.sql` / `f5f8418d027775e8158120aa2f7cc1e7606c7c24` | Current `nba2k27_effective_players` includes positions and filters valid pool/position plus effective OVR 75–99. View has `security_invoker=true`. | Effect present; deployed replacement `20261124223539_secure_nba2k27_effective_players_view` is a plausible later change, but exact SQL equivalence cannot be verified. |
| `20261122130000` | `20261122130000_sync_nba2k27_green_positions.sql` / `bb91025373b93d4041dc75a539e17ae154dfbb44` | `sync_nba2k27_green_positions(jsonb)` exists; authenticated execute, anon denied. | Effect present; ledger provenance/version mapping unresolved. |
| `20261201120000` | `20261201120000_draft_privilege_guard.sql` / `6dae4851007815e1cfdc9e4f5477cee29016d1dc` | `league_state_guard_draft_privileges` trigger and `guard_draft_privilege_state()` function exist. Deployed ledger has same name at `20261201025204`. | Name/effect correlate, but version differs; exact deployed body and provenance unresolved. |
| `20261201154028` | `20261201154028_allow_test_season_privilege_deletion.sql` / `4411b385b2667576b3db427a257195393a78ae9d` | `league_state_guard_test_season` trigger and `guard_test_season_state()` function exist. Ledger has differently named entries `20261202041555` and `20261202044306`. | Related live guard behavior is present; exact source-to-ledger mapping unresolved. |

The local-only status of these versions should be reconciled from trusted deployment records or archived SQL before any migration ledger operation is considered. Current catalog state alone is not proof of migration identity or full SQL equivalence.

## Duplicate migration name: Phase 6.09

The local repository contains `20260920000000_phase6_09_widen_schedule_format_check.sql`, introduced at Git commit `dd3b79f9648dc218956c020bd668e04907bc5bee`. The active ledger contains both:

- `20260920000000` — `phase6_09_widen_schedule_format_check` (local version/name match)
- `20260920134832` — `phase6_09_widen_schedule_format_check` (deployed-only)

No file or exact SQL for `20260920134832` was found in reachable repository history or available artifacts. The current `seasons_schedule_format_check` accepts `roundRobin`, `groupStage`, and `conferenceRoundRobin`, consistent with the local file’s intended resulting constraint. This proves the present constraint values, not that both deployed migrations had identical SQL, that one was a no-op, or which SQL ran under the second version. Treat the second entry as unresolved until an authoritative deployment artifact or backup is found.

## Current schema and security snapshot

Read-only catalog inspection of the active project found:

- 24 relations in `public`: 23 tables and one view; 181 table/view columns.
- RLS is enabled on all 23 tables (none disabled); no table has FORCE RLS.
- 21 RLS policies and four non-internal triggers.
- 93 public functions/procedures.
- The 23 tables include `league_state`, league/season/draft/roster/schedule/trade data, player data, NBA2K27 pool/import data, and admin/commissioner data. The only view is `nba2k27_effective_players`.
- `league_state` has `id text NOT NULL` primary key, `data jsonb NOT NULL`, and `updated_at timestamptz NOT NULL DEFAULT now()`. No row contents were read.
- The four non-internal triggers are `admin_users.trg_admin_users_updated_at`, `hall_of_fame.hall_of_fame_set_updated_at`, `league_state.league_state_guard_draft_privileges`, and `league_state.league_state_guard_test_season`.
- The 21 observed policies are SELECT policies. The `league_state` read policy is public; admin identity self-read uses `private.current_admin_user_id()`. The effective-player and pool read policies are present.
- Direct table privilege checks found zero public base tables with INSERT/UPDATE/DELETE privileges for either `anon` or `authenticated`; writes are expected to use authorized RPCs.
- The legacy one-argument state-save function is not executable by authenticated; the timestamp/CAS overload is executable. The ledger contains deployed `20261108034411_phase9_4_league_state_cas_pt409_conflict`, but its exact SQL source was not found locally.
- NBA2K27 position-save, position-sync, cleanup, and effective-player view effects are present as detailed above.

### Drift and evidence limits

The main repository/deployment drift is history/provenance drift: 7 local versions have no same-version ledger entry, while 61 deployed ledger versions lack local SQL source. Catalog observations establish selected current effects, but do not provide a full schema-versus-each-migration replay comparison. Therefore this audit cannot certify that all deployed SQL matches the repository or identify every historical intermediate effect. No specific missing live effect can be concluded solely from absent source files. For all 61 deployed-only versions the migration body remains unverified.

## Unresolved / unverifiable items

1. Exact SQL, source commits, and deployment provenance for the 61 deployed-only rows in the inventory.
2. The origin, body, and effects (if any) of second Phase 6.09 entry `20260920134832`.
3. Authoritative deployment/version mappings for all seven local-only files, including files whose resulting functions or triggers currently exist.
4. Exact deployed SQL for migrations whose currently observed objects may have been changed by later migrations.
5. Full database schema/function/policy definitions compared against all migration SQL; current catalog snapshot is not a complete historical replay audit.
6. Migration history of inactive development project `xrorluukmizmhizftjwx`; ledger listing timed out.
7. The active migration ledger supplies versions/names but no SQL checksum in the inspected interface, so even the eight matching files are not byte-for-byte verified against deployed bodies.

## Proposed reconciliation plan (not executed)

1. Preserve a verified database backup/PITR restore point and export schema-only catalog definitions, grants, policies, trigger/function/view definitions, and migration ledger metadata to a controlled, access-limited location. Record project ref, database version, capture time, and checksums. Do not include application data unless a separately approved encrypted backup procedure requires it.
2. Recover exact SQL for deployed-only entries from trusted deployment artifacts, CI logs, archived migration bundles, or Git objects/branches. Record source URL/artifact, immutable commit or digest, and chain of custody for each file. Do not infer SQL from migration names.
3. Compare recovered SQL and checksums against the live object definitions and local SQL; review each version mismatch and duplicate name individually with the project owner.
4. Produce a reviewed, versioned mapping manifest. Decide how repository history should represent already-deployed versions only after provenance and state are validated. Any future reconciliation execution must be a separately authorized change with an explicit plan; this audit authorizes no database operation.
5. Before any later change, rehearse a rollback on an isolated clone restored from the captured backup. For schema work, prepare object-specific reverse SQL where safe and validate restore/PITR. Prefer restoring a clone for destructive or non-transactional effects. Never attempt to “roll back” by editing production migration ledger rows.

### Rollback and recovery considerations

No changes were made in this audit, so there is nothing to roll back. For any separately approved future reconciliation, preserve the pre-change backup and ledger snapshot, document forward and reverse SQL, and rehearse recovery against a clone. Restore the database from backup/PITR if a destructive or data-affecting change cannot be safely reversed; validate application reads and RPC behavior before resuming service. Do not use migration reset/repair, replay, or ledger edits as a rollback strategy.

## Read-only audit action record

- Active project migration ledger listed; 69 entries returned.
- Read-only catalog queries inspected relation counts, columns, RLS policies, triggers, function identities/security modes, selected function ACLs, view definition/security option, and table-write privileges.
- No reads of `league_state` row data; no production DDL/DML/RPC calls.
- Inactive development project migration listing timed out.
- No migrations were applied, replayed, repaired, reset, deleted, or marked applied. No production data or schema was changed.
