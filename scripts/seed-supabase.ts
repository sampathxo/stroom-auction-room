/**
 * CLI Data Import & SQL Seed Generator for STROOM – THE AUCTION ROOM (Supabase)
 *
 * Usage:
 *   1. Generate deterministic SQL seed file (safe offline, no keys required):
 *        npx tsx scripts/seed-supabase.ts --write-sql
 *
 *   2. Direct seed via Supabase Service Role API (run in shell, NEVER put service_role key in .env.local):
 *        SUPABASE_SERVICE_ROLE_KEY="your-service-role-key" npm run seed:supabase
 *
 *   Optional: Set ADMIN_EMAIL (+ optional ADMIN_PASSWORD if creating auth user) to ensure an admin row in public.users.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import catalogue from '../src/data/catalogue.json' with { type: 'json' };
import { buildInitialTeamRecord, STROOM_FRANCHISES } from '../src/data/teams.ts';
import type { AuctionSet, CatalogueSeedPlayer } from '../src/types/index.ts';
import { validateCatalogueDataset } from '../src/utils/catalogueValidation.ts';

function loadEnvFiles(): Record<string, string> {
  const merged: Record<string, string> = {};
  for (const filename of ['.env', '.env.local']) {
    const filePath = resolve(process.cwd(), filename);
    if (!existsSync(filePath)) continue;
    const content = readFileSync(filePath, 'utf-8');
    for (const line of content.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIndex = trimmed.indexOf('=');
      if (eqIndex === -1) continue;
      const key = trimmed.slice(0, eqIndex).trim();
      const val = trimmed.slice(eqIndex + 1).trim().replace(/^["']|["']$/g, '');
      merged[key] = val;
    }
  }
  return merged;
}

function sqlLiteral(value: string | number | boolean | null): string {
  if (value === null) return 'NULL';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'NULL';
  return `'${value.replace(/'/g, "''")}'`;
}

function buildSeedSql(
  sets: Array<Omit<AuctionSet, 'status'>>,
  players: CatalogueSeedPlayer[]
): string {
  const lines: string[] = [
    '-- =============================================================================',
    '-- STROOM – THE AUCTION ROOM',
    '-- Deterministic Seed Script: 10 Teams, 26 Auction Sets, 400 Players & Live Room',
    '-- Generated from src/data/catalogue.json and src/data/teams.ts',
    '-- Idempotent (ON CONFLICT DO NOTHING) to protect active auction state.',
    '-- =============================================================================',
    '',
    'BEGIN;',
    '',
    '-- 1. Seed 10 Official Franchises (₹120 Cr Initial Purse Each)',
    'INSERT INTO public.teams (',
    '  team_id, team_order, team_name, short_code, city, tagline,',
    '  primary_color, secondary_color, logo_path, fallback_logo_path,',
    '  initial_purse_in_rupees, remaining_purse_in_rupees,',
    '  players_count, overseas_players_count, role_counts, max_squad_size, max_overseas',
    ') VALUES',
  ];

  const teamRows = STROOM_FRANCHISES.map((f) => {
    const rec = buildInitialTeamRecord(f);
    return `  (${[
      sqlLiteral(rec.teamId),
      sqlLiteral(rec.order),
      sqlLiteral(rec.teamName),
      sqlLiteral(rec.shortCode),
      sqlLiteral(rec.city),
      sqlLiteral(rec.tagline),
      sqlLiteral(rec.primaryColor),
      sqlLiteral(rec.secondaryColor),
      sqlLiteral(rec.logoPath),
      sqlLiteral(rec.fallbackLogoPath),
      sqlLiteral(rec.initialPurseInRupees),
      sqlLiteral(rec.remainingPurseInRupees),
      0,
      0,
      `'{"Batsman": 0, "Bowler": 0, "All-Rounder": 0, "Wicketkeeper": 0}'::jsonb`,
      25,
      8,
    ].join(', ')})`;
  });
  lines.push(teamRows.join(',\n') + '\nON CONFLICT (team_id) DO NOTHING;\n');

  lines.push('-- 2. Seed 26 Official Auction Sets (M1..UBO3)');
  lines.push(
    'INSERT INTO public.auction_sets (\n  set_id, code, name, subtitle, tier, set_order, total_players, ind_count, os_count, avg_points, status\n) VALUES'
  );
  const setRows = sets.map(
    (s) =>
      `  (${[
        sqlLiteral(s.setId),
        sqlLiteral(s.code),
        sqlLiteral(s.name),
        sqlLiteral(s.subtitle),
        sqlLiteral(s.tier),
        sqlLiteral(s.order),
        sqlLiteral(s.totalPlayers),
        sqlLiteral(s.indCount),
        sqlLiteral(s.osCount),
        sqlLiteral(s.avgPoints),
        sqlLiteral('pending'),
      ].join(', ')})`
  );
  lines.push(setRows.join(',\n') + '\nON CONFLICT (set_id) DO NOTHING;\n');

  lines.push('-- 3. Seed All 400 Unique Players');
  lines.push(
    'INSERT INTO public.players (\n  player_id, name, points, role, country, nationality_type,\n  base_price_in_rupees, base_price_display, set_id, set_order, set_name,\n  tier, global_index, matches, span, is_pinned_deccan_legend, status\n) VALUES'
  );
  const playerRows = players.map(
    (p) =>
      `  (${[
        sqlLiteral(p.id),
        sqlLiteral(p.name),
        sqlLiteral(p.points),
        sqlLiteral(p.role),
        sqlLiteral(p.country),
        sqlLiteral(p.nationalityClass),
        sqlLiteral(p.basePriceInr),
        sqlLiteral(p.basePriceDisplay),
        sqlLiteral(p.setCode),
        sqlLiteral(p.serialInSet),
        sqlLiteral(p.setName),
        sqlLiteral(p.tier),
        sqlLiteral(p.globalIndex),
        sqlLiteral(p.matches),
        sqlLiteral(p.span),
        sqlLiteral(p.isPinnedDeccanLegend),
        sqlLiteral('available'),
      ].join(', ')})`
  );
  lines.push(playerRows.join(',\n') + '\nON CONFLICT (player_id) DO NOTHING;\n');

  lines.push('-- 4. Initialize Singleton Live Auction Settings');
  lines.push(
    `INSERT INTO public.auction_settings (id, auction_status, round_name)\nVALUES ('live', 'idle', 'Main Mega Auction')\nON CONFLICT (id) DO NOTHING;\n`
  );
  lines.push('COMMIT;\n');

  return lines.join('\n');
}

async function main(): Promise<void> {
  const referenceSets: Array<Omit<AuctionSet, 'status'>> = (
    catalogue.sets as Array<Omit<AuctionSet, 'status' | 'setId'>>
  ).map((s) => ({ ...s, setId: s.code }));

  const validation = validateCatalogueDataset(
    catalogue.players,
    referenceSets,
    'src/data/catalogue.json'
  );

  if (!validation.passed || validation.validPlayers.length !== 400) {
    throw new Error(
      `Catalogue validation failed (${validation.validPlayers.length}/400 valid, ${validation.summary.reviewItemsCount} review items).`
    );
  }

  if (process.argv.includes('--write-sql')) {
    const outPath = resolve(process.cwd(), 'supabase/seed.sql');
    mkdirSync(dirname(outPath), { recursive: true });
    const sql = buildSeedSql(referenceSets, validation.validPlayers);
    writeFileSync(outPath, sql, 'utf-8');
    console.log(
      `Generated ${outPath} with ${STROOM_FRANCHISES.length} teams, ${referenceSets.length} sets, and ${validation.validPlayers.length} players.`
    );
    return;
  }

  const fileEnv = loadEnvFiles();
  const env = (key: string): string => process.env[key] ?? fileEnv[key] ?? '';

  const supabaseUrl = env('SUPABASE_URL') || env('VITE_SUPABASE_URL');
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';

  if (!supabaseUrl) {
    throw new Error('Missing SUPABASE_URL or VITE_SUPABASE_URL.');
  }
  if (!serviceRoleKey) {
    throw new Error(
      'Missing SUPABASE_SERVICE_ROLE_KEY in environment. Never store it in .env.local; pass it inline when running seed:supabase, or use "--write-sql" to run supabase/seed.sql in the SQL Editor.'
    );
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  console.log('Upserting 10 franchises...');
  const teamRows = STROOM_FRANCHISES.map((f) => {
    const rec = buildInitialTeamRecord(f);
    return {
      team_id: rec.teamId,
      team_order: rec.order,
      team_name: rec.teamName,
      short_code: rec.shortCode,
      city: rec.city,
      tagline: rec.tagline,
      primary_color: rec.primaryColor,
      secondary_color: rec.secondaryColor,
      logo_path: rec.logoPath,
      fallback_logo_path: rec.fallbackLogoPath,
      initial_purse_in_rupees: rec.initialPurseInRupees,
      remaining_purse_in_rupees: rec.remainingPurseInRupees,
      players_count: 0,
      overseas_players_count: 0,
      role_counts: rec.roleCounts,
      max_squad_size: 25,
      max_overseas: 8,
    };
  });
  const { error: teamErr } = await supabase
    .from('teams')
    .upsert(teamRows, { onConflict: 'team_id', ignoreDuplicates: true });
  if (teamErr) throw teamErr;

  console.log('Upserting 26 auction sets...');
  const setRows = referenceSets.map((s) => ({
    set_id: s.setId,
    code: s.code,
    name: s.name,
    subtitle: s.subtitle,
    tier: s.tier,
    set_order: s.order,
    total_players: s.totalPlayers,
    ind_count: s.indCount,
    os_count: s.osCount,
    avg_points: s.avgPoints,
    status: 'pending',
  }));
  const { error: setErr } = await supabase
    .from('auction_sets')
    .upsert(setRows, { onConflict: 'set_id', ignoreDuplicates: true });
  if (setErr) throw setErr;

  console.log('Upserting 400 players...');
  const playerRows = validation.validPlayers.map((p) => ({
    player_id: p.id,
    name: p.name,
    points: p.points,
    role: p.role,
    country: p.country,
    nationality_type: p.nationalityClass,
    base_price_in_rupees: p.basePriceInr,
    base_price_display: p.basePriceDisplay,
    set_id: p.setCode,
    set_order: p.serialInSet,
    set_name: p.setName,
    tier: p.tier,
    global_index: p.globalIndex,
    matches: p.matches,
    span: p.span,
    is_pinned_deccan_legend: p.isPinnedDeccanLegend,
    status: 'available',
  }));

  const CHUNK = 100;
  for (let i = 0; i < playerRows.length; i += CHUNK) {
    const chunk = playerRows.slice(i, i + CHUNK);
    const { error: playerErr } = await supabase
      .from('players')
      .upsert(chunk, { onConflict: 'player_id', ignoreDuplicates: true });
    if (playerErr) throw playerErr;
    console.log(`  seeded players ${i + 1}..${i + chunk.length}`);
  }

  console.log('Initializing auction_settings ("live")...');
  const { error: settingsErr } = await supabase
    .from('auction_settings')
    .upsert({ id: 'live', auction_status: 'idle', round_name: 'Main Mega Auction' }, { onConflict: 'id', ignoreDuplicates: true });
  if (settingsErr) throw settingsErr;

  const adminEmail = env('ADMIN_EMAIL').trim();
  if (adminEmail) {
    const { data: usersList, error: listErr } = await supabase.auth.admin.listUsers();
    if (listErr) throw listErr;
    let adminUser = usersList.users.find(
      (u) => u.email?.toLowerCase() === adminEmail.toLowerCase()
    );
    if (!adminUser && env('ADMIN_PASSWORD')) {
      const { data: created, error: createErr } = await supabase.auth.admin.createUser({
        email: adminEmail,
        password: env('ADMIN_PASSWORD'),
        email_confirm: true,
        user_metadata: { display_name: 'STROOM Admin' },
      });
      if (createErr) throw createErr;
      adminUser = created.user;
    }
    if (adminUser) {
      const { error: roleErr } = await supabase.from('users').upsert(
        {
          id: adminUser.id,
          email: adminEmail,
          display_name: 'STROOM Admin',
          role: 'admin',
        },
        { onConflict: 'id' }
      );
      if (roleErr) throw roleErr;
      console.log(`Promoted ${adminEmail} (${adminUser.id}) to role="admin".`);
    } else {
      console.log(`No auth user found for ${adminEmail}; create user first or provide ADMIN_PASSWORD.`);
    }
  }

  console.log('Supabase seed complete (10 teams, 26 sets, 400 players).');
}

main().catch((err) => {
  console.error('Supabase seed failed:', err);
  process.exit(1);
});
