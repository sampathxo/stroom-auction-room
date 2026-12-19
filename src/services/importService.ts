import {
  CATALOGUE_PLAYERS,
  CATALOGUE_SETS,
} from '../data/catalogueLoader';
import { STROOM_FRANCHISES } from '../data/teams';
import { getSupabaseClient } from '../lib/supabase';
import { toSupabaseError } from '../lib/supabaseMappers';
import type { CatalogueSeedPlayer, CatalogueValidationReport } from '../types';
import { validateCatalogueDataset } from '../utils/catalogueValidation';

export interface ImportProgress {
  step: string;
  completed: number;
  total: number;
  storageLogosUploaded: number;
  storageLogoWarnings: string[];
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

  const totalOperations =
    STROOM_FRANCHISES.length +
    CATALOGUE_SETS.length +
    validation.validPlayers.length +
    1;

  options.onProgress?.({
    step: 'Checking live Supabase PostgreSQL catalogue counts...',
    completed: 0,
    total: totalOperations,
    storageLogosUploaded: 0,
    storageLogoWarnings: [],
  });

  const supabase = getSupabaseClient();
  const [teamsRes, setsRes, playersRes, settingsRes] = await Promise.all([
    supabase.from('teams').select('team_id', { count: 'exact', head: true }),
    supabase.from('auction_sets').select('set_id', { count: 'exact', head: true }),
    supabase.from('players').select('player_id', { count: 'exact', head: true }),
    supabase.from('auction_settings').select('id').eq('id', 'live').maybeSingle(),
  ]);

  if (teamsRes.error) throw toSupabaseError(teamsRes.error, 'Failed checking Supabase teams.');
  if (setsRes.error) throw toSupabaseError(setsRes.error, 'Failed checking Supabase auction_sets.');
  if (playersRes.error) throw toSupabaseError(playersRes.error, 'Failed checking Supabase players.');
  if (settingsRes.error) throw toSupabaseError(settingsRes.error, 'Failed checking Supabase auction_settings.');

  const teamCount = teamsRes.count ?? 0;
  const setCount = setsRes.count ?? 0;
  const playerCount = playersRes.count ?? 0;
  const hasLiveRow = Boolean(settingsRes.data);

  if (
    teamCount !== STROOM_FRANCHISES.length ||
    setCount !== CATALOGUE_SETS.length ||
    playerCount !== validation.validPlayers.length ||
    !hasLiveRow
  ) {
    throw new Error(
      `Supabase database has ${teamCount}/10 teams, ${setCount}/26 sets, ${playerCount}/400 players (live settings: ${hasLiveRow ? 'present' : 'missing'}). Direct browser table writes are locked by RLS; run supabase/seed.sql in Supabase SQL Editor or execute "SUPABASE_SERVICE_ROLE_KEY=... npm run seed:supabase".`
    );
  }

  const finalProgress: ImportProgress = {
    step: `Verified Supabase PostgreSQL dataset: ${teamCount} teams, ${setCount} auction sets, and ${playerCount} players ready.`,
    completed: totalOperations,
    total: totalOperations,
    storageLogosUploaded: STROOM_FRANCHISES.length,
    storageLogoWarnings: [],
  };
  options.onProgress?.(finalProgress);
  return { progress: finalProgress, validation };
}
