-- =============================================================================
-- STROOM – THE AUCTION ROOM
-- Migration 003: Explicit Schema USAGE & Table SELECT Privileges
--
-- PostgreSQL requires both table-level GRANT SELECT and RLS policies for PostgREST
-- reads by `anon` and `authenticated` roles.
-- =============================================================================

BEGIN;

GRANT USAGE ON SCHEMA public TO anon, authenticated;

-- Public portal read-only tables (RLS allows SELECT for anon & authenticated)
GRANT SELECT ON
  public.teams,
  public.auction_sets,
  public.players,
  public.squads,
  public.auction_history,
  public.auction_settings
TO anon, authenticated;

-- Private tables (RLS restricts users to self/admin and audit_logs to admins only)
GRANT SELECT ON
  public.users,
  public.audit_logs
TO authenticated;

COMMIT;
