import type { CatalogueSeedPlayer } from './player';

export interface ValidationChecks {
  expectedTotal400: boolean;
  uniqueIds: boolean;
  noDuplicateNames: boolean;
  noDuplicateRecords: boolean;
  singleValidSetMembership: boolean;
  validRolesAndCountries: boolean;
  validBasePrices: boolean;
  setCountsMatchCatalogue: boolean;
  zeroUnclearRows: boolean;
}

export interface SetCountMismatch {
  setCode: string;
  setName: string;
  expected: number;
  actual: number;
}

export interface ImportReviewItem {
  rowIndex: number;
  severity: 'error' | 'warning';
  playerId?: string;
  playerName?: string;
  setCode?: string;
  issues: string[];
  rawRecord?: Record<string, unknown>;
}

export interface CatalogueValidationReport {
  generatedAt: string;
  sourceName: string;
  passed: boolean;
  checks: ValidationChecks;
  summary: {
    totalPlayers: number;
    expectedTotalPlayers: number;
    totalSets: number;
    indianPlayers: number;
    overseasPlayers: number;
    deccanLegendsCount: number;
    duplicateIdsCount: number;
    duplicateNamesCount: number;
    duplicateRecordsCount: number;
    setMismatchesCount: number;
    reviewItemsCount: number;
  };
  duplicateIds: string[];
  duplicateNames: string[];
  duplicateRecords: string[];
  setMismatches: SetCountMismatch[];
  unassignedSetPlayerIds: string[];
  reviewItems: ImportReviewItem[];
  validPlayers: CatalogueSeedPlayer[];
}
