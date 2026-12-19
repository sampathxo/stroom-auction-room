-- =============================================================================
-- STROOM – THE AUCTION ROOM
-- Migration 004: Remove Withdrawal Concept Completely & Restore Withdrawn Players
--
-- Run this in Supabase Dashboard -> SQL Editor to:
--   1. Restore any currently 'withdrawn' players (e.g. Virat Kohli) back to 'available'.
--   2. Re-open any completed sets that now have restored 'available' players.
--   3. Drop public.mark_player_withdrawn(text).
--   4. Remove 'withdrawn' from public.players status CHECK constraint.
--   5. Update RPCs (confirm_player_sale, bring_player_to_stage, advance_to_next_set)
--      so the withdrawal concept no longer exists anywhere in the auction workflow.
-- =============================================================================

BEGIN;

-- 1. Restore any withdrawn players back to the available pool
UPDATE public.players
SET
  status = 'available',
  sold_team_id = NULL,
  sold_team_code = NULL,
  sold_price_in_rupees = NULL,
  sold_at = NULL,
  sold_by_uid = NULL
WHERE status = 'withdrawn';

-- 2. Re-activate any completed set that now has available/live players again
UPDATE public.auction_sets
SET status = 'active'
WHERE status = 'completed'
  AND set_id IN (
    SELECT DISTINCT set_id
    FROM public.players
    WHERE status IN ('available', 'live')
  );

-- 3. Clear any stale WITHDRAWN announcement banner
UPDATE public.auction_settings
SET announcement = 'Welcome to STROOM – THE AUCTION ROOM | 10 Franchises • ₹120 Cr Purse • 400-Player Mega Auction'
WHERE id = 'live'
  AND announcement LIKE 'WITHDRAWN:%';

-- 4. Drop mark_player_withdrawn RPC completely
DROP FUNCTION IF EXISTS public.mark_player_withdrawn(text);

-- 5. Tighten public.players status constraint to ('available', 'live', 'sold', 'unsold')
DO $$
DECLARE
  v_con record;
BEGIN
  FOR v_con IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public'
      AND t.relname = 'players'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ILIKE '%withdrawn%'
  LOOP
    EXECUTE format('ALTER TABLE public.players DROP CONSTRAINT %I', v_con.conname);
  END LOOP;
END;
$$;

ALTER TABLE public.players
  ADD CONSTRAINT players_status_check
  CHECK (status IN ('available', 'live', 'sold', 'unsold'));

