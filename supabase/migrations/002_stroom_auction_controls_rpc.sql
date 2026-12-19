-- =============================================================================
-- STROOM – THE AUCTION ROOM
-- Migration 002: Complete Auction Control RPCs & Auth Viewer Profile Sync
--
-- Keeps all direct client writes revoked (RLS read-only for public portal) and
-- routes every admin auction mutation through vetted SECURITY DEFINER RPCs.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. AUTH USER SYNC TRIGGER (Always defaults new signups to 'viewer')
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.users (id, email, display_name, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, format('%s@users.local', NEW.id)),
    COALESCE(NEW.raw_user_meta_data ->> 'display_name', NEW.raw_user_meta_data ->> 'full_name'),
    'viewer'
  )
  ON CONFLICT (id) DO UPDATE
  SET
    email = EXCLUDED.email,
    display_name = COALESCE(EXCLUDED.display_name, public.users.display_name);

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_auth_user_created ON auth.users;
CREATE TRIGGER trg_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- -----------------------------------------------------------------------------
-- 2. ACTIVATE AUCTION SET
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.activate_auction_set(
  p_set_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_uid uuid;
  v_admin_email text;
  v_set public.auction_sets%ROWTYPE;
  v_settings public.auction_settings%ROWTYPE;
  v_first_player public.players%ROWTYPE;
  v_has_first boolean := false;
  v_now timestamptz := now();
BEGIN
  v_admin_uid := public.assert_authorized_admin();
  SELECT email INTO v_admin_email FROM public.users WHERE id = v_admin_uid;

  IF p_set_id IS NULL OR btrim(p_set_id) = '' THEN
    RAISE EXCEPTION 'set_id is required.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_set FROM public.auction_sets WHERE set_id = btrim(p_set_id) FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Auction set "%" does not exist.', p_set_id USING ERRCODE = 'P0002';
  END IF;

  SELECT * INTO v_settings FROM public.auction_settings WHERE id = 'live' FOR UPDATE;
  IF FOUND AND v_settings.auction_status = 'paused' THEN
    RAISE EXCEPTION 'Resume the auction before activating a set.' USING ERRCODE = 'P0001';
  END IF;

  -- Reset any previously live player that was not yet resolved back to available
  UPDATE public.players
  SET status = 'available'
  WHERE status = 'live'
    AND set_id <> v_set.set_id;

  SELECT * INTO v_first_player
  FROM public.players
  WHERE set_id = v_set.set_id
    AND status IN ('available', 'live')
  ORDER BY set_order ASC
  LIMIT 1
  FOR UPDATE;
  v_has_first := FOUND;

  IF v_has_first THEN
    UPDATE public.players SET status = 'live' WHERE player_id = v_first_player.player_id;
  END IF;

  UPDATE public.auction_sets SET status = 'active' WHERE set_id = v_set.set_id;

  INSERT INTO public.auction_history (
    player_id, player_name, set_id, team_id, team_code,
    amount_in_rupees, type, note, created_by_uid, created_at
  ) VALUES (
    CASE WHEN v_has_first THEN v_first_player.player_id ELSE v_set.set_id END,
    CASE WHEN v_has_first THEN v_first_player.name ELSE v_set.name END,
    v_set.set_id,
    NULL,
    NULL,
    CASE WHEN v_has_first THEN v_first_player.base_price_in_rupees ELSE 0 END,
    'set_started',
    format('Activated set %s (%s)', v_set.set_id, v_set.name),
    v_admin_uid,
    v_now
  );

  INSERT INTO public.audit_logs (
    action, actor_uid, actor_email, target_id, summary, details, created_at
  ) VALUES (
    'SET_STARTED',
    v_admin_uid,
    v_admin_email,
    v_set.set_id,
    format('Activated auction set %s (%s)', v_set.set_id, v_set.name),
    jsonb_build_object('setId', v_set.set_id, 'firstPlayerId', CASE WHEN v_has_first THEN v_first_player.player_id ELSE NULL END),
    v_now
  );

  INSERT INTO public.auction_settings (
    id, current_set_id, current_player_id, auction_status, auction_started_at,
    last_updated_at, current_bid_in_rupees, current_leading_team_id,
    current_leading_team_code, bid_count, announcement, updated_by_uid
  ) VALUES (
    'live',
    v_set.set_id,
    CASE WHEN v_has_first THEN v_first_player.player_id ELSE NULL END,
    CASE WHEN v_has_first THEN 'live' ELSE 'idle' END,
    v_now,
    v_now,
    CASE WHEN v_has_first THEN v_first_player.base_price_in_rupees ELSE 0 END,
    NULL,
    NULL,
    0,
    CASE
      WHEN v_has_first THEN format('SET %s LIVE: %s (%s • %s)', v_set.set_id, v_first_player.name, v_first_player.role, v_first_player.country)
      ELSE format('SET %s (%s) activated.', v_set.set_id, v_set.name)
    END,
    v_admin_uid
  )
  ON CONFLICT (id) DO UPDATE SET
    auction_status = EXCLUDED.auction_status,
    current_set_id = EXCLUDED.current_set_id,
    current_player_id = EXCLUDED.current_player_id,
    auction_started_at = COALESCE(public.auction_settings.auction_started_at, v_now),
    last_updated_at = v_now,
    current_bid_in_rupees = EXCLUDED.current_bid_in_rupees,
    current_leading_team_id = NULL,
    current_leading_team_code = NULL,
    bid_count = 0,
    announcement = EXCLUDED.announcement,
    updated_by_uid = v_admin_uid;

  RETURN jsonb_build_object(
    'ok', true,
    'setId', v_set.set_id,
    'currentPlayerId', CASE WHEN v_has_first THEN v_first_player.player_id ELSE NULL END
  );
END;
$$;

-- -----------------------------------------------------------------------------
-- 3. ADVANCE TO NEXT SET
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.advance_to_next_set(
  p_current_set_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_uid uuid;
  v_admin_email text;
  v_current_set public.auction_sets%ROWTYPE;
  v_next_set public.auction_sets%ROWTYPE;
  v_settings public.auction_settings%ROWTYPE;
  v_unfinished_count integer;
  v_next_unfinished_name text;
  v_first_next public.players%ROWTYPE;
  v_has_first boolean := false;
  v_now timestamptz := now();
BEGIN
  v_admin_uid := public.assert_authorized_admin();
  SELECT email INTO v_admin_email FROM public.users WHERE id = v_admin_uid;

  IF p_current_set_id IS NULL OR btrim(p_current_set_id) = '' THEN
    RAISE EXCEPTION 'current_set_id is required.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_current_set FROM public.auction_sets WHERE set_id = btrim(p_current_set_id) FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Current set "%" not found.', p_current_set_id USING ERRCODE = 'P0002';
  END IF;

  SELECT count(*), min(name)
  INTO v_unfinished_count, v_next_unfinished_name
  FROM public.players
  WHERE set_id = v_current_set.set_id
    AND status IN ('available', 'live');

  IF v_unfinished_count > 0 THEN
    RAISE EXCEPTION 'Cannot advance from %: % unfinished player(s) remain (e.g. %). Every player must be SOLD, UNSOLD, or WITHDRAWN.',
      v_current_set.set_id, v_unfinished_count, v_next_unfinished_name
      USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_settings FROM public.auction_settings WHERE id = 'live' FOR UPDATE;
  IF FOUND AND v_settings.auction_status = 'paused' THEN
    RAISE EXCEPTION 'Resume the auction before advancing to the next set.' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_next_set
  FROM public.auction_sets
  WHERE set_order > v_current_set.set_order
  ORDER BY set_order ASC
  LIMIT 1
  FOR UPDATE;

  IF NOT FOUND THEN
    UPDATE public.auction_sets SET status = 'completed' WHERE set_id = v_current_set.set_id;

    INSERT INTO public.audit_logs (
      action, actor_uid, actor_email, target_id, summary, details, created_at
    ) VALUES (
      'SET_ADVANCED',
      v_admin_uid,
      v_admin_email,
      v_current_set.set_id,
      format('Completed final auction set %s', v_current_set.set_id),
      jsonb_build_object('completedSetId', v_current_set.set_id),
      v_now
    );

    INSERT INTO public.auction_settings (
      id, current_set_id, current_player_id, auction_status, auction_started_at,
      last_updated_at, current_bid_in_rupees, current_leading_team_id,
      current_leading_team_code, bid_count, announcement, updated_by_uid
    ) VALUES (
      'live', v_current_set.set_id, NULL, 'completed', v_now, v_now, 0, NULL, NULL, 0,
      'ALL 26 AUCTION SETS COMPLETED! STROOM Mega Auction Pool Finished.', v_admin_uid
    )
    ON CONFLICT (id) DO UPDATE SET
      auction_status = 'completed',
      current_player_id = NULL,
      current_bid_in_rupees = 0,
      current_leading_team_id = NULL,
      current_leading_team_code = NULL,
      bid_count = 0,
      last_updated_at = v_now,
      announcement = EXCLUDED.announcement,
      updated_by_uid = v_admin_uid;

    RETURN jsonb_build_object('ok', true, 'nextSetId', v_current_set.set_id, 'completedAll', true);
  END IF;

  SELECT * INTO v_first_next
  FROM public.players
  WHERE set_id = v_next_set.set_id
    AND status IN ('available', 'live')
  ORDER BY set_order ASC
  LIMIT 1
  FOR UPDATE;
  v_has_first := FOUND;

  UPDATE public.auction_sets SET status = 'completed' WHERE set_id = v_current_set.set_id;
  UPDATE public.auction_sets SET status = 'active' WHERE set_id = v_next_set.set_id;

  IF v_has_first THEN
    UPDATE public.players SET status = 'live' WHERE player_id = v_first_next.player_id;
  END IF;

  INSERT INTO public.auction_history (
    player_id, player_name, set_id, team_id, team_code,
    amount_in_rupees, type, note, created_by_uid, created_at
  ) VALUES (
    CASE WHEN v_has_first THEN v_first_next.player_id ELSE v_next_set.set_id END,
    CASE WHEN v_has_first THEN v_first_next.name ELSE v_next_set.name END,
    v_next_set.set_id,
    NULL,
    NULL,
    CASE WHEN v_has_first THEN v_first_next.base_price_in_rupees ELSE 0 END,
    'set_started',
    format('Advanced from %s to %s', v_current_set.set_id, v_next_set.set_id),
    v_admin_uid,
    v_now
  );

  INSERT INTO public.audit_logs (
    action, actor_uid, actor_email, target_id, summary, details, created_at
  ) VALUES (
    'SET_ADVANCED',
    v_admin_uid,
    v_admin_email,
    v_next_set.set_id,
    format('Completed %s and advanced to %s', v_current_set.set_id, v_next_set.set_id),
    jsonb_build_object('fromSetId', v_current_set.set_id, 'toSetId', v_next_set.set_id),
    v_now
  );

  INSERT INTO public.auction_settings (
    id, current_set_id, current_player_id, auction_status, auction_started_at,
    last_updated_at, current_bid_in_rupees, current_leading_team_id,
    current_leading_team_code, bid_count, announcement, updated_by_uid
  ) VALUES (
    'live',
    v_next_set.set_id,
    CASE WHEN v_has_first THEN v_first_next.player_id ELSE NULL END,
    CASE WHEN v_has_first THEN 'live' ELSE 'idle' END,
    v_now,
    v_now,
    CASE WHEN v_has_first THEN v_first_next.base_price_in_rupees ELSE 0 END,
    NULL,
    NULL,
    0,
    CASE
      WHEN v_has_first THEN format('NEXT SET %s: %s (%s • %s)', v_next_set.set_id, v_first_next.name, v_first_next.role, v_first_next.country)
      ELSE format('Moved to %s (%s)', v_next_set.set_id, v_next_set.name)
    END,
    v_admin_uid
  )
  ON CONFLICT (id) DO UPDATE SET
    auction_status = EXCLUDED.auction_status,
    current_set_id = EXCLUDED.current_set_id,
    current_player_id = EXCLUDED.current_player_id,
    auction_started_at = COALESCE(public.auction_settings.auction_started_at, v_now),
    last_updated_at = v_now,
    current_bid_in_rupees = EXCLUDED.current_bid_in_rupees,
    current_leading_team_id = NULL,
    current_leading_team_code = NULL,
    bid_count = 0,
    announcement = EXCLUDED.announcement,
    updated_by_uid = v_admin_uid;

  RETURN jsonb_build_object('ok', true, 'nextSetId', v_next_set.set_id, 'completedAll', false);
END;
$$;

-- -----------------------------------------------------------------------------
-- 4. REOPEN COMPLETED SET
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reopen_completed_set(
  p_set_id text,
  p_reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_uid uuid;
  v_admin_email text;
  v_set public.auction_sets%ROWTYPE;
  v_reason text;
  v_now timestamptz := now();
BEGIN
  v_admin_uid := public.assert_authorized_admin();
  SELECT email INTO v_admin_email FROM public.users WHERE id = v_admin_uid;

  IF p_set_id IS NULL OR btrim(p_set_id) = '' THEN
    RAISE EXCEPTION 'set_id is required.' USING ERRCODE = '22023';
  END IF;

  v_reason := COALESCE(NULLIF(btrim(p_reason), ''), format('Admin reopened completed set %s', btrim(p_set_id)));
  IF char_length(v_reason) > 500 THEN
    RAISE EXCEPTION 'Reopen reason must not exceed 500 characters.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_set FROM public.auction_sets WHERE set_id = btrim(p_set_id) FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Set "%" not found.', p_set_id USING ERRCODE = 'P0002';
  END IF;
  IF v_set.status <> 'completed' THEN
    RAISE EXCEPTION 'Set "%" is not in completed status.', p_set_id USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.auction_sets SET status = 'active' WHERE set_id = v_set.set_id;

  INSERT INTO public.auction_history (
    player_id, player_name, set_id, team_id, team_code,
    amount_in_rupees, type, note, created_by_uid, created_at
  ) VALUES (
    v_set.set_id, v_set.name, v_set.set_id, NULL, NULL,
    0, 'set_reopened', v_reason, v_admin_uid, v_now
  );

  INSERT INTO public.audit_logs (
    action, actor_uid, actor_email, target_id, summary, details, created_at
  ) VALUES (
    'SET_REOPENED',
    v_admin_uid,
    v_admin_email,
    v_set.set_id,
    format('Reopened completed set %s: %s', v_set.set_id, v_reason),
    jsonb_build_object('setId', v_set.set_id, 'reason', v_reason),
    v_now
  );

  UPDATE public.auction_settings
  SET
    current_set_id = v_set.set_id,
    last_updated_at = v_now,
    announcement = format('SET REOPENED: %s (%s) reopened by admin.', v_set.set_id, v_set.name),
    updated_by_uid = v_admin_uid
  WHERE id = 'live';

  RETURN jsonb_build_object('ok', true, 'setId', v_set.set_id);
END;
$$;

-- -----------------------------------------------------------------------------
-- 5. BRING PLAYER TO LIVE STAGE
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.bring_player_to_stage(
  p_player_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_uid uuid;
  v_player public.players%ROWTYPE;
  v_prev_player public.players%ROWTYPE;
  v_settings public.auction_settings%ROWTYPE;
  v_now timestamptz := now();
BEGIN
  v_admin_uid := public.assert_authorized_admin();

  IF p_player_id IS NULL OR btrim(p_player_id) = '' THEN
    RAISE EXCEPTION 'player_id is required.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_player FROM public.players WHERE player_id = btrim(p_player_id) FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Player "%" not found.', p_player_id USING ERRCODE = 'P0002';
  END IF;
  IF v_player.status = 'sold' THEN
    RAISE EXCEPTION '% is already SOLD.', v_player.name USING ERRCODE = 'P0001';
  END IF;
  IF v_player.status = 'withdrawn' THEN
    RAISE EXCEPTION '% is marked as WITHDRAWN.', v_player.name USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_settings FROM public.auction_settings WHERE id = 'live' FOR UPDATE;
  IF FOUND THEN
    IF v_settings.auction_status = 'paused' THEN
      RAISE EXCEPTION 'Auction is paused. Resume the auction before staging a player.' USING ERRCODE = 'P0001';
    END IF;
    IF v_settings.current_player_id IS NOT NULL
       AND v_settings.current_player_id <> v_player.player_id
       AND v_settings.auction_status = 'live' THEN
      SELECT * INTO v_prev_player FROM public.players WHERE player_id = v_settings.current_player_id FOR UPDATE;
      IF FOUND AND v_prev_player.status = 'live' THEN
        RAISE EXCEPTION 'Finish % (SOLD, UNSOLD, or Withdraw) before staging another player.', v_prev_player.name
          USING ERRCODE = 'P0001';
      END IF;
    END IF;
  END IF;

  UPDATE public.players SET status = 'live' WHERE player_id = v_player.player_id;
  UPDATE public.auction_sets SET status = 'active' WHERE set_id = v_player.set_id;

  INSERT INTO public.auction_settings (
    id, current_set_id, current_player_id, auction_status, auction_started_at,
    last_updated_at, current_bid_in_rupees, current_leading_team_id,
    current_leading_team_code, bid_count, announcement, updated_by_uid
  ) VALUES (
    'live',
    v_player.set_id,
    v_player.player_id,
    'live',
    v_now,
    v_now,
    v_player.base_price_in_rupees,
    NULL,
    NULL,
    0,
    format('ON STAGE: %s (%s • %s • %s)', v_player.name, v_player.set_id, v_player.role, v_player.country),
    v_admin_uid
  )
  ON CONFLICT (id) DO UPDATE SET
    auction_status = 'live',
    current_set_id = v_player.set_id,
    current_player_id = v_player.player_id,
    auction_started_at = COALESCE(public.auction_settings.auction_started_at, v_now),
    last_updated_at = v_now,
    current_bid_in_rupees = v_player.base_price_in_rupees,
    current_leading_team_id = NULL,
    current_leading_team_code = NULL,
    bid_count = 0,
    announcement = EXCLUDED.announcement,
    updated_by_uid = v_admin_uid;

  RETURN jsonb_build_object('ok', true, 'playerId', v_player.player_id, 'setId', v_player.set_id);
END;
$$;

-- -----------------------------------------------------------------------------
-- 6. PLACE LIVE BID & UNDO LAST BID
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.place_live_bid(
  p_team_id text,
  p_bid_amount_in_rupees bigint
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_uid uuid;
  v_settings public.auction_settings%ROWTYPE;
  v_team public.teams%ROWTYPE;
  v_player public.players%ROWTYPE;
  v_is_opening boolean;
  v_is_overseas boolean;
  v_history_id uuid;
  v_now timestamptz := now();
BEGIN
  v_admin_uid := public.assert_authorized_admin();

  IF p_team_id IS NULL OR btrim(p_team_id) = '' THEN
    RAISE EXCEPTION 'team_id is required.' USING ERRCODE = '22023';
  END IF;
  IF p_bid_amount_in_rupees IS NULL OR p_bid_amount_in_rupees <= 0 THEN
    RAISE EXCEPTION 'Bid amount must be a positive integer in INR.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_settings FROM public.auction_settings WHERE id = 'live' FOR UPDATE;
  IF NOT FOUND OR v_settings.auction_status <> 'live' OR v_settings.current_player_id IS NULL THEN
    RAISE EXCEPTION 'No active live player on stage to bid on.' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_team FROM public.teams WHERE team_id = btrim(p_team_id) FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Team "%" not found.', p_team_id USING ERRCODE = 'P0002';
  END IF;

  SELECT * INTO v_player FROM public.players WHERE player_id = v_settings.current_player_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Current live player record is missing.' USING ERRCODE = 'P0002';
  END IF;

  IF v_settings.current_leading_team_id = v_team.team_id THEN
    RAISE EXCEPTION '% already holds the highest bid.', v_team.short_code USING ERRCODE = 'P0001';
  END IF;

  v_is_opening := (v_settings.bid_count = 0 AND v_settings.current_leading_team_id IS NULL);
  IF v_is_opening THEN
    IF p_bid_amount_in_rupees < v_player.base_price_in_rupees THEN
      RAISE EXCEPTION 'Opening bid cannot be lower than base price (%).', v_player.base_price_display
        USING ERRCODE = 'P0001';
    END IF;
  ELSE
    IF p_bid_amount_in_rupees <= v_settings.current_bid_in_rupees THEN
      RAISE EXCEPTION 'New bid must be strictly higher than current bid (% INR).', v_settings.current_bid_in_rupees
        USING ERRCODE = 'P0001';
    END IF;
  END IF;

  IF v_team.players_count >= v_team.max_squad_size THEN
    RAISE EXCEPTION '% has reached the maximum squad size (%).', v_team.short_code, v_team.max_squad_size
      USING ERRCODE = 'P0001';
  END IF;

  v_is_overseas := (v_player.country <> 'India' OR v_player.nationality_type = 'Overseas');
  IF v_is_overseas AND v_team.overseas_players_count >= v_team.max_overseas THEN
    RAISE EXCEPTION '% has filled all % overseas slots.', v_team.short_code, v_team.max_overseas
      USING ERRCODE = 'P0001';
  END IF;

  IF p_bid_amount_in_rupees > v_team.remaining_purse_in_rupees THEN
    RAISE EXCEPTION '% has insufficient purse (% INR remaining).', v_team.short_code, v_team.remaining_purse_in_rupees
      USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.auction_history (
    player_id, player_name, set_id, team_id, team_code,
    amount_in_rupees, type, created_by_uid, created_at
  ) VALUES (
    v_player.player_id,
    v_player.name,
    v_player.set_id,
    v_team.team_id,
    v_team.short_code,
    p_bid_amount_in_rupees,
    CASE WHEN v_is_opening THEN 'opening' ELSE 'increment' END,
    v_admin_uid,
    v_now
  )
  RETURNING id INTO v_history_id;

  UPDATE public.auction_settings
  SET
    current_bid_in_rupees = p_bid_amount_in_rupees,
    current_leading_team_id = v_team.team_id,
    current_leading_team_code = v_team.short_code,
    bid_count = bid_count + 1,
    last_updated_at = v_now,
    updated_by_uid = v_admin_uid
  WHERE id = 'live';

  RETURN jsonb_build_object(
    'ok', true,
    'historyEventId', v_history_id,
    'bidAmountInRupees', p_bid_amount_in_rupees,
    'leadingTeamId', v_team.team_id
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.undo_last_bid()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_uid uuid;
  v_settings public.auction_settings%ROWTYPE;
  v_player public.players%ROWTYPE;
  v_cutoff timestamptz;
  v_undo_count integer;
  v_prev_bid public.auction_history%ROWTYPE;
  v_has_prev boolean := false;
  v_now timestamptz := now();
BEGIN
  v_admin_uid := public.assert_authorized_admin();

  SELECT * INTO v_settings FROM public.auction_settings WHERE id = 'live' FOR UPDATE;
  IF NOT FOUND
     OR v_settings.auction_status <> 'live'
     OR v_settings.current_player_id IS NULL
     OR v_settings.bid_count <= 0 THEN
    RAISE EXCEPTION 'No active bid to undo on the current player.' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_player FROM public.players WHERE player_id = v_settings.current_player_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Current player not found.' USING ERRCODE = 'P0002';
  END IF;

  SELECT COALESCE(max(created_at), '-infinity'::timestamptz)
  INTO v_cutoff
  FROM public.auction_history
  WHERE player_id = v_player.player_id
    AND type IN ('hammer_sold', 'hammer_unsold', 'withdrawn', 'sale_reversed');

  SELECT count(*) INTO v_undo_count
  FROM public.auction_history
  WHERE player_id = v_player.player_id
    AND created_at > v_cutoff
    AND type = 'undo';

  SELECT * INTO v_prev_bid
  FROM public.auction_history
  WHERE player_id = v_player.player_id
    AND created_at > v_cutoff
    AND type IN ('opening', 'increment')
  ORDER BY created_at DESC, id DESC
  OFFSET (v_undo_count + 1)
  LIMIT 1;
  v_has_prev := FOUND;

  INSERT INTO public.auction_history (
    player_id, player_name, set_id, team_id, team_code,
    amount_in_rupees, type, note, created_by_uid, created_at
  ) VALUES (
    v_player.player_id,
    v_player.name,
    v_player.set_id,
    v_settings.current_leading_team_id,
    v_settings.current_leading_team_code,
    v_settings.current_bid_in_rupees,
    'undo',
    'Last paddle bid undone',
    v_admin_uid,
    v_now
  );

  UPDATE public.auction_settings
  SET
    current_bid_in_rupees = CASE WHEN v_has_prev THEN v_prev_bid.amount_in_rupees ELSE v_player.base_price_in_rupees END,
    current_leading_team_id = CASE WHEN v_has_prev THEN v_prev_bid.team_id ELSE NULL END,
    current_leading_team_code = CASE WHEN v_has_prev THEN v_prev_bid.team_code ELSE NULL END,
    bid_count = GREATEST(0, bid_count - 1),
    last_updated_at = v_now,
    updated_by_uid = v_admin_uid
  WHERE id = 'live';

  RETURN jsonb_build_object(
    'ok', true,
    'playerId', v_player.player_id,
    'revertedToRupees', CASE WHEN v_has_prev THEN v_prev_bid.amount_in_rupees ELSE v_player.base_price_in_rupees END
  );
END;
$$;

-- -----------------------------------------------------------------------------
-- 7. HAMMER SOLD (Live Stage -> Atomic confirm_player_sale)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.hammer_sold()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_settings public.auction_settings%ROWTYPE;
BEGIN
  PERFORM public.assert_authorized_admin();

  SELECT * INTO v_settings FROM public.auction_settings WHERE id = 'live' FOR UPDATE;
  IF NOT FOUND
     OR v_settings.auction_status NOT IN ('live', 'paused')
     OR v_settings.current_player_id IS NULL
     OR v_settings.current_leading_team_id IS NULL THEN
    RAISE EXCEPTION 'Cannot hammer SOLD without a live player and a leading franchise.'
      USING ERRCODE = 'P0001';
  END IF;

  RETURN public.confirm_player_sale(
    v_settings.current_player_id,
    v_settings.current_leading_team_id,
    v_settings.current_bid_in_rupees
  );
END;
$$;

-- -----------------------------------------------------------------------------
-- 8. MARK UNSOLD (Live Stage & Direct) & MARK WITHDRAWN
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.mark_player_unsold(
  p_player_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_uid uuid;
  v_admin_email text;
  v_player public.players%ROWTYPE;
  v_settings public.auction_settings%ROWTYPE;
  v_is_staged boolean := false;
  v_unresolved_in_set integer;
  v_now timestamptz := now();
BEGIN
  v_admin_uid := public.assert_authorized_admin();
  SELECT email INTO v_admin_email FROM public.users WHERE id = v_admin_uid;

  IF p_player_id IS NULL OR btrim(p_player_id) = '' THEN
    RAISE EXCEPTION 'player_id is required.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_player FROM public.players WHERE player_id = btrim(p_player_id) FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Player "%" not found.', p_player_id USING ERRCODE = 'P0002';
  END IF;
  IF v_player.status NOT IN ('available', 'live') THEN
    RAISE EXCEPTION '% cannot be marked UNSOLD from status "%".', v_player.name, v_player.status
      USING ERRCODE = 'P0001';
  END IF;
  IF v_player.sold_team_id IS NOT NULL THEN
    RAISE EXCEPTION '% is already assigned to a team.', v_player.name USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.players
  SET
    status = 'unsold',
    sold_team_id = NULL,
    sold_team_code = NULL,
    sold_price_in_rupees = NULL,
    sold_at = NULL,
    sold_by_uid = NULL
  WHERE player_id = v_player.player_id;

  INSERT INTO public.auction_history (
    player_id, player_name, set_id, team_id, team_code,
    amount_in_rupees, type, created_by_uid, created_at
  ) VALUES (
    v_player.player_id, v_player.name, v_player.set_id, NULL, NULL,
    0, 'hammer_unsold', v_admin_uid, v_now
  );

  INSERT INTO public.audit_logs (
    action, actor_uid, actor_email, target_id, summary, details, created_at
  ) VALUES (
    'PLAYER_UNSOLD',
    v_admin_uid,
    v_admin_email,
    v_player.player_id,
    format('%s (%s) marked UNSOLD', v_player.name, v_player.set_id),
    jsonb_build_object('setId', v_player.set_id),
    v_now
  );

  SELECT count(*) INTO v_unresolved_in_set
  FROM public.players
  WHERE set_id = v_player.set_id
    AND status IN ('available', 'live');

  UPDATE public.auction_sets
  SET status = CASE WHEN v_unresolved_in_set = 0 THEN 'completed' ELSE 'active' END
  WHERE set_id = v_player.set_id;

  SELECT * INTO v_settings FROM public.auction_settings WHERE id = 'live' FOR UPDATE;
  IF FOUND THEN
    v_is_staged := (v_settings.current_player_id = v_player.player_id);
    UPDATE public.auction_settings
    SET
      auction_status = CASE WHEN v_is_staged THEN 'unsold' ELSE v_settings.auction_status END,
      current_set_id = CASE WHEN v_is_staged OR v_settings.current_set_id IS NULL THEN v_player.set_id ELSE v_settings.current_set_id END,
      current_leading_team_id = CASE WHEN v_is_staged THEN NULL ELSE v_settings.current_leading_team_id END,
      current_leading_team_code = CASE WHEN v_is_staged THEN NULL ELSE v_settings.current_leading_team_code END,
      last_updated_at = v_now,
      announcement = format('UNSOLD: %s (%s) moves to the Unsold Pool.', v_player.name, v_player.set_id),
      updated_by_uid = v_admin_uid
    WHERE id = 'live';
  END IF;

  RETURN jsonb_build_object('ok', true, 'playerId', v_player.player_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.hammer_unsold()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_settings public.auction_settings%ROWTYPE;
BEGIN
  PERFORM public.assert_authorized_admin();

  SELECT * INTO v_settings FROM public.auction_settings WHERE id = 'live' FOR UPDATE;
  IF NOT FOUND
     OR v_settings.auction_status NOT IN ('live', 'paused')
     OR v_settings.current_player_id IS NULL THEN
    RAISE EXCEPTION 'No live player on stage to mark UNSOLD.' USING ERRCODE = 'P0001';
  END IF;

  RETURN public.mark_player_unsold(v_settings.current_player_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.mark_player_withdrawn(
  p_player_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_uid uuid;
  v_admin_email text;
  v_player public.players%ROWTYPE;
  v_settings public.auction_settings%ROWTYPE;
  v_unresolved_in_set integer;
  v_now timestamptz := now();
BEGIN
  v_admin_uid := public.assert_authorized_admin();
  SELECT email INTO v_admin_email FROM public.users WHERE id = v_admin_uid;

  IF p_player_id IS NULL OR btrim(p_player_id) = '' THEN
    RAISE EXCEPTION 'player_id is required.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_player FROM public.players WHERE player_id = btrim(p_player_id) FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Player "%" not found.', p_player_id USING ERRCODE = 'P0002';
  END IF;
  IF v_player.status = 'sold' THEN
    RAISE EXCEPTION 'Reverse the sale for % before marking withdrawn.', v_player.name USING ERRCODE = 'P0001';
  END IF;
  IF v_player.status = 'withdrawn' THEN
    RAISE EXCEPTION '% is already marked withdrawn.', v_player.name USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.players
  SET
    status = 'withdrawn',
    sold_team_id = NULL,
    sold_team_code = NULL,
    sold_price_in_rupees = NULL,
    sold_at = NULL,
    sold_by_uid = NULL
  WHERE player_id = v_player.player_id;

  INSERT INTO public.auction_history (
    player_id, player_name, set_id, team_id, team_code,
    amount_in_rupees, type, created_by_uid, created_at
  ) VALUES (
    v_player.player_id, v_player.name, v_player.set_id, NULL, NULL,
    0, 'withdrawn', v_admin_uid, v_now
  );

  INSERT INTO public.audit_logs (
    action, actor_uid, actor_email, target_id, summary, details, created_at
  ) VALUES (
    'PLAYER_WITHDRAWN',
    v_admin_uid,
    v_admin_email,
    v_player.player_id,
    format('%s (%s) marked WITHDRAWN', v_player.name, v_player.set_id),
    jsonb_build_object('setId', v_player.set_id),
    v_now
  );

  SELECT count(*) INTO v_unresolved_in_set
  FROM public.players
  WHERE set_id = v_player.set_id
    AND status IN ('available', 'live');

  IF v_unresolved_in_set = 0 THEN
    UPDATE public.auction_sets SET status = 'completed' WHERE set_id = v_player.set_id;
  END IF;

  SELECT * INTO v_settings FROM public.auction_settings WHERE id = 'live' FOR UPDATE;
  IF FOUND AND v_settings.current_player_id = v_player.player_id THEN
    UPDATE public.auction_settings
    SET
      auction_status = 'idle',
      current_player_id = NULL,
      current_bid_in_rupees = 0,
      current_leading_team_id = NULL,
      current_leading_team_code = NULL,
      bid_count = 0,
      last_updated_at = v_now,
      announcement = format('WITHDRAWN: %s (%s) removed from auction pool.', v_player.name, v_player.set_id),
      updated_by_uid = v_admin_uid
    WHERE id = 'live';
  END IF;

  RETURN jsonb_build_object('ok', true, 'playerId', v_player.player_id);
END;
$$;

-- -----------------------------------------------------------------------------
-- 9. PAUSE / RESUME, ANNOUNCEMENT, IDLE STAGE, ACCELERATED ROUND & RECONCILE
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.toggle_pause_auction(
  p_pause boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_uid uuid;
  v_admin_email text;
  v_settings public.auction_settings%ROWTYPE;
  v_next_status text;
  v_now timestamptz := now();
BEGIN
  v_admin_uid := public.assert_authorized_admin();
  SELECT email INTO v_admin_email FROM public.users WHERE id = v_admin_uid;

  SELECT * INTO v_settings FROM public.auction_settings WHERE id = 'live' FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Auction settings not initialized.' USING ERRCODE = 'P0002';
  END IF;

  IF p_pause THEN
    IF v_settings.auction_status = 'paused' THEN
      RAISE EXCEPTION 'Auction is already paused.' USING ERRCODE = 'P0001';
    END IF;

    UPDATE public.auction_settings
    SET
      auction_status = 'paused',
      last_updated_at = v_now,
      announcement = format('AUCTION PAUSED (%s)', COALESCE(v_settings.current_set_id, 'Main Room')),
      updated_by_uid = v_admin_uid
    WHERE id = 'live';

    INSERT INTO public.auction_history (
      player_id, player_name, set_id, team_id, team_code,
      amount_in_rupees, type, note, created_by_uid, created_at
    ) VALUES (
      COALESCE(v_settings.current_player_id, 'ROOM'),
      'Auction Room',
      COALESCE(v_settings.current_set_id, 'M1'),
      NULL, NULL, 0, 'auction_paused', 'Auction paused by admin', v_admin_uid, v_now
    );

    INSERT INTO public.audit_logs (
      action, actor_uid, actor_email, target_id, summary, created_at
    ) VALUES (
      'AUCTION_PAUSED', v_admin_uid, v_admin_email,
      COALESCE(v_settings.current_set_id, 'ROOM'), 'Auction paused by admin', v_now
    );
  ELSE
    IF v_settings.auction_status <> 'paused' THEN
      RAISE EXCEPTION 'Auction is not currently paused.' USING ERRCODE = 'P0001';
    END IF;

    v_next_status := CASE WHEN v_settings.current_player_id IS NOT NULL THEN 'live' ELSE 'idle' END;

    UPDATE public.auction_settings
    SET
      auction_status = v_next_status,
      last_updated_at = v_now,
      announcement = format('AUCTION RESUMED (%s)', COALESCE(v_settings.current_set_id, 'Main Room')),
      updated_by_uid = v_admin_uid
    WHERE id = 'live';

    INSERT INTO public.auction_history (
      player_id, player_name, set_id, team_id, team_code,
      amount_in_rupees, type, note, created_by_uid, created_at
    ) VALUES (
      COALESCE(v_settings.current_player_id, 'ROOM'),
      'Auction Room',
      COALESCE(v_settings.current_set_id, 'M1'),
      NULL, NULL, 0, 'auction_resumed', 'Auction resumed by admin', v_admin_uid, v_now
    );

    INSERT INTO public.audit_logs (
      action, actor_uid, actor_email, target_id, summary, created_at
    ) VALUES (
      'AUCTION_RESUMED', v_admin_uid, v_admin_email,
      COALESCE(v_settings.current_set_id, 'ROOM'), 'Auction resumed by admin', v_now
    );
  END IF;

  RETURN jsonb_build_object('ok', true, 'paused', p_pause);
END;
$$;

CREATE OR REPLACE FUNCTION public.update_auction_announcement(
  p_announcement text,
  p_round_name text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_uid uuid;
  v_admin_email text;
  v_now timestamptz := now();
  v_announcement text := btrim(COALESCE(p_announcement, ''));
  v_round text := COALESCE(NULLIF(btrim(p_round_name), ''), 'Main Mega Auction');
BEGIN
  v_admin_uid := public.assert_authorized_admin();
  SELECT email INTO v_admin_email FROM public.users WHERE id = v_admin_uid;

  UPDATE public.auction_settings
  SET
    announcement = v_announcement,
    round_name = v_round,
    last_updated_at = v_now,
    updated_by_uid = v_admin_uid
  WHERE id = 'live';

  INSERT INTO public.audit_logs (
    action, actor_uid, actor_email, target_id, summary, details, created_at
  ) VALUES (
    'SETTINGS_UPDATED',
    v_admin_uid,
    v_admin_email,
    'live',
    format('Updated announcement / round (%s)', v_round),
    jsonb_build_object('roundName', v_round),
    v_now
  );

  RETURN jsonb_build_object('ok', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.clear_stage_to_idle()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_uid uuid;
  v_now timestamptz := now();
BEGIN
  v_admin_uid := public.assert_authorized_admin();

  UPDATE public.auction_settings
  SET
    auction_status = 'idle',
    current_player_id = NULL,
    current_bid_in_rupees = 0,
    current_leading_team_id = NULL,
    current_leading_team_code = NULL,
    bid_count = 0,
    last_updated_at = v_now,
    updated_by_uid = v_admin_uid
  WHERE id = 'live';

  RETURN jsonb_build_object('ok', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.reopen_unsold_players()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_uid uuid;
  v_admin_email text;
  v_reopened_count integer;
  v_now timestamptz := now();
BEGIN
  v_admin_uid := public.assert_authorized_admin();
  SELECT email INTO v_admin_email FROM public.users WHERE id = v_admin_uid;

  WITH reopened AS (
    UPDATE public.players
    SET status = 'available'
    WHERE status = 'unsold'
    RETURNING player_id
  )
  SELECT count(*) INTO v_reopened_count FROM reopened;

  IF v_reopened_count > 0 THEN
    INSERT INTO public.audit_logs (
      action, actor_uid, actor_email, target_id, summary, details, created_at
    ) VALUES (
      'UNSOLD_REOPENED',
      v_admin_uid,
      v_admin_email,
      'unsold_pool',
      format('Re-opened %s unsold players to available for Accelerated Round', v_reopened_count),
      jsonb_build_object('reopenedCount', v_reopened_count),
      v_now
    );
  END IF;

  RETURN jsonb_build_object('ok', true, 'reopenedCount', v_reopened_count);
END;
$$;

CREATE OR REPLACE FUNCTION public.reconcile_all_team_totals()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_uid uuid;
  v_admin_email text;
  v_team public.teams%ROWTYPE;
  v_spent bigint;
  v_players_count integer;
  v_overseas_count integer;
  v_bat integer;
  v_bowl integer;
  v_ar integer;
  v_wk integer;
  v_now timestamptz := now();
BEGIN
  v_admin_uid := public.assert_authorized_admin();
  SELECT email INTO v_admin_email FROM public.users WHERE id = v_admin_uid;

  FOR v_team IN SELECT * FROM public.teams ORDER BY team_order FOR UPDATE LOOP
    SELECT
      COALESCE(sum(sold_price_in_rupees), 0),
      count(*),
      count(*) FILTER (WHERE country <> 'India' OR nationality_type = 'Overseas'),
      count(*) FILTER (WHERE role = 'Batsman'),
      count(*) FILTER (WHERE role = 'Bowler'),
      count(*) FILTER (WHERE role = 'All-Rounder'),
      count(*) FILTER (WHERE role = 'Wicketkeeper')
    INTO v_spent, v_players_count, v_overseas_count, v_bat, v_bowl, v_ar, v_wk
    FROM public.players
    WHERE status = 'sold'
      AND sold_team_id = v_team.team_id;

    IF v_spent > v_team.initial_purse_in_rupees THEN
      RAISE EXCEPTION 'Reconciliation failed: % spent (% INR) exceeds initial purse.',
        v_team.team_name, v_spent USING ERRCODE = 'P0001';
    END IF;
    IF v_players_count > v_team.max_squad_size THEN
      RAISE EXCEPTION 'Reconciliation failed: % squad size (%) exceeds max (%).',
        v_team.team_name, v_players_count, v_team.max_squad_size USING ERRCODE = 'P0001';
    END IF;
    IF v_overseas_count > v_team.max_overseas THEN
      RAISE EXCEPTION 'Reconciliation failed: % overseas count (%) exceeds max (%).',
        v_team.team_name, v_overseas_count, v_team.max_overseas USING ERRCODE = 'P0001';
    END IF;

    UPDATE public.teams
    SET
      remaining_purse_in_rupees = v_team.initial_purse_in_rupees - v_spent,
      players_count = v_players_count,
      overseas_players_count = v_overseas_count,
      role_counts = jsonb_build_object(
        'Batsman', v_bat,
        'Bowler', v_bowl,
        'All-Rounder', v_ar,
        'Wicketkeeper', v_wk
      )
    WHERE team_id = v_team.team_id;
  END LOOP;

  INSERT INTO public.audit_logs (
    action, actor_uid, actor_email, target_id, summary, created_at
  ) VALUES (
    'PURSES_RECONCILED',
    v_admin_uid,
    v_admin_email,
    'all_teams',
    'Reconciled all 10 team purses and squad counts from sold players',
    v_now
  );

  RETURN jsonb_build_object('ok', true);
END;
$$;

-- -----------------------------------------------------------------------------
-- 10. EXECUTE GRANTS (Authenticated Only + assert_authorized_admin Inside)
-- -----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.activate_auction_set(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.activate_auction_set(text) TO authenticated;

REVOKE ALL ON FUNCTION public.advance_to_next_set(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.advance_to_next_set(text) TO authenticated;

REVOKE ALL ON FUNCTION public.reopen_completed_set(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reopen_completed_set(text, text) TO authenticated;

REVOKE ALL ON FUNCTION public.bring_player_to_stage(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.bring_player_to_stage(text) TO authenticated;

REVOKE ALL ON FUNCTION public.place_live_bid(text, bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.place_live_bid(text, bigint) TO authenticated;

REVOKE ALL ON FUNCTION public.undo_last_bid() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.undo_last_bid() TO authenticated;

REVOKE ALL ON FUNCTION public.hammer_sold() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.hammer_sold() TO authenticated;

REVOKE ALL ON FUNCTION public.hammer_unsold() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.hammer_unsold() TO authenticated;

REVOKE ALL ON FUNCTION public.mark_player_unsold(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mark_player_unsold(text) TO authenticated;

REVOKE ALL ON FUNCTION public.mark_player_withdrawn(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mark_player_withdrawn(text) TO authenticated;

REVOKE ALL ON FUNCTION public.toggle_pause_auction(boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.toggle_pause_auction(boolean) TO authenticated;

REVOKE ALL ON FUNCTION public.update_auction_announcement(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_auction_announcement(text, text) TO authenticated;

REVOKE ALL ON FUNCTION public.clear_stage_to_idle() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.clear_stage_to_idle() TO authenticated;

REVOKE ALL ON FUNCTION public.reopen_unsold_players() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reopen_unsold_players() TO authenticated;

REVOKE ALL ON FUNCTION public.reconcile_all_team_totals() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reconcile_all_team_totals() TO authenticated;

COMMIT;
