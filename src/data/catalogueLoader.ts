import catalogueData from './catalogue.json';
import importReviewJson from './import-review-report.json';
import validationReportJson from './validation-report.json';
import type { AuctionSet, CatalogueSeedPlayer, Player } from '../types';

export interface CatalogueMetadata {
  totalPlayers: number;
  totalSets: number;
  indiaCount: number;
  overseasCount: number;
  deccanLegendsCount: number;
}

export const CATALOGUE_META: CatalogueMetadata = catalogueData.meta;

export const CATALOGUE_SETS: Omit<AuctionSet, 'status'>[] = (
  catalogueData.sets as Array<Omit<AuctionSet, 'status' | 'setId'>>
).map((s) => ({
  ...s,
  setId: s.code,
}));

export const CATALOGUE_PLAYERS: CatalogueSeedPlayer[] =
  catalogueData.players as CatalogueSeedPlayer[];

export const SOURCE_VALIDATION_REPORT = validationReportJson;
export const SOURCE_IMPORT_REVIEW_REPORT = importReviewJson;

export function buildInitialPlayerRecord(seed: CatalogueSeedPlayer): Player {
  return {
    playerId: seed.id,
    name: seed.name,
    points: seed.points,
    role: seed.role,
    country: seed.country,
    nationalityType: seed.nationalityClass,
    basePriceInRupees: seed.basePriceInr,
    basePriceDisplay: seed.basePriceDisplay,
    setId: seed.setCode,
    setOrder: seed.serialInSet,
    setName: seed.setName,
    tier: seed.tier,
    globalIndex: seed.globalIndex,
    matches: seed.matches,
    span: seed.span,
    isPinnedDeccanLegend: seed.isPinnedDeccanLegend,
    status: 'available',
    soldTeamId: null,
    soldTeamCode: null,
    soldPriceInRupees: null,
    soldAt: null,
    soldByUid: null,
  };
}