-- 6. Refresh confirm_player_sale without withdrawn status branch
CREATE OR REPLACE FUNCTION public.confirm_player_sale(
  p_player_id text,
  p_team_id text,
  p_sold_price_in_rupees bigint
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
  v_team public.teams%ROWTYPE;
  v_settings public.auction_settings%ROWTYPE;
  v_is_overseas boolean;
  v_next_purse bigint;
  v_current_role_count integer;
  v_updated_roles jsonb;
  v_history_id uuid;
  v_audit_id uuid;
  v_now timestamptz := now();
  v_unresolved_in_set integer;
  v_is_staged boolean;
BEGIN
  v_admin_uid := public.assert_authorized_admin();
  SELECT email INTO v_admin_email FROM public.users WHERE id = v_admin_uid;

  IF p_player_id IS NULL OR btrim(p_player_id) = '' THEN
    RAISE EXCEPTION 'player_id is required.' USING ERRCODE = '22023';
  END IF;
  IF p_team_id IS NULL OR btrim(p_team_id) = '' THEN
    RAISE EXCEPTION 'team_id is required.' USING ERRCODE = '22023';
  END IF;
  IF p_sold_price_in_rupees IS NULL OR p_sold_price_in_rupees <= 0 THEN
    RAISE EXCEPTION 'Sold price must be a positive integer in INR.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_player FROM public.players WHERE player_id = btrim(p_player_id) FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Player "%" not found.', p_player_id USING ERRCODE = 'P0002';
  END IF;

  SELECT * INTO v_team FROM public.teams WHERE team_id = btrim(p_team_id) FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Franchise "%" not found.', p_team_id USING ERRCODE = 'P0002';
  END IF;

  IF v_player.status = 'sold' OR v_player.sold_team_id IS NOT NULL THEN
    RAISE EXCEPTION '% is already SOLD and cannot be sold twice.', v_player.name USING ERRCODE = 'P0001';
  END IF;
  IF v_player.status NOT IN ('available', 'live') THEN
    RAISE EXCEPTION '% has status "%" and must be available or live before confirming a sale.',
      v_player.name, v_player.status
      USING ERRCODE = 'P0001';
  END IF;
  IF EXISTS (SELECT 1 FROM public.squads s WHERE s.player_id = v_player.player_id) THEN
    RAISE EXCEPTION '% is already present in a franchise squad.', v_player.name USING ERRCODE = '23505';
  END IF;

  IF p_sold_price_in_rupees < v_player.base_price_in_rupees THEN
    RAISE EXCEPTION 'Sold price (₹% INR) cannot be lower than base price (%).',
      p_sold_price_in_rupees, v_player.base_price_display
      USING ERRCODE = 'P0001';
  END IF;

  IF v_team.players_count >= v_team.max_squad_size THEN
    RAISE EXCEPTION '% has reached the maximum squad size of % players.',
      v_team.team_name, v_team.max_squad_size
      USING ERRCODE = 'P0001';
  END IF;

  v_is_overseas := (v_player.country <> 'India' OR v_player.nationality_type = 'Overseas');
  IF v_is_overseas AND v_team.overseas_players_count >= v_team.max_overseas THEN
    RAISE EXCEPTION '% has already filled all % overseas squad slots.',
      v_team.team_name, v_team.max_overseas
      USING ERRCODE = 'P0001';
  END IF;

  v_next_purse := v_team.remaining_purse_in_rupees - p_sold_price_in_rupees;
  IF v_next_purse < 0 THEN
    RAISE EXCEPTION '% has insufficient remaining purse (₹% INR remaining).',
      v_team.team_name, v_team.remaining_purse_in_rupees
      USING ERRCODE = 'P0001';
  END IF;

  v_current_role_count := COALESCE((v_team.role_counts ->> v_player.role)::integer, 0);
  v_updated_roles := jsonb_set(
    COALESCE(v_team.role_counts, '{}'::jsonb),
    ARRAY[v_player.role],
    to_jsonb(v_current_role_count + 1),
    true
  );

  INSERT INTO public.squads (
    team_id, player_id, player_name, role, country, nationality_type,
    points, set_id, sold_price_in_rupees, sold_at, sold_by_uid
  ) VALUES (
    v_team.team_id, v_player.player_id, v_player.name, v_player.role,
    v_player.country, v_player.nationality_type, v_player.points,
    v_player.set_id, p_sold_price_in_rupees, v_now, v_admin_uid
  );

  UPDATE public.players
  SET
    status = 'sold',
    sold_team_id = v_team.team_id,
    sold_team_code = v_team.short_code,
    sold_price_in_rupees = p_sold_price_in_rupees,
    sold_at = v_now,
    sold_by_uid = v_admin_uid
  WHERE player_id = v_player.player_id;

  UPDATE public.teams
  SET
    remaining_purse_in_rupees = v_next_purse,
    players_count = players_count + 1,
    overseas_players_count = overseas_players_count + CASE WHEN v_is_overseas THEN 1 ELSE 0 END,
    role_counts = v_updated_roles
  WHERE team_id = v_team.team_id;

  INSERT INTO public.auction_history (
    player_id, player_name, set_id, team_id, team_code,
    amount_in_rupees, type, created_by_uid, created_at
  ) VALUES (
    v_player.player_id, v_player.name, v_player.set_id, v_team.team_id, v_team.short_code,
    p_sold_price_in_rupees, 'hammer_sold', v_admin_uid, v_now
  )
  RETURNING id INTO v_history_id;

  INSERT INTO public.audit_logs (
    action, actor_uid, actor_email, target_id, summary, details, created_at
  ) VALUES (
    'SALE_CONFIRMED',
    v_admin_uid,
    v_admin_email,
    v_player.player_id,
    format('%s sold to %s for %s INR', v_player.name, v_team.team_name, p_sold_price_in_rupees),
    jsonb_build_object(
      'teamId', v_team.team_id,
      'amountInRupees', p_sold_price_in_rupees,
      'setId', v_player.set_id,
      'historyEventId', v_history_id
    ),
    v_now
  )
  RETURNING id INTO v_audit_id;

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
      auction_status = CASE WHEN v_is_staged THEN 'sold' ELSE v_settings.auction_status END,
      current_set_id = CASE WHEN v_is_staged OR v_settings.current_set_id IS NULL THEN v_player.set_id ELSE v_settings.current_set_id END,
      current_bid_in_rupees = CASE WHEN v_is_staged THEN p_sold_price_in_rupees ELSE v_settings.current_bid_in_rupees END,
      current_leading_team_id = CASE WHEN v_is_staged THEN v_team.team_id ELSE v_settings.current_leading_team_id END,
      current_leading_team_code = CASE WHEN v_is_staged THEN v_team.short_code ELSE v_settings.current_leading_team_code END,
      last_updated_at = v_now,
      announcement = format('SOLD! %s joins %s (%s)', v_player.name, v_team.team_name, v_team.short_code),
      updated_by_uid = v_admin_uid
    WHERE id = 'live';
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'playerId', v_player.player_id,
    'teamId', v_team.team_id,
    'soldPriceInRupees', p_sold_price_in_rupees,
    'historyEventId', v_history_id,
    'auditLogId', v_audit_id
  );
END;
$$;

-- 7. Refresh bring_player_to_stage without withdrawn status branch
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

  SELECT * INTO v_settings FROM public.auction_settings WHERE id = 'live' FOR UPDATE;
  IF FOUND THEN
    IF v_settings.auction_status = 'paused' THEN
      RAISE EXCEPTION 'Auction is paused. Resume the auction before staging a player.' USING ERRCODE = 'P0001';
    END IF;
    IF v_settings.current_player_id IS NOT NULL
       AND v_settings.current_player_id <> v_player.player_id THEN
      SELECT * INTO v_prev_player FROM public.players WHERE player_id = v_settings.current_player_id FOR UPDATE;
      IF FOUND AND v_prev_player.status = 'live' THEN
        UPDATE public.players SET status = 'available' WHERE player_id = v_prev_player.player_id;
      END IF;
    END IF;
  END IF;

  -- Ensure only the newly staged player holds 'live' status
  UPDATE public.players SET status = 'available' WHERE status = 'live' AND player_id <> v_player.player_id;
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

COMMIT;
