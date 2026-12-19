/**
 * CLI Data Import Script for STROOM – THE AUCTION ROOM
 * Usage:
 *   1. Ensure .env contains valid VITE_FIREBASE_* keys.
 *   2. Set ADMIN_EMAIL and ADMIN_PASSWORD environment variables for an authorized admin user
 *      (with role: "admin" in Firestore users/{uid}).
 *   3. Run: npm run seed
 */

import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { initializeApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getFirestore,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import catalogue from '../exports/stroom_players_400.json' with { type: 'json' };
import validationReport from '../exports/stroom_validation_report.json' with { type: 'json' };
import { buildInitialTeamRecord, STROOM_FRANCHISES } from '../src/data/teams.ts';
import type { CatalogueSeedPlayer } from '../src/types/player.ts';

function loadDotEnv(): Record<string, string> {
  const envPath = resolve(process.cwd(), '.env');
  const vars: Record<string, string> = {};
  if (!existsSync(envPath)) return vars;
  const content = readFileSync(envPath, 'utf-8');
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex === -1) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    const val = trimmed.slice(eqIndex + 1).trim().replace(/^["']|["']$/g, '');
    vars[key] = val;
  }
  return vars;
}

async function main(): Promise<void> {
  if (!validationReport.passed || catalogue.players.length !== 400) {
    throw new Error(
      `Cannot seed Firestore: validation report did not pass (${catalogue.players.length}/400 players).`
    );
  }

  const dotEnv = loadDotEnv();
  const env = (key: string): string => process.env[key] ?? dotEnv[key] ?? '';

  const firebaseConfig = {
    apiKey: env('VITE_FIREBASE_API_KEY'),
    authDomain: env('VITE_FIREBASE_AUTH_DOMAIN'),
    projectId: env('VITE_FIREBASE_PROJECT_ID'),
    storageBucket: env('VITE_FIREBASE_STORAGE_BUCKET'),
    messagingSenderId: env('VITE_FIREBASE_MESSAGING_SENDER_ID'),
    appId: env('VITE_FIREBASE_APP_ID'),
  };

  if (!firebaseConfig.apiKey || !firebaseConfig.projectId) {
    throw new Error('Missing Firebase credentials in .env.');
  }

  const email = env('ADMIN_EMAIL');
  const password = env('ADMIN_PASSWORD');
  if (!email || !password) {
    throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD to sign in as an admin before seeding.');
  }

  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app);
  const db = getFirestore(app);

  console.log(`Signing in as ${email}...`);
  const cred = await signInWithEmailAndPassword(auth, email, password);
  const userSnap = await getDoc(doc(db, 'users', cred.user.uid));
  if (!userSnap.exists() || userSnap.data()?.role !== 'admin') {
    throw new Error(`User UID ${cred.user.uid} does not have role="admin" in users/${cred.user.uid}.`);
  }

  console.log('Seeding 10 teams, 26 auctionSets, and auctionSettings/live...');
  const now = new Date().toISOString();
  const metaBatch = writeBatch(db);
  for (const f of STROOM_FRANCHISES) {
    metaBatch.set(doc(db, 'teams', f.teamId), buildInitialTeamRecord(f));
  }
  for (const s of catalogue.sets) {
    metaBatch.set(doc(db, 'auctionSets', s.code), {
      ...s,
      setId: s.code,
      status: 'pending',
    });
  }
  metaBatch.set(doc(db, 'auctionSettings', 'live'), {
    currentSetId: null,
    currentPlayerId: null,
    auctionStatus: 'idle',
    auctionStartedAt: null,
    lastUpdatedAt: now,
    currentBidInRupees: 0,
    currentLeadingTeamId: null,
    currentLeadingTeamCode: null,
    bidCount: 0,
    announcement:
      'Welcome to STROOM – THE AUCTION ROOM | 10 Franchises • ₹120 Cr Purse • 400-Player Mega Auction',
    roundName: 'Main Mega Auction',
    updatedByUid: cred.user.uid,
    serverUpdatedAt: serverTimestamp(),
  });
  metaBatch.set(doc(collection(db, 'auditLogs')), {
    action: 'DATABASE_IMPORTED',
    actorUid: cred.user.uid,
    targetId: 'catalogue_400',
    summary: 'Seeded 400 players, 26 auctionSets, and 10 teams via CLI',
    createdAt: now,
    serverCreatedAt: serverTimestamp(),
  });
  await metaBatch.commit();

  const players = catalogue.players as CatalogueSeedPlayer[];
  const CHUNK = 200;
  for (let i = 0; i < players.length; i += CHUNK) {
    const slice = players.slice(i, i + CHUNK);
    const batch = writeBatch(db);
    for (const p of slice) {
      batch.set(doc(db, 'players', p.id), {
        playerId: p.id,
        name: p.name,
        points: p.points,
        role: p.role,
        country: p.country,
        nationalityType: p.nationalityClass,
        basePriceInRupees: p.basePriceInr,
        basePriceDisplay: p.basePriceDisplay,
        setId: p.setCode,
        setOrder: p.serialInSet,
        setName: p.setName,
        tier: p.tier,
        globalIndex: p.globalIndex,
        matches: p.matches,
        span: p.span,
        isPinnedDeccanLegend: p.isPinnedDeccanLegend,
        status: 'available',
        soldTeamId: null,
        soldTeamCode: null,
        soldPriceInRupees: null,
        soldAt: null,
        soldByUid: null,
      });
    }
    await batch.commit();
    console.log(`Seeded players ${i + 1}..${i + slice.length}`);
  }

  console.log('Done! STROOM Firestore database seeded successfully.');
  process.exit(0);
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
