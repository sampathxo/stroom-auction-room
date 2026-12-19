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
  Player,
  Team,
} from '../types';

/**
 * Transactional In-Memory Firestore + Security Rules Engine
 * Exercises real `src/services/auctionService.ts` business logic and enforces
 * `firestore.rules` permissions (public read, admin-only write, immutable history/auditLogs).
 */

type DocData = Record<string, unknown>;

interface ActorContext {
  uid: string | null;
}

class InMemoryFirestoreEngine {
  collections = new Map<string, Map<string, DocData>>();
  listeners = new Map<string, Set<() => void>>();
  actor: ActorContext = { uid: 'admin-uid-1' };
  autoIdSeq = 0;

  reset(): void {
    this.collections.clear();
    this.listeners.clear();
    this.autoIdSeq = 0;
    this.actor = { uid: 'admin-uid-1' };

    // Seed authorized admin in users/{uid}
    this.seedDoc('users/admin-uid-1', {
      uid: 'admin-uid-1',
      email: 'admin@stroom.club',
      role: 'admin',
    });

    // Seed 10 official teams (₹120 Cr each)
    for (const f of STROOM_FRANCHISES) {
      this.seedDoc(`teams/${f.teamId}`, { ...buildInitialTeamRecord(f) });
    }

    // Seed 26 sets
    for (const s of CATALOGUE_SETS) {
      this.seedDoc(`auctionSets/${s.setId}`, { ...s, status: 'pending' });
    }

    // Seed 400 players
    for (const seed of CATALOGUE_PLAYERS) {
      this.seedDoc(`players/${seed.id}`, { ...buildInitialPlayerRecord(seed) });
    }

    // Seed auctionSettings/live
    this.seedDoc('auctionSettings/live', {
      currentSetId: null,
      currentPlayerId: null,
      auctionStatus: 'idle',
      auctionStartedAt: null,
      lastUpdatedAt: new Date().toISOString(),
      currentBidInRupees: 0,
      currentLeadingTeamId: null,
      currentLeadingTeamCode: null,
      bidCount: 0,
      announcement: 'STROOM Ready',
      roundName: 'Main Mega Auction',
      updatedByUid: 'admin-uid-1',
    });
  }

  private splitPath(path: string): { col: string; id: string } {
    const parts = path.split('/');
    const id = parts.pop()!;
    const col = parts.join('/');
    return { col, id };
  }

  private getColMap(col: string): Map<string, DocData> {
    let map = this.collections.get(col);
    if (!map) {
      map = new Map<string, DocData>();
      this.collections.set(col, map);
    }
    return map;
  }

  seedDoc(path: string, data: DocData): void {
    const { col, id } = this.splitPath(path);
    this.getColMap(col).set(id, structuredClone(data));
  }

  private isAdmin(): boolean {
    if (!this.actor.uid) return false;
    const userDoc = this.getColMap('users').get(this.actor.uid);
    return userDoc?.role === 'admin';
  }

  assertCanRead(path: string): void {
    if (path.startsWith('auditLogs')) {
      if (!this.isAdmin()) {
        throw new Error('PERMISSION_DENIED: Only admins can read auditLogs.');
      }
      return;
    }
    if (path.startsWith('users/')) {
      const { id } = this.splitPath(path);
      if (!this.actor.uid || (this.actor.uid !== id && !this.isAdmin())) {
        throw new Error('PERMISSION_DENIED: Cannot read private user record.');
      }
    }
  }

  assertCanWrite(path: string, op: 'create' | 'update' | 'delete'): void {
    if (path.startsWith('users')) {
      throw new Error('PERMISSION_DENIED: users collection is read-only from client.');
    }
    if (!this.isAdmin()) {
      throw new Error(`PERMISSION_DENIED: Public/non-admin user cannot ${op} ${path}.`);
    }
    if (
      (path.startsWith('auctionHistory') || path.startsWith('auditLogs')) &&
      (op === 'update' || op === 'delete')
    ) {
      throw new Error(
        `PERMISSION_DENIED: ${path} is immutable; ${op} is prohibited by firestore.rules.`
      );
    }
  }

