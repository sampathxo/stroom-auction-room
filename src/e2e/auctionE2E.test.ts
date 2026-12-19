import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildInitialPlayerRecord,
  CATALOGUE_PLAYERS,
  CATALOGUE_SETS,
} from '../data/catalogueLoader';
import { buildInitialTeamRecord, STROOM_FRANCHISES } from '../data/teams';
import type {
  AuctionHistoryRecord,
  AuctionSet,
  AuctionSettings,
  AuditLogRecord,
  Team,
} from '../types';

/**
 * In-Memory PostgreSQL + RLS + SECURITY DEFINER RPC Simulator
 * Exercises real `src/services/auctionService.ts` calls against Supabase client mocks
 * enforcing RLS (public read-only, admin-only RPCs, immutable history/audit_logs).
 */

type Row = Record<string, unknown>;

class InMemorySupabaseEngine {
  tables = new Map<string, Map<string, Row>>();
  realtimeSubs: Array<{
    table: string;
    filter?: string;
    cb: (payload: { eventType: 'INSERT' | 'UPDATE' | 'DELETE'; new: Row; old: Row }) => void;
  }> = [];
  actorUid: string | null = 'admin-uid-1';
  seq = 0;

  reset(): void {
    this.tables.clear();
    this.realtimeSubs = [];
    this.seq = 0;
    this.actorUid = 'admin-uid-1';

    this.seedRow('users', 'admin-uid-1', {
      id: 'admin-uid-1',
      email: 'admin@stroom.club',
      role: 'admin',
    });

    for (const f of STROOM_FRANCHISES) {
      const rec = buildInitialTeamRecord(f);
      this.seedRow('teams', rec.teamId, {
        team_id: rec.teamId,
        team_order: rec.order,
        team_name: rec.teamName,
        short_code: rec.shortCode,
        city: rec.city,
        tagline: rec.tagline,
        primary_color: rec.primaryColor,
        secondary_color: rec.secondaryColor,
        logo_path: rec.logoPath,
        fallback_logo_path: rec.fallbackLogoPath,
        initial_purse_in_rupees: rec.initialPurseInRupees,
        remaining_purse_in_rupees: rec.remainingPurseInRupees,
        players_count: 0,
        overseas_players_count: 0,
        role_counts: { ...rec.roleCounts },
        max_squad_size: 25,
        max_overseas: 8,
      });
    }

    for (const s of CATALOGUE_SETS) {
      this.seedRow('auction_sets', s.setId, {
        set_id: s.setId,
        code: s.code,
        name: s.name,
        subtitle: s.subtitle,
        tier: s.tier,
        set_order: s.order,
        total_players: s.totalPlayers,
        ind_count: s.indCount,
        os_count: s.osCount,
        avg_points: s.avgPoints,
        status: 'pending',
      });
    }

    for (const seed of CATALOGUE_PLAYERS) {
      const p = buildInitialPlayerRecord(seed);
      this.seedRow('players', p.playerId, {
        player_id: p.playerId,
        name: p.name,
        points: p.points,
        role: p.role,
        country: p.country,
        nationality_type: p.nationalityType,
        base_price_in_rupees: p.basePriceInRupees,
        base_price_display: p.basePriceDisplay,
        set_id: p.setId,
        set_order: p.setOrder,
        set_name: p.setName,
        tier: p.tier,
        global_index: p.globalIndex,
        matches: p.matches,
        span: p.span,
        is_pinned_deccan_legend: p.isPinnedDeccanLegend,
        status: 'available',
        sold_team_id: null,
        sold_team_code: null,
        sold_price_in_rupees: null,
        sold_at: null,
        sold_by_uid: null,
      });
    }

    this.seedRow('auction_settings', 'live', {
      id: 'live',
      current_set_id: null,
      current_player_id: null,
      auction_status: 'idle',
      auction_started_at: null,
      last_updated_at: new Date().toISOString(),
      current_bid_in_rupees: 0,
      current_leading_team_id: null,
      current_leading_team_code: null,
      bid_count: 0,
      announcement: 'STROOM Ready',
      round_name: 'Main Mega Auction',
      updated_by_uid: 'admin-uid-1',
    });
  }

