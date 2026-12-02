-- Run in a disposable Supabase/PostgreSQL database only after installing the
-- application's actual CAS overload. The overload is not defined by the
-- checked-in migrations in this repository.
\set ON_ERROR_STOP on
BEGIN;

DO $verify_cas_definition$
DECLARE
  v_signature regprocedure := to_regprocedure('public.save_league_state(jsonb,timestamp with time zone)');
  v_definition text;
BEGIN
  IF v_signature IS NULL THEN
    RAISE EXCEPTION 'required deployed overload public.save_league_state(jsonb,timestamptz) is missing';
  END IF;
  SELECT pg_get_functiondef(v_signature::oid) INTO v_definition;
  IF position('require_commissioner' IN lower(v_definition)) = 0 THEN
    RAISE EXCEPTION 'CAS overload does not call require_commissioner()';
  END IF;
  IF NOT has_function_privilege('authenticated', v_signature, 'EXECUTE') THEN
    RAISE EXCEPTION 'authenticated role cannot reach the CAS RPC for an authorization check';
  END IF;
END
$verify_cas_definition$;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims',
  '{"role":"authenticated","sub":"00000000-0000-0000-0000-000000000001"}', true);
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true);
DO $reject_noncommissioner$
DECLARE
  v_state text;
BEGIN
  BEGIN
    PERFORM public.save_league_state(
      '{"seasons":{}}'::jsonb,
      '-infinity'::timestamptz
    );
    RAISE EXCEPTION 'unauthorized CAS save unexpectedly succeeded';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE;
    IF v_state <> '42501' THEN
      RAISE EXCEPTION 'unauthorized CAS save failed with %, expected 42501', v_state;
    END IF;
    RAISE NOTICE 'PASS unauthorized CAS request rejected by database authorization';
  END;
END
$reject_noncommissioner$;

ROLLBACK;
