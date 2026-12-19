import type {
  AuctionHistoryRecord,
  AuctionSet,
  AuctionSettings,
  AuditLogRecord,
  Player,
  PointGrade,
  RoleCounts,
  Team,
} from '../types';
import type { Database } from '../types/supabase';
import { AUCTION_RULES } from '../utils/rules';

type TeamRow = Database['public']['Tables']['teams']['Row'];
type SetRow = Database['public']['Tables']['auction_sets']['Row'];
type PlayerRow = Database['public']['Tables']['players']['Row'];
type HistoryRow = Database['public']['Tables']['auction_history']['Row'];
type SettingsRow = Database['public']['Tables']['auction_settings']['Row'];
type AuditRow = Database['public']['Tables']['audit_logs']['Row'];

function parseRoleCounts(raw: unknown): RoleCounts {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    Batsman: Number(obj.Batsman ?? 0),
    Bowler: Number(obj.Bowler ?? 0),
    'All-Rounder': Number(obj['All-Rounder'] ?? 0),
    Wicketkeeper: Number(obj.Wicketkeeper ?? 0),
  };
}

export function mapTeamRow(row: TeamRow): Team {
  return {
    teamId: row.team_id,
    order: Number(row.team_order),
    teamName: row.team_name,
    shortCode: row.short_code,
    city: row.city,
    tagline: row.tagline,
    primaryColor: row.primary_color,
    secondaryColor: row.secondary_color,
    logoPath: row.logo_path,
    fallbackLogoPath: row.fallback_logo_path,
    initialPurseInRupees: Number(row.initial_purse_in_rupees),
    remainingPurseInRupees: Number(row.remaining_purse_in_rupees),
    playersCount: Number(row.players_count),
    overseasPlayersCount: Number(row.overseas_players_count),
    roleCounts: parseRoleCounts(row.role_counts),
    minSquadSize: AUCTION_RULES.MIN_SQUAD_SIZE,
    maxSquadSize: Number(row.max_squad_size),
    maxOverseas: Number(row.max_overseas),
  };
}

export function mapAuctionSetRow(row: SetRow): AuctionSet {
  return {
    setId: row.set_id,
    code: row.code,
    name: row.name,
    subtitle: row.subtitle,
    tier: row.tier,
    order: Number(row.set_order),
    totalPlayers: Number(row.total_players),
    indCount: Number(row.ind_count),
    osCount: Number(row.os_count),
    avgPoints: Number(row.avg_points),
    status: row.status,
  };
}

export function mapPlayerRow(row: PlayerRow): Player {
  return {
    playerId: row.player_id,
    name: row.name,
    points: Number(row.points) as PointGrade,
    role: row.role,
    country: row.country,
    nationalityType: row.nationality_type,
    basePriceInRupees: Number(row.base_price_in_rupees),
    basePriceDisplay: row.base_price_display,
    setId: row.set_id,
    setOrder: Number(row.set_order),
    setName: row.set_name,
    tier: row.tier,
    globalIndex: Number(row.global_index),
    matches: Number(row.matches),
    span: row.span,
    isPinnedDeccanLegend: Boolean(row.is_pinned_deccan_legend),
    status: row.status,
    soldTeamId: row.sold_team_id,
    soldTeamCode: row.sold_team_code,
    soldPriceInRupees:
      row.sold_price_in_rupees !== null && row.sold_price_in_rupees !== undefined
        ? Number(row.sold_price_in_rupees)
        : null,
    soldAt: row.sold_at,
    soldByUid: row.sold_by_uid,
  };
}

export function mapAuctionHistoryRow(row: HistoryRow): AuctionHistoryRecord {
  return {
    id: row.id,
    playerId: row.player_id,
    playerName: row.player_name,
    setId: row.set_id,
    teamId: row.team_id,
    teamCode: row.team_code,
    amountInRupees: Number(row.amount_in_rupees),
    type: row.type,
    note: row.note ?? undefined,
    createdByUid: row.created_by_uid,
    createdAt: row.created_at,
  };
}

export function mapAuctionSettingsRow(row: SettingsRow): AuctionSettings {
  return {
    currentSetId: row.current_set_id,
    currentPlayerId: row.current_player_id,
    auctionStatus: row.auction_status,
    auctionStartedAt: row.auction_started_at,
    lastUpdatedAt: row.last_updated_at,
    currentBidInRupees: Number(row.current_bid_in_rupees),
    currentLeadingTeamId: row.current_leading_team_id,
    currentLeadingTeamCode: row.current_leading_team_code,
    bidCount: Number(row.bid_count),
    announcement: row.announcement,
    roundName: row.round_name,
    updatedByUid: row.updated_by_uid,
  };
}

export function mapAuditLogRow(row: AuditRow): AuditLogRecord {
  return {
    id: row.id,
    action: row.action as AuditLogRecord['action'],
    actorUid: row.actor_uid,
    actorEmail: row.actor_email,
    targetId: row.target_id,
    summary: row.summary,
    details:
      row.details && typeof row.details === 'object' && !Array.isArray(row.details)
        ? (row.details as Record<string, unknown>)
        : undefined,
    createdAt: row.created_at,
  };
}

export function toSupabaseError(
  error: { message?: string; details?: string | null; hint?: string | null } | null,
  fallbackMessage: string
): Error {
  if (!error) return new Error(fallbackMessage);
  const message = error.message || fallbackMessage;
  return new Error(message);
}
