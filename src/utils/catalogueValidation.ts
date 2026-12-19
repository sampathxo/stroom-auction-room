import type {
  AuctionSet,
  CatalogueSeedPlayer,
  CatalogueValidationReport,
  ImportReviewItem,
  NationalityType,
  PlayerRole,
  PlayerTier,
  PointGrade,
  SetCountMismatch,
} from '../types';

const VALID_ROLES = new Set<PlayerRole>([
  'Batsman',
  'Bowler',
  'All-Rounder',
  'Wicketkeeper',
]);

const VALID_COUNTRIES = new Set([
  'India',
  'Australia',
  'South Africa',
  'Sri Lanka',
  'West Indies',
  'New Zealand',
  'England',
  'Afghanistan',
  'Bangladesh',
  'Zimbabwe',
]);

const VALID_POINTS = new Set<number>([10, 9.5, 9, 8.5, 8, 7.5, 7, 6]);

/**
 * Parses a base price string ("₹2.00 Cr", "₹75 Lakh") or numeric INR/Lakh value
 * without inventing missing values. Returns null when unclear.
 */
export function parseBasePriceStrict(
  rawDisplay: unknown,
  rawInr?: unknown,
  rawLakhs?: unknown
): { display: string; inr: number; lakhs: number } | null {
  if (typeof rawDisplay === 'string' && rawDisplay.trim()) {
    const trimmed = rawDisplay.trim();
    const crMatch = trimmed.match(/^₹\s*([\d.]+)\s*Cr$/i);
    if (crMatch) {
      const crores = Number(crMatch[1]);
      if (!Number.isFinite(crores) || crores <= 0) return null;
      return {
        display: trimmed,
        inr: Math.round(crores * 10_000_000),
        lakhs: Math.round(crores * 100),
      };
    }
    const lakhMatch = trimmed.match(/^₹\s*([\d.]+)\s*Lakh$/i);
    if (lakhMatch) {
      const lakhs = Number(lakhMatch[1]);
      if (!Number.isFinite(lakhs) || lakhs <= 0) return null;
      return {
        display: trimmed,
        inr: Math.round(lakhs * 100_000),
        lakhs: Math.round(lakhs),
      };
    }
  }

  if (
    typeof rawInr === 'number' &&
    Number.isInteger(rawInr) &&
    rawInr > 0 &&
    typeof rawLakhs === 'number' &&
    Number.isInteger(rawLakhs) &&
    rawLakhs > 0 &&
    rawInr === rawLakhs * 100_000
  ) {
    const display =
      rawLakhs >= 100
        ? `₹${(rawLakhs / 100).toFixed(2)} Cr`
        : `₹${rawLakhs} Lakh`;
    return { display, inr: rawInr, lakhs: rawLakhs };
  }

  return null;
}

/**
 * Validates raw catalogue records before Firestore import.
 * Flags any unclear/invalid rows into `reviewItems` rather than guessing.
 */
