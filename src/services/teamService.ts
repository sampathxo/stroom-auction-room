import {
  collection,
  doc,
  getDocs,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { COLLECTIONS } from '../firebase/collections';
import { getFirebaseServices } from '../firebase/config';
import type { Player, RoleCounts, Team } from '../types';

/**
 * Recalculates every franchise's remaining purse (in Rupees), playersCount,
 * overseasPlayersCount, and roleCounts from the authoritative 'sold' players in Firestore.
 */
export async function recalculateAllTeamTotals(adminUid?: string): Promise<void> {
  if (import.meta.env?.VITE_USE_CLOUD_FUNCTIONS === 'true') {
    const { app } = getFirebaseServices();
    const { getFunctions, httpsCallable } = await import('firebase/functions');
    const fn = httpsCallable(getFunctions(app, 'asia-south1'), 'reconcileTeamTotals');
    await fn({});
    return;
  }

  const { db } = getFirebaseServices();
  const [teamsSnap, soldPlayersSnap] = await Promise.all([
    getDocs(collection(db, COLLECTIONS.TEAMS)),
    getDocs(
      query(collection(db, COLLECTIONS.PLAYERS), where('status', '==', 'sold'))
    ),
  ]);

  const soldByTeam = new Map<string, Player[]>();
  soldPlayersSnap.docs.forEach((docSnap) => {
    const player = docSnap.data() as Player;
    if (!player.soldTeamId) return;
    const list = soldByTeam.get(player.soldTeamId) ?? [];
    list.push(player);
    soldByTeam.set(player.soldTeamId, list);
  });

  const batch = writeBatch(db);
  teamsSnap.docs.forEach((teamDoc) => {
    const team = teamDoc.data() as Team;
    const roster = soldByTeam.get(team.teamId) ?? [];
    const spent = roster.reduce((sum, p) => sum + (p.soldPriceInRupees ?? 0), 0);
    const overseasPlayersCount = roster.filter(
      (p) => p.nationalityType === 'Overseas'
    ).length;
    const roleCounts: RoleCounts = {
      Batsman: 0,
      Bowler: 0,
      'All-Rounder': 0,
      Wicketkeeper: 0,
    };
    roster.forEach((p) => {
      roleCounts[p.role] = (roleCounts[p.role] ?? 0) + 1;
    });

    batch.update(teamDoc.ref, {
      remainingPurseInRupees: Math.max(0, team.initialPurseInRupees - spent),
      playersCount: roster.length,
      overseasPlayersCount,
      roleCounts,
    });
  });

  if (adminUid) {
    batch.set(doc(collection(db, COLLECTIONS.AUDIT_LOGS)), {
      action: 'PURSES_RECONCILED',
      actorUid: adminUid,
      targetId: 'all_teams',
      summary: 'Reconciled all 10 team purses and squad counts from sold players',
      createdAt: new Date().toISOString(),
      serverCreatedAt: serverTimestamp(),
    });
  }

  await batch.commit();
}