  private getTable(name: string): Map<string, Row> {
    let map = this.tables.get(name);
    if (!map) {
      map = new Map<string, Row>();
      this.tables.set(name, map);
    }
    return map;
  }

  seedRow(table: string, id: string, data: Row): void {
    const map = this.getTable(table);
    const eventType = map.has(id) ? 'UPDATE' : 'INSERT';
    const oldRow = map.get(id) ?? {};
    const cloned = structuredClone(data);
    map.set(id, cloned);
    this.emitRealtime(table, eventType, cloned, oldRow);
  }

  getRow(table: string, id: string): Row | undefined {
    this.assertCanSelect(table, id);
    const val = this.getTable(table).get(id);
    return val ? structuredClone(val) : undefined;
  }

  listRows(table: string): Row[] {
    this.assertCanSelect(table);
    return Array.from(this.getTable(table).values()).map((r) => structuredClone(r));
  }

  private isAdmin(): boolean {
    if (!this.actorUid) return false;
    const u = this.getTable('users').get(this.actorUid);
    return u?.role === 'admin';
  }

  private assertAuthorizedAdmin(): string {
    if (!this.actorUid || !this.isAdmin()) {
      throw new Error('PERMISSION_DENIED: Authorized admin required.');
    }
    return this.actorUid;
  }

  assertCanSelect(table: string, id?: string): void {
    if (table === 'audit_logs' && !this.isAdmin()) {
      throw new Error('PERMISSION_DENIED: Only admins can read audit_logs.');
    }
    if (table === 'users') {
      if (!this.actorUid || (!this.isAdmin() && id !== this.actorUid)) {
        throw new Error('PERMISSION_DENIED: Cannot read private users table.');
      }
    }
  }

  attemptDirectClientWrite(table: string, op: 'insert' | 'update' | 'delete'): void {
    throw new Error(
      `PERMISSION_DENIED: Direct client ${op} on "${table}" is revoked; use vetted RPCs.`
    );
  }

  private nextUuid(prefix: string): string {
    this.seq += 1;
    return `${prefix}-${this.seq}`;
  }

  private emitRealtime(
    table: string,
    eventType: 'INSERT' | 'UPDATE' | 'DELETE',
    newRow: Row,
    oldRow: Row
  ): void {
    for (const sub of this.realtimeSubs) {
      if (sub.table !== table) continue;
      if (sub.filter === 'id=eq.live' && newRow.id !== 'live' && oldRow.id !== 'live') {
        continue;
      }
      sub.cb({
        eventType,
        new: structuredClone(newRow),
        old: structuredClone(oldRow),
      });
    }
  }

