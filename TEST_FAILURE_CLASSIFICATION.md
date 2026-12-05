# Issue #22 — legacy feature test port status

Scope: 42 legacy feature suites ported to the current Supabase runtime, plus the five disputed checks in `tests_blue_and_classification/blue_and_classification_test.js`.

## Results

- All 42 of 42 legacy feature suites now pass with Supabase-aware fixtures or corrected assertions for current product behavior.
- The 11 suites listed below were ported in this follow-up. No suite was skipped, and no assertion was removed merely to produce a green result.
- The shared `tests/helpers/supabase-database-fixture.js` models snake_case relational rows, selected-slug filters, ordered/ranged reads, the production NBA2K RPC names and arguments, returned rows, and mutable table/cache state.
- Initialization now tests one atomic `initialize_nba2k27_pool` RPC and verifies all planned players are sent; its failure case verifies no partial rows or cache changes. The former Firestore 500-write chunk assertion was obsolete after the production cutover.
- The old pool-merge test expected a Historical/Legacy Players section and edition filters. The current `players.js` intentionally delegates the 2K27-only view; the replacement assertion verifies those retired controls are absent while two legacy league rows remain intact in LeagueData.
- The Manual Edit tests now use jsdom, actual rendered controls, real click/keyboard events, and the current nullable RPC argument contract. The retired team override field is not part of the RPC.
- The saveData regression remains covered: transient live NBA2K27 rows are excluded from the canonical league snapshot, while stable pick references and draft history remain intact.

## Final status — 11 requested suites

| Suite | Command | Result |
| --- | --- | --- |
| Pool add/remove | `node tests_p7/p7_test.js` | PASS — 18 passed, 0 failed |
| Pool management / RPC removal | `node tests_p8/p8_test.js` | PASS — 40 passed, 0 failed |
| Pool validation | `node tests_p9/p9_test.js` | PASS — 35 passed, 0 failed |
| Pool initialization | `node tests_p10/p10_test.js` | PASS — 35 passed, 0 failed |
| Public NBA2K27 view | `node tests_p11/p11_test.js` | PASS — 39 passed, 0 failed |
| Manual edit / variants / public rendering | `node tests_p13/p13_test.js` | PASS — 28 passed, 0 failed |
| JSON import / curation safety | `node tests_p14/p14_test.js` | PASS — 12 passed, 0 failed |
| Manual Edit modal (DOM-backed) | `node tests_phase_d2_manual_edit_modal/phase_d2_manual_edit_modal_test.js` | PASS — 12 checks, 0 failed |
| Players 2K27-only view | `node tests_players_2k27_only/players_2k27_only_test.js` | PASS — 9 checks, 0 failed |
| Delegated pool management | `node tests_players_2k27_pool_merge/players_2k27_pool_merge_test.js` | PASS — 10 checks, 0 failed |
| Browse unselected players | `node tests_players_browse_unselected/players_browse_unselected_test.js` | PASS — 10 checks, 0 failed |

Total: 248 passing checks, 0 failing checks across the 11 requested suites.

## Verification runs

| Command | Result |
| --- | --- |
| `node tests_supabase_integration/supabase_data_adapter_integration_test.js` | PASS — canonical read/save, Auth bridge, public/admin startup checks |
| `node tests_supabase_sync/supabase_sync_test.js` | PASS — CAS, queued saves, Realtime, conflict recovery, error handling |
| `node tests_restore_supabase/restore_supabase_test.js` | PASS — 41 passed, 0 failed |
| `node tests_public_nba2k27_supabase_reads/public_nba2k27_supabase_reads_test.js` | PASS — paginated pool and slug-scoped player reads |
| `node tests_blue_and_classification/blue_and_classification_test.js` | PASS — all checks, including the five disputed rules |
| `node tests_boot_live_pool/boot_live_pool_test.js` | PASS — 18 passed, 0 failed; public/admin startup and cache preload |
| `node tests_f6/f6_phase6_position_test.js` | PASS — 35 passed, 0 failed |
| `node tests_nba2k27_autoseed/nba2k27_autoseed_test.js` | PASS — includes canonical saveData/live-pool isolation regression |
| `node tests_nba2k27_live_pool_scoping/live_pool_scoping_fix_test.js` | PASS — live-pool scope isolation |
| `node tests_admin_player_db_dedupe/admin_player_db_dedupe_test.js` | PASS — current Players delegation checks |
| `node tests_edition_archive/edition_archive_test.js` | PASS — current Players behavior and edition classification |
| `git diff --check` | PASS — no whitespace errors |

All database interactions in these tests use in-memory fixtures. No production data, migrations, schema, Auth bridge, deployment, or V2 files were changed.

## Five disputed Blue/classification checks

Product history establishes the current behavior:

- `e090517` (“Unrestrict swap validation”) removed RED/YELLOW classification matching from normal swap validation. The positive tests now confirm RED-to-YELLOW and YELLOW-to-RED swaps succeed, including for a Joker/PINK-marked outgoing player.
- `b60ad2c` (“Swap Pool Revision”) retained the data-layer eligibility list and intentionally removed only the position filter. Current `getSwapEligibleReplacements()` comments and code reserve every player in draft history even after the active roster slot is vacated. The two positive tests assert that swapped-out RED and YELLOW players remain reserved while their original classifications stay in immutable history.

The new tests are `26/30`, `27`, `28`, `29`, and `32` in `tests_blue_and_classification/blue_and_classification_test.js` and all pass.
