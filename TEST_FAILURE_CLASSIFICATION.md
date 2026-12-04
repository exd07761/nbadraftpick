# Supabase migration verification: legacy test classification

Scope: the 49 legacy test files reported failing at the start of this follow-up. Re-running the repository legacy-test sweep after updating relevant test bootstraps leaves 43 failing files and 6 passing files. No test was blanket-skipped and no assertion was weakened to make the suite green.

## Obsolete Firebase-only test harness — 42 remaining files

These harnesses instantiate the retired `FirebaseSync`/`firebase.firestore()` adapter (or export `FirebaseSync` from `data.js`) instead of installing `SupabaseSync`. The two `tests_f6` files called out below also point into a removed `nbadraftpick-main` nested checkout path. Their failures occur before or outside the production behavior under test, so they do not demonstrate an application regression. These suites still need targeted Supabase test adapters before their business assertions can provide migration verification.

| Test file | Failure classification | Evidence |
| --- | --- | --- |
| `tests_ace_pick/ace_marker_display_test.js` | Obsolete Firebase-only test harness | Retired Firebase storage bootstrap |
| `tests_admin_nba2k27_player_management/admin_nba2k27_player_management_test.js` | Obsolete Firebase-only test harness | Retired Firebase storage bootstrap |
| `tests_admin_player_db_dedupe/admin_player_db_dedupe_test.js` | Obsolete Firebase-only test harness | Retired Firebase storage bootstrap |
| `tests_alonzo_mourning_roster_candidates/alonzo_mourning_roster_candidates_test.js` | Obsolete Firebase-only test harness | Retired Firebase storage bootstrap |
| `tests_boot_live_pool/boot_live_pool_test.js` | Obsolete Firebase-only test harness | FirebaseSync boot fixture |
| `tests_edition_archive/edition_archive_test.js` | Obsolete Firebase-only test harness | FirebaseSync boot fixture |
| `tests_f6/f6_phase6_position_test.js` | Obsolete Firebase-only test harness | FirebaseSync boot fixture |
| `tests_f6/f6_revision2_test.js` | Obsolete Firebase-only test harness | Reads nonexistent `nbadraftpick-main/js/data.js` |
| `tests_f6/f6_test.js` | Obsolete Firebase-only test harness | Reads nonexistent `nbadraftpick-main/js/data.js` |
| `tests_f6/fix_joker_swap_test.js` | Obsolete Firebase-only test harness | FirebaseSync boot fixture |
| `tests_f6/joker_normal_swap_test.js` | Obsolete Firebase-only test harness | FirebaseSync boot fixture |
| `tests_f6/loosen_swap_validation_test.js` | Obsolete Firebase-only test harness | FirebaseSync boot fixture |
| `tests_f6/pick_color_display_test.js` | Obsolete Firebase-only test harness | FirebaseSync boot fixture |
| `tests_f6/roster_order_test.js` | Obsolete Firebase-only test harness | Reads nonexistent `nbadraftpick-main/js/data.js` |
| `tests_f6/swap_pool_eligibility_test.js` | Obsolete Firebase-only test harness | FirebaseSync boot fixture |
| `tests_f6/swap_replacement_search_test.js` | Obsolete Firebase-only test harness | FirebaseSync boot fixture |
| `tests_joker_manual_add_eligibility/joker_manual_add_eligibility_test.js` | Obsolete Firebase-only test harness | FirebaseSync boot fixture |
| `tests_joker_pick/joker_pick_test.js` | Obsolete Firebase-only test harness | FirebaseSync boot fixture |
| `tests_joker_pick/manual_joker_improvements_test.js` | Obsolete Firebase-only test harness | FirebaseSync boot fixture |
| `tests_joker_position_lock_fix/joker_position_lock_fix_test.js` | Obsolete Firebase-only test harness | FirebaseSync boot fixture |
| `tests_manual_roster_modal/manual_roster_modal_test.js` | Obsolete Firebase-only test harness | FirebaseSync boot fixture |
| `tests_nba2k27_autoseed/nba2k27_autoseed_test.js` | Obsolete Firebase-only test harness | FirebaseSync boot fixture |
| `tests_nba2k27_live_pool_scoping/live_pool_scoping_fix_test.js` | Obsolete Firebase-only test harness | FirebaseSync boot fixture |
| `tests_p10/p10_test.js` | Obsolete Firebase-only test harness | FirebaseSync boot fixture |
| `tests_p11/p11_test.js` | Obsolete Firebase-only test harness | FirebaseSync boot fixture |
| `tests_p13/p13_test.js` | Obsolete Firebase-only test harness | FirebaseSync boot fixture |
| `tests_p14/p14_test.js` | Obsolete Firebase-only test harness | SupabaseQuery missing from Firebase-era bootstrap |
| `tests_p7/p7_test.js` | Obsolete Firebase-only test harness | FirebaseSync boot fixture |
| `tests_p8/p8_test.js` | Obsolete Firebase-only test harness | FirebaseSync boot fixture |
| `tests_p9/p9_test.js` | Obsolete Firebase-only test harness | FirebaseSync boot fixture |
| `tests_phase_d2_manual_edit_modal/phase_d2_manual_edit_modal_test.js` | Obsolete Firebase-only test harness | FirebaseSync boot fixture |
| `tests_players_2k27_only/players_2k27_only_test.js` | Obsolete Firebase-only test harness | SupabaseQuery missing from Firebase-era bootstrap |
| `tests_players_2k27_pool_merge/players_2k27_pool_merge_test.js` | Obsolete Firebase-only test harness | SupabaseQuery missing from Firebase-era bootstrap |
| `tests_players_browse_unselected/players_browse_unselected_test.js` | Obsolete Firebase-only test harness | FirebaseSync boot fixture |
| `tests_public_old_season_roster/public_old_season_roster_test.js` | Obsolete Firebase-only test harness | FirebaseSync boot fixture |
| `tests_roster_simulator/roster_simulator_test.js` | Obsolete Firebase-only test harness | FirebaseSync boot fixture |
| `tests_season_cutover/season_cutover_test.js` | Obsolete Firebase-only test harness | FirebaseSync boot fixture |
| `tests_skip_unlimited/skip_unlimited_test.js` | Obsolete Firebase-only test harness | FirebaseSync boot fixture |
| `tests_standings_groupstage/cumulative_stage2_test.js` | Obsolete Firebase-only test harness | FirebaseSync boot fixture |
| `tests_standings_groupstage/cumulative_stage3_test.js` | Obsolete Firebase-only test harness | FirebaseSync boot fixture |
| `tests_standings_groupstage/groupstage_round3_generation_test.js` | Obsolete Firebase-only test harness | FirebaseSync boot fixture |
| `tests_variant_rename/variant_rename_test.js` | Obsolete Firebase-only test harness | FirebaseSync boot fixture |

