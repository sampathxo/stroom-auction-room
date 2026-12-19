import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type Unsubscribe,
} from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { COLLECTIONS } from '../firebase/collections';
import { getFirebaseServices, isFirebaseConfigured } from '../firebase/config';
import type { UserProfile } from '../types';

export async function verifyAdminRecord(uid: string): Promise<boolean> {
  if (!isFirebaseConfigured) return false;
  const { db } = getFirebaseServices();
  const userSnap = await getDoc(doc(db, COLLECTIONS.USERS, uid));
  if (!userSnap.exists()) return false;
  const profile = userSnap.data() as Partial<UserProfile>;
  return profile.role === 'admin';
}

export async function loginAdmin(email: string, password: string): Promise<void> {
  const { auth } = getFirebaseServices();
  const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
  const isAdmin = await verifyAdminRecord(credential.user.uid);
  if (!isAdmin) {
    await signOut(auth);
    throw new Error(
      `Account authenticated (${credential.user.email}), but UID "${credential.user.uid}" does not have role="admin" in Firestore collection "users/${credential.user.uid}".`
    );
  }
}

export async function logoutAdmin(): Promise<void> {
  if (!isFirebaseConfigured) return;
  const { auth } = getFirebaseServices();
  await signOut(auth);
}

export function subscribeToAuthState(
  callback: (state: {
    uid: string | null;
    email: string | null;
    isAdmin: boolean;
    error: string | null;
  }) => void
): Unsubscribe {
  if (!isFirebaseConfigured) {
    callback({ uid: null, email: null, isAdmin: false, error: null });
    return () => {};
  }

  const { auth } = getFirebaseServices();
  return onAuthStateChanged(auth, async (user) => {
    if (!user) {
      callback({ uid: null, email: null, isAdmin: false, error: null });
      return;
    }
    try {
      const isAdmin = await verifyAdminRecord(user.uid);
      callback({
        uid: user.uid,
        email: user.email,
        isAdmin,
        error: isAdmin
          ? null
          : `Signed in as ${user.email ?? user.uid}, but missing admin role in users/${user.uid}.`,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to verify admin permissions.';
      callback({
        uid: user.uid,
        email: user.email,
        isAdmin: false,
        error: message,
      });
    }
  });
}