export function validateCatalogueDataset(
  rawPlayers: unknown[],
  referenceSets: Omit<AuctionSet, 'status'>[],
  sourceName: string
): CatalogueValidationReport {
  const setLookup = new Map(referenceSets.map((s) => [s.code, s]));
  const reviewItems: ImportReviewItem[] = [];
  const validPlayers: CatalogueSeedPlayer[] = [];

  const idCounts = new Map<string, number>();
  const nameCounts = new Map<string, number>();
  const recordSigCounts = new Map<string, number>();
  const setActualCounts = new Map<string, number>();
  const unassignedSetPlayerIds: string[] = [];

  rawPlayers.forEach((raw, idx) => {
    const row = (raw ?? {}) as Record<string, unknown>;
    const issues: string[] = [];

    const id = typeof row.id === 'string' ? row.id.trim() : '';
    const name = typeof row.name === 'string' ? row.name.trim() : '';
    const setCode = typeof row.setCode === 'string' ? row.setCode.trim() : '';
    const setMeta = setLookup.get(setCode);
    const setName =
      typeof row.setName === 'string' && row.setName.trim()
        ? row.setName.trim()
        : setMeta?.name ?? '';
    const role = typeof row.role === 'string' ? row.role.trim() : '';
    const country = typeof row.country === 'string' ? row.country.trim() : '';
    const pointsNum = Number(row.points);
    const globalIndex = Number(row.globalIndex);
    const serialInSet = Number(row.serialInSet);
    const matches = Number(row.matches);
    const span = typeof row.span === 'string' ? row.span.trim() : '';

    if (!id) issues.push('Missing unique player ID');
    if (!name) issues.push('Missing player name');
    if (!setCode || !setMeta) {
      issues.push(`Invalid or unknown auction set code: "${setCode}"`);
      if (id) unassignedSetPlayerIds.push(id);
    } else if (setName !== setMeta.name) {
      issues.push(
        `Set name mismatch for ${setCode}: got "${setName}", expected "${setMeta.name}"`
      );
    }

    if (!VALID_POINTS.has(pointsNum)) {
      issues.push(`Invalid STROOM rating points: "${String(row.points)}"`);
    }
    if (!VALID_ROLES.has(role as PlayerRole)) {
      issues.push(`Invalid playing role: "${role}"`);
    }
    if (!VALID_COUNTRIES.has(country)) {
      issues.push(`Unrecognized country: "${country}"`);
    }

    const parsedPrice = parseBasePriceStrict(
      row.basePriceDisplay,
      row.basePriceInr !== undefined ? Number(row.basePriceInr) : undefined,
      row.basePriceLakhs !== undefined ? Number(row.basePriceLakhs) : undefined
    );
    if (!parsedPrice) {
      issues.push(
        `Unclear base price: display="${String(row.basePriceDisplay)}", inr="${String(row.basePriceInr)}"`
      );
    }

    if (!Number.isInteger(globalIndex) || globalIndex <= 0) {
      issues.push(`Invalid globalIndex: "${String(row.globalIndex)}"`);
    }
    if (!Number.isInteger(serialInSet) || serialInSet <= 0) {
      issues.push(`Invalid serialInSet: "${String(row.serialInSet)}"`);
    }
    if (!Number.isInteger(matches) || matches < 0) {
      issues.push(`Invalid IPL matches value: "${String(row.matches)}"`);
    }

    if (id) {
      idCounts.set(id, (idCounts.get(id) ?? 0) + 1);
    }
    if (name) {
      const normalizedName = name.toLowerCase();
      nameCounts.set(normalizedName, (nameCounts.get(normalizedName) ?? 0) + 1);
      const sig = `${normalizedName}|${country}|${role}`;
      recordSigCounts.set(sig, (recordSigCounts.get(sig) ?? 0) + 1);
    }
    if (setCode) {
      setActualCounts.set(setCode, (setActualCounts.get(setCode) ?? 0) + 1);
    }

    if (issues.length > 0) {
      reviewItems.push({
        rowIndex: idx + 1,
        severity: 'error',
        playerId: id || undefined,
        playerName: name || undefined,
        setCode: setCode || undefined,
        issues,
        rawRecord: row,
      });
      return;
    }

    const isOverseas = country !== 'India';
    const nationalityClass: NationalityType = isOverseas ? 'Overseas' : 'Indian';
    const tier: PlayerTier = setMeta!.tier;

    validPlayers.push({
      id,
      globalIndex,
      serialInSet,
      setCode,
      setName,
      tier,
      name,
      points: pointsNum as PointGrade,
      role: role as PlayerRole,
      country,
      nationalityClass,
      isOverseas,
      basePriceDisplay: parsedPrice!.display,
      basePriceInr: parsedPrice!.inr,
      basePriceLakhs: parsedPrice!.lakhs,
      matches,
      span,
      isPinnedDeccanLegend: Boolean(
        row.isPinnedDeccanLegend === true ||
          row.isPinnedDeccanLegend === 'True' ||
          row.isPinnedDeccanLegend === 'true'
      ),
    });
  });

  const duplicateIds = Array.from(idCounts.entries())
    .filter(([, count]) => count > 1)
    .map(([id]) => id);
  const duplicateNames = Array.from(nameCounts.entries())
    .filter(([, count]) => count > 1)
    .map(([n]) => n);
  const duplicateRecords = Array.from(recordSigCounts.entries())
    .filter(([, count]) => count > 1)
    .map(([sig]) => sig);

  if (duplicateIds.length > 0) {
    reviewItems.push({
      rowIndex: 0,
      severity: 'error',
      issues: [`Duplicate player IDs detected: ${duplicateIds.join(', ')}`],
    });
  }
  if (duplicateNames.length > 0) {
    reviewItems.push({
      rowIndex: 0,
      severity: 'error',
      issues: [`Duplicate player names detected: ${duplicateNames.join(', ')}`],
    });
  }

  const setMismatches: SetCountMismatch[] = [];
  for (const s of referenceSets) {
    const actual = setActualCounts.get(s.code) ?? 0;
    if (actual !== s.totalPlayers) {
      setMismatches.push({
        setCode: s.code,
        setName: s.name,
        expected: s.totalPlayers,
        actual,
      });
    }
  }

  const checks = {
    expectedTotal400: rawPlayers.length === 400 && validPlayers.length === 400,
    uniqueIds: duplicateIds.length === 0 && idCounts.size === rawPlayers.length,
    noDuplicateNames: duplicateNames.length === 0,
    noDuplicateRecords: duplicateRecords.length === 0,
    singleValidSetMembership: unassignedSetPlayerIds.length === 0,
    validRolesAndCountries: validPlayers.length === rawPlayers.length,
    validBasePrices: validPlayers.every(
      (p) => Number.isInteger(p.basePriceInr) && p.basePriceInr > 0 && Boolean(p.basePriceDisplay)
    ),
    setCountsMatchCatalogue: setMismatches.length === 0,
    zeroUnclearRows: reviewItems.length === 0,
  };

  const indianPlayers = validPlayers.filter(
    (p) => p.nationalityClass === 'Indian'
  ).length;
  const overseasPlayers = validPlayers.filter(
    (p) => p.nationalityClass === 'Overseas'
  ).length;
  const deccanLegendsCount = validPlayers.filter(
    (p) => p.isPinnedDeccanLegend
  ).length;

  return {
    generatedAt: new Date().toISOString(),
    sourceName,
    passed: Object.values(checks).every(Boolean),
    checks,
    summary: {
      totalPlayers: validPlayers.length,
      expectedTotalPlayers: 400,
      totalSets: referenceSets.length,
      indianPlayers,
      overseasPlayers,
      deccanLegendsCount,
      duplicateIdsCount: duplicateIds.length,
      duplicateNamesCount: duplicateNames.length,
      duplicateRecordsCount: duplicateRecords.length,
      setMismatchesCount: setMismatches.length,
      reviewItemsCount: reviewItems.length,
    },
    duplicateIds,
    duplicateNames,
    duplicateRecords,
    setMismatches,
    unassignedSetPlayerIds,
    reviewItems,
    validPlayers,
  };
}

