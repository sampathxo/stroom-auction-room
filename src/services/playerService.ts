import {
  collection,
  doc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { COLLECTIONS } from '../firebase/collections';
import { getFirebaseServices } from '../firebase/config';
import type { Player } from '../types';

export async function updatePlayerDetails(
  playerId: string,
  updates: Partial<Pick<Player, 'basePriceInRupees' | 'points' | 'role' | 'setId'>>
): Promise<void> {
  const { db } = getFirebaseServices();
  await updateDoc(doc(db, COLLECTIONS.PLAYERS, playerId), updates);
}

/**
 * Moves all currently 'unsold' players back to 'available' for an Accelerated Round.
 */
export async function reopenUnsoldPlayersForAcceleratedRound(
  adminUid?: string
): Promise<number> {
  const { db } = getFirebaseServices();
  const unsoldSnap = await getDocs(
    query(collection(db, COLLECTIONS.PLAYERS), where('status', '==', 'unsold'))
  );

  if (unsoldSnap.empty) return 0;

  const batch = writeBatch(db);
  unsoldSnap.docs.forEach((docSnap) => {
    batch.update(docSnap.ref, { status: 'available' });
  });
  if (adminUid) {
    batch.set(doc(collection(db, COLLECTIONS.AUDIT_LOGS)), {
      action: 'UNSOLD_REOPENED',
      actorUid: adminUid,
      targetId: 'unsold_pool',
      summary: `Re-opened ${unsoldSnap.size} unsold players to available for Accelerated Round`,
      createdAt: new Date().toISOString(),
      serverCreatedAt: serverTimestamp(),
    });
  }
  await batch.commit();
  return unsoldSnap.size;
}
