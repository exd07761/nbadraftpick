-- Enforce immutable test-season classification separately from the existing
-- draft privilege guard. The latter uses the previously persisted OLD marker
-- when deciding whether season-scoped privilege history may be deleted.
CREATE OR REPLACE FUNCTION public.guard_test_season_state()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_season_id text;
  v_old_season jsonb;
  v_new_season jsonb;
BEGIN
  FOR v_season_id IN
    SELECT jsonb_object_keys(NEW.data->'seasons')
  LOOP
    v_new_season := NEW.data->'seasons'->v_season_id;
    IF v_new_season ? 'isTestSeason'
       AND jsonb_typeof(v_new_season->'isTestSeason') IS DISTINCT FROM 'boolean' THEN
      RAISE EXCEPTION 'isTestSeason must be a boolean for season %', v_season_id USING ERRCODE = '23514';
    END IF;

    IF TG_OP = 'UPDATE' AND (OLD.data->'seasons') ? v_season_id THEN
      v_old_season := OLD.data->'seasons'->v_season_id;
      IF v_old_season->'isTestSeason' = 'true'::jsonb
         AND v_new_season->'isTestSeason' IS DISTINCT FROM 'true'::jsonb THEN
        RAISE EXCEPTION 'test-season classification cannot be removed for season %', v_season_id
          USING ERRCODE = '23514';
      END IF;
      IF v_old_season->'isTestSeason' IS DISTINCT FROM 'true'::jsonb
         AND v_new_season->'isTestSeason' = 'true'::jsonb THEN
        RAISE EXCEPTION 'an existing season cannot be reclassified as a test season: %', v_season_id
          USING ERRCODE = '23514';
      END IF;
    END IF;
  END LOOP;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS league_state_guard_test_season ON public.league_state;
CREATE TRIGGER league_state_guard_test_season
BEFORE INSERT OR UPDATE OF data ON public.league_state
FOR EACH ROW EXECUTE FUNCTION public.guard_test_season_state();

REVOKE ALL ON FUNCTION public.guard_test_season_state() FROM PUBLIC, anon, authenticated;