/**
 * Parses an uploaded CSV string (matching stroom_players_400.csv headers) into raw records.
 */
export function parsePlayersCsv(csvText: string): Record<string, unknown>[] {
  const cleanText = csvText.replace(/^\uFEFF/, '');
  const lines = cleanText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const splitCsvLine = (line: string): string[] => {
    const cells: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        cells.push(current);
        current = '';
      } else {
        current += ch;
      }
    }
    cells.push(current);
    return cells;
  };

  const headers = splitCsvLine(lines[0]).map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const values = splitCsvLine(line);
    const obj: Record<string, unknown> = {};
    headers.forEach((h, idx) => {
      obj[h] = values[idx]?.trim() ?? '';
    });
    return obj;
  });
}

/**
 * Parses an uploaded JSON string (either `{ players: [...] }` or `[...]`) into raw records.
 */
export function parsePlayersJson(jsonText: string): unknown[] {
  const parsed: unknown = JSON.parse(jsonText);
  if (Array.isArray(parsed)) return parsed;
  if (
    parsed &&
    typeof parsed === 'object' &&
    Array.isArray((parsed as { players?: unknown[] }).players)
  ) {
    return (parsed as { players: unknown[] }).players;
  }
  throw new Error(
    'JSON must be either an array of player objects or an object with a "players" array.'
  );
}
