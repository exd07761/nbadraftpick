# Issue #22 — legacy feature test port status

Scope: the 42 legacy feature suites identified for Supabase fixture porting, plus the five disputed checks in `tests_blue_and_classification/blue_and_classification_test.js`.

## Results

- 31 of 42 legacy suites pass with Supabase-aware fixtures or corrected current-product assertions.
- 11 suites still fail at the fixture boundary and are listed below with the specific evidence and remaining work. Their current outputs do not establish an application regression.
- The Blue/classification suite passes. Its five disputed checks were replaced with positive checks for the current rules; no suite was skipped and no assertion was dropped to obtain a passing result.
- The legacy test sweep exposed a real data-boundary regression: `saveData()` did not call the existing `stripLiveNba2k27PoolPlayers()` helper, so live pool rows joined into a scoped read could be written back into `league_state/main.players`. `saveData()` now strips those transient joined rows before calling `ActiveSync.save()`. The NBA2K27 autoseed/draft test verifies the saved league snapshot contains the pick reference and no copied live-pool player rows.

## Remaining failures by classification

### Obsolete Firebase-only test harness — 10 suites

These harnesses still configure Firebase/Firestore mocks, while the actual application modules read through `SupabaseQuery` and write through Supabase RPCs. Their failures show the production path is not connected to the fake database state.

| Suite | Observed failure | Required port |
| --- | --- | --- |
| `tests_p7/p7_test.js` | 10 passed, 8 failed; add/remove RPCs do not update the Firestore-only fake | Assert `add_nba2k27_pool_player` / `remove_nba2k27_pool_player` calls and their returned cache updates |
| `tests_p8/p8_test.js` | Null pool data and null result arrays | Back the manual-edit workflow with `update_nba2k27_pool_manual_edit` RPC responses |
| `tests_p9/p9_test.js` | 25/35 passed; validation expects a Firestore collection cache | Provide the two Supabase table reads and assert validation remains read-only |
| `tests_p10/p10_test.js` | 15/35 passed; the real module reports `SupabaseQuery is not defined`, so initialization result is null | Mock `initialize_nba2k27_pool`; replace Firestore batch/chunk assertions with server RPC payload/result assertions |
| `tests_p11/p11_test.js` | 15/39 passed; modal DOM lookup returns null in the Firebase-era fake DOM | Load the current modal view with a DOM implementation that supports the Supabase-backed page markup |
| `tests_p14/p14_test.js` | 9/12 passed; importer’s Supabase RPC path leaves the Firestore-only player fake at overall 96 instead of the expected updated 98 | Assert the authorized import RPC payload and update the fake relational source row from that RPC |
| `tests_phase_d2_manual_edit_modal/phase_d2_manual_edit_modal_test.js` | 12 checks fail at null modal/querySelector lookups | Replace the Firestore modal harness with the current Supabase RPC boundary and a DOM-backed modal test |
| `tests_players_2k27_only/players_2k27_only_test.js` | 6 checks fail because the delegated pool view’s expected controls are null | Load the actual `Nba2k27PoolView` / relational reads in the Players page harness |
| `tests_players_2k27_pool_merge/players_2k27_pool_merge_test.js` | 8 checks fail because the delegated pool view’s expected controls are null | Exercise the current delegated view and its authorized RPC paths |
| `tests_players_browse_unselected/players_browse_unselected_test.js` | 10 checks fail; the fake does not satisfy the current `SupabaseQuery.select` read path | Provide paginated relational reads for `nba2k_players` and `nba2k27_pool` |

### Stale assertion or data-shape expectation — 1 suite

| Suite | Evidence | Resolution |
| --- | --- | --- |
| `tests_p13/p13_test.js` | Assertion reads `curatedPosition`, but the current normalized row contract exposes curated position as `position`; the follow-on modal lookup is null under its Firestore-only DOM harness | Keep this suite classified as stale shape plus obsolete harness until its checks are expressed against `position` and the current modal |

## Five disputed Blue/classification checks

Product history establishes the current behavior:

- `e090517` (“Unrestrict swap validation”) removed RED/YELLOW classification matching from normal swap validation. The positive tests now confirm RED-to-YELLOW and YELLOW-to-RED swaps succeed, including for a Joker/PINK-marked outgoing player.
- `b60ad2c` (“Swap Pool Revision”) retained the data-layer eligibility list and intentionally removed only the position filter. Current `getSwapEligibleReplacements()` comments and code reserve every player in draft history even after the active roster slot is vacated. The two positive tests assert that swapped-out RED and YELLOW players remain reserved while their original classifications stay in immutable history.

The new tests are `26/30`, `27`, `28`, `29`, and `32` in `tests_blue_and_classification/blue_and_classification_test.js` and all pass.

## Focused verification commands

| Command | Result |
| --- | --- |
| `node tests_supabase_integration/supabase_data_adapter_integration_test.js` | PASS — 4 startup/read/write/Auth bridge checks |
| `node tests_supabase_sync/supabase_sync_test.js` | PASS — 9 CAS, queue, Realtime, conflict and recovery checks |
| `node tests_restore_supabase/restore_supabase_test.js` | PASS — 41 backup/restore safety and CAS checks |
| `node tests_public_nba2k27_supabase_reads/public_nba2k27_supabase_reads_test.js` | PASS — 16 public relational read checks |
| `node tests_blue_and_classification/blue_and_classification_test.js` | PASS — all checks, including five updated disputed rules |
| `node tests_boot_live_pool/boot_live_pool_test.js` | PASS — 18 public/admin startup and Supabase pool preload checks |
| `node tests_f6/f6_phase6_position_test.js` | PASS — 35 position, CAS and UI checks |
| `node tests_nba2k27_autoseed/nba2k27_autoseed_test.js` | PASS — all checks, including no live pool rows copied into league state |
| `node tests_nba2k27_live_pool_scoping/live_pool_scoping_fix_test.js` | PASS — all scope isolation checks |
| `node tests_admin_player_db_dedupe/admin_player_db_dedupe_test.js` | PASS — 4 current Players page/delegation checks |
| `node tests_edition_archive/edition_archive_test.js` | PASS — current Players page behavior and retained edition classification checks |
| `git diff --check` | PASS — no whitespace errors |

All test databases are in-memory mocks. No production data, migration, auth bridge, or V2 files were changed.
