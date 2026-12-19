import { collection, doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import {
  buildInitialPlayerRecord,
  CATALOGUE_PLAYERS,
  CATALOGUE_SETS,
} from '../data/catalogueLoader';
import { buildInitialTeamRecord, STROOM_FRANCHISES } from '../data/teams';
import { COLLECTIONS, LIVE_SETTINGS_DOC_ID } from '../firebase/collections';
import { getFirebaseServices } from '../firebase/config';
import type { CatalogueSeedPlayer, CatalogueValidationReport } from '../types';
import { validateCatalogueDataset } from '../utils/catalogueValidation';
import { getDefaultAuctionSettings } from './auctionService';

export interface ImportProgress {
  step: string;
  completed: number;
  total: number;
  storageLogosUploaded: number;
  storageLogoWarnings: string[];
}

export async function uploadTeamLogosToStorage(): Promise<{
  urls: Record<string, string>;
  warnings: string[];
}> {
  const { storage } = getFirebaseServices();
  const urls: Record<string, string> = {};
  const warnings: string[] = [];

  for (const franchise of STROOM_FRANCHISES) {
    try {
      const response = await fetch(franchise.fallbackLogoPath);
      if (!response.ok) {
        throw new Error(
          `HTTP ${response.status} fetching ${franchise.fallbackLogoPath}`
        );
      }
      const blob = await response.blob();
      const storageRef = ref(storage, `logos/${franchise.teamId}.png`);
      await uploadBytes(storageRef, blob, { contentType: 'image/png' });
      urls[franchise.teamId] = await getDownloadURL(storageRef);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Storage upload failed';
      warnings.push(
        `${franchise.teamName}: ${msg} (using static ${franchise.fallbackLogoPath})`
      );
      urls[franchise.teamId] = franchise.fallbackLogoPath;
    }
  }

  return { urls, warnings };
}

export async function seedFullAuctionDatabase(options: {
  adminUid: string;
  uploadLogosToStorage: boolean;
  playersToImport?: CatalogueSeedPlayer[];
  sourceName?: string;
  onProgress?: (progress: ImportProgress) => void;
}): Promise<{ progress: ImportProgress; validation: CatalogueValidationReport }> {
  const candidatePlayers = options.playersToImport ?? CATALOGUE_PLAYERS;
  const sourceName =
    options.sourceName ?? 'Bundled STROOM_Final_Auction_Catalogue_400.pdf Extract';

  const validation = validateCatalogueDataset(
    candidatePlayers,
    CATALOGUE_SETS,
    sourceName
  );

  if (!validation.passed) {
    throw new Error(
      `Pre-import validation failed (${validation.summary.reviewItemsCount} review issues, ${validation.summary.totalPlayers}/400 valid players). Resolve all issues before importing.`
    );
  }

  const { db } = getFirebaseServices();
  const totalOperations =
    STROOM_FRANCHISES.length +
    CATALOGUE_SETS.length +
    validation.validPlayers.length +
    2;

  let completed = 0;
  let storageLogosUploaded = 0;
  let storageLogoWarnings: string[] = [];
  let logoUrlMap: Record<string, string> = {};

  if (options.uploadLogosToStorage) {
    options.onProgress?.({
      step: 'Uploading 10 franchise logos to Firebase Storage...',
      completed,
      total: totalOperations,
      storageLogosUploaded: 0,
      storageLogoWarnings: [],
    });
    const uploadRes = await uploadTeamLogosToStorage();
    logoUrlMap = uploadRes.urls;
    storageLogoWarnings = uploadRes.warnings;
    storageLogosUploaded = STROOM_FRANCHISES.length - storageLogoWarnings.length;
  }

  options.onProgress?.({
    step: 'Seeding 10 teams, 26 auctionSets, and auctionSettings/live...',
    completed,
    total: totalOperations,
    storageLogosUploaded,
    storageLogoWarnings,
  });

  const metaBatch = writeBatch(db);
  const importAuditRef = doc(collection(db, COLLECTIONS.AUDIT_LOGS));
  for (const franchise of STROOM_FRANCHISES) {
    const teamDoc = {
      ...buildInitialTeamRecord(franchise, logoUrlMap[franchise.teamId]),
      lastTransactionType: 'init' as const,
      lastTransactionPlayerId: null,
      lastAuditLogId: importAuditRef.id,
    };
    metaBatch.set(doc(db, COLLECTIONS.TEAMS, teamDoc.teamId), teamDoc);
  }
  for (const setItem of CATALOGUE_SETS) {
    metaBatch.set(doc(db, COLLECTIONS.AUCTION_SETS, setItem.setId), {
      ...setItem,
      status: 'pending',
    });
  }
  metaBatch.set(doc(db, COLLECTIONS.AUCTION_SETTINGS, LIVE_SETTINGS_DOC_ID), {
    ...getDefaultAuctionSettings(),
    updatedByUid: options.adminUid,
    serverUpdatedAt: serverTimestamp(),
  });
  metaBatch.set(importAuditRef, {
    action: 'DATABASE_IMPORTED',
    actorUid: options.adminUid,
    targetId: 'catalogue_400',
    summary: `Imported ${validation.validPlayers.length} players, ${CATALOGUE_SETS.length} auctionSets, and ${STROOM_FRANCHISES.length} teams from ${sourceName}`,
    details: {
      totalPlayers: validation.validPlayers.length,
      totalSets: CATALOGUE_SETS.length,
    },
    createdAt: new Date().toISOString(),
    serverCreatedAt: serverTimestamp(),
  });
  await metaBatch.commit();

  completed += STROOM_FRANCHISES.length + CATALOGUE_SETS.length + 2;

  const CHUNK_SIZE = 200;
  for (let i = 0; i < validation.validPlayers.length; i += CHUNK_SIZE) {
    const chunk = validation.validPlayers.slice(i, i + CHUNK_SIZE);
    options.onProgress?.({
      step: `Importing players ${i + 1}–${i + chunk.length} of ${validation.validPlayers.length}...`,
      completed,
      total: totalOperations,
      storageLogosUploaded,
      storageLogoWarnings,
    });

    const playerBatch = writeBatch(db);
    for (const seed of chunk) {
      const playerDoc = buildInitialPlayerRecord(seed);
      playerBatch.set(
        doc(db, COLLECTIONS.PLAYERS, playerDoc.playerId),
        playerDoc
      );
    }
    await playerBatch.commit();
    completed += chunk.length;
  }

  const finalProgress: ImportProgress = {
    step: `Import complete: 10 teams, ${CATALOGUE_SETS.length} auctionSets, ${validation.validPlayers.length} players seeded to Cloud Firestore.`,
    completed,
    total: totalOperations,
    storageLogosUploaded,
    storageLogoWarnings,
  };
  options.onProgress?.(finalProgress);
  return { progress: finalProgress, validation };
}
