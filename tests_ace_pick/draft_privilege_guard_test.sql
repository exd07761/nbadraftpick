-- Run only against a disposable PostgreSQL database after applying
-- 20261201120000_draft_privilege_guard.sql and
-- 20261201154028_allow_test_season_privilege_deletion.sql. The temp table invokes the same
-- trigger function without writing to public.league_state.
BEGIN;
CREATE TEMP TABLE privilege_guard_probe(data jsonb);
CREATE TRIGGER privilege_guard_probe_trigger
BEFORE INSERT OR UPDATE OF data ON privilege_guard_probe
FOR EACH ROW EXECUTE FUNCTION public.guard_draft_privilege_state();
CREATE TRIGGER test_season_probe_trigger
BEFORE INSERT OR UPDATE OF data ON privilege_guard_probe
FOR EACH ROW EXECUTE FUNCTION public.guard_test_season_state();

DO $test$
DECLARE
  v_base jsonb := jsonb_build_object('seasons', jsonb_build_object('legacy',
    jsonb_build_object('playerDraftPicks', (
      SELECT jsonb_agg(jsonb_build_object('pick', n, 'participantId', 'p1', 'playerId', 'legacy-' || n))
      FROM generate_series(1, 1135) n
    ))));
  v_row jsonb;
  v_case record;