  rpc(name: string, args: Record<string, unknown> = {}): Record<string, unknown> {
    const adminUid = this.assertAuthorizedAdmin();
    const now = new Date().toISOString();

    if (name === 'confirm_player_sale') {
      const playerId = String(args.p_player_id ?? '').trim();
      const teamId = String(args.p_team_id ?? '').trim();
      const price = Number(args.p_sold_price_in_rupees);

      const player = this.getTable('players').get(playerId);
      if (!player) throw new Error(`Player "${playerId}" not found.`);
      const team = this.getTable('teams').get(teamId);
      if (!team) throw new Error(`Franchise "${teamId}" not found.`);

      if (player.status === 'sold' || player.sold_team_id !== null) {
        throw new Error(`${String(player.name)} is already SOLD and cannot be sold twice.`);
      }
      if (player.status === 'withdrawn') {
        throw new Error(`${String(player.name)} is WITHDRAWN and cannot be sold.`);
      }
      if (player.status !== 'available' && player.status !== 'live') {
        throw new Error(`${String(player.name)} must be available or live before sale.`);
      }
      if (this.getTable('squads').has(playerId)) {
        throw new Error(`${String(player.name)} is already present in a franchise squad.`);
      }
      if (!Number.isInteger(price) || price < Number(player.base_price_in_rupees)) {
        throw new Error('Sold price cannot be lower than base price.');
      }
      if (Number(team.players_count) >= 25) {
        throw new Error(`${String(team.team_name)} has reached the maximum 25 players.`);
      }
      const isOverseas =
        player.country !== 'India' || player.nationality_type === 'Overseas';
      if (isOverseas && Number(team.overseas_players_count) >= 8) {
        throw new Error(`${String(team.team_name)} has already filled all 8 overseas slots.`);
      }
      const nextPurse = Number(team.remaining_purse_in_rupees) - price;
      if (nextPurse < 0) {
        throw new Error(`${String(team.team_name)} has insufficient remaining purse.`);
      }

      const role = String(player.role);
      const roleCounts = { ...(team.role_counts as Record<string, number>) };
      roleCounts[role] = (roleCounts[role] ?? 0) + 1;

      const historyId = this.nextUuid('hist');
      const auditId = this.nextUuid('audit');

      this.seedRow('squads', playerId, {
        id: this.nextUuid('sq'),
        team_id: teamId,
        player_id: playerId,
        player_name: player.name,
        role: player.role,
        country: player.country,
        nationality_type: player.nationality_type,
        points: player.points,
        set_id: player.set_id,
        sold_price_in_rupees: price,
        sold_at: now,
        sold_by_uid: adminUid,
      });

      this.seedRow('players', playerId, {
        ...player,
        status: 'sold',
        sold_team_id: teamId,
        sold_team_code: team.short_code,
        sold_price_in_rupees: price,
        sold_at: now,
        sold_by_uid: adminUid,
      });

      this.seedRow('teams', teamId, {
        ...team,
        remaining_purse_in_rupees: nextPurse,
        players_count: Number(team.players_count) + 1,
        overseas_players_count:
          Number(team.overseas_players_count) + (isOverseas ? 1 : 0),
        role_counts: roleCounts,
      });

      this.seedRow('auction_history', historyId, {
        id: historyId,
        player_id: playerId,
        player_name: player.name,
        set_id: player.set_id,
        team_id: teamId,
        team_code: team.short_code,
        amount_in_rupees: price,
        type: 'hammer_sold',
        note: null,
        created_by_uid: adminUid,
        created_at: now,
      });

      this.seedRow('audit_logs', auditId, {
        id: auditId,
        action: 'SALE_CONFIRMED',
        actor_uid: adminUid,
        actor_email: 'admin@stroom.club',
        target_id: playerId,
        summary: `${String(player.name)} sold to ${String(team.team_name)}`,
        details: { teamId, amountInRupees: price, historyEventId: historyId },
        created_at: now,
      });

      const setId = String(player.set_id);
      const unresolved = Array.from(this.getTable('players').values()).filter(
        (p) => p.set_id === setId && (p.status === 'available' || p.status === 'live')
      ).length;
      const setObj = this.getTable('auction_sets').get(setId)!;
      this.seedRow('auction_sets', setId, {
        ...setObj,
        status: unresolved === 0 ? 'completed' : 'active',
      });

      const settings = this.getTable('auction_settings').get('live')!;
      const isStaged = settings.current_player_id === playerId;
      this.seedRow('auction_settings', 'live', {
        ...settings,
        auction_status: isStaged ? 'sold' : settings.auction_status,
        current_set_id: isStaged || !settings.current_set_id ? setId : settings.current_set_id,
        current_bid_in_rupees: isStaged ? price : settings.current_bid_in_rupees,
        current_leading_team_id: isStaged ? teamId : settings.current_leading_team_id,
        current_leading_team_code: isStaged
          ? team.short_code
          : settings.current_leading_team_code,
        last_updated_at: now,
        updated_by_uid: adminUid,
      });

      return { ok: true, historyEventId: historyId, auditLogId: auditId };
    }

    if (name === 'reverse_player_sale') {
      const playerId = String(args.p_player_id ?? '').trim();
      const reason = String(args.p_reason ?? '').trim();
      if (!reason) throw new Error('A non-empty reversal reason is required.');
      if (reason.length > 500) {
        throw new Error('Reversal reason must not exceed 500 characters.');
      }

      const player = this.getTable('players').get(playerId);
      if (!player) throw new Error('Player not found.');
      if (player.status !== 'sold' || !player.sold_team_id || !player.sold_price_in_rupees) {
        throw new Error(`${String(player.name)} is not currently in SOLD status.`);
      }
      const teamId = String(player.sold_team_id);
      const team = this.getTable('teams').get(teamId)!;
      const squad = this.getTable('squads').get(playerId);
      if (!squad) throw new Error('Squad record missing.');

      const refund = Number(player.sold_price_in_rupees);
      const isOverseas =
        player.country !== 'India' || player.nationality_type === 'Overseas';
      const role = String(player.role);
      const roleCounts = { ...(team.role_counts as Record<string, number>) };
      roleCounts[role] = roleCounts[role] - 1;

      this.seedRow('teams', teamId, {
        ...team,
        remaining_purse_in_rupees: Number(team.remaining_purse_in_rupees) + refund,
        players_count: Number(team.players_count) - 1,
        overseas_players_count:
          Number(team.overseas_players_count) - (isOverseas ? 1 : 0),
        role_counts: roleCounts,
      });

      this.getTable('squads').delete(playerId);
      this.emitRealtime('squads', 'DELETE', {}, squad);

      this.seedRow('players', playerId, {
        ...player,
        status: 'available',
        sold_team_id: null,
        sold_team_code: null,
        sold_price_in_rupees: null,
        sold_at: null,
        sold_by_uid: null,
      });

      const historyId = this.nextUuid('hist');
      const auditId = this.nextUuid('audit');
      this.seedRow('auction_history', historyId, {
        id: historyId,
        player_id: playerId,
        player_name: player.name,
        set_id: player.set_id,
        team_id: teamId,
        team_code: team.short_code,
        amount_in_rupees: refund,
        type: 'sale_reversed',
        note: reason,
        created_by_uid: adminUid,
        created_at: now,
      });
      this.seedRow('audit_logs', auditId, {
        id: auditId,
        action: 'SALE_REVERSED',
        actor_uid: adminUid,
        actor_email: 'admin@stroom.club',
        target_id: playerId,
        summary: `Reversed sale of ${String(player.name)}`,
        details: { teamId, refundRupees: refund, historyEventId: historyId },
        created_at: now,
      });

      const setObj = this.getTable('auction_sets').get(String(player.set_id))!;
      if (setObj.status === 'pending') {
        this.seedRow('auction_sets', String(player.set_id), { ...setObj, status: 'active' });
      }

      const settings = this.getTable('auction_settings').get('live')!;
      const isStaged = settings.current_player_id === playerId;
      this.seedRow('auction_settings', 'live', {
        ...settings,
        auction_status:
          isStaged &&
          settings.auction_status !== 'paused' &&
          settings.auction_status !== 'completed'
            ? 'idle'
            : settings.auction_status,
        current_player_id: isStaged ? null : settings.current_player_id,
        current_bid_in_rupees: isStaged ? 0 : settings.current_bid_in_rupees,
        current_leading_team_id: isStaged ? null : settings.current_leading_team_id,
        current_leading_team_code: isStaged ? null : settings.current_leading_team_code,
        bid_count: isStaged ? 0 : settings.bid_count,
        last_updated_at: now,
      });

      return { ok: true, historyEventId: historyId, auditLogId: auditId };
    }

    if (name === 'activate_auction_set') {
      const setId = String(args.p_set_id ?? '').trim();
      const setObj = this.getTable('auction_sets').get(setId);
      if (!setObj) throw new Error(`Set ${setId} not found.`);
      const first = Array.from(this.getTable('players').values())
        .filter((p) => p.set_id === setId && (p.status === 'available' || p.status === 'live'))
        .sort((a, b) => Number(a.set_order) - Number(b.set_order))[0];
      if (first) {
        this.seedRow('players', String(first.player_id), { ...first, status: 'live' });
      }
      this.seedRow('auction_sets', setId, { ...setObj, status: 'active' });
      const settings = this.getTable('auction_settings').get('live')!;
      this.seedRow('auction_settings', 'live', {
        ...settings,
        auction_status: first ? 'live' : 'idle',
        current_set_id: setId,
        current_player_id: first ? first.player_id : null,
        current_bid_in_rupees: first ? first.base_price_in_rupees : 0,
        last_updated_at: now,
      });
      return { ok: true };
    }

    if (name === 'mark_player_unsold') {
      const playerId = String(args.p_player_id ?? '').trim();
      const player = this.getTable('players').get(playerId);
      if (!player) throw new Error('Player not found.');
      this.seedRow('players', playerId, { ...player, status: 'unsold' });
      const setId = String(player.set_id);
      const unresolved = Array.from(this.getTable('players').values()).filter(
        (p) => p.set_id === setId && (p.status === 'available' || p.status === 'live')
      ).length;
      const setObj = this.getTable('auction_sets').get(setId)!;
      this.seedRow('auction_sets', setId, {
        ...setObj,
        status: unresolved === 0 ? 'completed' : 'active',
      });
      return { ok: true };
    }

    if (name === 'advance_to_next_set') {
      const currentSetId = String(args.p_current_set_id ?? '').trim();
      const currentSet = this.getTable('auction_sets').get(currentSetId)!;
      const nextSet = Array.from(this.getTable('auction_sets').values())
        .filter((s) => Number(s.set_order) > Number(currentSet.set_order))
        .sort((a, b) => Number(a.set_order) - Number(b.set_order))[0];
      if (!nextSet) return { ok: true, nextSetId: currentSetId };
      const first = Array.from(this.getTable('players').values())
        .filter(
          (p) =>
            p.set_id === nextSet.set_id &&
            (p.status === 'available' || p.status === 'live')
        )
        .sort((a, b) => Number(a.set_order) - Number(b.set_order))[0];
      this.seedRow('auction_sets', currentSetId, { ...currentSet, status: 'completed' });
      this.seedRow('auction_sets', String(nextSet.set_id), { ...nextSet, status: 'active' });
      if (first) {
        this.seedRow('players', String(first.player_id), { ...first, status: 'live' });
      }
      const settings = this.getTable('auction_settings').get('live')!;
      this.seedRow('auction_settings', 'live', {
        ...settings,
        auction_status: first ? 'live' : 'idle',
        current_set_id: nextSet.set_id,
        current_player_id: first ? first.player_id : null,
        current_bid_in_rupees: first ? first.base_price_in_rupees : 0,
        last_updated_at: now,
      });
      return { ok: true, nextSetId: nextSet.set_id };
    }

    throw new Error(`Unhandled RPC "${name}"`);
  }
}

