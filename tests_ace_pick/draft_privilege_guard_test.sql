-- Run only against a disposable PostgreSQL database after applying
-- 20261201120000_draft_privilege_guard.sql. The temp table invokes the same
-- trigger function without writing to public.league_state.
BEGIN;
CREATE TEMP TABLE privilege_guard_probe(data jsonb);
CREATE TRIGGER privilege_guard_probe_trigger
BEFORE INSERT OR UPDATE OF data ON privilege_guard_probe
FOR EACH ROW EXECUTE FUNCTION public.guard_draft_privilege_state();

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
ROLLBACK;
