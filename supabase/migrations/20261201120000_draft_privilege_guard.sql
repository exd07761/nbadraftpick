-- Guard season-scoped Joker/Ace privileges inside league_state.data.
-- The app persists a complete JSON document through both
-- save_league_state(jsonb) and the deployed CAS overload
-- save_league_state(jsonb, timestamptz). Both update this row under
-- require_commissioner(); the row trigger validates state atomically for
-- either RPC without changing their signatures.
--
-- INSERT is a baseline/import operation: historical draft picks are not
-- treated as newly appended picks. Legacy documents without draftPrivileges
-- remain valid, including populated seasons with long pick histories.
CREATE OR REPLACE FUNCTION public.guard_draft_privilege_state()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_season_id text;
  v_participant_id text;
  v_old_season jsonb;
  v_new_season jsonb;
  v_old_record jsonb;
  v_new_record jsonb;
  v_old_history jsonb;
  v_new_history jsonb;
  v_old_len integer;
  v_new_len integer;
  v_old_pick_count integer;
  v_new_pick_count integer;
  v_common_pick_count integer;
  v_i integer;
  v_state_changed boolean;
  v_appended_pick jsonb;
  v_removed_pick jsonb;
  v_pick_privilege text;
  v_pick_participant_id text;
  v_pick_count integer;
  v_prior_privilege_pick_count integer;
  v_active_matching_pick_count integer;
  v_last_event jsonb;
  v_history_append_count integer;
  v_is_baseline boolean;
