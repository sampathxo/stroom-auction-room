import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { COLLECTIONS, LIVE_SETTINGS_DOC_ID } from '../firebase/collections';
import { getFirebaseServices } from '../firebase/config';
import type {
  AuctionHistoryRecord,
  AuctionSet,
  AuctionSettings,
  AuditLogRecord,
  Player,
  Team,
} from '../types';
import { formatInr } from '../utils/currency';
import { evaluateBidEligibility, validateDirectSale } from '../utils/rules';

function nowIso(): string {
  return new Date().toISOString();
}

export function getDefaultAuctionSettings(): AuctionSettings {
  const ts = nowIso();
  return {
    currentSetId: null,
    currentPlayerId: null,
    auctionStatus: 'idle',
    auctionStartedAt: null,
    lastUpdatedAt: ts,
    currentBidInRupees: 0,
    currentLeadingTeamId: null,
    currentLeadingTeamCode: null,
    bidCount: 0,
    announcement:
      'Welcome to STROOM – THE AUCTION ROOM | 10 Franchises • ₹120 Cr Purse • 400-Player Mega Auction',
    roundName: 'Main Mega Auction',
    updatedByUid: null,
  };
}

function makeAuditEntry(
  action: AuditLogRecord['action'],
  actorUid: string,
  targetId: string,
  summary: string,
  details?: Record<string, unknown>
): Record<string, unknown> {
  return {
    action,
    actorUid,
    targetId,
    summary,
    details: details ?? {},
    createdAt: nowIso(),
    serverCreatedAt: serverTimestamp(),
  };
}

