# PR #20 — Final Readiness Review

**Repository:** `exd07761/nbadraftpick`
**PR:** [#20](https://github.com/exd07761/nbadraftpick/pull/20)
**Issue:** [#23](https://github.com/exd07761/nbadraftpick/issues/23)
**Branch reviewed:** `migration/finish-supabase-runtime`
**Published PR head reviewed:** `575888a2a1e536bdde5aeca691cdb150155bed70`
**Latest workflow:** [GitHub Actions run #10](https://github.com/exd07761/nbadraftpick/actions/runs/49065634068)
**Base:** `main` at `e9163b10201b8e2103c1bcdfae2017a1e4c1f4d8`
**Review mode:** static repository review plus read-only production catalog inspection. No application data was queried.

## A. Executive verdict

# READY FOR FINAL OWNER REVIEW

The core browser runtime is wired to Supabase and retains Firebase Auth as the identity provider. Static inspection and current catalog evidence support the intended server-side commissioner checks and CAS save path. No browser Firestore data adapter or runtime Firestore call remains. B1’s backup/restore guide correction is present on this branch, and B2 has now been verified against the non-production `draftp-dev` project with a signed-in Firebase identity and a successful self-role read.

GitHub Actions run #10 passed all 52 suites on the published head `575888a2a1e536bdde5aeca691cdb150155bed70`; its log summary is 52 passed, 0 failed. The local sequential run also passed all 52 suites. The Blue Pool rule enforces at most 3 Blue players in Phase 1 and a Phase 2 allowance of `5 - Phase 1 Blue picks`; regression coverage verifies 0→5, 1→4, 2→3, and 3→2. The prior 42-suite verification artifacts remain historical evidence. B2 remains verified only for a development self-role read; no commissioner write RPC was tested. M1 remains an owner-accepted public-read decision for non-financial fields, not an independent audit of production row contents. Migration provenance remains explicitly unresolved and separate.

## B. Findings

### Resolved / verified findings

#### B1. Backup/restore runbook gave obsolete and contradictory recovery instructions — resolved on this branch

- **Files / lines:** [BACKUP_RESTORE.md](BACKUP_RESTORE.md#L50), lines 50–73, 237–243, 271–279, 339–348.
- **Evidence at the reviewed code head:** The document’s introduction said the Admin backup was Supabase, but later headings and procedures described the current Admin button as “Download Full Firestore JSON,” said it read Firestore, and described the current backup as Firestore collections. The Supabase restore section said the dangerous path required `--confirm` at lines 339–341; `scripts/restore-supabase.js` accepts `--apply` (lines 11–14, 180, 204–205). The guide said restore calls `save_league_state(p_data)` at lines 237–240, but the restore implementation sends the CAS argument `p_expected_updated_at` in [scripts/restore-supabase.js](scripts/restore-supabase.js#L425) and invokes that path at line 712. The live one-argument overload is not executable by `authenticated`; the current CAS overload is.
- **Potential impact:** An operator following this guide may select a legacy Firestore backup instead of the current Supabase backup, misunderstand whether restore is a dry run, or expect the wrong RPC contract. This is a recovery risk for a guide modified as part of the migration.
- **Resolution:** The guide correction was committed on this branch in `f379381` (`docs: correct Supabase backup and restore guide`). B1 remains recorded here as the original finding; the current branch version of `BACKUP_RESTORE.md` has been corrected.
- **Original recommended action (completed):** Separate the Supabase and legacy Firestore archive procedures, remove the obsolete Admin Firestore flow, correct the Supabase restore flag and CAS behavior, and label the legacy CLI commands and their data scope accurately. No production restore or migration action was recommended or performed.

#### B2. Supabase Third-Party Auth project configuration and Firebase identity mapping — verified on draftp-dev

- **Files / lines:** [js/supabase-config.js](js/supabase-config.js#L41), lines 41–65; [js/admin/auth-boundary.js](js/admin/auth-boundary.js#L25), lines 25–33; database function `private.current_admin_user_id()` (definition inspected read-only).
- **Dashboard evidence:** The supplied Supabase Dashboard screenshot verification shows the Firebase Third-Party Auth provider enabled for `draftp-dev`, with Firebase project ID `nbadraftpick`. The development project is `xrorluukmizmhizftjwx` at `https://xrorluukmizmhizftjwx.supabase.co`.
- **Application evidence:** `js/supabase-config.js` obtains the current Firebase user's ID token through the Supabase client's `accessToken` callback. The configured Firebase project ID matches `nbadraftpick`. No token, API key, password, or unnecessary user identifier is recorded here.
- **Live development smoke test:** A separate Supabase client targeted only `draftp-dev`; it did not use the application's production Supabase client. With the Firebase session detected, the read-only call to `public.get_my_admin_role()` succeeded. Supabase accepted the Firebase JWT, and the RPC resolved the mapped account to role `superadmin`, active `true`.
- **Authorization boundary:** This establishes Third-Party Auth acceptance and successful self-role resolution in the development project. No commissioner write RPC was called, so the test does not establish authorization for a commissioner mutation path. Production Third-Party Auth was neither tested nor modified.
- **Potential impact:** No B2 configuration or identity-mapping blocker remains for the verified development project. Production provider configuration and commissioner write-RPC authorization were outside this smoke test and remain unverified by it.
- **Status:** Verified for the stated development read path. No Firebase Auth or Supabase Third-Party Auth setting was changed.

### High severity

_No other high-severity application-code finding was established by the read-only evidence._

### Product-rule history verified

#### RED/YELLOW swap tests reflect the approved unrestricted-swap rule

- **Historical source:** Commit `e090517` (“Unrestrict swap validation”) removed RED/YELLOW classification matching from both normal and Joker swap validation. Classification derivation remained available for display and history; it was no longer a same-class replacement requirement.
- **Test change:** Commit `8760291` replaced the former rejection assertions for RED-to-unclassified and YELLOW-to-RED swaps with successful `commitSwap()` assertions. Its PINK/Joker case also verifies that the player still displays as PINK while a classification mismatch is accepted. This matches `e090517`; the old rejection expectations contradicted that change.
- **Meaningful coverage retained:** Tests 26/27 verify original draft records remain intact and drafted players remain reserved; test 31 guards the classification-source mechanism; test 32 covers the Joker/PINK overlay; tests 28/29 cover the permitted mismatch. `tests_f6/swap_pool_eligibility_test.js` separately exercises the current rating-cap, minimum-rating, and season-day validations.
- **Pool-reservation history:** `b60ad2c` removed the UI same-position filter and explicitly left the data-layer eligibility list unchanged; its comment describes previously swapped-out, unowned players as eligible again. The reservation rule came later in `cf429ba` on the current base, which excludes every historical draft pick but allows un-drafted manual signings to return after removal. Thus `b60ad2c` is not evidence for reservation, but the current base implementation and the owner’s PR discussion establish that later policy. The earlier PR comment’s attribution to `b60ad2c` was inaccurate.
- **Conclusion:** The RED/YELLOW mismatch updates reflect the product decision in `e090517` and preserve classification-history and swap-validation coverage. They do not remove a current classification-match safeguard.

### Medium severity

#### M1. Public canonical state read — accepted owner-confirmed design decision

- **Files / lines:** [supabase/migrations/20261003120000_phase9_1_league_state_storage.sql](supabase/migrations/20261003120000_phase9_1_league_state_storage.sql#L39), lines 39–48; [js/supabase-sync.js](js/supabase-sync.js#L154), lines 154–168; [index.html](index.html#L125), lines 125–127; [js/data.js](js/data.js#L5634), line 5634.
- **Evidence:** The live `league_state` SELECT policy allows `anon` and `authenticated` to read the row. The public page initializes `SupabaseSync`, whose query selects the full `data` JSON value. The production row contents were deliberately not inspected.
- **Owner decision:** The owner confirms that all non-financial fields in the canonical league state are intended to be publicly readable. Financial records remain explicitly out of scope for this review, as previously agreed.
- **Assessment:** The SELECT policy and full-JSON response mean the canonical payload is publicly readable. This is an accepted design decision for the stated non-financial fields, not an unresolved merge blocker. This owner confirmation is a product decision, not an independently verified privacy audit of production row contents; those contents were not inspected.
- **Recommended action:** No merge action is required for M1 under the owner-confirmed decision. Any future field-level privacy review would be separate and must not infer production row contents from this assessment.

#### M2. Current PR description was stale relative to the branch test report — resolved

- **Location:** GitHub PR #20 description (PR metadata; no repository line number).
- **Evidence:** The PR description links GitHub Actions run #10 and reports 52 PASS, 0 FAIL on head `575888a2a1e536bdde5aeca691cdb150155bed70`; it distinguishes the local run from historical 42-suite evidence.
- **Status:** Resolved by updating the PR description.

#### M3. 52-suite verification completed locally and on the published PR head

- **Local evidence:** All 52 workflow commands were independently invoked as separate sequential Node processes on the local working tree: 52 PASS, 0 FAIL, 0 BLOCKED. The current run is summarized in [PR20_TEST_VERIFICATION.md](PR20_TEST_VERIFICATION.md); [PR20_TEST_VERIFICATION.json](PR20_TEST_VERIFICATION.json) records the earlier historical 42-suite run and is not evidence for the current 52-suite execution.
- **Published CI evidence:** GitHub Actions run [#10](https://github.com/exd07761/nbadraftpick/actions/runs/49065634068) completed successfully on published head `575888a2a1e536bdde5aeca691cdb150155bed70`; its log confirms 52 passed, 0 failed, total 52.
- **Historical distinction:** Earlier evidence (11 individual reports and 31 aggregate-only reports) remains historical and separate from both current local results and the published Actions run.
- **Limitations:** These are mocked/in-memory feature and adapter tests, not live database or browser security verification. They do not establish production Auth configuration or commissioner write-RPC behavior.
- **Status:** Resolved for the 52-suite verification requirement.

### Low severity

#### L1. Supabase-backed NBA2K comments described retired Firestore runtime behavior — resolved

- **Files / lines:** [js/admin/nba2k-database.js](js/admin/nba2k-database.js#L18), lines 18–86 and 1462–1481; [js/views/nba2k27.js](js/views/nba2k27.js#L23), lines 23–33, 70–84, 138–145.
- **Evidence:** The stale present-tense descriptions of Firestore reads, rules, synchronization, and deletes have been corrected or explicitly labeled as historical. Current reads use Supabase query/read modules; admin mutations use Supabase RPCs. No executable application code was changed.
- **Status:** Resolved by comment-only edits. Historical Firestore descriptions remain identified as historical context.

### Informational

#### I1. Migration history is not reconciled

- **File / lines:** [SUPABASE_MIGRATION_RECONCILIATION.md](SUPABASE_MIGRATION_RECONCILIATION.md#L9), lines 9–24, 62–74, and 130–143.
- **Evidence:** The read-only audit records 15 local SQL files, 69 active production ledger entries, 8 exact version/name matches without deployed-body checksums, 7 local-only versions, 61 deployed-only versions with unverified SQL, a duplicate Phase 6.09 name, and an inactive development project whose ledger listing timed out.
- **Potential impact:** Exact deployed SQL provenance and historical replay/recovery are not established. The PR contains no migration SQL changes, so this limitation does not by itself show that the application diff is unsafe to merge; it does block treating the migration history as reconciled or performing replay/repair/reset work.
- **Authorization boundary:** This review does not authorize migration replay, reset, repair, or production migration-ledger changes.
- **Recommended action:** Keep migration recovery/reconciliation separate. Obtain authoritative SQL and provenance before any separately authorized migration operation. Do not modify the production ledger based on filenames or catalog resemblance.

## C. Security assessment

### Authentication and identity bridge

- Firebase Auth remains loaded on the admin page; the public page does not load Firebase Auth. The public-safe Supabase client checks for the Firebase global before requesting a token.
- The Supabase client’s `accessToken` callback forwards the current Firebase ID token. The auth-boundary comments accurately state that the browser guard is a UX guard, not authorization.
- Read-only production catalog inspection confirmed the current identity mapping function checks the Firebase issuer/audience and maps the token subject to the private Firebase UID map. The role resolver checks an active mapped `admin_users` record, and `require_commissioner()` requires the `superadmin` role.
- The supplied Supabase Dashboard screenshot verification confirms the Firebase Third-Party Auth provider is enabled on `draftp-dev` for Firebase project `nbadraftpick`. The supplied live smoke-test result confirms the Firebase JWT was accepted for the self-scoped `public.get_my_admin_role()` read, resolving an active `superadmin` role. This does not establish commissioner write-RPC authorization, and production Third-Party Auth was not tested or modified.

### RLS, grants, and RPC boundary

- Read-only catalog queries found RLS enabled on all 23 public tables, 21 policies, and zero direct INSERT/UPDATE/DELETE privileges for `anon` or `authenticated` on public base tables. The observed application-table policies are read policies.
- The canonical state and NBA2K writes use SECURITY DEFINER RPCs. The inspected `save_league_state(jsonb,timestamptz)` checks `require_commissioner()`, validates object input, compares the expected timestamp, and raises SQLSTATE `PT409` when the row version is stale. Anonymous execution is denied; authenticated execution is granted and still subject to the function’s server-side role check.
- `initialize_league_state(jsonb)` and the selected NBA2K write RPCs likewise invoke the commissioner guard. No direct browser table write call or executable Firestore call was found in the searched application JavaScript.
- The AuthBoundary flag, hidden admin shell, and `requireAuth()` are client-side UX controls. They do not replace RLS or the RPC’s server-side authorization.

### Public read boundary

The whole canonical `league_state/main` JSON document is readable by anonymous clients. That appears consistent with the public app’s current load model, but it is a broad field-level exposure boundary. The private/public classification of all fields cannot be verified without examining production row contents, which this review did not do.

## D. Data-integrity assessment

- `js/data.js` binds `ActiveSync = SupabaseSync`; the prior `FirebaseSync` implementation and adapter switch are removed.
- Initial state reads query `public.league_state` with `id='main'`. Saves go through `save_league_state` with the cached `updated_at` as the expected CAS value.
- The adapter serializes same-tab saves. Stale/uncertain failures block further writes and refresh from the server; Realtime is treated as an invalidation signal, followed by a full row refetch. Updates arriving during writes are deferred or cause queued stale writes to stop.
- Live NBA2K27 player rows are stripped before canonical saves. Draft/roster history remains in the state object and stores player references rather than copying transient live rows; this behavior is covered by the author-reported regression test.
- These conclusions are based on code inspection and reported mocked tests, not an independently executed browser/database workflow. The project Auth setting, actual browser session, and production row data were not used to validate behavior.

## E. Verification record

### 1. Independent execution for this evidence consolidation

All 52 workflow commands passed in independent sequential local execution and in GitHub Actions run #10 on the published PR head. Exact local commands, statuses, and exit codes are summarized in [PR20_TEST_VERIFICATION.md](PR20_TEST_VERIFICATION.md). The JSON artifact preserves the distinct historical 42-suite run. No production write RPC or application save was issued.

### 2. Historical results reported by previous Codex work / branch documentation

The commands and results below are copied from [TEST_FAILURE_CLASSIFICATION.md](TEST_FAILURE_CLASSIFICATION.md#L15) and prior PR comments. These are earlier reported results, distinct from the independent execution above.

| Reported command | Reported result |
|---|---|
| `node tests_p7/p7_test.js` | 18 passed, 0 failed |
| `node tests_p8/p8_test.js` | 40 passed, 0 failed |
| `node tests_p9/p9_test.js` | 35 passed, 0 failed |
| `node tests_p10/p10_test.js` | 35 passed, 0 failed |
| `node tests_p11/p11_test.js` | 39 passed, 0 failed |
| `node tests_p13/p13_test.js` | 28 passed, 0 failed |
| `node tests_p14/p14_test.js` | 12 passed, 0 failed |
| `node tests_phase_d2_manual_edit_modal/phase_d2_manual_edit_modal_test.js` | 12 checks, 0 failed |
| `node tests_players_2k27_only/players_2k27_only_test.js` | 9 checks, 0 failed |
| `node tests_players_2k27_pool_merge/players_2k27_pool_merge_test.js` | 10 checks, 0 failed |
| `node tests_players_browse_unselected/players_browse_unselected_test.js` | 10 checks, 0 failed |
| `node tests_supabase_integration/supabase_data_adapter_integration_test.js` | Reported pass; mocked client, actual adapter/data/router scripts |
| `node tests_supabase_sync/supabase_sync_test.js` | Reported pass; CAS, queueing, Realtime, conflict recovery |
| `node tests_restore_supabase/restore_supabase_test.js` | 41 passed, 0 failed |
| `node tests_public_nba2k27_supabase_reads/public_nba2k27_supabase_reads_test.js` | 16 checks reported passed |
| `node tests_blue_and_classification/blue_and_classification_test.js` | Reported pass, including five updated rule assertions |
| `node tests_boot_live_pool/boot_live_pool_test.js` | 18 passed, 0 failed |
| `node tests_f6/f6_phase6_position_test.js` | 35 passed, 0 failed |
| `node tests_nba2k27_autoseed/nba2k27_autoseed_test.js` | Reported pass; live-pool save isolation regression |
| `node tests_nba2k27_live_pool_scoping/live_pool_scoping_fix_test.js` | Reported pass |
| `node tests_admin_player_db_dedupe/admin_player_db_dedupe_test.js` | Reported pass |
| `node tests_edition_archive/edition_archive_test.js` | Reported pass |

The documented business-logic fixtures are in-memory. The adapter/bootstrap test mocks Supabase. Those suites are not real database/browser integration tests; the separately supplied B2 smoke evidence covers live development JWT acceptance and self-role resolution only, not commissioner write authorization.

### 3. Follow-up evidence supplied for B2

The task owner supplied Dashboard screenshot verification and a live non-production smoke-test result for the B2 update. The record states that the `draftp-dev` Firebase provider is enabled for project `nbadraftpick` and that `public.get_my_admin_role()` accepted the signed-in Firebase identity, returning `superadmin` with `active=true`. This evidence was not independently re-run as part of the original static/production-catalog review. No token or credential is included here. No commissioner write RPC was tested.

### 4. Checks unavailable or not performed

- GitHub Actions run #10 is green for published head `575888a2a1e536bdde5aeca691cdb150155bed70`.
- No production browser sign-in or production Third-Party Auth test was performed. The B2 smoke test used the development project only.
- No real Supabase RPC write was performed; this would cross the review’s production-write boundary.
- No commissioner write-RPC authorization path was exercised by the B2 read-only smoke test.
- No production state rows, including `league_state/main`, were read.
- The inactive development project’s migration ledger was not available per the separate migration audit.
- No attempt was made to replay or compare all migration SQL against the deployed schema.

Read-only review checks actually performed: compared the complete PR diff against its base; inspected relevant changed and surrounding files; searched application JavaScript for Firestore runtime calls; inspected Supabase function definitions, function privileges, table grants, RLS/policy/trigger counts, and relevant `league_state` objects using SELECT/catalog queries. These checks made no data or schema changes.

## F. Migration risks

The branch has a known migration provenance gap: 61 deployed SQL bodies cannot be verified against local source, seven local versions are absent from the active ledger, the Phase 6.09 duplicate-name entry lacks source SQL, and the development ledger could not be inventoried. The migration audit does not assert equivalence or reconcile these versions.

No migration SQL file is changed by the PR diff. The currently deployed catalog contains the CAS state-save routine and the relevant state table/security objects inspected in this review. Therefore the history gap is a material reproducibility and recovery risk, but the available evidence does not establish that it is a blocker to merging this application-only diff. It is a blocker to applying/replaying/repairing migrations or claiming the repository history is reconciled. Verify any other environment against its own deployed RPC/schema state before deploying application code there.

## G. Merge recommendation

The application migration and current regression suite are ready for owner review. This review does not authorize a merge. Remaining decision/check items are:

1. Owner review of the findings and merge recommendation.
2. Confirm any repository-required approvals/checks in GitHub before merge. The connector reports run #10 success and `mergeable=true`, but does not expose branch-protection required-check configuration.

No additional application or migration change is identified as a pre-merge requirement by this review. Migration provenance remains unresolved and separate: this application diff contains no migration SQL change and requires no production migration to merge, but replay, reset, repair, or reconciliation is not authorized here. B2 verifies only the development self-role path; commissioner write-RPC authorization was not exercised. M1 remains an owner-accepted design decision, not a production-row privacy audit.

No merge, deploy, production write, migration change, Auth configuration change, or V2 change was performed by this review.