BEGIN
  IF NEW.data IS NULL OR jsonb_typeof(NEW.data) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'league state data must be a non-null JSON object' USING ERRCODE = '23514';
  END IF;
  IF NEW.data->'seasons' IS NULL
     OR jsonb_typeof(NEW.data->'seasons') IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'league state must contain a non-null seasons object' USING ERRCODE = '23514';
  END IF;

  FOR v_season_id IN
    SELECT jsonb_object_keys(COALESCE(NEW.data->'seasons', '{}'::jsonb))
  LOOP
    v_new_season := NEW.data->'seasons'->v_season_id;
    v_old_season := CASE WHEN TG_OP = 'UPDATE' THEN OLD.data->'seasons'->v_season_id ELSE NULL END;
    v_is_baseline := TG_OP = 'INSERT' OR (TG_OP = 'UPDATE' AND v_old_season IS NULL);
    v_appended_pick := NULL;
    v_removed_pick := NULL;

    IF v_new_season IS NULL OR jsonb_typeof(v_new_season) IS DISTINCT FROM 'object' THEN
      RAISE EXCEPTION 'season % must be an object', v_season_id USING ERRCODE = '23514';
    END IF;
    IF v_new_season ? 'playerDraftPicks'
       AND jsonb_typeof(v_new_season->'playerDraftPicks') IS DISTINCT FROM 'array' THEN
      RAISE EXCEPTION 'playerDraftPicks must be an array for season %', v_season_id USING ERRCODE = '23514';
    END IF;
    IF v_new_season ? 'draftPrivileges'
       AND jsonb_typeof(v_new_season->'draftPrivileges') IS DISTINCT FROM 'object' THEN
      RAISE EXCEPTION 'draftPrivileges must be an object for season %', v_season_id USING ERRCODE = '23514';
    END IF;

    v_old_pick_count := CASE WHEN v_is_baseline THEN 0 ELSE COALESCE(jsonb_array_length(v_old_season->'playerDraftPicks'), 0) END;
    v_new_pick_count := COALESCE(jsonb_array_length(v_new_season->'playerDraftPicks'), 0);
    IF NOT v_is_baseline THEN
      IF abs(v_new_pick_count - v_old_pick_count) > 1 THEN
        RAISE EXCEPTION 'draft history may append or undo one latest pick at a time' USING ERRCODE = '23514';
      END IF;
      v_common_pick_count := LEAST(v_new_pick_count, v_old_pick_count);
      IF v_common_pick_count > 0 THEN
        FOR v_i IN 0..(v_common_pick_count - 1) LOOP
          IF v_new_season->'playerDraftPicks'->v_i IS DISTINCT FROM v_old_season->'playerDraftPicks'->v_i THEN
            RAISE EXCEPTION 'existing draft picks cannot be rewritten' USING ERRCODE = '23514';
          END IF;
        END LOOP;
      END IF;
      IF v_new_pick_count = v_old_pick_count + 1 THEN
        v_appended_pick := v_new_season->'playerDraftPicks'->(v_new_pick_count - 1);
      ELSIF v_old_pick_count = v_new_pick_count + 1 THEN
        v_removed_pick := v_old_season->'playerDraftPicks'->(v_old_pick_count - 1);
      END IF;
    END IF;

    -- Validate existing/current privilege records and require their history
    -- to be append-only. A missing field remains a valid legacy season.
    FOR v_participant_id IN
      SELECT jsonb_object_keys(COALESCE(v_new_season->'draftPrivileges', '{}'::jsonb))
    LOOP
      v_new_record := v_new_season->'draftPrivileges'->v_participant_id;
      v_old_record := CASE WHEN NOT v_is_baseline THEN v_old_season->'draftPrivileges'->v_participant_id ELSE NULL END;
      IF v_new_record IS NULL
         OR jsonb_typeof(v_new_record) IS DISTINCT FROM 'object'
         OR (CASE WHEN jsonb_typeof(v_new_record) = 'object'
                  THEN (SELECT count(*) FROM jsonb_object_keys(v_new_record)) <> 4
                  ELSE false END)
         OR NOT (v_new_record ?& ARRAY['type', 'status', 'source', 'history'])
         OR v_new_record->>'type' IS NULL
         OR v_new_record->>'type' NOT IN ('joker', 'ace')
         OR v_new_record->>'status' IS NULL
         OR v_new_record->>'status' NOT IN ('available', 'consumed')
         OR v_new_record->>'source' IS NULL
         OR v_new_record->>'source' NOT IN ('direct', 'upgraded', 'legacy')
         OR v_new_record->'history' IS NULL
         OR jsonb_typeof(v_new_record->'history') IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION 'invalid draft privilege record for participant %', v_participant_id USING ERRCODE = '23514';
      END IF;

      v_old_history := COALESCE(v_old_record->'history', '[]'::jsonb);
      v_new_history := v_new_record->'history';
      v_old_len := jsonb_array_length(v_old_history);
      v_new_len := jsonb_array_length(v_new_history);
      IF v_new_len < v_old_len THEN
        RAISE EXCEPTION 'draft privilege history cannot be shortened' USING ERRCODE = '23514';
      END IF;
      IF NOT v_is_baseline AND v_old_len > 0 THEN
        FOR v_i IN 0..(v_old_len - 1) LOOP
          IF v_old_history->v_i IS DISTINCT FROM v_new_history->v_i THEN
            RAISE EXCEPTION 'draft privilege history is append-only' USING ERRCODE = '23514';
          END IF;
        END LOOP;
      END IF;
      v_history_append_count := v_new_len - v_old_len;
      v_last_event := CASE WHEN v_new_len > 0 THEN v_new_history->(v_new_len - 1) ELSE NULL END;
      IF v_history_append_count > 0 THEN
        FOR v_i IN v_old_len..(v_new_len - 1) LOOP
          IF v_new_history->v_i->>'type' NOT IN ('assigned', 'used', 'upgraded', 'undone', 'legacy_used') THEN
            RAISE EXCEPTION 'invalid draft privilege history event' USING ERRCODE = '23514';
          END IF;
        END LOOP;
      END IF;

      v_state_changed := v_old_record IS NULL
        OR v_old_record->>'type' IS DISTINCT FROM v_new_record->>'type'
        OR v_old_record->>'status' IS DISTINCT FROM v_new_record->>'status'
        OR v_old_record->>'source' IS DISTINCT FROM v_new_record->>'source';
      IF v_state_changed AND v_history_append_count = 0 THEN
        RAISE EXCEPTION 'draft privilege changes require a history event' USING ERRCODE = '23514';
      END IF;

      -- On updates, only Joker -> Ace with a matching upgrade event is a
      -- valid type transition. Ace can never downgrade.
      IF v_old_record IS NOT NULL AND v_old_record->>'type' IS DISTINCT FROM v_new_record->>'type' THEN
        IF v_old_record->>'type' <> 'joker'
           OR v_new_record->>'type' <> 'ace'
           OR v_new_record->>'source' <> 'upgraded'
           OR v_old_record->>'status' IS DISTINCT FROM v_new_record->>'status'
           OR v_last_event->>'type' <> 'upgraded'
           OR v_last_event->>'from' <> 'joker'
           OR v_last_event->>'to' <> 'ace' THEN
          RAISE EXCEPTION 'invalid draft privilege type transition' USING ERRCODE = '23514';
        END IF;
      END IF;
      IF v_old_record IS NOT NULL AND v_old_record->>'source' IS DISTINCT FROM v_new_record->>'source' THEN
        IF v_old_record->>'type' <> 'joker' OR v_new_record->>'type' <> 'ace'
           OR v_new_record->>'source' <> 'upgraded' THEN
          RAISE EXCEPTION 'invalid draft privilege source transition' USING ERRCODE = '23514';
        END IF;
      END IF;

      IF v_old_record IS NOT NULL AND v_old_record->>'status' IS DISTINCT FROM v_new_record->>'status' THEN
        IF v_old_record->>'status' = 'available' AND v_new_record->>'status' = 'consumed' THEN
          IF v_appended_pick IS NULL OR v_appended_pick->>'participantId' <> v_participant_id
             OR v_last_event->>'type' <> 'used'
             OR v_last_event->>'privilege' <> v_new_record->>'type'
             OR v_last_event->>'pick' <> v_appended_pick->>'pick'
             OR v_last_event->>'playerId' <> v_appended_pick->>'playerId' THEN
            RAISE EXCEPTION 'privilege consumption requires its matching appended draft pick' USING ERRCODE = '23514';
          END IF;
        ELSIF v_old_record->>'status' = 'consumed' AND v_new_record->>'status' = 'available' THEN
          v_pick_privilege := COALESCE(v_removed_pick->>'privilegeType', CASE WHEN COALESCE((v_removed_pick->>'isJoker')::boolean, false) THEN 'joker' END);
          IF v_removed_pick IS NULL OR v_removed_pick->>'participantId' <> v_participant_id
             OR v_pick_privilege IS NULL
             OR v_last_event->>'type' <> 'undone'
             OR v_last_event->>'privilege' <> v_pick_privilege
             OR v_last_event->>'pick' <> v_removed_pick->>'pick'
             OR v_last_event->>'playerId' <> v_removed_pick->>'playerId' THEN
            RAISE EXCEPTION 'privilege restoration requires undoing its matching latest draft pick' USING ERRCODE = '23514';
          END IF;
        ELSE
          RAISE EXCEPTION 'invalid draft privilege usage transition' USING ERRCODE = '23514';
        END IF;
      END IF;

      IF v_old_record IS NULL THEN
        IF v_history_append_count = 0 THEN
          RAISE EXCEPTION 'new draft privilege records require a history event' USING ERRCODE = '23514';
        END IF;
        IF v_new_record->>'type' = 'ace' AND v_new_record->>'source' = 'direct' THEN
          IF v_is_baseline THEN
            SELECT count(*) INTO v_active_matching_pick_count
              FROM jsonb_array_elements(COALESCE(v_new_season->'playerDraftPicks', '[]'::jsonb)) pick
             WHERE pick->>'participantId' = v_participant_id AND pick->>'privilegeType' = 'ace';
            IF v_new_record->>'status' = 'consumed' AND v_active_matching_pick_count = 1
               AND v_last_event->>'type' = 'used'
               AND EXISTS (
                 SELECT 1 FROM jsonb_array_elements(COALESCE(v_new_season->'playerDraftPicks', '[]'::jsonb)) pick
                  WHERE pick->>'participantId' = v_participant_id
                    AND pick->>'privilegeType' = 'ace'
                    AND v_last_event->>'pick' = pick->>'pick'
                    AND v_last_event->>'playerId' = pick->>'playerId'
               ) THEN
              NULL;
            ELSE
              RAISE EXCEPTION 'direct Ace records in a baseline require a matching active draft pick' USING ERRCODE = '23514';
            END IF;
          ELSIF v_appended_pick IS NULL OR v_appended_pick->>'participantId' <> v_participant_id
             OR v_appended_pick->>'privilegeType' <> 'ace'
             OR v_new_record->>'status' <> 'consumed'
             OR v_last_event->>'type' <> 'used'
             OR v_last_event->>'privilege' <> 'ace'
             OR v_last_event->>'pick' <> v_appended_pick->>'pick'
             OR v_last_event->>'playerId' <> v_appended_pick->>'playerId' THEN
            RAISE EXCEPTION 'direct Ace assignment must be created by a matching draft pick' USING ERRCODE = '23514';
          END IF;
        ELSIF v_new_record->>'source' = 'direct' THEN
          IF v_new_record->>'type' = 'joker' AND v_new_record->>'status' = 'available' THEN
            IF v_new_len <> 1 OR v_last_event->>'type' <> 'assigned' OR v_last_event->>'privilege' <> 'joker' THEN
              RAISE EXCEPTION 'direct Joker assignment requires an assignment event' USING ERRCODE = '23514';
            END IF;
          ELSIF v_appended_pick IS NULL OR v_appended_pick->>'participantId' <> v_participant_id
             OR COALESCE(v_appended_pick->>'privilegeType', CASE WHEN COALESCE((v_appended_pick->>'isJoker')::boolean, false) THEN 'joker' END) <> v_new_record->>'type'
             OR v_new_record->>'status' <> 'consumed'
             OR v_last_event->>'type' <> 'used'
             OR v_last_event->>'privilege' <> v_new_record->>'type'
             OR v_last_event->>'pick' <> v_appended_pick->>'pick'
             OR v_last_event->>'playerId' <> v_appended_pick->>'playerId' THEN
            RAISE EXCEPTION 'direct privilege consumption requires its matching draft pick' USING ERRCODE = '23514';
          END IF;
        ELSIF v_new_record->>'source' = 'upgraded' THEN
          IF v_new_record->>'type' <> 'ace' OR v_last_event->>'type' <> 'upgraded'
             OR v_last_event->>'from' <> 'joker' OR v_last_event->>'to' <> 'ace'
             OR NOT EXISTS (
               SELECT 1 FROM jsonb_array_elements(COALESCE(v_old_season->'playerDraftPicks', '[]'::jsonb)) pick
                WHERE pick->>'participantId' = v_participant_id AND (COALESCE((pick->>'isJoker')::boolean, false) OR pick->>'privilegeType' = 'joker')
             ) THEN
            RAISE EXCEPTION 'legacy Joker conversion requires a historical Joker pick and upgrade event' USING ERRCODE = '23514';
          END IF;
        ELSIF v_new_record->>'source' = 'legacy' THEN
          IF NOT EXISTS (
            SELECT 1 FROM jsonb_array_elements(COALESCE(v_old_season->'playerDraftPicks', '[]'::jsonb)) pick
             WHERE pick->>'participantId' = v_participant_id AND (COALESCE((pick->>'isJoker')::boolean, false) OR pick->>'privilegeType' IN ('joker','ace') OR (v_removed_pick IS NOT NULL AND pick->>'pick' = v_removed_pick->>'pick'))
          ) OR NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v_new_history) h WHERE h->>'type' = 'legacy_used') THEN
            RAISE EXCEPTION 'legacy privilege records require matching historical usage' USING ERRCODE = '23514';
          END IF;
          IF v_new_record->>'status' = 'available'
             AND (v_removed_pick IS NULL OR v_last_event->>'type' <> 'undone') THEN
            RAISE EXCEPTION 'legacy available privilege requires a matching undo event' USING ERRCODE = '23514';
          END IF;
        END IF;
      END IF;

      IF v_history_append_count > 0 AND v_old_record IS NOT NULL THEN
        IF v_last_event->>'type' = 'used' AND NOT (v_old_record->>'status' = 'available' AND v_new_record->>'status' = 'consumed') THEN
          RAISE EXCEPTION 'used events must consume an available privilege' USING ERRCODE = '23514';
        ELSIF v_last_event->>'type' = 'undone' AND NOT (v_old_record->>'status' = 'consumed' AND v_new_record->>'status' = 'available') THEN
          RAISE EXCEPTION 'undo events must restore a consumed privilege' USING ERRCODE = '23514';
        ELSIF v_last_event->>'type' = 'upgraded' AND NOT (v_old_record->>'type' = 'joker' AND v_new_record->>'type' = 'ace') THEN
          RAISE EXCEPTION 'upgrade events must convert Joker to Ace' USING ERRCODE = '23514';
        ELSIF v_last_event->>'type' = 'assigned' OR v_last_event->>'type' = 'legacy_used' THEN
          RAISE EXCEPTION 'assignment and legacy events can only initialize a record' USING ERRCODE = '23514';
        END IF;
      END IF;

      -- Any newly appended privileged pick must match this record, must be
      -- the participant's first active privileged pick, and must be the
      -- transition that consumed the privilege.
      IF v_appended_pick IS NOT NULL AND v_appended_pick->>'participantId' = v_participant_id THEN
        v_pick_privilege := COALESCE(v_appended_pick->>'privilegeType', CASE WHEN COALESCE((v_appended_pick->>'isJoker')::boolean, false) THEN 'joker' END);
        IF v_pick_privilege IS NOT NULL THEN
          IF v_pick_privilege NOT IN ('joker','ace')
             OR (COALESCE((v_appended_pick->>'isJoker')::boolean, false) AND v_pick_privilege <> 'joker')
             OR v_new_record->>'type' <> v_pick_privilege
             OR v_new_record->>'status' <> 'consumed'
             OR v_last_event->>'type' <> 'used'
             OR v_last_event->>'privilege' <> v_pick_privilege
             OR v_last_event->>'pick' <> v_appended_pick->>'pick'
             OR v_last_event->>'playerId' <> v_appended_pick->>'playerId' THEN
            RAISE EXCEPTION 'privileged draft pick does not match a consumed privilege record' USING ERRCODE = '23514';
          END IF;
          IF NOT v_is_baseline THEN
            SELECT count(*) INTO v_prior_privilege_pick_count
              FROM jsonb_array_elements(COALESCE(v_old_season->'playerDraftPicks', '[]'::jsonb)) pick
             WHERE pick->>'participantId' = v_participant_id
               AND (pick->>'privilegeType' IN ('joker','ace') OR COALESCE((pick->>'isJoker')::boolean, false));
            IF v_prior_privilege_pick_count > 0 THEN
              RAISE EXCEPTION 'participant already has an active Joker or Ace draft pick' USING ERRCODE = '23514';
            END IF;
          END IF;
        END IF;
      END IF;
    END LOOP;

    -- The pick itself must be checked even when a forged full-document save
    -- omits draftPrivileges or has no record for its participant.
    IF v_appended_pick IS NOT NULL THEN
      v_pick_privilege := COALESCE(v_appended_pick->>'privilegeType', CASE WHEN COALESCE((v_appended_pick->>'isJoker')::boolean, false) THEN 'joker' END);
      IF v_pick_privilege IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM jsonb_each(COALESCE(v_new_season->'draftPrivileges', '{}'::jsonb)) entry
         WHERE entry.key = v_appended_pick->>'participantId'
           AND entry.value->>'type' = v_pick_privilege
           AND entry.value->>'status' = 'consumed'
           AND EXISTS (
             SELECT 1 FROM jsonb_array_elements(COALESCE(entry.value->'history', '[]'::jsonb)) h
              WHERE h->>'type' = 'used' AND h->>'privilege' = v_pick_privilege
                AND h->>'pick' = v_appended_pick->>'pick'
                AND h->>'playerId' = v_appended_pick->>'playerId'
           )
      ) THEN
        RAISE EXCEPTION 'privileged draft pick requires a corresponding consumed privilege' USING ERRCODE = '23514';
      END IF;
    END IF;

    -- A privileged pick cannot simply disappear from the full document. Its
    -- removal must be the same atomic update that restores the participant's
    -- privilege and appends the matching undo event.
    IF v_removed_pick IS NOT NULL THEN
      v_pick_privilege := COALESCE(v_removed_pick->>'privilegeType', CASE WHEN COALESCE((v_removed_pick->>'isJoker')::boolean, false) THEN 'joker' END);
      IF v_pick_privilege IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM jsonb_each(COALESCE(v_new_season->'draftPrivileges', '{}'::jsonb)) entry
         WHERE entry.key = v_removed_pick->>'participantId'
           AND entry.value->>'status' = 'available'
           AND EXISTS (
             SELECT 1 FROM jsonb_array_elements(COALESCE(entry.value->'history', '[]'::jsonb)) h
              WHERE h->>'type' = 'undone' AND h->>'privilege' = v_pick_privilege
                AND h->>'pick' = v_removed_pick->>'pick'
                AND h->>'playerId' = v_removed_pick->>'playerId'
           )
      ) THEN
        RAISE EXCEPTION 'privileged draft pick removal requires a matching undo and privilege restoration' USING ERRCODE = '23514';
      END IF;
    END IF;

    IF NOT v_is_baseline THEN
      FOR v_participant_id IN
        SELECT jsonb_object_keys(COALESCE(v_old_season->'draftPrivileges', '{}'::jsonb))
      LOOP
        IF NOT (COALESCE(v_new_season->'draftPrivileges', '{}'::jsonb) ? v_participant_id) THEN
          RAISE EXCEPTION 'draft privilege records cannot be removed' USING ERRCODE = '23514';
        END IF;
      END LOOP;
    END IF;
  END LOOP;

  -- Do not let a full-document save delete a real season that contains
  -- privilege history. A test-season exception uses only OLD.data, so a
  -- same-update marker cannot authorize deletion.
  IF TG_OP = 'UPDATE' THEN
    FOR v_season_id IN SELECT jsonb_object_keys(COALESCE(OLD.data->'seasons', '{}'::jsonb)) LOOP
      IF NOT (COALESCE(NEW.data->'seasons', '{}'::jsonb) ? v_season_id)
         AND OLD.data->'seasons'->v_season_id->'isTestSeason' IS DISTINCT FROM 'true'::jsonb
         AND EXISTS (
           SELECT 1 FROM jsonb_object_keys(COALESCE(OLD.data->'seasons'->v_season_id->'draftPrivileges', '{}'::jsonb))
         ) THEN
        RAISE EXCEPTION 'seasons with draft privilege history cannot be removed' USING ERRCODE = '23514';
      END IF;
    END LOOP;
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS league_state_guard_draft_privileges ON public.league_state;
CREATE TRIGGER league_state_guard_draft_privileges
BEFORE INSERT OR UPDATE OF data ON public.league_state
FOR EACH ROW EXECUTE FUNCTION public.guard_draft_privilege_state();

REVOKE ALL ON FUNCTION public.guard_draft_privilege_state() FROM PUBLIC, anon, authenticated;
