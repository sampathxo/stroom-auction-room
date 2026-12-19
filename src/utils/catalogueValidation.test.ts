import { describe, expect, it } from 'vitest';
import { CATALOGUE_PLAYERS, CATALOGUE_SETS } from '../data/catalogueLoader';
import {
  parsePlayersCsv,
  parsePlayersJson,
  validateCatalogueDataset,
} from './catalogueValidation';

describe('STROOM 400-player catalogue validation', () => {
  it('validates the extracted 400-player catalogue with zero errors or duplicates', () => {
    const report = validateCatalogueDataset(
      CATALOGUE_PLAYERS,
      CATALOGUE_SETS,
      'STROOM_Final_Auction_Catalogue_400.pdf'
    );

    expect(report.passed).toBe(true);
    expect(report.summary.totalPlayers).toBe(400);
    expect(report.summary.totalSets).toBe(26);
    expect(report.summary.indianPlayers).toBe(254);
    expect(report.summary.overseasPlayers).toBe(146);
    expect(report.summary.deccanLegendsCount).toBe(7);
    expect(report.summary.duplicateIdsCount).toBe(0);
    expect(report.summary.duplicateNamesCount).toBe(0);
    expect(report.summary.setMismatchesCount).toBe(0);
    expect(report.reviewItems).toHaveLength(0);

    // Verify integer INR and preserved display strings
    const virat = report.validPlayers[0];
    expect(virat.name).toBe('Virat Kohli');
    expect(virat.basePriceDisplay).toBe('₹2.00 Cr');
    expect(virat.basePriceInr).toBe(20_000_000);
    expect(virat.nationalityClass).toBe('Indian');
    expect(virat.setName).toBe('Marquee Set 1 — All-Time Icons & Legends');
  });

  it('flags unclear records, duplicate names, and invalid prices into reviewItems without guessing', () => {
    const mutated = CATALOGUE_PLAYERS.map((p) => ({ ...p }));
    mutated[0] = {
      ...mutated[0],
      basePriceDisplay: 'TBD',
      basePriceInr: 0,
      basePriceLakhs: 0,
    };
    mutated[1] = {
      ...mutated[1],
      name: mutated[2].name, // duplicate name
    };

    const report = validateCatalogueDataset(mutated, CATALOGUE_SETS, 'mutated.json');
    expect(report.passed).toBe(false);
    expect(report.checks.zeroUnclearRows).toBe(false);
    expect(report.checks.expectedTotal400).toBe(false);
    expect(report.checks.noDuplicateNames).toBe(false);
    expect(report.reviewItems.length).toBeGreaterThanOrEqual(2);
  });

  it('parses CSV and JSON player payloads accurately', () => {
    const csvSample = [
      'id,globalIndex,serialInSet,setCode,setName,tier,name,points,role,country,nationalityClass,isOverseas,basePriceDisplay,basePriceInr,basePriceLakhs,matches,span,isPinnedDeccanLegend',
      'm1-01-virat-kohli,1,1,M1,"Marquee Set 1 — All-Time Icons & Legends",Capped,Virat Kohli,10,Batsman,India,Indian,False,₹2.00 Cr,20000000,200,282,2008–26,False',
    ].join('\n');
    const csvRows = parsePlayersCsv(csvSample);
    expect(csvRows).toHaveLength(1);
    expect(csvRows[0].name).toBe('Virat Kohli');
    expect(csvRows[0].basePriceDisplay).toBe('₹2.00 Cr');

    const jsonRows = parsePlayersJson(JSON.stringify({ players: csvRows }));
    expect(jsonRows).toHaveLength(1);
  });
});