BEGIN
  -- A populated historical INSERT is a baseline, not 1,135 new appended picks.
  INSERT INTO privilege_guard_probe(data) VALUES (v_base);

  -- Required top-level JSON values must be present and objects.
  BEGIN
    INSERT INTO privilege_guard_probe(data) VALUES (NULL);
    RAISE EXCEPTION 'expected SQL NULL league data rejection';
  EXCEPTION WHEN check_violation THEN RAISE NOTICE 'PASS SQL NULL league data rejected';
  END;
  BEGIN
    INSERT INTO privilege_guard_probe(data) VALUES ('{"other":true}'::jsonb);
    RAISE EXCEPTION 'expected missing seasons rejection';
  EXCEPTION WHEN check_violation THEN RAISE NOTICE 'PASS missing seasons object rejected';
  END;
  BEGIN
    INSERT INTO privilege_guard_probe(data) VALUES ('{"seasons":null}'::jsonb);
    RAISE EXCEPTION 'expected JSON null seasons rejection';
  EXCEPTION WHEN check_violation THEN RAISE NOTICE 'PASS JSON null seasons rejected';
  END;

  -- Every privilege record must have exactly the four required keys, each
  -- non-null. Include a four-key record where an unrelated key replaces one.
  FOR v_case IN
    SELECT key, value FROM jsonb_each(jsonb_build_object(
      'missing type', jsonb_build_object('status','available','source','direct','history','[]'::jsonb),
      'missing status', jsonb_build_object('type','joker','source','direct','history','[]'::jsonb),
      'missing source', jsonb_build_object('type','joker','status','available','history','[]'::jsonb),
      'missing history', jsonb_build_object('type','joker','status','available','source','direct'),
      'malformed four-key record', jsonb_build_object('type','joker','status','available','source','direct','unexpected',true)
    ))
  LOOP
    BEGIN
      INSERT INTO privilege_guard_probe(data) VALUES (jsonb_build_object('seasons',jsonb_build_object('s',
        jsonb_build_object('playerDraftPicks','[]'::jsonb,'draftPrivileges',jsonb_build_object('p1',v_case.value)))));
      RAISE EXCEPTION 'expected privilege record rejection: %', v_case.key;
    EXCEPTION WHEN check_violation THEN
      RAISE NOTICE 'PASS privilege record rejected: %', v_case.key;
    END;
  END LOOP;

  -- Direct Ace assignment without a pick must fail, even on baseline INSERT.
  BEGIN
    INSERT INTO privilege_guard_probe(data) VALUES (jsonb_build_object('seasons', jsonb_build_object('s',
      jsonb_build_object('playerDraftPicks', '[]'::jsonb, 'draftPrivileges', jsonb_build_object('p1',
        jsonb_build_object('type','ace','status','available','source','direct','history',
          jsonb_build_array(jsonb_build_object('type','assigned','privilege','ace'))))))));
    RAISE EXCEPTION 'expected direct Ace assignment rejection';
  EXCEPTION WHEN check_violation THEN NULL;
  END;

  -- Establish a valid assigned Joker, then attempt consumption without a pick.
  v_row := jsonb_build_object('seasons', jsonb_build_object('s', jsonb_build_object(
    'playerDraftPicks','[]'::jsonb,
    'draftPrivileges',jsonb_build_object('p1',jsonb_build_object('type','joker','status','available','source','direct','history',
      jsonb_build_array(jsonb_build_object('type','assigned','privilege','joker')))) )));
  INSERT INTO privilege_guard_probe(data) VALUES (v_row);
  BEGIN
    UPDATE privilege_guard_probe SET data = jsonb_set(data,
      '{seasons,s,draftPrivileges,p1}',
      jsonb_build_object('type','joker','status','consumed','source','direct','history',
        jsonb_build_array(jsonb_build_object('type','assigned','privilege','joker'),
          jsonb_build_object('type','used','privilege','joker','pick',1,'playerId','x'))));
    RAISE EXCEPTION 'expected consumption without a pick rejection';
  EXCEPTION WHEN check_violation THEN NULL;
  END;

  -- A real privileged pick can be consumed, but appending a second pick while
  -- the privilege is already consumed must fail.
  v_row := jsonb_set(v_row, '{seasons,s,playerDraftPicks}',
    jsonb_build_array(jsonb_build_object('pick',1,'participantId','p1','playerId','x','isJoker',true,'privilegeType','joker')));
  v_row := jsonb_set(v_row, '{seasons,s,draftPrivileges,p1}',
    jsonb_build_object('type','joker','status','consumed','source','direct','history',
      jsonb_build_array(jsonb_build_object('type','assigned','privilege','joker'),
        jsonb_build_object('type','used','privilege','joker','pick',1,'playerId','x'))));
  UPDATE privilege_guard_probe SET data = v_row WHERE data->'seasons' ? 's';
  BEGIN
    UPDATE privilege_guard_probe SET data = jsonb_set(data,
      '{seasons,s,playerDraftPicks}',
      (data->'seasons'->'s'->'playerDraftPicks') || jsonb_build_array(
        jsonb_build_object('pick',2,'participantId','p1','playerId','y','isJoker',true,'privilegeType','joker')));
    RAISE EXCEPTION 'expected duplicate privilege use rejection';
  EXCEPTION WHEN check_violation THEN NULL;
  END;

  -- Joker -> Ace is valid only through an upgrade event; Ace -> Joker fails.
  UPDATE privilege_guard_probe SET data = jsonb_set(data,
    '{seasons,s,draftPrivileges,p1}',
    jsonb_build_object('type','ace','status','consumed','source','upgraded','history',
      (data->'seasons'->'s'->'draftPrivileges'->'p1'->'history') ||
      jsonb_build_array(jsonb_build_object('type','upgraded','from','joker','to','ace'))))
    WHERE data->'seasons' ? 's';
  BEGIN
    UPDATE privilege_guard_probe SET data = jsonb_set(data,
      '{seasons,s,draftPrivileges,p1,type}', '"joker"'::jsonb)
      WHERE data->'seasons' ? 's';
    RAISE EXCEPTION 'expected invalid downgrade rejection';
  EXCEPTION WHEN check_violation THEN NULL;
  END;

  -- Matching latest-pick undo with an explicit event restores availability.
  UPDATE privilege_guard_probe SET data = jsonb_set(data, '{seasons,s}',
    jsonb_set(
      jsonb_set(data->'seasons'->'s', '{playerDraftPicks}', '[]'::jsonb),
      '{draftPrivileges,p1}',
      jsonb_build_object('type','ace','status','available','source','upgraded','history',
        (data->'seasons'->'s'->'draftPrivileges'->'p1'->'history') ||
        jsonb_build_array(jsonb_build_object('type','undone','privilege','joker','pick',1,'playerId','x')))))
    WHERE data->'seasons' ? 's';
END
$test$;

-- Test-season deletion is permitted only when the persisted OLD document
-- already carries isTestSeason=true. Privilege rows are nested inside each
-- season, and the single league_state update removes them atomically.
DO $test_season_delete$
DECLARE
  v_joker jsonb := jsonb_build_object(
    'type','joker','status','available','source','direct',
    'history',jsonb_build_array(jsonb_build_object(
      'type','assigned','privilege','joker','source','direct','status','available')));
  v_ace jsonb := jsonb_build_object(
    'type','ace','status','consumed','source','direct',
    'history',jsonb_build_array(
      jsonb_build_object('type','assigned','privilege','ace','source','direct','status','available'),
      jsonb_build_object('type','used','privilege','ace','pick','1','playerId','p_ace')));
  v_ace_pick jsonb := jsonb_build_array(jsonb_build_object(
    'pick',1,'participantId','p_ace','playerId','p_ace','privilegeType','ace'));
  v_row jsonb;
  v_deleted jsonb;
  v_name text;
  v_privileges jsonb;
  v_picks jsonb;