export async function activateAuctionSet(
  setId: string,
  adminUid: string
): Promise<void> {
  const { db } = getFirebaseServices();
  const settingsRef = doc(db, COLLECTIONS.AUCTION_SETTINGS, LIVE_SETTINGS_DOC_ID);
  const setRef = doc(db, COLLECTIONS.AUCTION_SETS, setId);

  const setPlayersSnap = await getDocs(
    query(collection(db, COLLECTIONS.PLAYERS), where('setId', '==', setId))
  );
  const setPlayers = setPlayersSnap.docs
    .map((d) => d.data() as Player)
    .sort((a, b) => a.setOrder - b.setOrder);
  const firstUnfinished = setPlayers.find(
    (p) => p.status === 'available' || p.status === 'live'
  );

  await runTransaction(db, async (tx) => {
    const [settingsSnap, setSnap] = await Promise.all([
      tx.get(settingsRef),
      tx.get(setRef),
    ]);
    if (!setSnap.exists()) {
      throw new Error(`Auction set "${setId}" does not exist.`);
    }
    const setDocData = setSnap.data() as AuctionSet;
    const settings = settingsSnap.exists()
      ? (settingsSnap.data() as AuctionSettings)
      : getDefaultAuctionSettings();

    if (settings.auctionStatus === 'paused') {
      throw new Error('Resume the auction before activating a set.');
    }

    const timestamp = nowIso();
    if (firstUnfinished) {
      tx.update(doc(db, COLLECTIONS.PLAYERS, firstUnfinished.playerId), {
        status: 'live',
      });
    }

    tx.update(setRef, { status: 'active' });
    tx.set(doc(collection(db, COLLECTIONS.AUCTION_HISTORY)), {
      playerId: firstUnfinished?.playerId ?? setId,
      playerName: firstUnfinished?.name ?? setDocData.name,
      setId,
      teamId: null,
      teamCode: null,
      amountInRupees: firstUnfinished?.basePriceInRupees ?? 0,
      type: 'set_started',
      note: `Activated set ${setId} (${setDocData.name})`,
      createdByUid: adminUid,
      createdAt: timestamp,
      serverCreatedAt: serverTimestamp(),
    });
    tx.set(
      doc(collection(db, COLLECTIONS.AUDIT_LOGS)),
      makeAuditEntry(
        'SET_STARTED',
        adminUid,
        setId,
        `Activated auction set ${setId} (${setDocData.name})`
      )
    );

    tx.set(
      settingsRef,
      {
        auctionStatus: firstUnfinished ? 'live' : 'idle',
        currentSetId: setId,
        currentPlayerId: firstUnfinished?.playerId ?? null,
        auctionStartedAt: settings.auctionStartedAt ?? timestamp,
        lastUpdatedAt: timestamp,
        currentBidInRupees: firstUnfinished?.basePriceInRupees ?? 0,
        currentLeadingTeamId: null,
        currentLeadingTeamCode: null,
        bidCount: 0,
        announcement: firstUnfinished
          ? `SET ${setId} LIVE: ${firstUnfinished.name} (${firstUnfinished.role} • ${firstUnfinished.country})`
          : `SET ${setId} (${setDocData.name}) activated.`,
        updatedByUid: adminUid,
        serverUpdatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  });
}

export async function advanceToNextSet(
  currentSetId: string,
  adminUid: string
): Promise<string> {
  const { db } = getFirebaseServices();
  const [setsSnap, currentPlayersSnap] = await Promise.all([
    getDocs(
      query(collection(db, COLLECTIONS.AUCTION_SETS), orderBy('order', 'asc'))
    ),
    getDocs(
      query(
        collection(db, COLLECTIONS.PLAYERS),
        where('setId', '==', currentSetId)
      )
    ),
  ]);

  const orderedSets = setsSnap.docs.map((d) => d.data() as AuctionSet);
  const currentSet = orderedSets.find((s) => s.setId === currentSetId);
  if (!currentSet) {
    throw new Error(`Current set "${currentSetId}" not found.`);
  }

  const currentSetPlayers = currentPlayersSnap.docs.map(
    (d) => d.data() as Player
  );
  const unfinished = currentSetPlayers.filter(
    (p) => p.status === 'available' || p.status === 'live'
  );
  if (unfinished.length > 0) {
    throw new Error(
      `Cannot advance from ${currentSetId}: ${unfinished.length} unfinished player(s) remain (next: ${unfinished[0].name}). Every player must be SOLD, UNSOLD, or WITHDRAWN.`
    );
  }

  const nextSet = orderedSets.find((s) => s.order > currentSet.order);
  const settingsRef = doc(db, COLLECTIONS.AUCTION_SETTINGS, LIVE_SETTINGS_DOC_ID);

  if (!nextSet) {
    const timestamp = nowIso();
    await runTransaction(db, async (tx) => {
      tx.update(doc(db, COLLECTIONS.AUCTION_SETS, currentSet.setId), {
        status: 'completed',
      });
      tx.set(
        doc(collection(db, COLLECTIONS.AUDIT_LOGS)),
        makeAuditEntry(
          'SET_ADVANCED',
          adminUid,
          currentSet.setId,
          `Completed final auction set ${currentSet.setId}`
        )
      );
      tx.set(
        settingsRef,
        {
          auctionStatus: 'completed',
          currentPlayerId: null,
          currentBidInRupees: 0,
          currentLeadingTeamId: null,
          currentLeadingTeamCode: null,
          bidCount: 0,
          lastUpdatedAt: timestamp,
          announcement:
            'ALL 26 AUCTION SETS COMPLETED! STROOM Mega Auction Pool Finished.',
          updatedByUid: adminUid,
          serverUpdatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    });
    return currentSet.setId;
  }

  const nextPlayersSnap = await getDocs(
    query(collection(db, COLLECTIONS.PLAYERS), where('setId', '==', nextSet.setId))
  );
  const nextSetPlayers = nextPlayersSnap.docs
    .map((d) => d.data() as Player)
    .sort((a, b) => a.setOrder - b.setOrder);
  const firstNextPlayer =
    nextSetPlayers.find(
      (p) => p.status === 'available' || p.status === 'live'
    ) ?? null;

  await runTransaction(db, async (tx) => {
    const settingsSnap = await tx.get(settingsRef);
    const settings = settingsSnap.exists()
      ? (settingsSnap.data() as AuctionSettings)
      : getDefaultAuctionSettings();
    if (settings.auctionStatus === 'paused') {
      throw new Error('Resume the auction before advancing to the next set.');
    }

    const timestamp = nowIso();
    tx.update(doc(db, COLLECTIONS.AUCTION_SETS, currentSet.setId), {
      status: 'completed',
    });
    tx.update(doc(db, COLLECTIONS.AUCTION_SETS, nextSet.setId), {
      status: 'active',
    });

    if (firstNextPlayer) {
      tx.update(doc(db, COLLECTIONS.PLAYERS, firstNextPlayer.playerId), {
        status: 'live',
      });
    }

    tx.set(doc(collection(db, COLLECTIONS.AUCTION_HISTORY)), {
      playerId: firstNextPlayer?.playerId ?? nextSet.setId,
      playerName: firstNextPlayer?.name ?? nextSet.name,
      setId: nextSet.setId,
      teamId: null,
      teamCode: null,
      amountInRupees: firstNextPlayer?.basePriceInRupees ?? 0,
      type: 'set_started',
      note: `Advanced from ${currentSet.setId} to ${nextSet.setId}`,
      createdByUid: adminUid,
      createdAt: timestamp,
      serverCreatedAt: serverTimestamp(),
    });
    tx.set(
      doc(collection(db, COLLECTIONS.AUDIT_LOGS)),
      makeAuditEntry(
        'SET_ADVANCED',
        adminUid,
        nextSet.setId,
        `Completed ${currentSet.setId} and advanced to ${nextSet.setId}`
      )
    );

    tx.set(
      settingsRef,
      {
        auctionStatus: firstNextPlayer ? 'live' : 'idle',
        currentSetId: nextSet.setId,
        currentPlayerId: firstNextPlayer?.playerId ?? null,
        auctionStartedAt: settings.auctionStartedAt ?? timestamp,
        lastUpdatedAt: timestamp,
        currentBidInRupees: firstNextPlayer?.basePriceInRupees ?? 0,
        currentLeadingTeamId: null,
        currentLeadingTeamCode: null,
        bidCount: 0,
        announcement: firstNextPlayer
          ? `NEXT SET ${nextSet.setId}: ${firstNextPlayer.name} (${firstNextPlayer.role} • ${firstNextPlayer.country})`
          : `Moved to ${nextSet.setId} (${nextSet.name})`,
        updatedByUid: adminUid,
        serverUpdatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  });

  return nextSet.setId;
}

export async function reopenCompletedSet(
  setId: string,
  reason: string,
  adminUid: string
): Promise<void> {
  const { db } = getFirebaseServices();
  const setRef = doc(db, COLLECTIONS.AUCTION_SETS, setId);
  const settingsRef = doc(db, COLLECTIONS.AUCTION_SETTINGS, LIVE_SETTINGS_DOC_ID);

  await runTransaction(db, async (tx) => {
    const setSnap = await tx.get(setRef);
    if (!setSnap.exists()) {
      throw new Error(`Set "${setId}" not found.`);
    }
    const setObj = setSnap.data() as AuctionSet;
    if (setObj.status !== 'completed') {
      throw new Error(`Set "${setId}" is not in completed status.`);
    }

    const timestamp = nowIso();
    tx.update(setRef, { status: 'active' });
    tx.set(doc(collection(db, COLLECTIONS.AUCTION_HISTORY)), {
      playerId: setId,
      playerName: setObj.name,
      setId,
      teamId: null,
      teamCode: null,
      amountInRupees: 0,
      type: 'set_reopened',
      note: reason.trim() || `Admin reopened completed set ${setId}`,
      createdByUid: adminUid,
      createdAt: timestamp,
      serverCreatedAt: serverTimestamp(),
    });
    tx.set(
      doc(collection(db, COLLECTIONS.AUDIT_LOGS)),
      makeAuditEntry(
        'SET_REOPENED',
        adminUid,
        setId,
        `Reopened completed set ${setId}: ${reason.trim() || 'Admin override'}`
      )
    );

    tx.set(
      settingsRef,
      {
        currentSetId: setId,
        lastUpdatedAt: timestamp,
        announcement: `SET REOPENED: ${setId} (${setObj.name}) reopened by admin.`,
        updatedByUid: adminUid,
        serverUpdatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  });
}

export async function bringPlayerToStage(
  playerId: string,
  adminUid: string
): Promise<void> {
  const { db } = getFirebaseServices();
  const settingsRef = doc(db, COLLECTIONS.AUCTION_SETTINGS, LIVE_SETTINGS_DOC_ID);
  const nextPlayerRef = doc(db, COLLECTIONS.PLAYERS, playerId);

  await runTransaction(db, async (tx) => {
    const [settingsSnap, nextPlayerSnap] = await Promise.all([
      tx.get(settingsRef),
      tx.get(nextPlayerRef),
    ]);

    if (!nextPlayerSnap.exists()) {
      throw new Error(`Player "${playerId}" does not exist in Firestore.`);
    }

    const nextPlayer = nextPlayerSnap.data() as Player;
    if (nextPlayer.status === 'sold') {
      throw new Error(`${nextPlayer.name} is already SOLD.`);
    }
    if (nextPlayer.status === 'withdrawn') {
      throw new Error(`${nextPlayer.name} is marked as WITHDRAWN.`);
    }

    const settings = settingsSnap.exists()
      ? (settingsSnap.data() as AuctionSettings)
      : getDefaultAuctionSettings();

    if (settings.auctionStatus === 'paused') {
      throw new Error('Auction is paused. Resume the auction before staging a player.');
    }

    if (
      settings.currentPlayerId &&
      settings.currentPlayerId !== playerId &&
      settings.auctionStatus === 'live'
    ) {
      const prevPlayerRef = doc(db, COLLECTIONS.PLAYERS, settings.currentPlayerId);
      const prevPlayerSnap = await tx.get(prevPlayerRef);
      if (prevPlayerSnap.exists()) {
        const prevPlayer = prevPlayerSnap.data() as Player;
        if (prevPlayer.status === 'live') {
          throw new Error(
            `Finish ${prevPlayer.name} (SOLD, UNSOLD, or Withdraw) before staging another player.`
          );
        }
      }
    }

    const timestamp = nowIso();
    tx.update(nextPlayerRef, { status: 'live' });
    tx.set(
      doc(db, COLLECTIONS.AUCTION_SETS, nextPlayer.setId),
      { status: 'active' },
      { merge: true }
    );
    tx.set(
      settingsRef,
      {
        auctionStatus: 'live',
        currentSetId: nextPlayer.setId,
        currentPlayerId: nextPlayer.playerId,
        auctionStartedAt: settings.auctionStartedAt ?? timestamp,
        lastUpdatedAt: timestamp,
        currentBidInRupees: nextPlayer.basePriceInRupees,
        currentLeadingTeamId: null,
        currentLeadingTeamCode: null,
        bidCount: 0,
        announcement: `ON STAGE: ${nextPlayer.name} (${nextPlayer.setId} • ${nextPlayer.role} • ${nextPlayer.country})`,
        roundName: settings.roundName || 'Main Mega Auction',
        updatedByUid: adminUid,
        serverUpdatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  });
}

export async function placeBid(
  teamId: string,
  bidAmountInRupees: number,
  adminUid: string
): Promise<void> {
  const { db } = getFirebaseServices();
  const settingsRef = doc(db, COLLECTIONS.AUCTION_SETTINGS, LIVE_SETTINGS_DOC_ID);
  const teamRef = doc(db, COLLECTIONS.TEAMS, teamId);
  const historyRef = doc(collection(db, COLLECTIONS.AUCTION_HISTORY));

  await runTransaction(db, async (tx) => {
    const [settingsSnap, teamSnap] = await Promise.all([
      tx.get(settingsRef),
      tx.get(teamRef),
    ]);

    if (!settingsSnap.exists()) {
      throw new Error('Live auction settings document is not initialized.');
    }
    if (!teamSnap.exists()) {
      throw new Error(`Team "${teamId}" not found.`);
    }

    const settings = settingsSnap.data() as AuctionSettings;
    const team = teamSnap.data() as Team;

    if (settings.auctionStatus !== 'live' || !settings.currentPlayerId) {
      throw new Error('No active live player on stage to bid on.');
    }

    const playerRef = doc(db, COLLECTIONS.PLAYERS, settings.currentPlayerId);
    const playerSnap = await tx.get(playerRef);
    if (!playerSnap.exists()) {
      throw new Error('Current live player record is missing.');
    }
    const player = playerSnap.data() as Player;

    if (settings.currentLeadingTeamId === team.teamId) {
      throw new Error(`${team.shortCode} already holds the highest bid.`);
    }

    const isOpeningBid =
      settings.bidCount === 0 && settings.currentLeadingTeamId === null;
    if (isOpeningBid) {
      if (bidAmountInRupees < player.basePriceInRupees) {
        throw new Error('Opening bid cannot be lower than player base price.');
      }
    } else if (bidAmountInRupees <= settings.currentBidInRupees) {
      throw new Error('New bid must be strictly higher than the current bid.');
    }

    const eligibility = evaluateBidEligibility(team, player, bidAmountInRupees);
    if (!eligibility.allowed) {
      throw new Error(eligibility.reason ?? 'Bid violates franchise auction rules.');
    }

    const timestamp = nowIso();
    const record: Omit<AuctionHistoryRecord, 'id'> = {
      playerId: player.playerId,
      playerName: player.name,
      setId: player.setId,
      teamId: team.teamId,
      teamCode: team.shortCode,
      amountInRupees: bidAmountInRupees,
      type: isOpeningBid ? 'opening' : 'increment',
      createdByUid: adminUid,
      createdAt: timestamp,
    };

    tx.set(historyRef, { ...record, serverCreatedAt: serverTimestamp() });
    tx.update(settingsRef, {
      currentBidInRupees: bidAmountInRupees,
      currentLeadingTeamId: team.teamId,
      currentLeadingTeamCode: team.shortCode,
      bidCount: settings.bidCount + 1,
      lastUpdatedAt: timestamp,
      updatedByUid: adminUid,
      serverUpdatedAt: serverTimestamp(),
    });
  });
}

export async function undoLastBid(adminUid: string): Promise<void> {
  const { db } = getFirebaseServices();
  const settingsRef = doc(db, COLLECTIONS.AUCTION_SETTINGS, LIVE_SETTINGS_DOC_ID);

  const recentSnap = await getDocs(
    query(
      collection(db, COLLECTIONS.AUCTION_HISTORY),
      orderBy('createdAt', 'desc'),
      limit(40)
    )
  );
  const allRecent = recentSnap.docs.map(
    (d) =>
      ({
        id: d.id,
        ...(d.data() as Omit<AuctionHistoryRecord, 'id'>),
      }) as AuctionHistoryRecord
  );

  await runTransaction(db, async (tx) => {
    const settingsSnap = await tx.get(settingsRef);
    if (!settingsSnap.exists()) throw new Error('Auction settings not initialized.');
    const settings = settingsSnap.data() as AuctionSettings;

    if (
      settings.auctionStatus !== 'live' ||
      !settings.currentPlayerId ||
      settings.bidCount <= 0
    ) {
      throw new Error('No active bid to undo on the current player.');
    }

    const playerRef = doc(db, COLLECTIONS.PLAYERS, settings.currentPlayerId);
    const playerSnap = await tx.get(playerRef);
    if (!playerSnap.exists()) throw new Error('Current player not found.');
    const player = playerSnap.data() as Player;

    // Count how many undo markers exist for this player after active bids
    const validPlayerBids = allRecent.filter(
      (b) =>
        b.playerId === player.playerId &&
        (b.type === 'opening' || b.type === 'increment')
    );
    const undoneCount = allRecent.filter(
      (b) => b.playerId === player.playerId && b.type === 'undo'
    ).length;

    // Since auctionHistory is immutable, determine effective remaining bid stack
    const effectiveIndex = undoneCount + 1;
    const previousBid =
      validPlayerBids.length > effectiveIndex
        ? validPlayerBids[effectiveIndex]
        : null;

    const timestamp = nowIso();
    tx.set(doc(collection(db, COLLECTIONS.AUCTION_HISTORY)), {
      playerId: player.playerId,
      playerName: player.name,
      setId: player.setId,
      teamId: settings.currentLeadingTeamId,
      teamCode: settings.currentLeadingTeamCode,
      amountInRupees: settings.currentBidInRupees,
      type: 'undo',
      note: 'Last paddle bid undone',
      createdByUid: adminUid,
      createdAt: timestamp,
      serverCreatedAt: serverTimestamp(),
    });

    tx.update(settingsRef, {
      currentBidInRupees: previousBid
        ? previousBid.amountInRupees
        : player.basePriceInRupees,
      currentLeadingTeamId: previousBid ? previousBid.teamId : null,
      currentLeadingTeamCode: previousBid ? previousBid.teamCode : null,
      bidCount: Math.max(0, settings.bidCount - 1),
      lastUpdatedAt: timestamp,
      updatedByUid: adminUid,
      serverUpdatedAt: serverTimestamp(),
    });
  });
}

async function maybeInvokeCloudFunction<TPayload extends Record<string, unknown>>(
  functionName: string,
  payload: TPayload
): Promise<boolean> {
  if (import.meta.env?.VITE_USE_CLOUD_FUNCTIONS !== 'true') {
    return false;
  }
  const { app } = getFirebaseServices();
  const { getFunctions, httpsCallable } = await import('firebase/functions');
  const functions = getFunctions(app, 'asia-south1');
  const callable = httpsCallable<TPayload, unknown>(functions, functionName);
  await callable(payload);
  return true;
}

export async function hammerSold(adminUid: string): Promise<void> {
  if (await maybeInvokeCloudFunction('confirmLiveHammerSale', {})) {
    return;
  }

  const { db } = getFirebaseServices();
  const settingsRef = doc(db, COLLECTIONS.AUCTION_SETTINGS, LIVE_SETTINGS_DOC_ID);
  let soldSetId: string | null = null;

  await runTransaction(db, async (tx) => {
    const settingsSnap = await tx.get(settingsRef);
    if (!settingsSnap.exists()) throw new Error('Auction settings not initialized.');
    const settings = settingsSnap.data() as AuctionSettings;

    if (
      (settings.auctionStatus !== 'live' && settings.auctionStatus !== 'paused') ||
      !settings.currentPlayerId ||
      !settings.currentLeadingTeamId
    ) {
      throw new Error(
        'Cannot hammer SOLD without a live player and a leading franchise.'
      );
    }

    const playerRef = doc(db, COLLECTIONS.PLAYERS, settings.currentPlayerId);
    const teamRef = doc(db, COLLECTIONS.TEAMS, settings.currentLeadingTeamId);
    const squadRef = doc(
      db,
      COLLECTIONS.TEAMS,
      settings.currentLeadingTeamId,
      'squad',
      settings.currentPlayerId
    );

    const [playerSnap, teamSnap, squadSnap] = await Promise.all([
      tx.get(playerRef),
      tx.get(teamRef),
      tx.get(squadRef),
    ]);

    if (!playerSnap.exists() || !teamSnap.exists()) {
      throw new Error('Player or winning franchise document is missing.');
    }

    const player = playerSnap.data() as Player;
    const team = teamSnap.data() as Team;
    soldSetId = player.setId;

    if (squadSnap.exists() || player.soldTeamId !== null || player.status === 'sold') {
      throw new Error(`${player.name} cannot be sold twice.`);
    }

    const eligibility = evaluateBidEligibility(
      team,
      player,
      settings.currentBidInRupees
    );
    if (!eligibility.allowed) {
      throw new Error(
        eligibility.reason ?? 'Winning bid violates franchise constraints.'
      );
    }

    const timestamp = nowIso();
    const historyRef = doc(collection(db, COLLECTIONS.AUCTION_HISTORY));
    const auditRef = doc(collection(db, COLLECTIONS.AUDIT_LOGS));
    const updatedRoleCounts = {
      ...team.roleCounts,
      [player.role]: (team.roleCounts[player.role] ?? 0) + 1,
    };

    tx.update(teamRef, {
      remainingPurseInRupees:
        team.remainingPurseInRupees - settings.currentBidInRupees,
      playersCount: team.playersCount + 1,
      overseasPlayersCount:
        team.overseasPlayersCount + (player.nationalityType === 'Overseas' ? 1 : 0),
      roleCounts: updatedRoleCounts,
      lastTransactionPlayerId: player.playerId,
      lastTransactionType: 'sale',
    });

    tx.set(squadRef, {
      playerId: player.playerId,
      soldTeamId: team.teamId,
      name: player.name,
      role: player.role,
      country: player.country,
      nationalityType: player.nationalityType,
      points: player.points,
      setId: player.setId,
      soldPriceInRupees: settings.currentBidInRupees,
      soldAt: timestamp,
      soldByUid: adminUid,
    });

    tx.update(playerRef, {
      status: 'sold',
      soldPriceInRupees: settings.currentBidInRupees,
      soldTeamId: team.teamId,
      soldTeamCode: team.shortCode,
      soldAt: timestamp,
      soldByUid: adminUid,
      lastHistoryEventId: historyRef.id,
      lastAuditLogId: auditRef.id,
    });

    tx.set(historyRef, {
      playerId: player.playerId,
      playerName: player.name,
      setId: player.setId,
      teamId: team.teamId,
      teamCode: team.shortCode,
      amountInRupees: settings.currentBidInRupees,
      type: 'hammer_sold',
      createdByUid: adminUid,
      createdAt: timestamp,
      serverCreatedAt: serverTimestamp(),
    });

    tx.set(
      auditRef,
      makeAuditEntry(
        'SALE_CONFIRMED',
        adminUid,
        player.playerId,
        `${player.name} sold to ${team.teamName} for ${formatInr(settings.currentBidInRupees)}`,
        {
          teamId: team.teamId,
          amountInRupees: settings.currentBidInRupees,
          setId: player.setId,
        }
      )
    );

    tx.update(settingsRef, {
      auctionStatus: 'sold',
      lastUpdatedAt: timestamp,
      announcement: `SOLD! ${player.name} joins ${team.teamName} (${team.shortCode})`,
      updatedByUid: adminUid,
      serverUpdatedAt: serverTimestamp(),
    });
  });

  if (soldSetId) {
    await syncSetCompletionStatus(soldSetId);
  }
}

export async function sellPlayerDirect(
  playerId: string,
  teamId: string,
  finalPriceInRupees: number,
  adminUid: string
): Promise<void> {
  if (
    await maybeInvokeCloudFunction('confirmPlayerSale', {
      playerId,
      teamId,
      finalPriceInRupees,
    })
  ) {
    return;
  }

  const { db } = getFirebaseServices();
  const settingsRef = doc(db, COLLECTIONS.AUCTION_SETTINGS, LIVE_SETTINGS_DOC_ID);
  const playerRef = doc(db, COLLECTIONS.PLAYERS, playerId);
  const teamRef = doc(db, COLLECTIONS.TEAMS, teamId);
  const squadRef = doc(db, COLLECTIONS.TEAMS, teamId, 'squad', playerId);

  let soldSetId: string | null = null;

  await runTransaction(db, async (tx) => {
    const [settingsSnap, playerSnap, teamSnap, squadSnap] = await Promise.all([
      tx.get(settingsRef),
      tx.get(playerRef),
      tx.get(teamRef),
      tx.get(squadRef),
    ]);

    if (!playerSnap.exists()) throw new Error(`Player "${playerId}" not found.`);
    if (!teamSnap.exists()) throw new Error(`Franchise "${teamId}" not found.`);

    const player = playerSnap.data() as Player;
    const team = teamSnap.data() as Team;
    soldSetId = player.setId;

    if (squadSnap.exists() || player.status === 'sold' || player.soldTeamId !== null) {
      throw new Error(`${player.name} is already sold/assigned and cannot be sold twice.`);
    }

    const check = validateDirectSale(team, player, finalPriceInRupees);
    if (!check.allowed) {
      throw new Error(check.reason ?? 'Sale validation failed.');
    }

    const timestamp = nowIso();
    const historyRef = doc(collection(db, COLLECTIONS.AUCTION_HISTORY));
    const auditRef = doc(collection(db, COLLECTIONS.AUDIT_LOGS));
    const updatedRoleCounts = {
      ...team.roleCounts,
      [player.role]: (team.roleCounts[player.role] ?? 0) + 1,
    };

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

    tx.update(teamRef, {
      remainingPurseInRupees: team.remainingPurseInRupees - finalPriceInRupees,
      playersCount: team.playersCount + 1,
      overseasPlayersCount:
        team.overseasPlayersCount + (player.nationalityType === 'Overseas' ? 1 : 0),
      roleCounts: updatedRoleCounts,
      lastTransactionPlayerId: player.playerId,
      lastTransactionType: 'sale',
    });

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
      serverCreatedAt: serverTimestamp(),
    });

    tx.set(
      auditRef,
      makeAuditEntry(
        'SALE_CONFIRMED',
        adminUid,
        player.playerId,
        `${player.name} sold to ${team.teamName} for ${formatInr(finalPriceInRupees)}`,
        {
          teamId: team.teamId,
          amountInRupees: finalPriceInRupees,
          setId: player.setId,
        }
      )
    );

    tx.set(
      doc(db, COLLECTIONS.AUCTION_SETS, player.setId),
      { status: 'active' },
      { merge: true }
    );

    const settings = settingsSnap.exists()
      ? (settingsSnap.data() as AuctionSettings)
      : getDefaultAuctionSettings();
    const isStagedPlayer = settings.currentPlayerId === player.playerId;

    tx.set(
      settingsRef,
      {
        auctionStatus: isStagedPlayer ? 'sold' : settings.auctionStatus,
        currentSetId: player.setId,
        currentPlayerId: isStagedPlayer
          ? player.playerId
          : settings.currentPlayerId,
        auctionStartedAt: settings.auctionStartedAt ?? timestamp,
        lastUpdatedAt: timestamp,
        currentBidInRupees: isStagedPlayer
          ? finalPriceInRupees
          : settings.currentBidInRupees,
        currentLeadingTeamId: isStagedPlayer
          ? team.teamId
          : settings.currentLeadingTeamId,
        currentLeadingTeamCode: isStagedPlayer
          ? team.shortCode
          : settings.currentLeadingTeamCode,
        announcement: `SOLD! ${player.name} joins ${team.teamName} (${team.shortCode})`,
        updatedByUid: adminUid,
        serverUpdatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  });

  if (soldSetId) {
    await syncSetCompletionStatus(soldSetId);
  }
}

export async function markPlayerUnsoldDirect(
  playerId: string,
  adminUid: string
): Promise<void> {
  if (await maybeInvokeCloudFunction('markPlayerUnsold', { playerId })) {
    return;
  }

  const { db } = getFirebaseServices();
  const settingsRef = doc(db, COLLECTIONS.AUCTION_SETTINGS, LIVE_SETTINGS_DOC_ID);
  const playerRef = doc(db, COLLECTIONS.PLAYERS, playerId);
  let resolvedSetId: string | null = null;

  await runTransaction(db, async (tx) => {
    const [settingsSnap, playerSnap] = await Promise.all([
      tx.get(settingsRef),
      tx.get(playerRef),
    ]);

    if (!playerSnap.exists()) throw new Error('Player not found.');
    const player = playerSnap.data() as Player;
    if (player.status !== 'available' && player.status !== 'live') {
      throw new Error(
        `${player.name} cannot be marked UNSOLD from status "${player.status}".`
      );
    }
    if (player.soldTeamId !== null) {
      throw new Error(`${player.name} is already assigned to a team.`);
    }

    resolvedSetId = player.setId;
    const timestamp = nowIso();

    tx.update(playerRef, {
      status: 'unsold',
      soldPriceInRupees: null,
      soldTeamId: null,
      soldTeamCode: null,
      soldAt: null,
      soldByUid: null,
    });

    tx.set(doc(collection(db, COLLECTIONS.AUCTION_HISTORY)), {
      playerId: player.playerId,
      playerName: player.name,
      setId: player.setId,
      teamId: null,
      teamCode: null,
      amountInRupees: 0,
      type: 'hammer_unsold',
      createdByUid: adminUid,
      createdAt: timestamp,
      serverCreatedAt: serverTimestamp(),
    });

    tx.set(
      doc(collection(db, COLLECTIONS.AUDIT_LOGS)),
      makeAuditEntry(
        'PLAYER_UNSOLD',
        adminUid,
        player.playerId,
        `${player.name} (${player.setId}) marked UNSOLD`
      )
    );

    tx.set(
      doc(db, COLLECTIONS.AUCTION_SETS, player.setId),
      { status: 'active' },
      { merge: true }
    );

    const settings = settingsSnap.exists()
      ? (settingsSnap.data() as AuctionSettings)
      : getDefaultAuctionSettings();
    const isStagedPlayer = settings.currentPlayerId === player.playerId;

    tx.set(
      settingsRef,
      {
        auctionStatus: isStagedPlayer ? 'unsold' : settings.auctionStatus,
        currentSetId: player.setId,
        currentLeadingTeamId: isStagedPlayer
          ? null
          : settings.currentLeadingTeamId,
        currentLeadingTeamCode: isStagedPlayer
          ? null
          : settings.currentLeadingTeamCode,
        lastUpdatedAt: timestamp,
        announcement: `UNSOLD: ${player.name} (${player.setId}) moves to the Unsold Pool.`,
        updatedByUid: adminUid,
        serverUpdatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  });

  if (resolvedSetId) {
    await syncSetCompletionStatus(resolvedSetId);
  }
}

export async function markPlayerWithdrawnDirect(
  playerId: string,
  adminUid: string
): Promise<void> {
  if (await maybeInvokeCloudFunction('markPlayerWithdrawn', { playerId })) {
    return;
  }

  const { db } = getFirebaseServices();
  const settingsRef = doc(db, COLLECTIONS.AUCTION_SETTINGS, LIVE_SETTINGS_DOC_ID);
  const playerRef = doc(db, COLLECTIONS.PLAYERS, playerId);
  let resolvedSetId: string | null = null;

  await runTransaction(db, async (tx) => {
    const [settingsSnap, playerSnap] = await Promise.all([
      tx.get(settingsRef),
      tx.get(playerRef),
    ]);

    if (!playerSnap.exists()) throw new Error('Player not found.');
    const player = playerSnap.data() as Player;
    if (player.status === 'sold') {
      throw new Error(`Reverse the sale for ${player.name} before marking withdrawn.`);
    }
    if (player.status === 'withdrawn') {
      throw new Error(`${player.name} is already marked withdrawn.`);
    }

    resolvedSetId = player.setId;
    const timestamp = nowIso();

    tx.update(playerRef, {
      status: 'withdrawn',
      soldPriceInRupees: null,
      soldTeamId: null,
      soldTeamCode: null,
      soldAt: null,
      soldByUid: null,
    });

    tx.set(doc(collection(db, COLLECTIONS.AUCTION_HISTORY)), {
      playerId: player.playerId,
      playerName: player.name,
      setId: player.setId,
      teamId: null,
      teamCode: null,
      amountInRupees: 0,
      type: 'withdrawn',
      createdByUid: adminUid,
      createdAt: timestamp,
      serverCreatedAt: serverTimestamp(),
    });

    tx.set(
      doc(collection(db, COLLECTIONS.AUDIT_LOGS)),
      makeAuditEntry(
        'PLAYER_WITHDRAWN',
        adminUid,
        player.playerId,
        `${player.name} (${player.setId}) marked WITHDRAWN`
      )
    );

    const settings = settingsSnap.exists()
      ? (settingsSnap.data() as AuctionSettings)
      : getDefaultAuctionSettings();
    const isStagedPlayer = settings.currentPlayerId === player.playerId;

    if (isStagedPlayer) {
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
          serverUpdatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
  });

  if (resolvedSetId) {
    await syncSetCompletionStatus(resolvedSetId);
  }
}

const MAX_REVERSAL_REASON_LENGTH = 500;

export async function reversePlayerSale(
  playerId: string,
  reason: string,
  adminUid: string
): Promise<void> {
  if (typeof playerId !== 'string' || !playerId.trim() || playerId.includes('/')) {
    throw new Error('A valid playerId is required.');
  }
  const normalizedPlayerId = playerId.trim();
  if (typeof reason !== 'string') {
    throw new Error('Reversal reason must be a string.');
  }
  const trimmedReason = reason.trim();
  if (!trimmedReason) {
    throw new Error('A non-empty reversal reason is required.');
  }
  if (trimmedReason.length > MAX_REVERSAL_REASON_LENGTH) {
    throw new Error(`Reversal reason must not exceed ${MAX_REVERSAL_REASON_LENGTH} characters.`);
  }

  if (
    await maybeInvokeCloudFunction('reversePlayerSale', {
      playerId: normalizedPlayerId,
      reason: trimmedReason,
    })
  ) {
    return;
  }

  const { db } = getFirebaseServices();
  const settingsRef = doc(db, COLLECTIONS.AUCTION_SETTINGS, LIVE_SETTINGS_DOC_ID);
  const playerRef = doc(db, COLLECTIONS.PLAYERS, normalizedPlayerId);

  await runTransaction(db, async (tx) => {
    const [settingsSnap, playerSnap] = await Promise.all([
      tx.get(settingsRef),
      tx.get(playerRef),
    ]);

    if (!playerSnap.exists()) throw new Error('Player not found.');
    if (!settingsSnap.exists()) throw new Error('Live auction settings document is missing.');

    const player = playerSnap.data() as Player;
    if (player.playerId !== normalizedPlayerId) {
      throw new Error(`Player ID mismatch (${player.playerId} !== ${normalizedPlayerId}).`);
    }
    if (
      player.status !== 'sold' ||
      typeof player.soldTeamId !== 'string' ||
      !player.soldTeamId.trim() ||
      player.soldTeamId.includes('/')
    ) {
      throw new Error(`${player.name} is not currently in SOLD status.`);
    }
    if (
      typeof player.soldPriceInRupees !== 'number' ||
      !Number.isSafeInteger(player.soldPriceInRupees) ||
      player.soldPriceInRupees <= 0
    ) {
      throw new Error(`${player.name} has an invalid soldPriceInRupees.`);
    }
    const expectedNationality = player.country === 'India' ? 'Indian' : 'Overseas';
    if (player.nationalityType !== expectedNationality) {
      throw new Error(`Nationality classification mismatch on ${player.name}.`);
    }

    const teamId = player.soldTeamId.trim();
    const refundRupees = player.soldPriceInRupees;
    const teamRef = doc(db, COLLECTIONS.TEAMS, teamId);
    const squadRef = doc(db, COLLECTIONS.TEAMS, teamId, 'squad', normalizedPlayerId);
    const setRef = doc(db, COLLECTIONS.AUCTION_SETS, player.setId);

    const [teamSnap, squadSnap, setSnap] = await Promise.all([
      tx.get(teamRef),
      tx.get(squadRef),
      tx.get(setRef),
    ]);
    if (!teamSnap.exists()) {
      throw new Error(`Assigned franchise "${teamId}" not found.`);
    }
    if (!squadSnap.exists()) {
      throw new Error(`Squad record for ${player.name} is missing on ${teamId}.`);
    }
    if (!setSnap.exists()) {
      throw new Error(`Auction set "${player.setId}" not found.`);
    }

    const team = teamSnap.data() as Team;
    if (team.teamId !== teamId) {
      throw new Error(`Team ID mismatch (${team.teamId} !== ${teamId}).`);
    }
    const squadData = squadSnap.data() as Record<string, unknown>;
    if (
      squadData.playerId !== normalizedPlayerId ||
      squadData.soldTeamId !== teamId ||
      squadData.soldPriceInRupees !== refundRupees
    ) {
      throw new Error(`Squad record mismatch for ${player.name}.`);
    }

    if (
      !Number.isSafeInteger(team.remainingPurseInRupees) ||
      team.remainingPurseInRupees < 0 ||
      team.remainingPurseInRupees > team.initialPurseInRupees ||
      !Number.isSafeInteger(team.playersCount) ||
      team.playersCount < 1 ||
      team.playersCount > team.maxSquadSize ||
      !Number.isSafeInteger(team.overseasPlayersCount) ||
      team.overseasPlayersCount < 0 ||
      team.overseasPlayersCount > team.maxOverseas ||
      team.overseasPlayersCount > team.playersCount
    ) {
      throw new Error(`Team "${teamId}" totals are inconsistent for reversal.`);
    }

    const isOverseas = player.nationalityType === 'Overseas';
    if (isOverseas && team.overseasPlayersCount < 1) {
      throw new Error(`Team "${teamId}" overseasPlayersCount cannot go below 0.`);
    }

    const nextRemainingPurse = team.remainingPurseInRupees + refundRupees;
    if (nextRemainingPurse > team.initialPurseInRupees) {
      throw new Error(`Refund exceeds ${team.teamName} initial purse.`);
    }
    const nextPlayersCount = team.playersCount - 1;
    const nextOverseasCount = team.overseasPlayersCount - (isOverseas ? 1 : 0);
    if (nextOverseasCount > nextPlayersCount) {
      throw new Error(`Post-reversal overseas count exceeds squad count.`);
    }

    const currentRoleCount = team.roleCounts?.[player.role];
    if (!Number.isSafeInteger(currentRoleCount) || currentRoleCount < 1) {
      throw new Error(`Team "${teamId}" roleCounts["${player.role}"] is invalid for reversal.`);
    }

    const setDocData = setSnap.data() as AuctionSet;
    if (
      setDocData.status !== 'pending' &&
      setDocData.status !== 'active' &&
      setDocData.status !== 'completed'
    ) {
      throw new Error(`Unsupported set status "${String(setDocData.status)}".`);
    }

    const timestamp = nowIso();
    const historyRef = doc(collection(db, COLLECTIONS.AUCTION_HISTORY));
    const auditRef = doc(collection(db, COLLECTIONS.AUDIT_LOGS));
    if (!historyRef.id || !auditRef.id || historyRef.id === auditRef.id) {
      throw new Error('Failed to allocate unique history and audit IDs.');
    }

    const updatedRoleCounts = {
      ...team.roleCounts,
      [player.role]: currentRoleCount - 1,
    };

    tx.update(teamRef, {
      remainingPurseInRupees: nextRemainingPurse,
      playersCount: nextPlayersCount,
      overseasPlayersCount: nextOverseasCount,
      roleCounts: updatedRoleCounts,
      lastTransactionPlayerId: normalizedPlayerId,
      lastTransactionType: 'reversal',
    });

    tx.delete(squadRef);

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

    // Original auctionHistory sale record stays immutable; append correction events
    tx.set(historyRef, {
      playerId: normalizedPlayerId,
      playerName: player.name,
      setId: player.setId,
      teamId: team.teamId,
      teamCode: team.shortCode,
      amountInRupees: refundRupees,
      type: 'sale_reversed',
      note: trimmedReason,
      createdByUid: adminUid,
      createdAt: timestamp,
      serverCreatedAt: serverTimestamp(),
    });

    tx.set(
      auditRef,
      makeAuditEntry(
        'SALE_REVERSED',
        adminUid,
        normalizedPlayerId,
        `Reversed sale of ${player.name} from ${team.teamName} (${formatInr(refundRupees)}): ${trimmedReason}`,
        {
          teamId: team.teamId,
          refundRupees,
          setId: player.setId,
        }
      )
    );

    if (setDocData.status === 'pending') {
      tx.update(setRef, { status: 'active' });
    }

    const settings = settingsSnap.data() as AuctionSettings;
    const isStagedPlayer = settings.currentPlayerId === normalizedPlayerId;
    const nextStatus: AuctionSettings['auctionStatus'] = isStagedPlayer
      ? settings.auctionStatus === 'paused' || settings.auctionStatus === 'completed'
        ? settings.auctionStatus
        : 'idle'
      : settings.auctionStatus;

    tx.update(settingsRef, {
      auctionStatus: nextStatus,
      currentPlayerId: isStagedPlayer ? null : settings.currentPlayerId,
      currentBidInRupees: isStagedPlayer ? 0 : settings.currentBidInRupees,
      currentLeadingTeamId: isStagedPlayer ? null : settings.currentLeadingTeamId,
      currentLeadingTeamCode: isStagedPlayer ? null : settings.currentLeadingTeamCode,
      bidCount: isStagedPlayer ? 0 : settings.bidCount,
      lastUpdatedAt: timestamp,
      announcement: `CORRECTION: Sale of ${player.name} to ${team.shortCode} reversed; player returned to ${player.setId} available pool.`,
      updatedByUid: adminUid,
      serverUpdatedAt: serverTimestamp(),
    });
  });
}

export async function hammerUnsold(adminUid: string): Promise<void> {
  const { db } = getFirebaseServices();
  const settingsRef = doc(db, COLLECTIONS.AUCTION_SETTINGS, LIVE_SETTINGS_DOC_ID);
  let resolvedSetId: string | null = null;

  await runTransaction(db, async (tx) => {
    const settingsSnap = await tx.get(settingsRef);
    if (!settingsSnap.exists()) throw new Error('Auction settings not initialized.');
    const settings = settingsSnap.data() as AuctionSettings;

    if (
      (settings.auctionStatus !== 'live' && settings.auctionStatus !== 'paused') ||
      !settings.currentPlayerId
    ) {
      throw new Error('No live player on stage to mark UNSOLD.');
    }

    const playerRef = doc(db, COLLECTIONS.PLAYERS, settings.currentPlayerId);
    const playerSnap = await tx.get(playerRef);
    if (!playerSnap.exists()) throw new Error('Current player not found.');
    const player = playerSnap.data() as Player;
    resolvedSetId = player.setId;

    const timestamp = nowIso();
    tx.update(playerRef, {
      status: 'unsold',
      soldPriceInRupees: null,
      soldTeamId: null,
      soldTeamCode: null,
      soldAt: null,
      soldByUid: null,
    });

    tx.set(doc(collection(db, COLLECTIONS.AUCTION_HISTORY)), {
      playerId: player.playerId,
      playerName: player.name,
      setId: player.setId,
      teamId: null,
      teamCode: null,
      amountInRupees: 0,
      type: 'hammer_unsold',
      createdByUid: adminUid,
      createdAt: timestamp,
      serverCreatedAt: serverTimestamp(),
    });

    tx.set(
      doc(collection(db, COLLECTIONS.AUDIT_LOGS)),
      makeAuditEntry(
        'PLAYER_UNSOLD',
        adminUid,
        player.playerId,
        `${player.name} (${player.setId}) hammered UNSOLD`
      )
    );

    tx.update(settingsRef, {
      auctionStatus: 'unsold',
      currentLeadingTeamId: null,
      currentLeadingTeamCode: null,
      lastUpdatedAt: timestamp,
      announcement: `UNSOLD: ${player.name} (${player.setId}) moves to the Unsold Pool.`,
      updatedByUid: adminUid,
      serverUpdatedAt: serverTimestamp(),
    });
  });

  if (resolvedSetId) {
    await syncSetCompletionStatus(resolvedSetId);
  }
}

export async function togglePauseAuction(
  pause: boolean,
  adminUid: string
): Promise<void> {
  const { db } = getFirebaseServices();
  const settingsRef = doc(db, COLLECTIONS.AUCTION_SETTINGS, LIVE_SETTINGS_DOC_ID);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(settingsRef);
    if (!snap.exists()) throw new Error('Auction settings not initialized.');
    const settings = snap.data() as AuctionSettings;

    const timestamp = nowIso();
    if (pause) {
      if (settings.auctionStatus === 'paused') {
        throw new Error('Auction is already paused.');
      }
      tx.update(settingsRef, {
        auctionStatus: 'paused',
        lastUpdatedAt: timestamp,
        announcement: `AUCTION PAUSED (${settings.currentSetId ?? 'Main Room'})`,
        updatedByUid: adminUid,
        serverUpdatedAt: serverTimestamp(),
      });
      tx.set(doc(collection(db, COLLECTIONS.AUCTION_HISTORY)), {
        playerId: settings.currentPlayerId ?? 'ROOM',
        playerName: 'Auction Room',
        setId: settings.currentSetId ?? 'M1',
        teamId: null,
        teamCode: null,
        amountInRupees: 0,
        type: 'auction_paused',
        note: 'Auction paused by admin',
        createdByUid: adminUid,
        createdAt: timestamp,
        serverCreatedAt: serverTimestamp(),
      });
      tx.set(
        doc(collection(db, COLLECTIONS.AUDIT_LOGS)),
        makeAuditEntry(
          'AUCTION_PAUSED',
          adminUid,
          settings.currentSetId ?? 'ROOM',
          'Auction paused by admin'
        )
      );
    } else {
      if (settings.auctionStatus !== 'paused') {
        throw new Error('Auction is not currently paused.');
      }
      const nextStatus = settings.currentPlayerId ? 'live' : 'idle';
      tx.update(settingsRef, {
        auctionStatus: nextStatus,
        lastUpdatedAt: timestamp,
        announcement: `AUCTION RESUMED (${settings.currentSetId ?? 'Main Room'})`,
        updatedByUid: adminUid,
        serverUpdatedAt: serverTimestamp(),
      });
      tx.set(doc(collection(db, COLLECTIONS.AUCTION_HISTORY)), {
        playerId: settings.currentPlayerId ?? 'ROOM',
        playerName: 'Auction Room',
        setId: settings.currentSetId ?? 'M1',
        teamId: null,
        teamCode: null,
        amountInRupees: 0,
        type: 'auction_resumed',
        note: 'Auction resumed by admin',
        createdByUid: adminUid,
        createdAt: timestamp,
        serverCreatedAt: serverTimestamp(),
      });
      tx.set(
        doc(collection(db, COLLECTIONS.AUDIT_LOGS)),
        makeAuditEntry(
          'AUCTION_RESUMED',
          adminUid,
          settings.currentSetId ?? 'ROOM',
          'Auction resumed by admin'
        )
      );
    }
  });
}

export async function updateAnnouncement(
  announcement: string,
  roundName: string,
  adminUid: string
): Promise<void> {
  const { db } = getFirebaseServices();
  const settingsRef = doc(db, COLLECTIONS.AUCTION_SETTINGS, LIVE_SETTINGS_DOC_ID);
  await setDoc(
    settingsRef,
    {
      announcement: announcement.trim(),
      roundName: roundName.trim() || 'Main Mega Auction',
      lastUpdatedAt: nowIso(),
      updatedByUid: adminUid,
      serverUpdatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}

export async function clearStageToIdle(adminUid: string): Promise<void> {
  const { db } = getFirebaseServices();
  const settingsRef = doc(db, COLLECTIONS.AUCTION_SETTINGS, LIVE_SETTINGS_DOC_ID);
  await setDoc(
    settingsRef,
    {
      auctionStatus: 'idle',
      currentPlayerId: null,
      currentBidInRupees: 0,
      currentLeadingTeamId: null,
      currentLeadingTeamCode: null,
      bidCount: 0,
      lastUpdatedAt: nowIso(),
      updatedByUid: adminUid,
      serverUpdatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}

async function syncSetCompletionStatus(setId: string): Promise<void> {
  const { db } = getFirebaseServices();
  const playersInSetSnap = await getDocs(
    query(collection(db, COLLECTIONS.PLAYERS), where('setId', '==', setId))
  );
  const allResolved = playersInSetSnap.docs.every((d) => {
    const status = (d.data() as Player).status;
    return status === 'sold' || status === 'unsold' || status === 'withdrawn';
  });
  if (allResolved) {
    await setDoc(
      doc(db, COLLECTIONS.AUCTION_SETS, setId),
      { status: 'completed' },
      { merge: true }
    );
  }
}
