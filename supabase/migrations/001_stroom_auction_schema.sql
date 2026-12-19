-- =============================================================================
-- STROOM – THE AUCTION ROOM
-- Step 5: Complete Supabase PostgreSQL Schema, RLS, & Atomic Sale/Reversal RPCs
--
-- IMPORTANT:
--   - Supports all 400 original players across the exact 26 set codes (M1..UBO3)
--     listed in STROOM_Final_Auction_Catalogue_400.pdf Schedule (cover mentions
--     "24 sets" while the official sequence/schedule tables list 26 distinct set codes).
--   - Supports all 10 official franchise teams with ₹120 Cr (1,200,000,000 INR) purse.
--   - Enforces max squad size = 25 and max overseas players = 8.
--   - Does NOT enforce a minimum squad size of 18 (unless explicitly approved later).
-- =============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. USERS (Roles & Admin Access Control)
-- -----------------------------------------------------------------------------
CREATE TABLE public.users (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL UNIQUE,
  display_name text,
  role text NOT NULL DEFAULT 'viewer' CHECK (role IN ('admin', 'viewer')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 2. TEAMS (Exactly 10 Official Franchises, ₹120 Cr Purse Each)
-- -----------------------------------------------------------------------------
CREATE TABLE public.teams (
  team_id text PRIMARY KEY,
  team_order smallint NOT NULL UNIQUE CHECK (team_order BETWEEN 1 AND 10),
  team_name text NOT NULL UNIQUE,
  short_code text NOT NULL UNIQUE,
  city text NOT NULL,
  tagline text NOT NULL DEFAULT '',
  primary_color text NOT NULL,
  secondary_color text NOT NULL,
  logo_path text NOT NULL,
  fallback_logo_path text NOT NULL,
  initial_purse_in_rupees bigint NOT NULL DEFAULT 1200000000
    CHECK (initial_purse_in_rupees = 1200000000),
  remaining_purse_in_rupees bigint NOT NULL DEFAULT 1200000000
    CHECK (remaining_purse_in_rupees >= 0 AND remaining_purse_in_rupees <= initial_purse_in_rupees),
  players_count smallint NOT NULL DEFAULT 0
    CHECK (players_count >= 0 AND players_count <= max_squad_size),
  overseas_players_count smallint NOT NULL DEFAULT 0
    CHECK (
      overseas_players_count >= 0
      AND overseas_players_count <= max_overseas
      AND overseas_players_count <= players_count
    ),
  role_counts jsonb NOT NULL DEFAULT '{"Batsman": 0, "Bowler": 0, "All-Rounder": 0, "Wicketkeeper": 0}'::jsonb,
  max_squad_size smallint NOT NULL DEFAULT 25 CHECK (max_squad_size = 25),
  max_overseas smallint NOT NULL DEFAULT 8 CHECK (max_overseas = 8),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 3. AUCTION SETS (Preserves All 26 Set Codes M1..UBO3 in Exact Sequence)
-- -----------------------------------------------------------------------------
CREATE TABLE public.auction_sets (
  set_id text PRIMARY KEY,
  code text NOT NULL UNIQUE CHECK (code = set_id),
  name text NOT NULL,
  subtitle text NOT NULL DEFAULT '',
  tier text NOT NULL CHECK (tier IN ('Capped', 'Uncapped')),
  set_order smallint NOT NULL UNIQUE CHECK (set_order BETWEEN 1 AND 26),
  total_players integer NOT NULL CHECK (total_players > 0),
  ind_count integer NOT NULL DEFAULT 0 CHECK (ind_count >= 0),
  os_count integer NOT NULL DEFAULT 0 CHECK (os_count >= 0),
  avg_points numeric(4, 2) NOT NULL CHECK (avg_points >= 6.00 AND avg_points <= 10.00),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'completed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT auction_sets_ind_os_sum_chk CHECK (ind_count + os_count = total_players)
);

-- -----------------------------------------------------------------------------
-- 4. PLAYERS (400 Unique Catalogue Players, Integer INR Base & Sold Prices)
-- -----------------------------------------------------------------------------
CREATE TABLE public.players (
  player_id text PRIMARY KEY,
  name text NOT NULL,
  points numeric(3, 1) NOT NULL CHECK (points IN (10.0, 9.5, 9.0, 8.5, 8.0, 7.5, 7.0, 6.0)),
  role text NOT NULL CHECK (role IN ('Batsman', 'Bowler', 'All-Rounder', 'Wicketkeeper')),
  country text NOT NULL,
  nationality_type text NOT NULL CHECK (
    (country = 'India' AND nationality_type = 'Indian')
    OR (country <> 'India' AND nationality_type = 'Overseas')
  ),
  base_price_in_rupees bigint NOT NULL CHECK (base_price_in_rupees > 0),
  base_price_display text NOT NULL,
  set_id text NOT NULL REFERENCES public.auction_sets(set_id) ON UPDATE CASCADE ON DELETE RESTRICT,
  set_order smallint NOT NULL CHECK (set_order >= 1),
  set_name text NOT NULL,
  tier text NOT NULL CHECK (tier IN ('Capped', 'Uncapped')),
  global_index integer NOT NULL UNIQUE CHECK (global_index BETWEEN 1 AND 400),
  matches integer NOT NULL DEFAULT 0 CHECK (matches >= 0),
  span text NOT NULL DEFAULT '',
  is_pinned_deccan_legend boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'available'
    CHECK (status IN ('available', 'live', 'sold', 'unsold', 'withdrawn')),
  sold_team_id text REFERENCES public.teams(team_id) ON UPDATE CASCADE ON DELETE RESTRICT,
  sold_team_code text,
  sold_price_in_rupees bigint,
  sold_at timestamptz,
  sold_by_uid uuid REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT players_unique_set_order UNIQUE (set_id, set_order),
  CONSTRAINT players_sale_consistency_chk CHECK (
    (
      status = 'sold'
      AND sold_team_id IS NOT NULL
      AND sold_team_code IS NOT NULL
      AND sold_price_in_rupees IS NOT NULL
      AND sold_price_in_rupees >= base_price_in_rupees
      AND sold_at IS NOT NULL
    )
    OR (
      status <> 'sold'
      AND sold_team_id IS NULL
      AND sold_team_code IS NULL
      AND sold_price_in_rupees IS NULL
      AND sold_at IS NULL
    )
  )
);

CREATE INDEX idx_players_set_order ON public.players (set_id, set_order);
CREATE INDEX idx_players_status ON public.players (status);
CREATE INDEX idx_players_sold_team ON public.players (sold_team_id) WHERE sold_team_id IS NOT NULL;
CREATE INDEX idx_players_role_country ON public.players (role, country);

-- -----------------------------------------------------------------------------
-- 5. SQUADS (Single-Team Ownership Enforced via UNIQUE(player_id))
-- -----------------------------------------------------------------------------
CREATE TABLE public.squads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id text NOT NULL REFERENCES public.teams(team_id) ON UPDATE CASCADE ON DELETE RESTRICT,
  player_id text NOT NULL UNIQUE REFERENCES public.players(player_id) ON UPDATE CASCADE ON DELETE RESTRICT,
  player_name text NOT NULL,
  role text NOT NULL CHECK (role IN ('Batsman', 'Bowler', 'All-Rounder', 'Wicketkeeper')),
  country text NOT NULL,
  nationality_type text NOT NULL CHECK (nationality_type IN ('Indian', 'Overseas')),
  points numeric(3, 1) NOT NULL CHECK (points IN (10.0, 9.5, 9.0, 8.5, 8.0, 7.5, 7.0, 6.0)),
  set_id text NOT NULL REFERENCES public.auction_sets(set_id) ON UPDATE CASCADE ON DELETE RESTRICT,
  sold_price_in_rupees bigint NOT NULL CHECK (sold_price_in_rupees > 0),
  sold_at timestamptz NOT NULL DEFAULT now(),
  sold_by_uid uuid REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT squads_team_player_unique UNIQUE (team_id, player_id)
);

CREATE INDEX idx_squads_team_id ON public.squads (team_id);

-- -----------------------------------------------------------------------------
-- 6. AUCTION HISTORY (Permanent, Append-Only Event Stream)
-- -----------------------------------------------------------------------------
CREATE TABLE public.auction_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id text NOT NULL,
  player_name text NOT NULL,
  set_id text NOT NULL,
  team_id text REFERENCES public.teams(team_id) ON UPDATE CASCADE ON DELETE RESTRICT,
  team_code text,
  amount_in_rupees bigint NOT NULL DEFAULT 0 CHECK (amount_in_rupees >= 0),
  type text NOT NULL CHECK (
    type IN (
      'opening',
      'increment',
      'hammer_sold',
      'hammer_unsold',
      'withdrawn',
      'sale_reversed',
      'set_started',
      'set_reopened',
      'auction_paused',
      'auction_resumed',
      'undo'
    )
  ),
  note text,
  created_by_uid uuid NOT NULL REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_auction_history_created_at ON public.auction_history (created_at DESC);
CREATE INDEX idx_auction_history_player_id ON public.auction_history (player_id);

-- -----------------------------------------------------------------------------
-- 7. AUCTION SETTINGS (Singleton Live Room State)
-- -----------------------------------------------------------------------------
CREATE TABLE public.auction_settings (
  id text PRIMARY KEY DEFAULT 'live' CHECK (id = 'live'),
  current_set_id text REFERENCES public.auction_sets(set_id) ON UPDATE CASCADE ON DELETE SET NULL,
  current_player_id text REFERENCES public.players(player_id) ON UPDATE CASCADE ON DELETE SET NULL,
  auction_status text NOT NULL DEFAULT 'idle'
    CHECK (auction_status IN ('idle', 'live', 'paused', 'sold', 'unsold', 'completed')),
  auction_started_at timestamptz,
  last_updated_at timestamptz NOT NULL DEFAULT now(),
  current_bid_in_rupees bigint NOT NULL DEFAULT 0 CHECK (current_bid_in_rupees >= 0),
  current_leading_team_id text REFERENCES public.teams(team_id) ON UPDATE CASCADE ON DELETE SET NULL,
  current_leading_team_code text,
  bid_count integer NOT NULL DEFAULT 0 CHECK (bid_count >= 0),
  announcement text NOT NULL DEFAULT
    'Welcome to STROOM – THE AUCTION ROOM | 10 Franchises • ₹120 Cr Purse • 400-Player Mega Auction',
  round_name text NOT NULL DEFAULT 'Main Mega Auction',
  updated_by_uid uuid REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE SET NULL
);

-- -----------------------------------------------------------------------------
-- 8. AUDIT LOGS (Private Admin-Only Immutable Compliance Trail)
-- -----------------------------------------------------------------------------
CREATE TABLE public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  action text NOT NULL CHECK (
    action IN (
      'SALE_CONFIRMED',
      'SALE_REVERSED',
      'PLAYER_UNSOLD',
      'PLAYER_WITHDRAWN',
      'SET_STARTED',
      'SET_ADVANCED',
      'SET_REOPENED',
      'AUCTION_PAUSED',
      'AUCTION_RESUMED',
      'DATABASE_IMPORTED',
      'PURSES_RECONCILED',
      'UNSOLD_REOPENED',
      'PLAYER_UPDATED',
      'SETTINGS_UPDATED'
    )
  ),
  actor_uid uuid NOT NULL REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  actor_email text,
  target_id text NOT NULL,
  summary text NOT NULL,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_audit_logs_created_at ON public.audit_logs (created_at DESC);
CREATE INDEX idx_audit_logs_target_id ON public.audit_logs (target_id);

-- -----------------------------------------------------------------------------
-- 9. TRIGGERS: Timestamp Maintenance & Immutability Protection
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TRIGGER trg_teams_updated_at
  BEFORE UPDATE ON public.teams
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TRIGGER trg_auction_sets_updated_at
  BEFORE UPDATE ON public.auction_sets
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TRIGGER trg_players_updated_at
  BEFORE UPDATE ON public.players
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE OR REPLACE FUNCTION public.prevent_log_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Records in % are immutable and cannot be updated or deleted.', TG_TABLE_NAME
    USING ERRCODE = '42501';
END;
$$;

CREATE TRIGGER trg_auction_history_immutable
  BEFORE UPDATE OR DELETE ON public.auction_history
  FOR EACH ROW EXECUTE FUNCTION public.prevent_log_mutation();

CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_log_mutation();

-- -----------------------------------------------------------------------------
-- 10. AUTHORIZATION HELPERS (Role-Based Access Control)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.users u
    WHERE u.id = auth.uid()
      AND u.role = 'admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.assert_authorized_admin()
RETURNS uuid
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_role text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication is required for auctioneer operations.'
      USING ERRCODE = '42501';
  END IF;

  SELECT role INTO v_role FROM public.users WHERE id = v_uid;
  IF v_role IS DISTINCT FROM 'admin' THEN
    RAISE EXCEPTION 'User % does not hold admin authorization in public.users.', v_uid
      USING ERRCODE = '42501';
  END IF;

  RETURN v_uid;
END;
$$;

-- -----------------------------------------------------------------------------
-- 11. ROW-LEVEL SECURITY (Public Read-Only vs Private Admin & No Direct Client Writes)
-- -----------------------------------------------------------------------------
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auction_sets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.squads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auction_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auction_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Public read-only access for intended live auction portal tables
CREATE POLICY teams_public_read ON public.teams FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY auction_sets_public_read ON public.auction_sets FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY players_public_read ON public.players FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY squads_public_read ON public.squads FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY auction_history_public_read ON public.auction_history FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY auction_settings_public_read ON public.auction_settings FOR SELECT TO anon, authenticated USING (true);

-- Private tables: users (self or admin read) and audit_logs (admin-only read)
CREATE POLICY users_self_or_admin_read ON public.users
  FOR SELECT TO authenticated
  USING (auth.uid() = id OR public.is_admin());

CREATE POLICY audit_logs_admin_read ON public.audit_logs
  FOR SELECT TO authenticated
  USING (public.is_admin());

GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT ON
  public.teams,
  public.auction_sets,
  public.players,
  public.squads,
  public.auction_history,
  public.auction_settings
TO anon, authenticated;
GRANT SELECT ON public.users, public.audit_logs TO authenticated;

-- Lock down direct client INSERT/UPDATE/DELETE across all auction tables;
-- critical mutations must execute atomically through vetted SECURITY DEFINER RPCs.
REVOKE INSERT, UPDATE, DELETE ON public.users FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.teams FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.auction_sets FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.players FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.squads FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.auction_history FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.auction_settings FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.audit_logs FROM anon, authenticated;

-- -----------------------------------------------------------------------------
-- 12. ATOMIC RPC: CONFIRM PLAYER SALE (All-or-Nothing PostgreSQL Transaction)
-- -----------------------------------------------------------------------------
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

  -- Lock player and team rows in deterministic order to prevent concurrent double sales
  SELECT * INTO v_player FROM public.players WHERE player_id = btrim(p_player_id) FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Player "%" not found.', p_player_id USING ERRCODE = 'P0002';
  END IF;

  SELECT * INTO v_team FROM public.teams WHERE team_id = btrim(p_team_id) FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Franchise "%" not found.', p_team_id USING ERRCODE = 'P0002';
  END IF;

  -- Reject duplicate sale, withdrawn, unsold, or already-assigned player
  IF v_player.status = 'sold' OR v_player.sold_team_id IS NOT NULL THEN
    RAISE EXCEPTION '% is already SOLD and cannot be sold twice.', v_player.name USING ERRCODE = 'P0001';
  END IF;
  IF v_player.status = 'withdrawn' THEN
    RAISE EXCEPTION '% is WITHDRAWN and cannot be sold.', v_player.name USING ERRCODE = 'P0001';
  END IF;
  IF v_player.status NOT IN ('available', 'live') THEN
    RAISE EXCEPTION '% has status "%" and must be available or live before confirming a sale.',
      v_player.name, v_player.status
      USING ERRCODE = 'P0001';
  END IF;
  IF EXISTS (SELECT 1 FROM public.squads s WHERE s.player_id = v_player.player_id) THEN
    RAISE EXCEPTION '% is already present in a franchise squad.', v_player.name USING ERRCODE = '23505';
  END IF;

  -- Validate base price floor
  IF p_sold_price_in_rupees < v_player.base_price_in_rupees THEN
    RAISE EXCEPTION 'Sold price (₹% INR) cannot be lower than base price (%).',
      p_sold_price_in_rupees, v_player.base_price_display
      USING ERRCODE = 'P0001';
  END IF;

  -- Enforce max squad size (25), max overseas (8), and purse solvency (no min-18 block)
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

  -- 1. Create squad ownership record
  INSERT INTO public.squads (
    team_id, player_id, player_name, role, country, nationality_type,
    points, set_id, sold_price_in_rupees, sold_at, sold_by_uid
  ) VALUES (
    v_team.team_id, v_player.player_id, v_player.name, v_player.role,
    v_player.country, v_player.nationality_type, v_player.points,
    v_player.set_id, p_sold_price_in_rupees, v_now, v_admin_uid
  );

  -- 2. Mark player SOLD
  UPDATE public.players
  SET
    status = 'sold',
    sold_team_id = v_team.team_id,
    sold_team_code = v_team.short_code,
    sold_price_in_rupees = p_sold_price_in_rupees,
    sold_at = v_now,
    sold_by_uid = v_admin_uid
  WHERE player_id = v_player.player_id;

  -- 3. Deduct team purse & increment squad / overseas / role counts
  UPDATE public.teams
  SET
    remaining_purse_in_rupees = v_next_purse,
    players_count = players_count + 1,
    overseas_players_count = overseas_players_count + CASE WHEN v_is_overseas THEN 1 ELSE 0 END,
    role_counts = v_updated_roles
  WHERE team_id = v_team.team_id;

  -- 4. Append permanent auction history event
  INSERT INTO public.auction_history (
    player_id, player_name, set_id, team_id, team_code,
    amount_in_rupees, type, created_by_uid, created_at
  ) VALUES (
    v_player.player_id, v_player.name, v_player.set_id, v_team.team_id, v_team.short_code,
    p_sold_price_in_rupees, 'hammer_sold', v_admin_uid, v_now
  )
  RETURNING id INTO v_history_id;

  -- 5. Append immutable audit log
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

  -- 6. Sync auction_sets completion status
  SELECT count(*) INTO v_unresolved_in_set
  FROM public.players
  WHERE set_id = v_player.set_id
    AND status IN ('available', 'live');

  UPDATE public.auction_sets
  SET status = CASE WHEN v_unresolved_in_set = 0 THEN 'completed' ELSE 'active' END
  WHERE set_id = v_player.set_id;

  -- 7. Update singleton auction_settings if present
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

-- -----------------------------------------------------------------------------
-- 13. ATOMIC RPC: REVERSE PLAYER SALE (Strict Validation, Preserves Completed Sets)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reverse_player_sale(
  p_player_id text,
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
  v_reason text;
  v_player public.players%ROWTYPE;
  v_team public.teams%ROWTYPE;
  v_squad public.squads%ROWTYPE;
  v_set public.auction_sets%ROWTYPE;
  v_settings public.auction_settings%ROWTYPE;
  v_is_overseas boolean;
  v_refund bigint;
  v_next_purse bigint;
  v_current_role_count integer;
  v_updated_roles jsonb;
  v_history_id uuid;
  v_audit_id uuid;
  v_now timestamptz := now();
  v_is_staged boolean;
BEGIN
  v_admin_uid := public.assert_authorized_admin();
  SELECT email INTO v_admin_email FROM public.users WHERE id = v_admin_uid;

  IF p_player_id IS NULL OR btrim(p_player_id) = '' THEN
    RAISE EXCEPTION 'player_id is required.' USING ERRCODE = '22023';
  END IF;
  IF p_reason IS NULL OR btrim(p_reason) = '' THEN
    RAISE EXCEPTION 'A non-empty reversal reason is required.' USING ERRCODE = '22023';
  END IF;
  v_reason := btrim(p_reason);
  IF char_length(v_reason) > 500 THEN
    RAISE EXCEPTION 'Reversal reason must not exceed 500 characters.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_player FROM public.players WHERE player_id = btrim(p_player_id) FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Player "%" not found.', p_player_id USING ERRCODE = 'P0002';
  END IF;

  IF v_player.status <> 'sold' OR v_player.sold_team_id IS NULL OR v_player.sold_price_in_rupees IS NULL THEN
    RAISE EXCEPTION '% is not currently in SOLD status.', v_player.name USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_team FROM public.teams WHERE team_id = v_player.sold_team_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Assigned team "%" not found.', v_player.sold_team_id USING ERRCODE = 'P0002';
  END IF;

  SELECT * INTO v_squad FROM public.squads WHERE player_id = v_player.player_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Squad record missing for % on %.', v_player.name, v_team.team_id USING ERRCODE = 'P0002';
  END IF;

  IF v_squad.team_id <> v_team.team_id OR v_squad.sold_price_in_rupees <> v_player.sold_price_in_rupees THEN
    RAISE EXCEPTION 'Squad record mismatch for %.', v_player.name USING ERRCODE = 'P0001';
  END IF;

  v_refund := v_player.sold_price_in_rupees;
  v_is_overseas := (v_player.country <> 'India' OR v_player.nationality_type = 'Overseas');
  v_next_purse := v_team.remaining_purse_in_rupees + v_refund;

  IF v_next_purse > v_team.initial_purse_in_rupees THEN
    RAISE EXCEPTION 'Refund (% INR) would exceed % initial ₹120 Cr purse.',
      v_refund, v_team.team_name USING ERRCODE = 'P0001';
  END IF;
  IF v_team.players_count < 1 THEN
    RAISE EXCEPTION 'Team % has inconsistent players_count (%).',
      v_team.team_id, v_team.players_count USING ERRCODE = 'P0001';
  END IF;
  IF v_is_overseas AND v_team.overseas_players_count < 1 THEN
    RAISE EXCEPTION 'Team % has inconsistent overseas_players_count (%).',
      v_team.team_id, v_team.overseas_players_count USING ERRCODE = 'P0001';
  END IF;

  v_current_role_count := (v_team.role_counts ->> v_player.role)::integer;
  IF v_current_role_count IS NULL OR v_current_role_count < 1 THEN
    RAISE EXCEPTION 'Team % has inconsistent role_counts for %.',
      v_team.team_id, v_player.role USING ERRCODE = 'P0001';
  END IF;
  v_updated_roles := jsonb_set(
    v_team.role_counts,
    ARRAY[v_player.role],
    to_jsonb(v_current_role_count - 1),
    true
  );

  -- 1. Refund exact purse & decrement squad / overseas / role counts
  UPDATE public.teams
  SET
    remaining_purse_in_rupees = v_next_purse,
    players_count = players_count - 1,
    overseas_players_count = overseas_players_count - CASE WHEN v_is_overseas THEN 1 ELSE 0 END,
    role_counts = v_updated_roles
  WHERE team_id = v_team.team_id;

  -- 2. Remove squad assignment
  DELETE FROM public.squads WHERE id = v_squad.id;

  -- 3. Return player to available pool
  UPDATE public.players
  SET
    status = 'available',
    sold_team_id = NULL,
    sold_team_code = NULL,
    sold_price_in_rupees = NULL,
    sold_at = NULL,
    sold_by_uid = NULL
  WHERE player_id = v_player.player_id;

  -- 4. Append immutable sale_reversed history record
  INSERT INTO public.auction_history (
    player_id, player_name, set_id, team_id, team_code,
    amount_in_rupees, type, note, created_by_uid, created_at
  ) VALUES (
    v_player.player_id, v_player.name, v_player.set_id, v_team.team_id, v_team.short_code,
    v_refund, 'sale_reversed', v_reason, v_admin_uid, v_now
  )
  RETURNING id INTO v_history_id;

  -- 5. Append immutable audit log
  INSERT INTO public.audit_logs (
    action, actor_uid, actor_email, target_id, summary, details, created_at
  ) VALUES (
    'SALE_REVERSED',
    v_admin_uid,
    v_admin_email,
    v_player.player_id,
    format('Reversed sale of %s from %s (%s INR): %s', v_player.name, v_team.team_name, v_refund, v_reason),
    jsonb_build_object(
      'teamId', v_team.team_id,
      'refundRupees', v_refund,
      'setId', v_player.set_id,
      'historyEventId', v_history_id
    ),
    v_now
  )
  RETURNING id INTO v_audit_id;

  -- 6. Preserve completed set status; promote pending set to active if needed
  SELECT * INTO v_set FROM public.auction_sets WHERE set_id = v_player.set_id FOR UPDATE;
  IF FOUND AND v_set.status = 'pending' THEN
    UPDATE public.auction_sets SET status = 'active' WHERE set_id = v_set.set_id;
  END IF;

  -- 7. Update singleton auction_settings without clobbering paused/completed or another staged player
  SELECT * INTO v_settings FROM public.auction_settings WHERE id = 'live' FOR UPDATE;
  IF FOUND THEN
    v_is_staged := (v_settings.current_player_id = v_player.player_id);
    UPDATE public.auction_settings
    SET
      auction_status = CASE
        WHEN v_is_staged AND v_settings.auction_status NOT IN ('paused', 'completed') THEN 'idle'
        ELSE v_settings.auction_status
      END,
      current_player_id = CASE WHEN v_is_staged THEN NULL ELSE v_settings.current_player_id END,
      current_bid_in_rupees = CASE WHEN v_is_staged THEN 0 ELSE v_settings.current_bid_in_rupees END,
      current_leading_team_id = CASE WHEN v_is_staged THEN NULL ELSE v_settings.current_leading_team_id END,
      current_leading_team_code = CASE WHEN v_is_staged THEN NULL ELSE v_settings.current_leading_team_code END,
      bid_count = CASE WHEN v_is_staged THEN 0 ELSE v_settings.bid_count END,
      last_updated_at = v_now,
      announcement = format('CORRECTION: Sale of %s to %s reversed; player returned to %s available pool.',
        v_player.name, v_team.short_code, v_player.set_id),
      updated_by_uid = v_admin_uid
    WHERE id = 'live';
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'playerId', v_player.player_id,
    'teamId', v_team.team_id,
    'refundRupees', v_refund,
    'historyEventId', v_history_id,
    'auditLogId', v_audit_id
  );
END;
$$;

-- Restrict RPC execution strictly to authenticated users (and assert_authorized_admin inside)
REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

REVOKE ALL ON FUNCTION public.assert_authorized_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.assert_authorized_admin() TO authenticated;

REVOKE ALL ON FUNCTION public.confirm_player_sale(text, text, bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.confirm_player_sale(text, text, bigint) TO authenticated;

REVOKE ALL ON FUNCTION public.reverse_player_sale(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reverse_player_sale(text, text) TO authenticated;

-- -----------------------------------------------------------------------------
-- 14. SUPABASE REALTIME PUBLICATION
-- -----------------------------------------------------------------------------
ALTER PUBLICATION supabase_realtime ADD TABLE
  public.teams,
  public.auction_sets,
  public.players,
  public.squads,
  public.auction_history,
  public.auction_settings,
  public.audit_logs;

COMMIT;
