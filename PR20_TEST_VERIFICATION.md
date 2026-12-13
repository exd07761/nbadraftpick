# PR #20 — Current 52-Suite Verification and Historical Evidence

## Current local run

**Branch:** `migration/finish-supabase-runtime`
**Working-tree baseline:** `87a0c1177edc70136e9b41358cf877c5120162e1` plus the review changes, before publication.
**Results:** 52 PASS, 0 FAIL, 0 BLOCKED.
**Execution:** each workflow command ran sequentially in its own Node process.

| # | Exact command | Status | Exit |
|---:|---|---|---:|
| 1 | `node js/admin/__tests__/nba2k-import.phase8_3_1.test.js` | PASS | 0 |
| 2 | `node tests_ace_pick/ace_marker_display_test.js` | PASS | 0 |
| 3 | `node tests_ace_pick/ace_pick_test.js` | PASS | 0 |
| 4 | `node tests_admin_nba2k27_player_management/admin_nba2k27_player_management_test.js` | PASS | 0 |
| 5 | `node tests_admin_player_db_dedupe/admin_player_db_dedupe_test.js` | PASS | 0 |
| 6 | `node tests_alonzo_mourning_roster_candidates/alonzo_mourning_roster_candidates_test.js` | PASS | 0 |
| 7 | `node tests_boot_live_pool/boot_live_pool_test.js` | PASS | 0 |
| 8 | `node tests_conference_round_robin/conference_round_robin_test.js` | PASS | 0 |
| 9 | `node tests_edition_archive/edition_archive_test.js` | PASS | 0 |
| 10 | `node tests_f6/f6_phase6_position_test.js` | PASS | 0 |
| 11 | `node tests_f6/f6_revision2_test.js` | PASS | 0 |
| 12 | `node tests_f6/f6_test.js` | PASS | 0 |
| 13 | `node tests_f6/fix_joker_swap_test.js` | PASS | 0 |
| 14 | `node tests_f6/joker_normal_swap_test.js` | PASS | 0 |
| 15 | `node tests_f6/loosen_swap_validation_test.js` | PASS | 0 |
| 16 | `node tests_f6/pick_color_display_test.js` | PASS | 0 |
| 17 | `node tests_f6/roster_order_test.js` | PASS | 0 |
| 18 | `node tests_f6/swap_pool_eligibility_test.js` | PASS | 0 |
| 19 | `node tests_f6/swap_replacement_search_test.js` | PASS | 0 |
| 20 | `node tests_joker_manual_add_eligibility/joker_manual_add_eligibility_test.js` | PASS | 0 |
| 21 | `node tests_joker_pick/joker_pick_test.js` | PASS | 0 |
| 22 | `node tests_joker_pick/manual_joker_improvements_test.js` | PASS | 0 |
| 23 | `node tests_joker_position_lock_fix/joker_position_lock_fix_test.js` | PASS | 0 |
| 24 | `node tests_manual_roster_modal/manual_roster_modal_test.js` | PASS | 0 |
| 25 | `node tests_nba2k27_autoseed/nba2k27_autoseed_test.js` | PASS | 0 |
| 26 | `node tests_nba2k27_live_pool_scoping/live_pool_scoping_fix_test.js` | PASS | 0 |
| 27 | `node tests_p10/p10_test.js` | PASS | 0 |
| 28 | `node tests_p11/p11_test.js` | PASS | 0 |
| 29 | `node tests_p13/p13_test.js` | PASS | 0 |
| 30 | `node tests_p14/p14_test.js` | PASS | 0 |
| 31 | `node tests_p7/p7_test.js` | PASS | 0 |
| 32 | `node tests_p8/p8_test.js` | PASS | 0 |
| 33 | `node tests_p9/p9_test.js` | PASS | 0 |
| 34 | `node tests_phase_d1_white_pool_ui/phase_d1_white_pool_ui_test.js` | PASS | 0 |
| 35 | `node tests_phase_d2_manual_edit_modal/phase_d2_manual_edit_modal_test.js` | PASS | 0 |
| 36 | `node tests_players_2k27_only/players_2k27_only_test.js` | PASS | 0 |
| 37 | `node tests_players_2k27_pool_merge/players_2k27_pool_merge_test.js` | PASS | 0 |
| 38 | `node tests_players_browse_unselected/players_browse_unselected_test.js` | PASS | 0 |
| 39 | `node tests_public_old_season_roster/public_old_season_roster_test.js` | PASS | 0 |
| 40 | `node tests_roster_simulator/roster_simulator_test.js` | PASS | 0 |
| 41 | `node tests_season_cutover/season_cutover_test.js` | PASS | 0 |
| 42 | `node tests_skip_unlimited/skip_unlimited_test.js` | PASS | 0 |
| 43 | `node tests_standings_groupstage/cumulative_stage2_test.js` | PASS | 0 |
| 44 | `node tests_standings_groupstage/cumulative_stage3_test.js` | PASS | 0 |
| 45 | `node tests_standings_groupstage/groupstage_round3_generation_test.js` | PASS | 0 |
| 46 | `node tests_standings_groupstage/standings_groupstage_test.js` | PASS | 0 |
| 47 | `node tests_variant_rename/variant_rename_test.js` | PASS | 0 |
| 48 | `node tests_blue_and_classification/blue_and_classification_test.js` | PASS | 0 |
| 49 | `node tests_supabase_integration/supabase_data_adapter_integration_test.js` | PASS | 0 |
| 50 | `node tests_supabase_sync/supabase_sync_test.js` | PASS | 0 |
| 51 | `node tests_restore_supabase/restore_supabase_test.js` | PASS | 0 |
| 52 | `node tests_public_nba2k27_supabase_reads/public_nba2k27_supabase_reads_test.js` | PASS | 0 |