const engine = new InMemorySupabaseEngine();

function makeSupabaseMock() {
  const from = (table: string) => ({
    select: () => {
      const filters: Array<{ col: string; val: unknown }> = [];
      let orderCol: string | null = null;
      let asc = true;

      const exec = () => {
        try {
          let rows = engine.listRows(table);
          for (const f of filters) {
            rows = rows.filter((r) => r[f.col] === f.val);
          }
          if (orderCol) {
            const c = orderCol;
            rows.sort((a, b) =>
              (a[c] as number | string) < (b[c] as number | string)
                ? asc
                  ? -1
                  : 1
                : (a[c] as number | string) > (b[c] as number | string)
                  ? asc
                    ? 1
                    : -1
                  : 0
            );
          }
          return { data: rows, error: null };
        } catch (err) {
          return { data: null, error: { message: (err as Error).message } };
        }
      };

      const chain = {
        eq: (col: string, val: unknown) => {
          filters.push({ col, val });
          return chain;
        },
        order: (col: string, opts?: { ascending?: boolean }) => {
          orderCol = col;
          asc = opts?.ascending ?? true;
          return chain;
        },
        maybeSingle: async () => {
          const res = exec();
          if (res.error) return res;
          return { data: res.data?.[0] ?? null, error: null };
        },
        then: (resolve: (val: unknown) => void) => resolve(exec()),
      };
      return chain;
    },
    insert: async () => {
      try {
        engine.attemptDirectClientWrite(table, 'insert');
        return { error: null };
      } catch (err) {
        return { error: { message: (err as Error).message } };
      }
    },
    update: () => ({
      eq: async () => {
        try {
          engine.attemptDirectClientWrite(table, 'update');
          return { error: null };
        } catch (err) {
          return { error: { message: (err as Error).message } };
        }
      },
    }),
    delete: () => ({
      eq: async () => {
        try {
          engine.attemptDirectClientWrite(table, 'delete');
          return { error: null };
        } catch (err) {
          return { error: { message: (err as Error).message } };
        }
      },
    }),
  });

  const rpc = async (name: string, args?: Record<string, unknown>) => {
    try {
      const data = engine.rpc(name, args);
      return { data, error: null };
    } catch (err) {
      return { data: null, error: { message: (err as Error).message } };
    }
  };

  const channel = () => {
    const entry: {
      table: string;
      filter?: string;
      cb: (payload: { eventType: 'INSERT' | 'UPDATE' | 'DELETE'; new: Row; old: Row }) => void;
    } = {
      table: '',
      cb: () => {},
    };
    const ch = {
      on: (
        _kind: string,
        opts: { table: string; filter?: string },
        cb: (payload: { eventType: 'INSERT' | 'UPDATE' | 'DELETE'; new: Row; old: Row }) => void
      ) => {
        entry.table = opts.table;
        entry.filter = opts.filter;
        entry.cb = cb;
        engine.realtimeSubs.push(entry);
        return ch;
      },
      subscribe: () => ch,
    };
    return ch;
  };

  const removeChannel = async () => 'ok';

  return { from, rpc, channel, removeChannel };
}