  getDocData(path: string): DocData | undefined {
    this.assertCanRead(path);
    const { col, id } = this.splitPath(path);
    const val = this.getColMap(col).get(id);
    return val ? structuredClone(val) : undefined;
  }

  getDocTyped<T>(path: string): T {
    return this.getDocData(path) as unknown as T;
  }

  listCol(colPath: string): Array<{ id: string; data: DocData }> {
    this.assertCanRead(colPath);
    const map = this.getColMap(colPath);
    return Array.from(map.entries()).map(([id, data]) => ({
      id,
      data: structuredClone(data),
    }));
  }

  inTransaction = false;

  writeDoc(
    path: string,
    data: DocData,
    mode: 'set' | 'merge' | 'update'
  ): void {
    const { col, id } = this.splitPath(path);
    const map = this.getColMap(col);
    const exists = map.has(id);

    this.assertCanWrite(path, exists && mode !== 'set' ? 'update' : exists ? 'update' : 'create');

    if (col === 'players' && exists) {
      const prev = map.get(id)!;
      const next = mode === 'update' || mode === 'merge' ? { ...prev, ...data } : data;
      if (prev.status === 'sold') {
        if (next.status !== 'available') {
          throw new Error(
            `PERMISSION_DENIED: Sold player ${id} cannot be reset to "${String(next.status)}" via ordinary update.`
          );
        }
        const prevTeamId = prev.soldTeamId as string | null;
        if (prevTeamId && this.getColMap(`teams/${prevTeamId}/squad`).has(id)) {
          throw new Error(
            `PERMISSION_DENIED: Sold player ${id} cannot be reset without deleting squad record and refunding ${prevTeamId}.`
          );
        }
      }
      if (next.status === 'sold' && prev.status === 'sold') {
        throw new Error(`PERMISSION_DENIED: Duplicate sale rejected for ${id}.`);
      }
      if (
        next.playerId !== prev.playerId ||
        next.country !== prev.country ||
        next.nationalityType !== prev.nationalityType ||
        next.basePriceInRupees !== prev.basePriceInRupees
      ) {
        throw new Error(`PERMISSION_DENIED: Player ${id} immutable identity fields cannot change.`);
      }
    }

    if (col === 'teams') {
      const prev = exists ? map.get(id)! : {};
      const next = mode === 'update' || mode === 'merge' ? { ...prev, ...data } : data;
      if (
        next.initialPurseInRupees !== 1_200_000_000 ||
        (next.remainingPurseInRupees as number) < 0 ||
        (next.remainingPurseInRupees as number) > 1_200_000_000 ||
        (next.playersCount as number) > 25 ||
        (next.overseasPlayersCount as number) > 8
      ) {
        throw new Error(`PERMISSION_DENIED: Team ${id} purse/squad invariants violated.`);
      }
      const totalsChanged =
        exists &&
        (next.remainingPurseInRupees !== prev.remainingPurseInRupees ||
          next.playersCount !== prev.playersCount ||
          next.overseasPlayersCount !== prev.overseasPlayersCount);
      if (totalsChanged && !this.inTransaction) {
        throw new Error(
          `PERMISSION_DENIED: Team ${id} purse/count change requires atomic sale or reversal transaction.`
        );
      }
    }

    if (/^teams\/[^/]+\/squad$/.test(col)) {
      if (exists) {
        throw new Error(`PERMISSION_DENIED: Duplicate squad record rejected for ${path}.`);
      }
      const teamId = col.split('/')[1];
      if (data.playerId !== id || data.soldTeamId !== teamId) {
        throw new Error(`PERMISSION_DENIED: Squad doc ${path} playerId/soldTeamId mismatch.`);
      }
    }

    if (mode === 'update') {
      if (!exists) throw new Error(`NOT_FOUND: ${path}`);
      map.set(id, { ...map.get(id)!, ...structuredClone(data) });
    } else if (mode === 'merge' && exists) {
      map.set(id, { ...map.get(id)!, ...structuredClone(data) });
    } else {
      map.set(id, structuredClone(data));
    }
    this.notify(col);
  }