All 52 paths listed in `.github/workflows/ci.yml` were present and executed. The Blue Pool regression scenarios in `tests_blue_and_classification/blue_and_classification_test.js` passed for 0→5, 1→4, 2→3, and 3→2 Phase 2 allowance.

## Latest published GitHub Actions result

[Run #10](https://github.com/exd07761/nbadraftpick/actions/runs/49065634068) completed successfully on published head `575888a2a1e536bdde5aeca691cdb150155bed70`. The completed “Run all 52 test suites sequentially” step logged `Test suite summary: 52 passed, 0 failed, total 52`, including `tests_blue_and_classification/blue_and_classification_test.js`.

Run #8 on `87a0c1177edc70136e9b41358cf877c5120162e1` is prior published CI evidence only. Run #10 is the current published-head verification. The earlier 42-suite run and JSON capture remain historical evidence, not a replacement for the 52-suite results.

## Safety

No production Firebase or Supabase service was accessed. The suites use repository-local fixtures/mocks and local process execution; no production credentials were supplied. No database writes, migrations, deployments, or Auth changes were performed.

## Historical 42-suite run (separate evidence)


**Branch:** `migration/finish-supabase-runtime`
**Audited head:** `f379381965a7dc5b8a33096092b13067995da230`
**Run:** 12/12/2026 11:43:59 PM
**Historical run results:** 42 PASS, 0 FAIL, 0 BLOCKED

## Safety preflight

All 42 command targets exist. Static inspection found in-memory Supabase sync/database fixtures and local VM/jsdom harnesses. No configured Firebase/Supabase client, credential lookup, real network request, or filesystem write operation was found in the suites or shared helpers. The p10 and p11 tests spawn only local listed Node suite commands. Test suites read repository source but do not modify shared test state. No production credentials were supplied.

## Per-suite results

| # | Exact command | Status | Exit | Duration | Counts emitted | Historical evidence |
|---:|---|---|---:|---:|---|---|
| 1 | `node tests_ace_pick/ace_marker_display_test.js` | PASS | 0 | 1426 ms | not emitted | Pass implied by 31/42 aggregate report and the separately named 11 remaining suites; no per-suite count or output retained. |
| 2 | `node tests_admin_nba2k27_player_management/admin_nba2k27_player_management_test.js` | PASS | 0 | 98 ms | 10 passed, 0 failed (count of emitted ok lines) | Pass implied by 31/42 aggregate report and the separately named 11 remaining suites; no per-suite count or output retained. |
| 3 | `node tests_admin_player_db_dedupe/admin_player_db_dedupe_test.js` | PASS | 0 | 2470 ms | 4 passed, 0 failed (count of emitted ok lines) | Pass implied by 31/42 aggregate report and the separately named 11 remaining suites; no per-suite count or output retained. |
| 4 | `node tests_alonzo_mourning_roster_candidates/alonzo_mourning_roster_candidates_test.js` | PASS | 0 | 1968 ms | not emitted | Pass implied by 31/42 aggregate report and the separately named 11 remaining suites; no per-suite count or output retained. |
| 5 | `node tests_boot_live_pool/boot_live_pool_test.js` | PASS | 0 | 121 ms | 18 passed, 0 failed (explicit pass/fail summary) | Pass implied by 31/42 aggregate report and the separately named 11 remaining suites; no per-suite count or output retained. |
| 6 | `node tests_edition_archive/edition_archive_test.js` | PASS | 0 | 1942 ms | 16 passed, 0 failed (count of emitted ok lines) | Pass implied by 31/42 aggregate report and the separately named 11 remaining suites; no per-suite count or output retained. |
| 7 | `node tests_f6/f6_phase6_position_test.js` | PASS | 0 | 3688 ms | 35 passed, 0 failed (explicit pass/fail summary) | Pass implied by 31/42 aggregate report and the separately named 11 remaining suites; no per-suite count or output retained. |
| 8 | `node tests_f6/f6_revision2_test.js` | PASS | 0 | 117 ms | 41 passed, 0 failed (explicit pass/fail summary) | Pass implied by 31/42 aggregate report and the separately named 11 remaining suites; no per-suite count or output retained. |
| 9 | `node tests_f6/f6_test.js` | PASS | 0 | 99 ms | 23 passed, 0 failed (explicit pass/fail summary) | Pass implied by 31/42 aggregate report and the separately named 11 remaining suites; no per-suite count or output retained. |
| 10 | `node tests_f6/fix_joker_swap_test.js` | PASS | 0 | 80 ms | 7 passed, 0 failed (explicit pass/fail summary) | Pass implied by 31/42 aggregate report and the separately named 11 remaining suites; no per-suite count or output retained. |
| 11 | `node tests_f6/joker_normal_swap_test.js` | PASS | 0 | 91 ms | 10 passed, 0 failed (explicit pass/fail summary) | Pass implied by 31/42 aggregate report and the separately named 11 remaining suites; no per-suite count or output retained. |
| 12 | `node tests_f6/loosen_swap_validation_test.js` | PASS | 0 | 84 ms | 13 passed, 0 failed (explicit pass/fail summary) | Pass implied by 31/42 aggregate report and the separately named 11 remaining suites; no per-suite count or output retained. |
| 13 | `node tests_f6/pick_color_display_test.js` | PASS | 0 | 86 ms | 7 passed, 0 failed (explicit pass/fail summary) | Pass implied by 31/42 aggregate report and the separately named 11 remaining suites; no per-suite count or output retained. |
| 14 | `node tests_f6/roster_order_test.js` | PASS | 0 | 89 ms | 7 passed, 0 failed (explicit pass/fail summary) | Pass implied by 31/42 aggregate report and the separately named 11 remaining suites; no per-suite count or output retained. |
| 15 | `node tests_f6/swap_pool_eligibility_test.js` | PASS | 0 | 91 ms | 9 passed, 0 failed (explicit pass/fail summary) | Pass implied by 31/42 aggregate report and the separately named 11 remaining suites; no per-suite count or output retained. |
| 16 | `node tests_f6/swap_replacement_search_test.js` | PASS | 0 | 90 ms | 5 passed, 0 failed (explicit pass/fail summary) | Pass implied by 31/42 aggregate report and the separately named 11 remaining suites; no per-suite count or output retained. |
| 17 | `node tests_joker_manual_add_eligibility/joker_manual_add_eligibility_test.js` | PASS | 0 | 95 ms | 16 passed, 0 failed (explicit pass/fail summary) | Pass implied by 31/42 aggregate report and the separately named 11 remaining suites; no per-suite count or output retained. |
| 18 | `node tests_joker_pick/joker_pick_test.js` | PASS | 0 | 109 ms | 23 passed, 0 failed (count of emitted ok lines) | Pass implied by 31/42 aggregate report and the separately named 11 remaining suites; no per-suite count or output retained. |
| 19 | `node tests_joker_pick/manual_joker_improvements_test.js` | PASS | 0 | 91 ms | not emitted | Pass implied by 31/42 aggregate report and the separately named 11 remaining suites; no per-suite count or output retained. |
| 20 | `node tests_joker_position_lock_fix/joker_position_lock_fix_test.js` | PASS | 0 | 100 ms | 12 passed, 0 failed (count of emitted ok lines) | Pass implied by 31/42 aggregate report and the separately named 11 remaining suites; no per-suite count or output retained. |
| 21 | `node tests_manual_roster_modal/manual_roster_modal_test.js` | PASS | 0 | 1934 ms | not emitted | Pass implied by 31/42 aggregate report and the separately named 11 remaining suites; no per-suite count or output retained. |
| 22 | `node tests_nba2k27_autoseed/nba2k27_autoseed_test.js` | PASS | 0 | 1973 ms | 14 passed, 0 failed (count of emitted ok lines) | Pass implied by 31/42 aggregate report and the separately named 11 remaining suites; no per-suite count or output retained. |
| 23 | `node tests_nba2k27_live_pool_scoping/live_pool_scoping_fix_test.js` | PASS | 0 | 89 ms | 10 passed, 0 failed (count of emitted ok lines) | Pass implied by 31/42 aggregate report and the separately named 11 remaining suites; no per-suite count or output retained. |
| 24 | `node tests_p10/p10_test.js` | PASS | 0 | 3107 ms | 35 passed, 0 failed (explicit ratio summary) | Reported PASS — 35 passed, 0 failed |
| 25 | `node tests_p11/p11_test.js` | PASS | 0 | 8099 ms | 39 passed, 0 failed (explicit ratio summary) | Reported PASS — 39 passed, 0 failed |
| 26 | `node tests_p13/p13_test.js` | PASS | 0 | 155 ms | 28 passed, 0 failed (explicit ratio summary) | Reported PASS — 28 passed, 0 failed |
| 27 | `node tests_p14/p14_test.js` | PASS | 0 | 135 ms | 12 passed, 0 failed (explicit ratio summary) | Reported PASS — 12 passed, 0 failed |
| 28 | `node tests_p7/p7_test.js` | PASS | 0 | 590 ms | 18 passed, 0 failed (explicit pass/fail summary) | Reported PASS — 18 passed, 0 failed |
| 29 | `node tests_p8/p8_test.js` | PASS | 0 | 602 ms | 40 passed, 0 failed (explicit pass/fail summary) | Reported PASS — 40 passed, 0 failed |
| 30 | `node tests_p9/p9_test.js` | PASS | 0 | 606 ms | 35 passed, 0 failed (explicit ratio summary) | Reported PASS — 35 passed, 0 failed |
| 31 | `node tests_phase_d2_manual_edit_modal/phase_d2_manual_edit_modal_test.js` | PASS | 0 | 2044 ms | 12 passed, 0 failed (count of emitted ok lines) | Reported PASS — 12 checks, 0 failed |
| 32 | `node tests_players_2k27_only/players_2k27_only_test.js` | PASS | 0 | 1972 ms | 9 passed, 0 failed (count of emitted ok lines) | Reported PASS — 9 checks, 0 failed |
| 33 | `node tests_players_2k27_pool_merge/players_2k27_pool_merge_test.js` | PASS | 0 | 1963 ms | 10 passed, 0 failed (count of emitted ok lines) | Reported PASS — 10 checks, 0 failed |
| 34 | `node tests_players_browse_unselected/players_browse_unselected_test.js` | PASS | 0 | 2059 ms | 10 passed, 0 failed (count of emitted ok lines) | Reported PASS — 10 checks, 0 failed |
| 35 | `node tests_public_old_season_roster/public_old_season_roster_test.js` | PASS | 0 | 88 ms | 12 passed, 0 failed (explicit ratio summary) | Pass implied by 31/42 aggregate report and the separately named 11 remaining suites; no per-suite count or output retained. |
| 36 | `node tests_roster_simulator/roster_simulator_test.js` | PASS | 0 | 342 ms | 60 passed, 0 failed (explicit pass/fail summary) | Pass implied by 31/42 aggregate report and the separately named 11 remaining suites; no per-suite count or output retained. |
| 37 | `node tests_season_cutover/season_cutover_test.js` | PASS | 0 | 142 ms | 36 passed, 0 failed (count of emitted ok lines) | Pass implied by 31/42 aggregate report and the separately named 11 remaining suites; no per-suite count or output retained. |
| 38 | `node tests_skip_unlimited/skip_unlimited_test.js` | PASS | 0 | 151 ms | 30 passed, 0 failed (count of emitted ok lines) | Pass implied by 31/42 aggregate report and the separately named 11 remaining suites; no per-suite count or output retained. |
| 39 | `node tests_standings_groupstage/cumulative_stage2_test.js` | PASS | 0 | 74 ms | 5 passed, 0 failed (count of emitted ok lines) | Pass implied by 31/42 aggregate report and the separately named 11 remaining suites; no per-suite count or output retained. |
| 40 | `node tests_standings_groupstage/cumulative_stage3_test.js` | PASS | 0 | 72 ms | not emitted | Pass implied by 31/42 aggregate report and the separately named 11 remaining suites; no per-suite count or output retained. |
| 41 | `node tests_standings_groupstage/groupstage_round3_generation_test.js` | PASS | 0 | 83 ms | not emitted | Pass implied by 31/42 aggregate report and the separately named 11 remaining suites; no per-suite count or output retained. |
| 42 | `node tests_variant_rename/variant_rename_test.js` | PASS | 0 | 107 ms | 10 passed, 0 failed (count of emitted ok lines) | Pass implied by 31/42 aggregate report and the separately named 11 remaining suites; no per-suite count or output retained. |

## Failures and blocked suites

None. All commands exited 0.

## Evidence distinction

The 42-suite table and JSON evidence below describe the earlier independent run only. The current 52-suite local table and the published Actions result above are separate verifications of the current Blue Pool implementation. The JSON artifact remains the historical 42-suite capture and does not contain the current 52-suite run output.

## Production safety

No production Firebase or Supabase service was accessed. No database write, migration, or external API request was issued by this test run.
