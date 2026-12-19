import { initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore, type Transaction } from 'firebase-admin/firestore';
import { HttpsError, onCall, type CallableRequest } from 'firebase-functions/v2/https';

initializeApp();
const db = getFirestore();

const INITIAL_PURSE_IN_RUPEES = 1_200_000_000;
const MAX_SQUAD_SIZE = 25;
const MAX_OVERSEAS_SQUAD = 8;
const MIN_SQUAD_SIZE = 18;
const MIN_RESERVE_PER_SLOT = 3_000_000;

const COLLECTIONS = {
  USERS: 'users',
  PLAYERS: 'players',
  TEAMS: 'teams',
  AUCTION_SETS: 'auctionSets',
  AUCTION_HISTORY: 'auctionHistory',
  AUCTION_SETTINGS: 'auctionSettings',
  AUDIT_LOGS: 'auditLogs',
} as const;

const LIVE_SETTINGS_DOC_ID = 'live';

interface PlayerDoc {
  playerId: string;
  name: string;
  points: number;
  role: 'Batsman' | 'Bowler' | 'All-Rounder' | 'Wicketkeeper';
  country: string;
  nationalityType: 'Indian' | 'Overseas';
  basePriceInRupees: number;
  setId: string;
  status: 'available' | 'live' | 'sold' | 'unsold' | 'withdrawn';
  soldTeamId: string | null;
  soldTeamCode: string | null;
  soldPriceInRupees: number | null;
}

interface TeamDoc {
  teamId: string;
  teamName: string;
  shortCode: string;
  initialPurseInRupees: number;
  remainingPurseInRupees: number;
  playersCount: number;
  overseasPlayersCount: number;
  roleCounts: Record<string, number>;
  minSquadSize?: number;
  maxSquadSize?: number;
  maxOverseas?: number;
}

interface AuctionSettingsDoc {
  currentSetId: string | null;
  currentPlayerId: string | null;
  auctionStatus: 'idle' | 'live' | 'paused' | 'sold' | 'unsold' | 'completed';
  auctionStartedAt: string | null;
  currentBidInRupees: number;
  currentLeadingTeamId: string | null;
  currentLeadingTeamCode: string | null;
  bidCount: number;
}

/**
 * Verifies authentication AND authoritative `users/{uid}.role === 'admin'`.
 * Required because Firebase Admin SDK bypasses Firestore Security Rules.
 */
async function assertAuthorizedAdmin(request: CallableRequest<unknown>): Promise<string> {
  const uid = request.auth?.uid;
  if (!uid) {
    throw new HttpsError('unauthenticated', 'Authentication is required for auction controls.');
  }
  const userSnap = await db.collection(COLLECTIONS.USERS).doc(uid).get();
  if (!userSnap.exists || userSnap.data()?.role !== 'admin') {
    throw new HttpsError(
      'permission-denied',
      `User "${uid}" is not authorized with role="admin" in ${COLLECTIONS.USERS}/${uid}.`
    );
  }
  return uid;
}

function isOverseasPlayer(player: Pick<PlayerDoc, 'country' | 'nationalityType'>): boolean {
  return player.country !== 'India' || player.nationalityType === 'Overseas';
}

function formatInr(amountInRupees: number): string {
  if (amountInRupees >= 10_000_000) {
    return `₹${(amountInRupees / 10_000_000).toFixed(2).replace(/\.00$/, '')} Cr`;
  }
  return `₹${(amountInRupees / 100_000).toFixed(2).replace(/\.00$/, '')} L`;
}

async function syncSetCompletion(setId: string): Promise<void> {
  const snap = await db.collection(COLLECTIONS.PLAYERS).where('setId', '==', setId).get();
  const allResolved = snap.docs.every((d) => {
    const status = (d.data() as PlayerDoc).status;
    return status === 'sold' || status === 'unsold' || status === 'withdrawn';
  });
  if (allResolved) {
    await db
      .collection(COLLECTIONS.AUCTION_SETS)
      .doc(setId)
      .set({ status: 'completed' }, { merge: true });
  }
}