  deleteDoc(path: string): void {
    this.assertCanWrite(path, 'delete');
    const { col, id } = this.splitPath(path);
    this.getColMap(col).delete(id);
    this.notify(col);
  }

  subscribe(colOrDocPath: string, cb: () => void): () => void {
    let set = this.listeners.get(colOrDocPath);
    if (!set) {
      set = new Set();
      this.listeners.set(colOrDocPath, set);
    }
    set.add(cb);
    return () => {
      set?.delete(cb);
    };
  }

  private notify(col: string): void {
    this.listeners.get(col)?.forEach((cb) => cb());
    // Notify any doc-level listeners inside this collection
    const map = this.getColMap(col);
    for (const id of map.keys()) {
      this.listeners.get(`${col}/${id}`)?.forEach((cb) => cb());
    }
  }

  nextId(): string {
    this.autoIdSeq += 1;
    return `auto-${this.autoIdSeq}`;
  }
}

const engine = new InMemoryFirestoreEngine();

vi.mock('../firebase/config', () => ({
  isFirebaseConfigured: true,
  missingFirebaseKeys: [],
  getFirebaseServices: () => ({
    app: {},
    auth: {},
    db: { __engine: engine },
    storage: {},
  }),
}));

vi.mock('firebase/firestore', () => {
  type Ref = { id: string; path: string; isCollection?: boolean };
  type QueryObj = {
    colPath: string;
    wheres: Array<{ field: string; value: unknown }>;
    orderField?: string;
    orderDir?: 'asc' | 'desc';
    limitNum?: number;
  };

  const doc = (...args: unknown[]): Ref => {
    const first = args[0] as Ref | Record<string, unknown>;
    if (first && 'isCollection' in first && first.isCollection) {
      const id = (args[1] as string | undefined) ?? engine.nextId();
      return { id, path: `${first.path}/${id}` };
    }
    const segments = args.slice(1) as string[];
    const path = segments.join('/');
    return { id: segments[segments.length - 1] ?? '', path };
  };

  const collection = (_dbOrRef: unknown, ...segments: string[]): Ref => {
    const path = segments.join('/');
    return {
      id: segments[segments.length - 1] ?? '',
      path,
      isCollection: true,
    };
  };

  const where = (field: string, _op: string, value: unknown) => ({
    kind: 'where',
    field,
    value,
  });

  const orderBy = (field: string, dir: 'asc' | 'desc' = 'asc') => ({
    kind: 'orderBy',
    field,
    dir,
  });

  const limit = (n: number) => ({ kind: 'limit', n });

  const query = (colRef: Ref, ...constraints: Array<Record<string, unknown>>): QueryObj => {
    const q: QueryObj = { colPath: colRef.path, wheres: [] };
    for (const c of constraints) {
      if (c.kind === 'where') {
        q.wheres.push({ field: c.field as string, value: c.value });
      } else if (c.kind === 'orderBy') {
        q.orderField = c.field as string;
        q.orderDir = c.dir as 'asc' | 'desc';
      } else if (c.kind === 'limit') {
        q.limitNum = c.n as number;
      }
    }
    return q;
  };

  const evalQuery = (target: Ref | QueryObj) => {
    const q: QueryObj =
      'colPath' in target ? target : { colPath: target.path, wheres: [] };
    let rows = engine.listCol(q.colPath);
    for (const w of q.wheres) {
      rows = rows.filter((r) => r.data[w.field] === w.value);
    }
    if (q.orderField) {
      const f = q.orderField;
      const mult = q.orderDir === 'desc' ? -1 : 1;
      rows.sort((a, b) => {
        const av = a.data[f] as string | number;
        const bv = b.data[f] as string | number;
        return av < bv ? -1 * mult : av > bv ? 1 * mult : 0;
      });
    }
    if (q.limitNum !== undefined) {
      rows = rows.slice(0, q.limitNum);
    }
    return {
      empty: rows.length === 0,
      size: rows.length,
      docs: rows.map((r) => ({
        id: r.id,
        ref: { id: r.id, path: `${q.colPath}/${r.id}` },
        exists: () => true,
        data: () => r.data,
      })),
    };
  };

  const getDocs = async (target: Ref | QueryObj) => evalQuery(target);

  const getDoc = async (ref: Ref) => {
    const data = engine.getDocData(ref.path);
    return {
      id: ref.path.split('/').pop()!,
      exists: () => data !== undefined,
      data: () => data,
    };
  };

  const setDoc = async (ref: Ref, data: DocData, opts?: { merge?: boolean }) => {
    engine.writeDoc(ref.path, data, opts?.merge ? 'merge' : 'set');
  };

  const updateDoc = async (ref: Ref, data: DocData) => {
    engine.writeDoc(ref.path, data, 'update');
  };

  const runTransaction = async <T>(
    _db: unknown,
    fn: (tx: {
      get: (r: Ref) => Promise<{ id: string; exists: () => boolean; data: () => DocData | undefined }>;
      set: (r: Ref, d: DocData, opts?: { merge?: boolean }) => void;
      update: (r: Ref, d: DocData) => void;
      delete: (r: Ref) => void;
    }) => Promise<T>
  ): Promise<T> => {
    // Stage writes atomically and commit only if all assertions succeed
    const stagedOps: Array<() => void> = [];
    const tx = {
      get: async (r: Ref) => getDoc(r),
      set: (r: Ref, d: DocData, opts?: { merge?: boolean }) => {
        stagedOps.push(() =>
          engine.writeDoc(r.path, d, opts?.merge ? 'merge' : 'set')
        );
      },
      update: (r: Ref, d: DocData) => {
        stagedOps.push(() => engine.writeDoc(r.path, d, 'update'));
      },
      delete: (r: Ref) => {
        stagedOps.push(() => engine.deleteDoc(r.path));
      },
    };
    const result = await fn(tx);
    // Snapshot rollback point in case any staged security/integrity write fails
    const backup: Array<[string, Array<[string, DocData]>]> = structuredClone(
      Array.from(engine.collections.entries()).map(
        ([k, m]): [string, Array<[string, DocData]>] => [
          k,
          Array.from(m.entries()),
        ]
      )
    );
    engine.inTransaction = true;
    try {
      for (const op of stagedOps) op();
    } catch (err) {
      engine.collections.clear();
      for (const [k, entries] of backup) {
        engine.collections.set(k, new Map(entries));
      }
      throw err;
    } finally {
      engine.inTransaction = false;
    }
    return result;
  };

  const onSnapshot = (
    target: Ref | QueryObj,
    onNext: (snap: unknown) => void
  ) => {
    const isQuery = 'colPath' in target;
    const isCol = !isQuery && target.isCollection;
    const path = isQuery ? target.colPath : target.path;

    const emit = () => {
      if (isQuery || isCol) {
        onNext(evalQuery(target));
      } else {
        const data = engine.getDocData(path);
        onNext({
          id: path.split('/').pop()!,
          exists: () => data !== undefined,
          data: () => data,
        });
      }
    };

    emit();
    return engine.subscribe(path, emit);
  };

  return {
    collection,
    doc,
    getDoc,
    getDocs,
    limit,
    onSnapshot,
    orderBy,
    query,
    runTransaction,
    serverTimestamp: () => new Date().toISOString(),
    setDoc,
    updateDoc,
    where,
  };
});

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

