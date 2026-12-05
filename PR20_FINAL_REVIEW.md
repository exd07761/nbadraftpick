# PR #20 — Final Read-Only Readiness Review

**Repository:** `exd07761/nbadraftpick`
**PR:** [#20](https://github.com/exd07761/nbadraftpick/pull/20)
**Issue:** [#23](https://github.com/exd07761/nbadraftpick/issues/23)
**Branch reviewed:** `migration/finish-supabase-runtime`
**Code head reviewed:** `96059b42d777501a136f55d848834d15c4ee49ee`
**Base:** `main` at `e9163b10201b8e2103c1bcdfae2017a1e4c1f4d8`
**Review mode:** static repository review plus read-only production catalog inspection. No application data was queried.

## A. Executive verdict

# NOT READY

The core browser runtime is wired to Supabase and retains Firebase Auth as the identity provider. Static inspection and current catalog evidence support the intended server-side commissioner checks and CAS save path. No browser Firestore data adapter or runtime Firestore call remains.

Before merge, correct the changed backup/restore guide: it contains contradictory Firestore-era instructions, a restore flag the Supabase restore tool does not accept, and an obsolete state-save RPC signature. Also obtain read-only confirmation of the Supabase Third-Party Auth project setting and a safe signed-in admin smoke check; the available tools exposed application code and database catalog definitions, not the project Auth configuration. The migration provenance gap remains explicitly unresolved and must not be treated as reconciled.

## B. Findings

### Blockers

#### B1. Backup/restore runbook gives obsolete and contradictory recovery instructions

- **Files / lines:** [BACKUP_RESTORE.md](/C:/Users/Jordan%20Fang/source/repos/nbadraftpick/BACKUP_RESTORE.md:50), lines 50–73, 237–243, 271–279, 339–348.
- **Evidence:** The document’s introduction says the Admin backup is Supabase, but later headings and procedures describe the current Admin button as “Download Full Firestore JSON,” say it reads Firestore, and describe the current backup as Firestore collections. The Supabase restore section says the dangerous path requires `--confirm` at lines 339–341; `scripts/restore-supabase.js` accepts `--apply` (lines 11–14, 180, 204–205). The guide says restore calls `save_league_state(p_data)` at lines 237–240, but the current restore implementation sends the CAS argument `p_expected_updated_at` in [scripts/restore-supabase.js](/C:/Users/Jordan%20Fang/source/repos/nbadraftpick/scripts/restore-supabase.js:425) and invokes that path at line 712. The live one-argument overload is not executable by `authenticated`; the current CAS overload is.
- **Potential impact:** An operator following this guide may select a legacy Firestore backup instead of the current Supabase backup, misunderstand whether restore is a dry run, or expect the wrong RPC contract. This is a recovery risk for a guide modified as part of the migration.
- **Recommended action:** Before merge, revise the guide so the Supabase and legacy Firestore archive procedures are clearly separated. Remove the obsolete Admin Firestore flow, correct the Supabase restore flag and CAS behavior, and label the legacy CLI commands and their data scope accurately. No production restore or migration action is recommended.

#### B2. Supabase Third-Party Auth project configuration was not verifiable in this review

- **Files / lines:** [js/supabase-config.js](/C:/Users/Jordan%20Fang/source/repos/nbadraftpick/js/supabase-config.js:41), lines 41–65; [js/admin/auth-boundary.js](/C:/Users/Jordan%20Fang/source/repos/nbadraftpick/js/admin/auth-boundary.js:25), lines 25–33; database function `private.current_admin_user_id()` (definition inspected read-only).
- **Evidence:** The client supplies the current Firebase ID token through `user.getIdToken(false)`. The live identity-mapping function checks issuer `https://securetoken.google.com/nbadraftpick` and audience `nbadraftpick`, then maps the Firebase `sub` through `private.firebase_admin_uid_map`. `require_commissioner()` requires an active `superadmin` role for browser RPC writes. However, the available read-only tools did not expose the Supabase Auth Third-Party Auth configuration setting itself. The committed adapter test uses a mocked client/token path and is not a real sign-in against the project.
- **Potential impact:** If the Supabase Auth provider configuration no longer trusts the matching Firebase issuer/audience, Firebase login can succeed while authenticated Supabase RPCs fail. The database-side role checks do not establish that the external token-provider setting is configured correctly.
- **Recommended action:** Confirm the existing project Auth configuration through an authorized read-only settings view and perform a non-production signed-in admin smoke check. Do not change Firebase Auth or Third-Party Auth settings as part of this review.

### High severity

_No other high-severity application-code finding was established by the read-only evidence._

### Medium severity

#### M1. Public clients receive the complete canonical state object

- **Files / lines:** [supabase/migrations/20261003120000_phase9_1_league_state_storage.sql](/C:/Users/Jordan%20Fang/source/repos/nbadraftpick/supabase/migrations/20261003120000_phase9_1_league_state_storage.sql:39), lines 39–48; [js/supabase-sync.js](/C:/Users/Jordan%20Fang/source/repos/nbadraftpick/js/supabase-sync.js:154), lines 154–168; [index.html](/C:/Users/Jordan%20Fang/source/repos/nbadraftpick/index.html:125), lines 125–127; [js/data.js](/C:/Users/Jordan%20Fang/source/repos/nbadraftpick/js/data.js:5634), line 5634.
- **Evidence:** The live `league_state` SELECT policy allows `anon` and `authenticated` to read the row. The public page initializes `SupabaseSync`, whose query selects the full `data` JSON value. The application data model also contains season financial transaction/payment records. The production row contents were deliberately not inspected.
- **Potential impact:** Any fields present in `league_state/main.data`, including financial history if stored there, are readable to anonymous clients. Hiding a field from a public view does not make that field private once the whole JSON value is returned.
- **Recommended action:** Confirm and document that the complete canonical payload is intended for public read. If any fields are private, track a separate access-boundary/schema task to expose only public data; do not inspect or change production row data under this review.

#### M2. Current PR description is stale relative to the branch test report

- **Location:** GitHub PR #20 description (PR metadata; no repository line number).
- **Evidence:** The description still says the broad legacy sweep has 49 failing files and that the PR does not rewrite the legacy suites. The branch’s [TEST_FAILURE_CLASSIFICATION.md](/C:/Users/Jordan%20Fang/source/repos/nbadraftpick/TEST_FAILURE_CLASSIFICATION.md:5), lines 5–13, now claims all 42 suites pass; lines 15–31 list the latest 11 suite results.
- **Potential impact:** Reviewers see an outdated test status and cannot tell from the PR summary that the later ports were completed.
- **Recommended action:** Refresh the PR description after the verification evidence is reviewed. The PR description was not edited as part of this documentation-only task.

#### M3. Aggregate “42 of 42 pass” claim lacks a complete per-suite record in the current classification file

- **File / lines:** [TEST_FAILURE_CLASSIFICATION.md](/C:/Users/Jordan%20Fang/source/repos/nbadraftpick/TEST_FAILURE_CLASSIFICATION.md:5), lines 5–8, and lines 15–48.
- **Evidence:** The file states 42/42 pass, but the exact suite/command/count table at lines 15–31 covers only the 11 suites in the latest porting phase. The remaining verification table is a selection of focused runs, not a 42-row inventory. Earlier PR comments give historical summaries, but this report does not provide one exact command and result for every one of the 42 suites.
- **Potential impact:** A reviewer cannot reproduce or independently audit the aggregate 42/42 claim from this file alone.
- **Recommended action:** Preserve the assertions and test coverage; add the missing suite-by-suite command/result evidence or link the immutable CI/workflow run that records the full sweep.

### Low severity

#### L1. Supabase-backed NBA2K modules retain comments that describe retired Firestore behavior

- **Files / lines:** [js/admin/nba2k-database.js](/C:/Users/Jordan%20Fang/source/repos/nbadraftpick/js/admin/nba2k-database.js:18), lines 18–86 and 1462–1481; [js/views/nba2k27.js](/C:/Users/Jordan%20Fang/source/repos/nbadraftpick/js/views/nba2k27.js:23), lines 23–33, 70–84, 138–145.
- **Evidence:** These comments still say Firestore is the only player data source, describe Firestore rules as current access control, and describe a Firestore delete call. The corresponding current code paths use Supabase reads/RPCs; the matches found are comments, not executable Firestore calls.
- **Potential impact:** Future maintainers may misunderstand the data source and security boundary or reintroduce retired SDK assumptions.
- **Recommended action:** Update these comments in a separate focused cleanup. No runtime Firestore dependency was found.

### Informational

#### I1. Migration history is not reconciled

- **File / lines:** [SUPABASE_MIGRATION_RECONCILIATION.md](/C:/Users/Jordan%20Fang/source/repos/nbadraftpick/SUPABASE_MIGRATION_RECONCILIATION.md:9), lines 9–24, 62–74, and 130–143.
- **Evidence:** The read-only audit records 15 local SQL files, 69 active production ledger entries, 8 exact version/name matches without deployed-body checksums, 7 local-only versions, 61 deployed-only versions with unverified SQL, a duplicate Phase 6.09 name, and an inactive development project whose ledger listing timed out.
- **Potential impact:** Exact deployed SQL provenance and historical replay/recovery are not established. The PR contains no migration SQL changes, so this limitation does not by itself show that the application diff is unsafe to merge; it does block treating the migration history as reconciled or performing replay/repair/reset work.
- **Recommended action:** Keep migration recovery/reconciliation separate. Obtain authoritative SQL and provenance before any migration operation. Do not modify the production ledger based on filenames or catalog resemblance.

## C. Security assessment

### Authentication and identity bridge

- Firebase Auth remains loaded on the admin page; the public page does not load Firebase Auth. The public-safe Supabase client checks for the Firebase global before requesting a token.
- The Supabase client’s `accessToken` callback forwards the current Firebase ID token. The auth-boundary comments accurately state that the browser guard is a UX guard, not authorization.
- Read-only production catalog inspection confirmed the current identity mapping function checks the Firebase issuer/audience and maps the token subject to the private Firebase UID map. The role resolver checks an active mapped `admin_users` record, and `require_commissioner()` requires the `superadmin` role.
- Supabase Third-Party Auth provider settings could not be inspected through available project tools. The code and database mapping are consistent with the expected bridge, but this setting remains an unverified external dependency.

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

### 1. Tests personally executed during this review

**None.** No application test suite was run. This review was scoped read-only; no production write RPC or application save was issued.

### 2. Tests reported by previous Codex work / branch documentation, not independently executed here

The commands and results below are copied from the branch’s [TEST_FAILURE_CLASSIFICATION.md](/C:/Users/Jordan%20Fang/source/repos/nbadraftpick/TEST_FAILURE_CLASSIFICATION.md:15) and prior PR comments. They are reported results, not results of this review.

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

The documented business-logic fixtures are in-memory. The adapter/bootstrap test mocks Supabase. These are not real database/browser integration tests and do not validate the live Third-Party Auth project setting or server authorization end-to-end.

### 3. Checks unavailable or not performed

- No tests were personally run and no PR CI status was present in the combined-status response.
- No live browser sign-in or public/admin end-to-end workflow was exercised.
- No real Supabase RPC write was performed; this would cross the review’s production-write boundary.
- The project’s Supabase Auth Third-Party Auth configuration was not exposed to the available read-only inspection tools.
- No production state rows, including `league_state/main`, were read.
- The inactive development project’s migration ledger was not available per the separate migration audit.
- No attempt was made to replay or compare all migration SQL against the deployed schema.

Read-only review checks actually performed: compared the complete PR diff against its base; inspected relevant changed and surrounding files; searched application JavaScript for Firestore runtime calls; inspected Supabase function definitions, function privileges, table grants, RLS/policy/trigger counts, and relevant `league_state` objects using SELECT/catalog queries. These checks made no data or schema changes.

## F. Migration risks

The branch has a known migration provenance gap: 61 deployed SQL bodies cannot be verified against local source, seven local versions are absent from the active ledger, the Phase 6.09 duplicate-name entry lacks source SQL, and the development ledger could not be inventoried. The migration audit does not assert equivalence or reconcile these versions.

No migration SQL file is changed by the PR diff. The currently deployed catalog contains the CAS state-save routine and the relevant state table/security objects inspected in this review. Therefore the history gap is a material reproducibility and recovery risk, but the available evidence does not establish that it is a blocker to merging this application-only diff. It is a blocker to applying/replaying/repairing migrations or claiming the repository history is reconciled. Verify any other environment against its own deployed RPC/schema state before deploying application code there.

## G. Merge recommendation

Keep PR #20 open and unmerged pending these actions:

1. **Before merge:** correct the contradictory backup/restore runbook in a separate documentation change, including the Supabase backup format, `--apply` flag, CAS restore call, and clearly delimited legacy Firestore archive procedures.
2. **Before merge:** verify the existing Supabase Third-Party Auth setting by an authorized read-only route and smoke-test a signed-in admin session in a non-production environment.
3. **Before merge:** make the test evidence auditable: provide a complete 42-suite command/result record or immutable CI evidence; report separate real browser/database integration results if available. Do not treat the reported mocked tests as live security validation.
4. **Before merge:** confirm with the owner that every field in the canonical JSON row is intended to be public, or open a separate field-level privacy task. Do not inspect production row data to settle this under the present constraints.
5. **After the above:** update the PR description to the current test status. Keep the migration reconciliation separate; do not alter production migration history as part of PR #20.

No merge, deploy, production write, migration change, Auth configuration change, or V2 change was performed by this review.