let cachedMockClient: ReturnType<typeof makeSupabaseMock> | null = null;
function getMockClient() {
  if (!cachedMockClient) {
    cachedMockClient = makeSupabaseMock();
  }
  return cachedMockClient;
}

vi.mock('../lib/supabase', () => ({
  isSupabaseConfigured: true,
  missingSupabaseKeys: [],
  supabaseConfigError: null,
  get supabase() {
    return getMockClient();
  },
  getSupabaseClient: () => getMockClient(),
}));

const mockClient = getMockClient();

import { mapAuctionSettingsRow, mapTeamRow } from '../lib/supabaseMappers';
import {
  activateAuctionSet,
  advanceToNextSet,
  markPlayerUnsoldDirect,
  reversePlayerSale,
  sellPlayerDirect,
} from '../services/auctionService';

const MS_DHONI_ID = 'm1-03-ms-dhoni';
const BENGALURU_ID = 'bengaluru';
const EIGHT_CRORE_INR = 80_000_000;
const ADMIN_UID = 'admin-uid-1';

describe('STROOM Auction Room End-to-End Test Suite (Supabase Migration)', () => {
  beforeEach(() => {
    engine.reset();
  });

  it('TEST 1 & 2: Sells MS Dhoni to Bengaluru for ₹8 Cr atomically, then rejects duplicate sale', async () => {
    await sellPlayerDirect(MS_DHONI_ID, BENGALURU_ID, EIGHT_CRORE_INR, ADMIN_UID);

    const dhoni = engine.getRow('players', MS_DHONI_ID)!;
    expect(dhoni.status).toBe('sold');
    expect(dhoni.sold_team_id).toBe(BENGALURU_ID);
    expect(dhoni.sold_price_in_rupees).toBe(EIGHT_CRORE_INR);

    const squads = engine.listRows('squads');
    expect(squads.filter((s) => s.team_id === BENGALURU_ID).map((s) => s.player_id)).toContain(
      MS_DHONI_ID
    );
    expect(squads.filter((s) => s.team_id !== BENGALURU_ID)).toHaveLength(0);

    const blrTeam = engine.getRow('teams', BENGALURU_ID)!;
    expect(blrTeam.remaining_purse_in_rupees).toBe(1_200_000_000 - EIGHT_CRORE_INR);
    expect(blrTeam.players_count).toBe(1);

    const history = engine.listRows('auction_history');
    expect(
      history.some(
        (h) =>
          h.type === 'hammer_sold' &&
          h.player_id === MS_DHONI_ID &&
          h.team_id === BENGALURU_ID &&
          h.amount_in_rupees === EIGHT_CRORE_INR
      )
    ).toBe(true);

    await expect(
      sellPlayerDirect(MS_DHONI_ID, 'chennai', 90_000_000, ADMIN_UID)
    ).rejects.toThrow(/cannot be sold twice|already/i);
  });

  it('TEST 3: Rejects purchasing a player when a team has insufficient purse', async () => {
    const che = engine.getRow('teams', 'chennai')!;
    engine.seedRow('teams', 'chennai', {
      ...che,
      remaining_purse_in_rupees: 15_000_000,
    });

    await expect(
      sellPlayerDirect(MS_DHONI_ID, 'chennai', 20_000_000, ADMIN_UID)
    ).rejects.toThrow(/insufficient remaining purse/i);

    expect(engine.getRow('players', MS_DHONI_ID)!.status).toBe('available');
    expect(engine.listRows('squads')).toHaveLength(0);
  });

  it('TEST 4: Rejects adding the 26th player to a team', async () => {
    const mum = engine.getRow('teams', 'mumbai')!;
    engine.seedRow('teams', 'mumbai', { ...mum, players_count: 25 });

    await expect(
      sellPlayerDirect(MS_DHONI_ID, 'mumbai', 20_000_000, ADMIN_UID)
    ).rejects.toThrow(/maximum 25 players/i);

    const after = engine.getRow('teams', 'mumbai')!;
    expect(after.players_count).toBe(25);
    expect(after.remaining_purse_in_rupees).toBe(1_200_000_000);
  });

  it('TEST 5: Rejects adding a 9th overseas player to a team', async () => {
    const kol = engine.getRow('teams', 'kolkata')!;
    engine.seedRow('teams', 'kolkata', {
      ...kol,
      overseas_players_count: 8,
      players_count: 15,
    });
    const abDeVilliersId = 'm1-05-ab-de-villiers';

    await expect(
      sellPlayerDirect(abDeVilliersId, 'kolkata', 20_000_000, ADMIN_UID)
    ).rejects.toThrow(/8 overseas/i);

    expect(engine.getRow('players', abDeVilliersId)!.status).toBe('available');
  });

  it('TEST 6, 7 & 8: Completes all M1 players -> COMPLETED & NEXT SET M2, streams via Realtime to Public Browser 2, and persists across admin refresh', async () => {
    const publicSeenSettings: AuctionSettings[] = [];
    const publicSeenBlrTeams: Team[] = [];

    mockClient
      .channel()
      .on('postgres_changes', { table: 'auction_settings', filter: 'id=eq.live' }, (p) => {
        publicSeenSettings.push(
          mapAuctionSettingsRow(p.new as unknown as Parameters<typeof mapAuctionSettingsRow>[0])
        );
      })
      .subscribe();

    mockClient
      .channel()
      .on('postgres_changes', { table: 'teams' }, (p) => {
        const mapped = mapTeamRow(p.new as unknown as Parameters<typeof mapTeamRow>[0]);
        if (mapped.teamId === BENGALURU_ID) publicSeenBlrTeams.push(mapped);
      })
      .subscribe();

    await activateAuctionSet('M1', ADMIN_UID);

    const m1Players = CATALOGUE_PLAYERS.filter((p) => p.setCode === 'M1');
    expect(m1Players).toHaveLength(12);

    for (const p of m1Players) {
      if (p.id === MS_DHONI_ID) {
        await sellPlayerDirect(p.id, BENGALURU_ID, EIGHT_CRORE_INR, ADMIN_UID);
      } else {
        await markPlayerUnsoldDirect(p.id, ADMIN_UID);
      }
    }

    expect((engine.getRow('auction_sets', 'M1') as unknown as AuctionSet).status).toBe(
      'completed'
    );

    const nextSetId = await advanceToNextSet('M1', ADMIN_UID);
    expect(nextSetId).toBe('M2');

    const latestPublicSettings = publicSeenSettings[publicSeenSettings.length - 1];
    expect(latestPublicSettings.currentSetId).toBe('M2');
    expect(latestPublicSettings.currentPlayerId).toBe('m2-01-jasprit-bumrah');

    const latestPublicBlr = publicSeenBlrTeams[publicSeenBlrTeams.length - 1];
    expect(latestPublicBlr.playersCount).toBe(1);
    expect(latestPublicBlr.remainingPurseInRupees).toBe(
      1_200_000_000 - EIGHT_CRORE_INR
    );

    const restored = mapAuctionSettingsRow(
      engine.getRow('auction_settings', 'live')! as unknown as Parameters<
        typeof mapAuctionSettingsRow
      >[0]
    );
    expect(restored.currentSetId).toBe('M2');
    expect(restored.auctionStatus).toBe('live');
  });

  it('TEST 9 & 10: Public visitor can read auction data (view-only) and is DENIED all admin RPCs, direct writes, and private audit_logs', async () => {
    await sellPlayerDirect(MS_DHONI_ID, BENGALURU_ID, EIGHT_CRORE_INR, ADMIN_UID);
    engine.actorUid = null;

    expect(engine.getRow('players', MS_DHONI_ID)).toBeDefined();
    expect(engine.listRows('teams')).toHaveLength(10);
    expect(engine.listRows('auction_sets')).toHaveLength(26);
    expect(engine.getRow('auction_settings', 'live')).toBeDefined();

    await expect(
      sellPlayerDirect('m1-01-virat-kohli', BENGALURU_ID, 20_000_000)
    ).rejects.toThrow(/PERMISSION_DENIED/);
    await expect(markPlayerUnsoldDirect('m1-01-virat-kohli')).rejects.toThrow(
      /PERMISSION_DENIED/
    );
    await expect(reversePlayerSale(MS_DHONI_ID, 'hack')).rejects.toThrow(
      /PERMISSION_DENIED/
    );

    const directUpdate = await mockClient
      .from('auction_sets')
      .update()
      .eq();
    expect(directUpdate.error?.message).toMatch(/PERMISSION_DENIED/);

    expect(() => engine.listRows('audit_logs')).toThrow(/PERMISSION_DENIED/);
  });

  it('TEST 11 & 14: Authorized admin reverses MS Dhoni sale -> restores purse, squad, status, preserves completed sets/paused state, and records immutable audit trail', async () => {
    await sellPlayerDirect(MS_DHONI_ID, BENGALURU_ID, EIGHT_CRORE_INR, ADMIN_UID);

    const m1 = engine.getRow('auction_sets', 'M1')!;
    engine.seedRow('auction_sets', 'M1', { ...m1, status: 'completed' });
    const live = engine.getRow('auction_settings', 'live')!;
    engine.seedRow('auction_settings', 'live', {
      ...live,
      auction_status: 'paused',
      current_player_id: 'm1-01-virat-kohli',
      current_bid_in_rupees: 50_000_000,
      current_leading_team_id: 'mumbai',
      current_leading_team_code: 'MUM',
      bid_count: 4,
    });

    await expect(reversePlayerSale(MS_DHONI_ID, '   ')).rejects.toThrow(/reason/i);
    await expect(reversePlayerSale(MS_DHONI_ID, 'x'.repeat(501))).rejects.toThrow(/500/);

    await reversePlayerSale(MS_DHONI_ID, '  Audit verified reversal  ');

    const dhoni = engine.getRow('players', MS_DHONI_ID)!;
    expect(dhoni.status).toBe('available');
    expect(dhoni.sold_team_id).toBeNull();
    expect(dhoni.sold_price_in_rupees).toBeNull();

    const blr = engine.getRow('teams', BENGALURU_ID)!;
    expect(blr.remaining_purse_in_rupees).toBe(1_200_000_000);
    expect(blr.players_count).toBe(0);
    expect(engine.listRows('squads')).toHaveLength(0);

    const history = engine.listRows('auction_history') as unknown as Array<
      Partial<AuctionHistoryRecord> & { player_id: string }
    >;
    expect(
      history.some((h) => h.type === 'hammer_sold' && h.player_id === MS_DHONI_ID)
    ).toBe(true);
    expect(
      history.some((h) => h.type === 'sale_reversed' && h.player_id === MS_DHONI_ID)
    ).toBe(true);

    const audits = engine.listRows('audit_logs') as unknown as Array<
      Partial<AuditLogRecord> & { target_id: string }
    >;
    expect(
      audits.some((a) => a.action === 'SALE_REVERSED' && a.target_id === MS_DHONI_ID)
    ).toBe(true);

    expect(engine.getRow('auction_sets', 'M1')!.status).toBe('completed');
    const settingsAfter = engine.getRow('auction_settings', 'live')!;
    expect(settingsAfter.auction_status).toBe('paused');
    expect(settingsAfter.current_player_id).toBe('m1-01-virat-kohli');
    expect(settingsAfter.current_bid_in_rupees).toBe(50_000_000);
    expect(settingsAfter.bid_count).toBe(4);
  });
});