async function executeAtomicSale(
  tx: Transaction,
  adminUid: string,
  playerId: string,
  teamId: string,
  finalPriceInRupees: number
): Promise<string> {
  if (!Number.isInteger(finalPriceInRupees) || finalPriceInRupees <= 0) {
    throw new HttpsError('invalid-argument', 'Sale price must be a positive integer in INR.');
  }

  const settingsRef = db.collection(COLLECTIONS.AUCTION_SETTINGS).doc(LIVE_SETTINGS_DOC_ID);
  const playerRef = db.collection(COLLECTIONS.PLAYERS).doc(playerId);
  const teamRef = db.collection(COLLECTIONS.TEAMS).doc(teamId);
  const squadRef = teamRef.collection('squad').doc(playerId);

  const [settingsSnap, playerSnap, teamSnap, squadSnap] = await Promise.all([
    tx.get(settingsRef),
    tx.get(playerRef),
    tx.get(teamRef),
    tx.get(squadRef),
  ]);

  if (!playerSnap.exists) {
    throw new HttpsError('not-found', `Player "${playerId}" does not exist.`);
  }
  if (!teamSnap.exists) {
    throw new HttpsError('not-found', `Team "${teamId}" does not exist.`);
  }

  const player = playerSnap.data() as PlayerDoc;
  const team = teamSnap.data() as TeamDoc;

  if (squadSnap.exists || player.status === 'sold' || player.soldTeamId !== null) {
    throw new HttpsError(
      'failed-precondition',
      `${player.name} is already SOLD/assigned and cannot be sold twice.`
    );
  }
  if (player.status === 'withdrawn') {
    throw new HttpsError('failed-precondition', `${player.name} is withdrawn.`);
  }
  if (finalPriceInRupees < player.basePriceInRupees) {
    throw new HttpsError(
      'failed-precondition',
      `Sale price (${formatInr(finalPriceInRupees)}) cannot be below base price (${formatInr(player.basePriceInRupees)}).`
    );
  }
  if (team.initialPurseInRupees !== INITIAL_PURSE_IN_RUPEES) {
    throw new HttpsError('failed-precondition', 'Team initial purse integrity mismatch.');
  }
  if (team.playersCount >= MAX_SQUAD_SIZE) {
    throw new HttpsError(
      'failed-precondition',
      `${team.teamName} has reached the maximum squad size of ${MAX_SQUAD_SIZE}.`
    );
  }

  const overseas = isOverseasPlayer(player);
  if (overseas && team.overseasPlayersCount >= MAX_OVERSEAS_SQUAD) {
    throw new HttpsError(
      'failed-precondition',
      `${team.teamName} has already filled all ${MAX_OVERSEAS_SQUAD} overseas slots.`
    );
  }

  const nextPurse = team.remainingPurseInRupees - finalPriceInRupees;
  if (nextPurse < 0) {
    throw new HttpsError(
      'failed-precondition',
      `${team.teamName} has insufficient purse (${formatInr(team.remainingPurseInRupees)} remaining).`
    );
  }

  const slotsAfterThis = Math.max(0, (team.minSquadSize ?? MIN_SQUAD_SIZE) - (team.playersCount + 1));
  if (nextPurse < slotsAfterThis * MIN_RESERVE_PER_SLOT) {
    throw new HttpsError(
      'failed-precondition',
      `Sale leaves less than ₹30L per slot required to complete ${team.minSquadSize ?? MIN_SQUAD_SIZE} players.`
    );
  }

  const timestamp = new Date().toISOString();
  const historyRef = db.collection(COLLECTIONS.AUCTION_HISTORY).doc();
  const auditRef = db.collection(COLLECTIONS.AUDIT_LOGS).doc();
  const updatedRoleCounts = {
    ...(team.roleCounts ?? {}),
    [player.role]: ((team.roleCounts ?? {})[player.role] ?? 0) + 1,
  };

  // 1. Update player
  tx.update(playerRef, {
    status: 'sold',
    soldTeamId: team.teamId,
    soldTeamCode: team.shortCode,
    soldPriceInRupees: finalPriceInRupees,
    soldAt: timestamp,
    soldByUid: adminUid,
    lastHistoryEventId: historyRef.id,
    lastAuditLogId: auditRef.id,
  });

  // 2. Update selected team's purse and counts
  tx.update(teamRef, {
    remainingPurseInRupees: nextPurse,
    playersCount: team.playersCount + 1,
    overseasPlayersCount: team.overseasPlayersCount + (overseas ? 1 : 0),
    roleCounts: updatedRoleCounts,
    lastTransactionPlayerId: player.playerId,
    lastTransactionType: 'sale',
  });

  // 3. Create squad record matching playerId, soldTeamId, and soldPriceInRupees
  tx.set(squadRef, {
    playerId: player.playerId,
    soldTeamId: team.teamId,
    name: player.name,
    role: player.role,
    country: player.country,
    nationalityType: player.nationalityType,
    points: player.points,
    setId: player.setId,
    soldPriceInRupees: finalPriceInRupees,
    soldAt: timestamp,
    soldByUid: adminUid,
  });

  // 4. Add immutable auction history record
  tx.set(historyRef, {
    playerId: player.playerId,
    playerName: player.name,
    setId: player.setId,
    teamId: team.teamId,
    teamCode: team.shortCode,
    amountInRupees: finalPriceInRupees,
    type: 'hammer_sold',
    createdByUid: adminUid,
    createdAt: timestamp,
    serverCreatedAt: FieldValue.serverTimestamp(),
  });

  // 5. Add immutable audit log
  tx.set(auditRef, {
    action: 'SALE_CONFIRMED',
    actorUid: adminUid,
    targetId: player.playerId,
    summary: `${player.name} sold to ${team.teamName} for ${formatInr(finalPriceInRupees)}`,
    details: {
      teamId: team.teamId,
      amountInRupees: finalPriceInRupees,
      setId: player.setId,
    },
    createdAt: timestamp,
    serverCreatedAt: FieldValue.serverTimestamp(),
  });

  tx.set(
    db.collection(COLLECTIONS.AUCTION_SETS).doc(player.setId),
    { status: 'active' },
    { merge: true }
  );

  const settings = settingsSnap.data() as AuctionSettingsDoc | undefined;
  const isStagedPlayer = settings?.currentPlayerId === player.playerId;
  tx.set(
    settingsRef,
    {
      auctionStatus: isStagedPlayer ? 'sold' : (settings?.auctionStatus ?? 'idle'),
      currentSetId: player.setId,
      currentPlayerId: isStagedPlayer ? player.playerId : (settings?.currentPlayerId ?? null),
      auctionStartedAt: settings?.auctionStartedAt ?? timestamp,
      lastUpdatedAt: timestamp,
      currentBidInRupees: isStagedPlayer ? finalPriceInRupees : (settings?.currentBidInRupees ?? 0),
      currentLeadingTeamId: isStagedPlayer ? team.teamId : (settings?.currentLeadingTeamId ?? null),
      currentLeadingTeamCode: isStagedPlayer ? team.shortCode : (settings?.currentLeadingTeamCode ?? null),
      announcement: `SOLD! ${player.name} joins ${team.teamName} (${team.shortCode})`,
      updatedByUid: adminUid,
      serverUpdatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true }
  );

  return player.setId;
}