BEGIN
  FOR v_name, v_privileges, v_picks IN
    SELECT * FROM (VALUES
      ('no privilege history', '{}'::jsonb, '[]'::jsonb),
      ('Ace privilege history', jsonb_build_object('p_ace',v_ace), v_ace_pick),
      ('Joker privilege history', jsonb_build_object('p_joker',v_joker), '[]'::jsonb),
      ('Ace and Joker history', jsonb_build_object('p_ace',v_ace,'p_joker',v_joker), v_ace_pick)
    ) AS cases(case_name, privilege_rows, draft_picks)
  LOOP
    v_row := jsonb_build_object(
      'seasons', jsonb_build_object(
        'test', jsonb_build_object('isTestSeason',true,'playerDraftPicks',v_picks,'draftPrivileges',v_privileges),
        'other', jsonb_build_object('playerDraftPicks','[]'::jsonb,'draftPrivileges',jsonb_build_object('p_keep',v_joker))
      ),
      'players', jsonb_build_object(
        'p_test',jsonb_build_object('id','p_test','seasonId','test'),
        'p_other',jsonb_build_object('id','p_other','seasonId','other')
      ),
      'settings',jsonb_build_object('currentSeasonId','other','keep',true)
    );
    INSERT INTO privilege_guard_probe(data) VALUES (v_row);
    v_deleted := jsonb_set(v_row, '{seasons}', (v_row->'seasons') - 'test'::text);
    v_deleted := jsonb_set(v_deleted, '{players}', (v_deleted->'players') - 'p_test'::text);
    UPDATE privilege_guard_probe SET data = v_deleted WHERE data = v_row;
    IF NOT FOUND THEN RAISE EXCEPTION 'test season deletion did not update the probe: %', v_name; END IF;
    IF EXISTS (SELECT 1 FROM privilege_guard_probe WHERE data->'seasons' ? 'test') THEN
      RAISE EXCEPTION 'test season with % was not removed', v_name;
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM privilege_guard_probe
       WHERE data->'seasons'->'other' = v_row->'seasons'->'other'
         AND data->'players' = v_deleted->'players'
         AND data->'settings' = v_row->'settings'
    ) THEN
      RAISE EXCEPTION 'test season deletion changed other-season or unrelated data: %', v_name;
    END IF;
    DELETE FROM privilege_guard_probe WHERE data = v_deleted;
    RAISE NOTICE 'PASS test season deletion with %', v_name;
  END LOOP;

  -- An ordinary save cannot reclassify an existing season. A deletion save
  -- then remains rejected because its OLD persisted marker is absent. Since
  -- save_league_state accepts a final full document, a deleted season cannot
  -- carry an in-document marker in that same request.
  v_row := jsonb_build_object(
    'seasons', jsonb_build_object(
      'real', jsonb_build_object('playerDraftPicks','[]'::jsonb,'draftPrivileges',jsonb_build_object('p1',v_joker)),
      'other', jsonb_build_object('playerDraftPicks','[]'::jsonb)
    ),
    'players',jsonb_build_object('p_real',jsonb_build_object('id','p_real','seasonId','real')),
    'settings',jsonb_build_object('currentSeasonId','real')
  );
  INSERT INTO privilege_guard_probe(data) VALUES (v_row);
  v_deleted := jsonb_set(v_row, '{seasons,real,isTestSeason}', 'true'::jsonb);
  BEGIN
    UPDATE privilege_guard_probe SET data = v_deleted WHERE data = v_row;
    RAISE EXCEPTION 'expected existing real-season reclassification rejection';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  v_deleted := jsonb_set(v_row, '{seasons}', (v_row->'seasons') - 'real'::text);
  v_deleted := jsonb_set(v_deleted, '{players}', (v_deleted->'players') - 'p_real'::text);
  BEGIN
    UPDATE privilege_guard_probe SET data = v_deleted WHERE data = v_row;
    RAISE EXCEPTION 'expected same-request test marking/deletion rejection';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  IF NOT EXISTS (SELECT 1 FROM privilege_guard_probe WHERE data = v_row) THEN
    RAISE EXCEPTION 'reclassification/deletion rejection changed persisted state';
  END IF;
  DELETE FROM privilege_guard_probe WHERE data = v_row;

  -- Existing unmarked seasons stay unmarked across unrelated full-document
  -- updates, and an existing true marker cannot be removed or downgraded.
  v_row := jsonb_build_object(
    'seasons', jsonb_build_object(
      'legacy', jsonb_build_object('playerDraftPicks','[]'::jsonb),
      'test', jsonb_build_object('isTestSeason',true,'playerDraftPicks','[]'::jsonb)
    ),
    'settings',jsonb_build_object('keep',true)
  );
  INSERT INTO privilege_guard_probe(data) VALUES (v_row);
  v_deleted := jsonb_set(v_row, '{settings,keep}', 'false'::jsonb);
  UPDATE privilege_guard_probe SET data = v_deleted WHERE data = v_row;
  IF (SELECT data->'seasons'->'legacy' ? 'isTestSeason' FROM privilege_guard_probe WHERE data = v_deleted)
     OR (SELECT data->'seasons'->'test'->'isTestSeason' IS DISTINCT FROM 'true'::jsonb
         FROM privilege_guard_probe WHERE data = v_deleted) THEN
    RAISE EXCEPTION 'unrelated update changed test-season classifications';
  END IF;
  v_row := v_deleted;
  v_deleted := jsonb_set(v_row, '{seasons,test}',
    (v_row->'seasons'->'test') - 'isTestSeason');
  BEGIN
    UPDATE privilege_guard_probe SET data = v_deleted WHERE data = v_row;
    RAISE EXCEPTION 'expected persisted test-season marker removal rejection';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  IF NOT EXISTS (SELECT 1 FROM privilege_guard_probe WHERE data = v_row) THEN
    RAISE EXCEPTION 'test-season marker removal rejection changed persisted state';
  END IF;
  DELETE FROM privilege_guard_probe WHERE data = v_row;

  -- A real season with privilege history is still protected. The rejected
  -- update also attempts player cleanup; the statement must roll back both.
  v_row := jsonb_build_object(
    'seasons', jsonb_build_object(
      'real', jsonb_build_object('playerDraftPicks','[]'::jsonb,'draftPrivileges',jsonb_build_object('p1',v_joker)),
      'other', jsonb_build_object('playerDraftPicks','[]'::jsonb,'draftPrivileges',jsonb_build_object('p_keep',v_joker))
    ),
    'players',jsonb_build_object('p_real',jsonb_build_object('id','p_real','seasonId','real')),
    'settings',jsonb_build_object('currentSeasonId','real')
  );
  INSERT INTO privilege_guard_probe(data) VALUES (v_row);
  v_deleted := jsonb_set(v_row, '{seasons}', (v_row->'seasons') - 'real'::text);
  v_deleted := jsonb_set(v_deleted, '{players}', (v_deleted->'players') - 'p_real'::text);
  BEGIN
    UPDATE privilege_guard_probe SET data = v_deleted WHERE data = v_row;
    RAISE EXCEPTION 'expected real season with privilege history rejection';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;
  IF NOT EXISTS (SELECT 1 FROM privilege_guard_probe WHERE data = v_row) THEN
    RAISE EXCEPTION 'failed real-season deletion did not roll back all JSON changes';
  END IF;
  DELETE FROM privilege_guard_probe WHERE data = v_row;

  -- Even an explicitly test-marked deletion rolls back as a whole if any
  -- other season in the same full-document update violates the guard.
  v_row := jsonb_build_object(
    'seasons', jsonb_build_object(
      'test', jsonb_build_object('isTestSeason',true,'playerDraftPicks','[]'::jsonb,'draftPrivileges',jsonb_build_object('p1',v_joker)),
      'other', jsonb_build_object('playerDraftPicks','[]'::jsonb,'draftPrivileges',jsonb_build_object('p_keep',v_joker))
    ),
    'players',jsonb_build_object('p_test',jsonb_build_object('id','p_test','seasonId','test')),
    'settings',jsonb_build_object('currentSeasonId','test')
  );
  INSERT INTO privilege_guard_probe(data) VALUES (v_row);
  v_deleted := jsonb_set(v_row, '{seasons}',
    jsonb_set((v_row->'seasons') - 'test'::text, '{other,playerDraftPicks}', '{}'::jsonb));
  v_deleted := jsonb_set(v_deleted, '{players}', (v_deleted->'players') - 'p_test'::text);
  BEGIN
    UPDATE privilege_guard_probe SET data = v_deleted WHERE data = v_row;
    RAISE EXCEPTION 'expected unrelated-season validation rejection';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;
  IF NOT EXISTS (SELECT 1 FROM privilege_guard_probe WHERE data = v_row) THEN
    RAISE EXCEPTION 'failed test-season deletion did not roll back scoped cleanup';
  END IF;
END
$test_season_delete$;
ROLLBACK;