describe('STROOM Auction Room End-to-End Test Suite (Tests 1–11)', () => {
  beforeEach(() => {
    engine.reset();
  });

  it('TEST 1 & 2: Sells MS Dhoni to Bengaluru for ₹8 Cr atomically, then rejects duplicate sale', async () => {
    await sellPlayerDirect(MS_DHONI_ID, BENGALURU_ID, EIGHT_CRORE_INR, ADMIN_UID);

    const dhoni = engine.getDocTyped<Player>(`players/${MS_DHONI_ID}`);
    expect(dhoni.status).toBe('sold');
    expect(dhoni.soldTeamId).toBe(BENGALURU_ID);
    expect(dhoni.soldPriceInRupees).toBe(EIGHT_CRORE_INR);

    // Bengaluru squad contains MS Dhoni & purse decreased by ₹8 Cr
    const blrSquad = engine.listCol(`teams/${BENGALURU_ID}/squad`);
    expect(blrSquad.map((s) => s.id)).toContain(MS_DHONI_ID);

    const blrTeam = engine.getDocTyped<Team>(`teams/${BENGALURU_ID}`);
    expect(blrTeam.remainingPurseInRupees).toBe(1_200_000_000 - EIGHT_CRORE_INR);
    expect(blrTeam.playersCount).toBe(1);

    // No other team contains MS Dhoni
    for (const f of STROOM_FRANCHISES) {
      if (f.teamId === BENGALURU_ID) continue;
      expect(engine.listCol(`teams/${f.teamId}/squad`)).toHaveLength(0);
    }

    // Auction history permanently records the sale
    const history = engine
      .listCol('auctionHistory')
      .map((r) => r.data as unknown as AuctionHistoryRecord);
    expect(
      history.some(
        (h) =>
          h.type === 'hammer_sold' &&
          h.playerId === MS_DHONI_ID &&
          h.teamId === BENGALURU_ID &&
          h.amountInRupees === EIGHT_CRORE_INR
      )
    ).toBe(true);

    // TEST 2: Selling MS Dhoni again MUST be rejected
    await expect(
      sellPlayerDirect(MS_DHONI_ID, 'chennai', 90_000_000, ADMIN_UID)
    ).rejects.toThrow(/cannot be sold twice|already/i);
  });

  it('TEST 3: Rejects purchasing a player when a team has insufficient purse', async () => {
    const che = engine.getDocTyped<Team>('teams/chennai');
    engine.seedDoc('teams/chennai', {
      ...che,
      remainingPurseInRupees: 15_000_000, // ₹1.50 Cr < ₹2.00 Cr base
    });

    await expect(
      sellPlayerDirect(MS_DHONI_ID, 'chennai', 20_000_000, ADMIN_UID)
    ).rejects.toThrow(/insufficient remaining purse/i);

    const dhoni = engine.getDocTyped<Player>(`players/${MS_DHONI_ID}`);
    expect(dhoni.status).toBe('available');
    expect(engine.listCol('teams/chennai/squad')).toHaveLength(0);
  });

  it('TEST 4: Rejects adding the 26th player to a team', async () => {
    const mumTeam = engine.getDocTyped<Team>('teams/mumbai');
    engine.seedDoc('teams/mumbai', { ...mumTeam, playersCount: 25 });

    await expect(
      sellPlayerDirect(MS_DHONI_ID, 'mumbai', 20_000_000, ADMIN_UID)
    ).rejects.toThrow(/maximum 25 players/i);

    const mum = engine.getDocTyped<Team>('teams/mumbai');
    expect(mum.playersCount).toBe(25);
    expect(mum.remainingPurseInRupees).toBe(1_200_000_000);
  });

  it('TEST 5: Rejects adding a 9th overseas player to a team', async () => {
    const kol = engine.getDocTyped<Team>('teams/kolkata');
    engine.seedDoc('teams/kolkata', { ...kol, overseasPlayersCount: 8, playersCount: 15 });
    const abDeVilliersId = 'm1-05-ab-de-villiers'; // South Africa (Overseas)

    await expect(
      sellPlayerDirect(abDeVilliersId, 'kolkata', 20_000_000, ADMIN_UID)
    ).rejects.toThrow(/8 overseas/i);

    const abd = engine.getDocTyped<Player>(`players/${abDeVilliersId}`);
    expect(abd.status).toBe('available');
  });

  it('TEST 6, 7 & 8: Completes all M1 players -> COMPLETED & NEXT SET M2, streams live to Public Browser 2, and persists across admin refresh', async () => {
    // Public Browser 2 subscribes to real-time Firestore listeners
    const publicSeenSettings: AuctionSettings[] = [];
    const publicSeenBlrTeams: Team[] = [];

    const { onSnapshot, doc, collection } = await import('firebase/firestore');
    const { getFirebaseServices } = await import('../firebase/config');
    const { db } = getFirebaseServices();

    const unsubSettings = onSnapshot(
      doc(db, 'auctionSettings', 'live'),
      (snap) => {
        const data = snap.data() as AuctionSettings | undefined;
        if (data) publicSeenSettings.push(data);
      }
    );
    const unsubTeams = onSnapshot(
      collection(db, 'teams'),
      (snap) => {
        const blr = snap.docs
          .map((d) => d.data() as Team)
          .find((t) => t.teamId === BENGALURU_ID);
        if (blr) publicSeenBlrTeams.push(blr);
      }
    );

    await activateAuctionSet('M1', ADMIN_UID);

    const m1Players = CATALOGUE_PLAYERS.filter((p) => p.setCode === 'M1');
    expect(m1Players).toHaveLength(12);

    // Process all 12 players in M1 (sell #3 MS Dhoni to Bengaluru for ₹8 Cr, others sold/unsold)
    for (const p of m1Players) {
      if (p.id === MS_DHONI_ID) {
        await sellPlayerDirect(p.id, BENGALURU_ID, EIGHT_CRORE_INR, ADMIN_UID);
      } else {
        await markPlayerUnsoldDirect(p.id, ADMIN_UID);
      }
    }

    // M1 must automatically become COMPLETED
    const m1Set = engine.getDocTyped<AuctionSet>('auctionSets/M1');
    expect(m1Set.status).toBe('completed');

    // NEXT SET moves cleanly to M2
    const nextSetId = await advanceToNextSet('M1', ADMIN_UID);
    expect(nextSetId).toBe('M2');

    // TEST 7: Public Browser 2 received all live updates automatically
    const latestPublicSettings =
      publicSeenSettings[publicSeenSettings.length - 1];
    expect(latestPublicSettings.currentSetId).toBe('M2');
    expect(latestPublicSettings.currentPlayerId).toBe('m2-01-jasprit-bumrah');

    const latestPublicBlr = publicSeenBlrTeams[publicSeenBlrTeams.length - 1];
    expect(latestPublicBlr.playersCount).toBe(1);
    expect(latestPublicBlr.remainingPurseInRupees).toBe(
      1_200_000_000 - EIGHT_CRORE_INR
    );

    // TEST 8: Simulated Admin browser refresh reads persisted Firestore state
    const restoredSettings = engine.getDocTyped<AuctionSettings>(
      'auctionSettings/live'
    );
    expect(restoredSettings.currentSetId).toBe('M2');
    expect(restoredSettings.auctionStatus).toBe('live');

    unsubSettings();
    unsubTeams();
  });

  it('TEST 9 & 10: Public visitor can read auction data (view-only) and is DENIED all admin writes and private auditLogs', async () => {
    // Admin performs a valid sale first so reversal attempt reaches Firestore write rules
    await sellPlayerDirect(MS_DHONI_ID, BENGALURU_ID, EIGHT_CRORE_INR, ADMIN_UID);

    engine.actor = { uid: null }; // Unauthenticated public visitor

    // TEST 9: Public reads succeed
    expect(engine.getDocData(`players/${MS_DHONI_ID}`)).toBeDefined();
    expect(engine.listCol('teams')).toHaveLength(10);
    expect(engine.listCol('auctionSets')).toHaveLength(26);
    expect(engine.getDocData('auctionSettings/live')).toBeDefined();

    // TEST 10: Public writes & private auditLogs reads are denied
    await expect(
      sellPlayerDirect('m1-01-virat-kohli', BENGALURU_ID, 20_000_000, 'anonymous')
    ).rejects.toThrow(/PERMISSION_DENIED/);

    await expect(
      markPlayerUnsoldDirect('m1-01-virat-kohli', 'anonymous')
    ).rejects.toThrow(/PERMISSION_DENIED/);

    await expect(
      reversePlayerSale(MS_DHONI_ID, 'hack', 'anonymous')
    ).rejects.toThrow(/PERMISSION_DENIED/);

    expect(() =>
      engine.writeDoc('auctionSets/M1', { status: 'completed' }, 'update')
    ).toThrow(/PERMISSION_DENIED/);

    expect(() => engine.listCol('auditLogs')).toThrow(/PERMISSION_DENIED/);
  });

  it('TEST 11: Authorized admin reverses MS Dhoni sale -> restores purse, squad, status, and preserves original history with audit trail', async () => {
    await sellPlayerDirect(MS_DHONI_ID, BENGALURU_ID, EIGHT_CRORE_INR, ADMIN_UID);

    await reversePlayerSale(
      MS_DHONI_ID,
      'Correction test: wrong franchise selected',
      ADMIN_UID
    );

    const dhoni = engine.getDocTyped<Player>(`players/${MS_DHONI_ID}`);
    expect(dhoni.status).toBe('available');
    expect(dhoni.soldTeamId).toBeNull();
    expect(dhoni.soldPriceInRupees).toBeNull();

    const blr = engine.getDocTyped<Team>(`teams/${BENGALURU_ID}`);
    expect(blr.remainingPurseInRupees).toBe(1_200_000_000);
    expect(blr.playersCount).toBe(0);
    expect(engine.listCol(`teams/${BENGALURU_ID}/squad`)).toHaveLength(0);

    // Original sale record MUST NOT be deleted, and reversal + audit log must exist
    const history = engine
      .listCol('auctionHistory')
      .map((r) => r.data as unknown as AuctionHistoryRecord);
    expect(
      history.some((h) => h.type === 'hammer_sold' && h.playerId === MS_DHONI_ID)
    ).toBe(true);
    expect(
      history.some(
        (h) => h.type === 'sale_reversed' && h.playerId === MS_DHONI_ID
      )
    ).toBe(true);

    const audits = engine
      .listCol('auditLogs')
      .map((r) => r.data as unknown as AuditLogRecord);
    expect(
      audits.some(
        (a) => a.action === 'SALE_REVERSED' && a.targetId === MS_DHONI_ID
      )
    ).toBe(true);

    // Attempting to delete original auctionHistory must be rejected by rules
    const origSaleId = engine
      .listCol('auctionHistory')
      .find((r) => r.data.type === 'hammer_sold')!.id;
    expect(() => engine.deleteDoc(`auctionHistory/${origSaleId}`)).toThrow(
      /PERMISSION_DENIED/
    );
  });

  it('TEST 12: Rejects ordinary sold-player resets, purse/squad rule bypasses, and user role self-escalation', async () => {
    await sellPlayerDirect(MS_DHONI_ID, BENGALURU_ID, EIGHT_CRORE_INR, ADMIN_UID);

    for (const targetStatus of ['available', 'live', 'unsold', 'withdrawn']) {
      expect(() =>
        engine.writeDoc(`players/${MS_DHONI_ID}`, { status: targetStatus }, 'update')
      ).toThrow(/PERMISSION_DENIED/);
    }

    expect(() =>
      engine.writeDoc(
        `teams/${BENGALURU_ID}`,
        { remainingPurseInRupees: -100 },
        'update'
      )
    ).toThrow(/PERMISSION_DENIED/);

    expect(() =>
      engine.writeDoc(`teams/${BENGALURU_ID}`, { playersCount: 26 }, 'update')
    ).toThrow(/PERMISSION_DENIED/);

    expect(() =>
      engine.writeDoc(
        `teams/${BENGALURU_ID}`,
        { overseasPlayersCount: 9 },
        'update'
      )
    ).toThrow(/PERMISSION_DENIED/);

    expect(() =>
      engine.writeDoc(
        'users/attacker-uid',
        { uid: 'attacker-uid', role: 'admin' },
        'set'
      )
    ).toThrow(/PERMISSION_DENIED/);

    expect(() =>
      engine.writeDoc(
        `teams/${BENGALURU_ID}`,
        { remainingPurseInRupees: 900_000_000 },
        'update'
      )
    ).toThrow(/PERMISSION_DENIED/);
  });

  it('TEST 13: Atomic sale and reversal link exact auctionHistory, auditLogs, and squad docs', async () => {
    await sellPlayerDirect(MS_DHONI_ID, BENGALURU_ID, EIGHT_CRORE_INR, ADMIN_UID);
    const soldDhoni = engine.getDocTyped<Player>(`players/${MS_DHONI_ID}`);
    expect(soldDhoni.lastHistoryEventId).toBeTruthy();
    expect(soldDhoni.lastAuditLogId).toBeTruthy();

    const saleHist = engine.getDocTyped<AuctionHistoryRecord>(
      `auctionHistory/${soldDhoni.lastHistoryEventId}`
    );
    const saleAudit = engine.getDocTyped<AuditLogRecord>(
      `auditLogs/${soldDhoni.lastAuditLogId}`
    );
    expect(saleHist.type).toBe('hammer_sold');
    expect(saleHist.amountInRupees).toBe(EIGHT_CRORE_INR);
    expect(saleAudit.action).toBe('SALE_CONFIRMED');

    await reversePlayerSale(MS_DHONI_ID, 'Security audit reversal test', ADMIN_UID);
    const revDhoni = engine.getDocTyped<Player>(`players/${MS_DHONI_ID}`);
    expect(revDhoni.status).toBe('available');
    expect(revDhoni.lastHistoryEventId).not.toBe(soldDhoni.lastHistoryEventId);
    expect(revDhoni.lastAuditLogId).not.toBe(soldDhoni.lastAuditLogId);

    const revHist = engine.getDocTyped<AuctionHistoryRecord>(
      `auctionHistory/${revDhoni.lastHistoryEventId}`
    );
    const revAudit = engine.getDocTyped<AuditLogRecord>(
      `auditLogs/${revDhoni.lastAuditLogId}`
    );
    expect(revHist.type).toBe('sale_reversed');
    expect(revAudit.action).toBe('SALE_REVERSED');
  });

  it('TEST 14: Reversal preserves completed set status, paused/other-player auctionSettings, and rejects invalid reason or roleCounts', async () => {
    await sellPlayerDirect(MS_DHONI_ID, BENGALURU_ID, EIGHT_CRORE_INR, ADMIN_UID);

    // Mark set M1 completed and stage another player (Virat Kohli) while auction is paused
    engine.seedDoc('auctionSets/M1', {
      ...engine.getDocTyped<AuctionSet>('auctionSets/M1'),
      status: 'completed',
    });
    engine.seedDoc('auctionSettings/live', {
      ...engine.getDocTyped<AuctionSettings>('auctionSettings/live'),
      auctionStatus: 'paused',
      currentPlayerId: 'm1-01-virat-kohli',
      currentBidInRupees: 50_000_000,
      currentLeadingTeamId: 'mumbai',
      currentLeadingTeamCode: 'MUM',
      bidCount: 4,
    });

    // Reject empty or >500 char reason
    await expect(reversePlayerSale(MS_DHONI_ID, '   ', ADMIN_UID)).rejects.toThrow(/reason/i);
    await expect(reversePlayerSale(MS_DHONI_ID, 'x'.repeat(501), ADMIN_UID)).rejects.toThrow(/500/);

    await reversePlayerSale(MS_DHONI_ID, '  Audit verified reversal  ', ADMIN_UID);

    // Completed set must stay completed, and paused/other-player settings must stay intact
    expect(engine.getDocTyped<AuctionSet>('auctionSets/M1').status).toBe('completed');
    const settingsAfter = engine.getDocTyped<AuctionSettings>('auctionSettings/live');
    expect(settingsAfter.auctionStatus).toBe('paused');
    expect(settingsAfter.currentPlayerId).toBe('m1-01-virat-kohli');
    expect(settingsAfter.currentBidInRupees).toBe(50_000_000);
    expect(settingsAfter.currentLeadingTeamId).toBe('mumbai');
    expect(settingsAfter.bidCount).toBe(4);
  });
});