export const confirmPlayerSale = onCall(
  { region: 'asia-south1' },
  async (request: CallableRequest<{ playerId?: string; teamId?: string; finalPriceInRupees?: number }>) => {
    const adminUid = await assertAuthorizedAdmin(request);
    const { playerId, teamId, finalPriceInRupees } = request.data ?? {};
    if (typeof playerId !== 'string' || typeof teamId !== 'string' || typeof finalPriceInRupees !== 'number') {
      throw new HttpsError('invalid-argument', 'playerId, teamId, and finalPriceInRupees are required.');
    }

    const soldSetId = await db.runTransaction((tx) =>
      executeAtomicSale(tx, adminUid, playerId, teamId, finalPriceInRupees)
    );
    await syncSetCompletion(soldSetId);
    return { ok: true, playerId, teamId, finalPriceInRupees };
  }
);

export const confirmLiveHammerSale = onCall(
  { region: 'asia-south1' },
  async (request: CallableRequest<Record<string, never>>) => {
    const adminUid = await assertAuthorizedAdmin(request);
    const soldSetId = await db.runTransaction(async (tx) => {
      const settingsSnap = await tx.get(
        db.collection(COLLECTIONS.AUCTION_SETTINGS).doc(LIVE_SETTINGS_DOC_ID)
      );
      if (!settingsSnap.exists) {
        throw new HttpsError('failed-precondition', 'Auction settings not initialized.');
      }
      const settings = settingsSnap.data() as AuctionSettingsDoc;
      if (
        (settings.auctionStatus !== 'live' && settings.auctionStatus !== 'paused') ||
        !settings.currentPlayerId ||
        !settings.currentLeadingTeamId
      ) {
        throw new HttpsError(
          'failed-precondition',
          'Cannot hammer SOLD without a live player and a leading franchise.'
        );
      }
      return executeAtomicSale(
        tx,
        adminUid,
        settings.currentPlayerId,
        settings.currentLeadingTeamId,
        settings.currentBidInRupees
      );
    });
    await syncSetCompletion(soldSetId);
    return { ok: true };
  }
);

const MAX_REVERSAL_REASON_LENGTH = 500;
const VALID_PLAYER_ROLES: ReadonlySet<PlayerDoc['role']> = new Set([
  'Batsman',
  'Bowler',
  'All-Rounder',
  'Wicketkeeper',
]);