## Stale assertions or data-shape expectations — 1 remaining file

| Test file | Failure classification | Evidence |
| --- | --- | --- |
| `tests_blue_and_classification/blue_and_classification_test.js` | Stale assertion or data-shape expectation | Five checks encode superseded swap rules: two expect players with draft history to return to the available pool, and three expect RED/YELLOW classification matching to gate swaps. Current eligibility reserves all draft-history players, and current swap validation intentionally does not enforce those classification matches. The Blue phase cap, pick privileges, rating floor, fees, and normal swap/Joker behavior checks in the same suite pass. |

## Actual application regressions found and fixed

The sweep exposed two real regressions while the test harnesses were being moved to Supabase: the additional Blue-pick phase cap was 5 instead of the specified 2, and the mobile Group Stage grid override was ordered before the base grid rule and lost in the cascade. The cap is restored to 2 in `js/data.js`; the mobile override now follows the base rule in `css/main.css`. The focused Blue and standings tests now pass these rules. These are resolved regressions, not outstanding failing files.

## Six files from the original 49 now passing

`tests_ace_pick/ace_pick_test.js`, `tests_conference_round_robin/conference_round_robin_test.js`, `tests_phase_d1_white_pool_ui/phase_d1_white_pool_ui_test.js`, `tests_standings_groupstage/standings_groupstage_test.js`, `js/admin/__tests__/nba2k-import.phase8_3_1.test.js`, and `tests_public_nba2k27_supabase_reads/public_nba2k27_supabase_reads_test.js` now run successfully with Supabase-aware fixtures or assertions.

## Scope limitation

The remaining 42 obsolete harness files were classified by inspecting their bootstrap and first failure. Their business assertions have not been fully re-executed against production logic after porting to Supabase. They remain follow-up test-porting work, not evidence of those business flows passing. Focused passing verification for the critical workflows is recorded in the PR update.