export const reversePlayerSale = onCall(
  { region: 'asia-south1' },
  async (request: CallableRequest<{ playerId?: unknown; reason?: unknown }>) => {
    const adminUid = await assertAuthorizedAdmin(request);
    const { playerId: rawPlayerId, reason: rawReason } = request.data ?? {};

    if (typeof rawPlayerId !== 'string') {
      throw new HttpsError('invalid-argument', 'playerId must be a string.');
    }
    const playerId = rawPlayerId.trim();
    if (!playerId || playerId.includes('/') || playerId.length > 128) {
      throw new HttpsError('invalid-argument', 'A valid playerId is required.');
    }

    if (typeof rawReason !== 'string') {
      throw new HttpsError('invalid-argument', 'reason must be a string.');
    }
    const trimmedReason = rawReason.trim();
    if (!trimmedReason) {
      throw new HttpsError('invalid-argument', 'A non-empty reversal reason is required.');
    }
    if (trimmedReason.length > MAX_REVERSAL_REASON_LENGTH) {
      throw new HttpsError(
        'invalid-argument',
        `reason must not exceed ${MAX_REVERSAL_REASON_LENGTH} characters.`
      );
    }

    await db.runTransaction(async (tx) => {
      const settingsRef = db.collection(COLLECTIONS.AUCTION_SETTINGS).doc(LIVE_SETTINGS_DOC_ID);
      const playerRef = db.collection(COLLECTIONS.PLAYERS).doc(playerId);
      const [settingsSnap, playerSnap] = await Promise.all([
        tx.get(settingsRef),
        tx.get(playerRef),
      ]);

      if (!playerSnap.exists) {
        throw new HttpsError('not-found', `Player "${playerId}" was not found.`);
      }
      if (!settingsSnap.exists) {
        throw new HttpsError('failed-precondition', 'Live auction settings document is missing.');
      }

      const player = playerSnap.data() as Partial<PlayerDoc>;
      if (player.playerId !== playerId) {
        throw new HttpsError(
          'failed-precondition',
          `Player document ID mismatch (${String(player.playerId)} !== ${playerId}).`
        );
      }
      if (typeof player.name !== 'string' || !player.name.trim()) {
        throw new HttpsError('failed-precondition', 'Player name is missing.');
      }
      if (typeof player.setId !== 'string' || !player.setId.trim() || player.setId.includes('/')) {
        throw new HttpsError('failed-precondition', `Invalid setId on player "${playerId}".`);
      }
      if (!player.role || !VALID_PLAYER_ROLES.has(player.role)) {
        throw new HttpsError('failed-precondition', `Invalid playing role "${String(player.role)}".`);
      }
      if (
        typeof player.country !== 'string' ||
        !player.country.trim() ||
        (player.nationalityType !== 'Indian' && player.nationalityType !== 'Overseas')
      ) {
        throw new HttpsError('failed-precondition', 'Player country or nationalityType is invalid.');
      }
      const countryIsIndia = player.country === 'India';
      const expectedNationality: PlayerDoc['nationalityType'] = countryIsIndia
        ? 'Indian'
        : 'Overseas';
      if (player.nationalityType !== expectedNationality) {
        throw new HttpsError(
          'failed-precondition',
          `Player nationality mismatch (${player.country} vs ${player.nationalityType}).`
        );
      }

      if (player.status !== 'sold') {
        throw new HttpsError(
          'failed-precondition',
          `${player.name} is not currently in SOLD status (status: ${String(player.status)}).`
        );
      }
      if (
        typeof player.soldTeamId !== 'string' ||
        !player.soldTeamId.trim() ||
        player.soldTeamId.includes('/')
      ) {
        throw new HttpsError('failed-precondition', `${player.name} has an invalid soldTeamId.`);
      }
      const teamId = player.soldTeamId.trim();

      if (
        typeof player.soldPriceInRupees !== 'number' ||
        !Number.isSafeInteger(player.soldPriceInRupees) ||
        player.soldPriceInRupees <= 0 ||
        player.soldPriceInRupees > INITIAL_PURSE_IN_RUPEES
      ) {
        throw new HttpsError(
          'failed-precondition',
          `${player.name} has an invalid soldPriceInRupees (${String(player.soldPriceInRupees)}).`
        );
      }
      const refundRupees = player.soldPriceInRupees;

      const teamRef = db.collection(COLLECTIONS.TEAMS).doc(teamId);
      const squadRef = teamRef.collection('squad').doc(playerId);
      const setRef = db.collection(COLLECTIONS.AUCTION_SETS).doc(player.setId);

      const [teamSnap, squadSnap, setSnap] = await Promise.all([
        tx.get(teamRef),
        tx.get(squadRef),
        tx.get(setRef),
      ]);

      if (!teamSnap.exists) {
        throw new HttpsError('not-found', `Team "${teamId}" was not found.`);
      }
      if (!squadSnap.exists) {
        throw new HttpsError(
          'failed-precondition',
          `Squad record "${teamId}/squad/${playerId}" does not exist for reversal.`
        );
      }
      if (!setSnap.exists) {
        throw new HttpsError('not-found', `Auction set "${player.setId}" was not found.`);
      }

      const team = teamSnap.data() as Partial<TeamDoc>;
      if (team.teamId !== teamId) {
        throw new HttpsError(
          'failed-precondition',
          `Team document ID mismatch (${String(team.teamId)} !== ${teamId}).`
        );
      }
      if (
        typeof team.teamName !== 'string' ||
        !team.teamName.trim() ||
        typeof team.shortCode !== 'string' ||
        !team.shortCode.trim()
      ) {
        throw new HttpsError('failed-precondition', `Team "${teamId}" metadata is incomplete.`);
      }
      if (team.initialPurseInRupees !== INITIAL_PURSE_IN_RUPEES) {
        throw new HttpsError(
          'failed-precondition',
          `Team "${teamId}" initialPurseInRupees mismatch.`
        );
      }

      const squadData = squadSnap.data();
      if (
        !squadData ||
        squadData.playerId !== playerId ||
        squadData.soldTeamId !== teamId ||
        squadData.soldPriceInRupees !== refundRupees ||
        squadData.country !== player.country ||
        squadData.nationalityType !== player.nationalityType ||
        squadData.setId !== player.setId
      ) {
        throw new HttpsError(
          'failed-precondition',
          `Squad record "${teamId}/squad/${playerId}" does not match the sold player record.`
        );
      }

      if (
        typeof team.remainingPurseInRupees !== 'number' ||
        !Number.isSafeInteger(team.remainingPurseInRupees) ||
        team.remainingPurseInRupees < 0 ||
        team.remainingPurseInRupees > INITIAL_PURSE_IN_RUPEES
      ) {
        throw new HttpsError(
          'failed-precondition',
          `Team "${teamId}" has an invalid remainingPurseInRupees (${String(team.remainingPurseInRupees)}).`
        );
      }
      if (
        typeof team.playersCount !== 'number' ||
        !Number.isSafeInteger(team.playersCount) ||
        team.playersCount < 1 ||
        team.playersCount > MAX_SQUAD_SIZE
      ) {
        throw new HttpsError(
          'failed-precondition',
          `Team "${teamId}" has an invalid playersCount (${String(team.playersCount)}) for reversal.`
        );
      }
      if (
        typeof team.overseasPlayersCount !== 'number' ||
        !Number.isSafeInteger(team.overseasPlayersCount) ||
        team.overseasPlayersCount < 0 ||
        team.overseasPlayersCount > MAX_OVERSEAS_SQUAD ||
        team.overseasPlayersCount > team.playersCount
      ) {
        throw new HttpsError(
          'failed-precondition',
          `Team "${teamId}" has an invalid overseasPlayersCount (${String(team.overseasPlayersCount)}).`
        );
      }

      const overseas = isOverseasPlayer({
        country: player.country,
        nationalityType: player.nationalityType,
      });
      if (overseas && team.overseasPlayersCount < 1) {
        throw new HttpsError(
          'failed-precondition',
          `Team "${teamId}" overseasPlayersCount (${team.overseasPlayersCount}) cannot be decremented for overseas player ${player.name}.`
        );
      }

      const nextRemainingPurse = team.remainingPurseInRupees + refundRupees;
      if (!Number.isSafeInteger(nextRemainingPurse) || nextRemainingPurse > INITIAL_PURSE_IN_RUPEES) {
        throw new HttpsError(
          'failed-precondition',
          `Refund of ${formatInr(refundRupees)} would exceed initial ₹120 Cr purse for ${team.teamName}.`
        );
      }

      const nextPlayersCount = team.playersCount - 1;
      const nextOverseasCount = team.overseasPlayersCount - (overseas ? 1 : 0);
      if (nextOverseasCount < 0 || nextOverseasCount > nextPlayersCount) {
        throw new HttpsError(
          'failed-precondition',
          `Post-reversal overseas count (${nextOverseasCount}) exceeds squad count (${nextPlayersCount}).`
        );
      }

      if (!team.roleCounts || typeof team.roleCounts !== 'object' || Array.isArray(team.roleCounts)) {
        throw new HttpsError('failed-precondition', `Team "${teamId}" roleCounts map is invalid.`);
      }
      const currentRoleCount = team.roleCounts[player.role];
      if (
        typeof currentRoleCount !== 'number' ||
        !Number.isSafeInteger(currentRoleCount) ||
        currentRoleCount < 1
      ) {
        throw new HttpsError(
          'failed-precondition',
          `Team "${teamId}" roleCounts["${player.role}"] (${String(currentRoleCount)}) is invalid for reversal.`
        );
      }
      const updatedRoleCounts: Record<string, number> = {
        ...team.roleCounts,
        [player.role]: currentRoleCount - 1,
      };

      const setDocData = setSnap.data() as { setId?: string; status?: string } | undefined;
      if (setDocData?.setId !== player.setId) {
        throw new HttpsError('failed-precondition', `Auction set "${player.setId}" ID mismatch.`);
      }
      if (
        setDocData.status !== 'pending' &&
        setDocData.status !== 'active' &&
        setDocData.status !== 'completed'
      ) {
        throw new HttpsError(
          'failed-precondition',
          `Auction set "${player.setId}" has unsupported status "${String(setDocData.status)}".`
        );
      }

      const settings = settingsSnap.data() as Partial<AuctionSettingsDoc> | undefined;
      if (!settings) {
        throw new HttpsError('failed-precondition', 'Live auction settings data is empty.');
      }

      const timestamp = new Date().toISOString();
      const historyRef = db.collection(COLLECTIONS.AUCTION_HISTORY).doc();
      const auditRef = db.collection(COLLECTIONS.AUDIT_LOGS).doc();
      if (!historyRef.id || !auditRef.id || historyRef.id === auditRef.id) {
        throw new HttpsError('internal', 'Failed to allocate unique history and audit document IDs.');
      }

      // 1. Refund team purse and decrement player, overseas, and role counts cleanly
      tx.update(teamRef, {
        remainingPurseInRupees: nextRemainingPurse,
        playersCount: nextPlayersCount,
        overseasPlayersCount: nextOverseasCount,
        roleCounts: updatedRoleCounts,
        lastTransactionPlayerId: playerId,
        lastTransactionType: 'reversal',
      });

      // 2. Delete the verified squad document
      tx.delete(squadRef);

      // 3. Reset player record and link unique reversal history & audit IDs
      tx.update(playerRef, {
        status: 'available',
        soldPriceInRupees: null,
        soldTeamId: null,
        soldTeamCode: null,
        soldAt: null,
        soldByUid: null,
        lastHistoryEventId: historyRef.id,
        lastAuditLogId: auditRef.id,
      });

      // 4. Append permanent reversal event to auctionHistory
      tx.set(historyRef, {
        playerId,
        playerName: player.name,
        setId: player.setId,
        teamId: team.teamId,
        teamCode: team.shortCode,
        amountInRupees: refundRupees,
        type: 'sale_reversed',
        note: trimmedReason,
        createdByUid: adminUid,
        createdAt: timestamp,
        serverCreatedAt: FieldValue.serverTimestamp(),
      });

      // 5. Append immutable audit log entry
      tx.set(auditRef, {
        action: 'SALE_REVERSED',
        actorUid: adminUid,
        targetId: playerId,
        summary: `Reversed sale of ${player.name} from ${team.teamName} (${formatInr(refundRupees)}): ${trimmedReason}`,
        details: {
          teamId: team.teamId,
          refundRupees,
          setId: player.setId,
        },
        createdAt: timestamp,
        serverCreatedAt: FieldValue.serverTimestamp(),
      });

      // 6. Preserve completed set status; promote pending set to active if needed
      if (setDocData.status === 'pending') {
        tx.update(setRef, { status: 'active' });
      }

      // 7. Update auctionSettings without overwriting paused/completed states or another player's active auction
      const isTargetPlayerStaged = settings.currentPlayerId === playerId;
      const currentStatus = settings.auctionStatus ?? 'idle';
      const shouldClearStage = isTargetPlayerStaged;
      const nextAuctionStatus: AuctionSettingsDoc['auctionStatus'] = shouldClearStage
        ? currentStatus === 'paused' || currentStatus === 'completed'
          ? currentStatus
          : 'idle'
        : currentStatus;

      tx.update(settingsRef, {
        auctionStatus: nextAuctionStatus,
        currentPlayerId: shouldClearStage ? null : (settings.currentPlayerId ?? null),
        currentBidInRupees: shouldClearStage ? 0 : (settings.currentBidInRupees ?? 0),
        currentLeadingTeamId: shouldClearStage ? null : (settings.currentLeadingTeamId ?? null),
        currentLeadingTeamCode: shouldClearStage ? null : (settings.currentLeadingTeamCode ?? null),
        bidCount: shouldClearStage ? 0 : (settings.bidCount ?? 0),
        lastUpdatedAt: timestamp,
        announcement: `CORRECTION: Sale of ${player.name} to ${team.shortCode} reversed; player returned to ${player.setId} available pool.`,
        updatedByUid: adminUid,
        serverUpdatedAt: FieldValue.serverTimestamp(),
      });
    });

    return { ok: true, playerId };
  }
);

export const markPlayerUnsold = onCall(
  { region: 'asia-south1' },
  async (request: CallableRequest<{ playerId?: string }>) => {
    const adminUid = await assertAuthorizedAdmin(request);
    const playerId = request.data?.playerId;
    if (typeof playerId !== 'string' || !playerId.trim()) {
      throw new HttpsError('invalid-argument', 'playerId is required.');
    }

    const setId = await db.runTransaction(async (tx) => {
      const settingsRef = db.collection(COLLECTIONS.AUCTION_SETTINGS).doc(LIVE_SETTINGS_DOC_ID);
      const playerRef = db.collection(COLLECTIONS.PLAYERS).doc(playerId);
      const [settingsSnap, playerSnap] = await Promise.all([tx.get(settingsRef), tx.get(playerRef)]);
      if (!playerSnap.exists) throw new HttpsError('not-found', 'Player not found.');
      const player = playerSnap.data() as PlayerDoc;
      if (player.status !== 'available' && player.status !== 'live') {
        throw new HttpsError(
          'failed-precondition',
          `${player.name} cannot be marked UNSOLD from status "${player.status}".`
        );
      }
      if (player.soldTeamId !== null) {
        throw new HttpsError('failed-precondition', `${player.name} is already assigned to a team.`);
      }

      const timestamp = new Date().toISOString();
      tx.update(playerRef, {
        status: 'unsold',
        soldPriceInRupees: null,
        soldTeamId: null,
        soldTeamCode: null,
        soldAt: null,
        soldByUid: null,
      });
      tx.set(db.collection(COLLECTIONS.AUCTION_HISTORY).doc(), {
        playerId: player.playerId,
        playerName: player.name,
        setId: player.setId,
        teamId: null,
        teamCode: null,
        amountInRupees: 0,
        type: 'hammer_unsold',
        createdByUid: adminUid,
        createdAt: timestamp,
        serverCreatedAt: FieldValue.serverTimestamp(),
      });
      tx.set(db.collection(COLLECTIONS.AUDIT_LOGS).doc(), {
        action: 'PLAYER_UNSOLD',
        actorUid: adminUid,
        targetId: player.playerId,
        summary: `${player.name} (${player.setId}) marked UNSOLD`,
        createdAt: timestamp,
        serverCreatedAt: FieldValue.serverTimestamp(),
      });
      tx.set(db.collection(COLLECTIONS.AUCTION_SETS).doc(player.setId), { status: 'active' }, { merge: true });

      const settings = settingsSnap.data() as AuctionSettingsDoc | undefined;
      const isStagedPlayer = settings?.currentPlayerId === player.playerId;
      tx.set(
        settingsRef,
        {
          auctionStatus: isStagedPlayer ? 'unsold' : (settings?.auctionStatus ?? 'idle'),
          currentSetId: player.setId,
          currentLeadingTeamId: isStagedPlayer ? null : (settings?.currentLeadingTeamId ?? null),
          currentLeadingTeamCode: isStagedPlayer ? null : (settings?.currentLeadingTeamCode ?? null),
          lastUpdatedAt: timestamp,
          announcement: `UNSOLD: ${player.name} (${player.setId}) moves to the Unsold Pool.`,
          updatedByUid: adminUid,
          serverUpdatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
      return player.setId;
    });

    await syncSetCompletion(setId);
    return { ok: true, playerId };
  }
);

export const markPlayerWithdrawn = onCall(
  { region: 'asia-south1' },
  async (request: CallableRequest<{ playerId?: string }>) => {
    const adminUid = await assertAuthorizedAdmin(request);
    const playerId = request.data?.playerId;
    if (typeof playerId !== 'string' || !playerId.trim()) {
      throw new HttpsError('invalid-argument', 'playerId is required.');
    }

    const setId = await db.runTransaction(async (tx) => {
      const settingsRef = db.collection(COLLECTIONS.AUCTION_SETTINGS).doc(LIVE_SETTINGS_DOC_ID);
      const playerRef = db.collection(COLLECTIONS.PLAYERS).doc(playerId);
      const [settingsSnap, playerSnap] = await Promise.all([tx.get(settingsRef), tx.get(playerRef)]);
      if (!playerSnap.exists) throw new HttpsError('not-found', 'Player not found.');
      const player = playerSnap.data() as PlayerDoc;
      if (player.status === 'sold') {
        throw new HttpsError(
          'failed-precondition',
          `Reverse the sale for ${player.name} before marking withdrawn.`
        );
      }
      if (player.status === 'withdrawn') {
        throw new HttpsError('failed-precondition', `${player.name} is already marked withdrawn.`);
      }

      const timestamp = new Date().toISOString();
      tx.update(playerRef, {
        status: 'withdrawn',
        soldPriceInRupees: null,
        soldTeamId: null,
        soldTeamCode: null,
        soldAt: null,
        soldByUid: null,
      });
      tx.set(db.collection(COLLECTIONS.AUCTION_HISTORY).doc(), {
        playerId: player.playerId,
        playerName: player.name,
        setId: player.setId,
        teamId: null,
        teamCode: null,
        amountInRupees: 0,
        type: 'withdrawn',
        createdByUid: adminUid,
        createdAt: timestamp,
        serverCreatedAt: FieldValue.serverTimestamp(),
      });
      tx.set(db.collection(COLLECTIONS.AUDIT_LOGS).doc(), {
        action: 'PLAYER_WITHDRAWN',
        actorUid: adminUid,
        targetId: player.playerId,
        summary: `${player.name} (${player.setId}) marked WITHDRAWN`,
        createdAt: timestamp,
        serverCreatedAt: FieldValue.serverTimestamp(),
      });

      const settings = settingsSnap.data() as AuctionSettingsDoc | undefined;
      if (settings?.currentPlayerId === player.playerId) {
        tx.set(
          settingsRef,
          {
            auctionStatus: 'idle',
            currentPlayerId: null,
            currentBidInRupees: 0,
            currentLeadingTeamId: null,
            currentLeadingTeamCode: null,
            bidCount: 0,
            lastUpdatedAt: timestamp,
            announcement: `WITHDRAWN: ${player.name} (${player.setId}) removed from auction pool.`,
            updatedByUid: adminUid,
            serverUpdatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true }
        );
      }
      return player.setId;
    });

    await syncSetCompletion(setId);
    return { ok: true, playerId };
  }
);

export const reconcileTeamTotals = onCall(
  { region: 'asia-south1' },
  async (request: CallableRequest<Record<string, never>>) => {
    const adminUid = await assertAuthorizedAdmin(request);

    await db.runTransaction(async (tx) => {
      const [teamsSnap, soldPlayersSnap] = await Promise.all([
        tx.get(db.collection(COLLECTIONS.TEAMS)),
        tx.get(db.collection(COLLECTIONS.PLAYERS).where('status', '==', 'sold')),
      ]);

      const soldByTeam = new Map<string, PlayerDoc[]>();
      for (const docSnap of soldPlayersSnap.docs) {
        const player = docSnap.data() as PlayerDoc;
        if (!player.soldTeamId) continue;
        const list = soldByTeam.get(player.soldTeamId) ?? [];
        list.push(player);
        soldByTeam.set(player.soldTeamId, list);
      }

      for (const teamDoc of teamsSnap.docs) {
        const team = teamDoc.data() as TeamDoc;
        const roster = soldByTeam.get(team.teamId) ?? [];
        const spent = roster.reduce((sum, p) => sum + (p.soldPriceInRupees ?? 0), 0);
        const overseasPlayersCount = roster.filter((p) => isOverseasPlayer(p)).length;
        const roleCounts: Record<string, number> = {
          Batsman: 0,
          Bowler: 0,
          'All-Rounder': 0,
          Wicketkeeper: 0,
        };
        for (const p of roster) {
          roleCounts[p.role] = (roleCounts[p.role] ?? 0) + 1;
        }

        if (
          roster.length > MAX_SQUAD_SIZE ||
          overseasPlayersCount > MAX_OVERSEAS_SQUAD ||
          spent > INITIAL_PURSE_IN_RUPEES
        ) {
          throw new HttpsError(
            'failed-precondition',
            `Team "${team.teamId}" sold player totals violate auction limits.`
          );
        }

        tx.update(teamDoc.ref, {
          remainingPurseInRupees: INITIAL_PURSE_IN_RUPEES - spent,
          playersCount: roster.length,
          overseasPlayersCount,
          roleCounts,
        });
      }

      tx.set(db.collection(COLLECTIONS.AUDIT_LOGS).doc(), {
        action: 'PURSES_RECONCILED',
        actorUid: adminUid,
        targetId: 'all_teams',
        summary: 'Reconciled all 10 team purses and squad counts server-side from sold players',
        createdAt: new Date().toISOString(),
        serverCreatedAt: FieldValue.serverTimestamp(),
      });
    });

    return { ok: true };
  }
);
