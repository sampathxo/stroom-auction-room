import { useMemo, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CloudUpload,
  Database,
  Download,
  FileJson,
  FileSpreadsheet,
  Search,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { PointsBadge, RoleBadge } from '../../components/common/StatusBadge';
import {
  CATALOGUE_PLAYERS,
  CATALOGUE_SETS,
} from '../../data/catalogueLoader';
import { useAuth } from '../../hooks/useAuth';
import { usePlayers } from '../../hooks/usePlayers';
import { useTeams } from '../../hooks/useTeams';
import {
  seedFullAuctionDatabase,
  type ImportProgress,
} from '../../services/importService';
import type { CatalogueValidationReport } from '../../types';
import {
  parsePlayersCsv,
  parsePlayersJson,
  validateCatalogueDataset,
} from '../../utils/catalogueValidation';
import { cn } from '../../utils/cn';

function downloadTextFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function AdminImportPage() {
  const { uid } = useAuth();
  const { teams } = useTeams();
  const { players: firestorePlayers } = usePlayers();

  const defaultValidation = useMemo(
    () =>
      validateCatalogueDataset(
        CATALOGUE_PLAYERS,
        CATALOGUE_SETS,
        'STROOM_Final_Auction_Catalogue_400.pdf (Verified Extract)'
      ),
    []
  );

  const [validationReport, setValidationReport] =
    useState<CatalogueValidationReport>(defaultValidation);
  const [uploadLogos, setUploadLogos] = useState(true);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<ImportProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [previewSearch, setPreviewSearch] = useState('');
  const [previewSetFilter, setPreviewSetFilter] = useState('ALL');

  async function handleFileUpload(e: ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setProgress(null);

    try {
      const text = await file.text();
      const rawRecords = file.name.toLowerCase().endsWith('.csv')
        ? parsePlayersCsv(text)
        : parsePlayersJson(text);

      const report = validateCatalogueDataset(
        rawRecords,
        CATALOGUE_SETS,
        file.name
      );
      setValidationReport(report);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to parse uploaded catalogue file.'
      );
    } finally {
      e.target.value = '';
    }
  }

  function handleResetToOfficialCatalogue(): void {
    setError(null);
    setProgress(null);
    setValidationReport(defaultValidation);
  }

  function handleDownloadJson(): void {
    const payload = {
      meta: {
        totalPlayers: validationReport.validPlayers.length,
        totalSets: CATALOGUE_SETS.length,
        indiaCount: validationReport.summary.indianPlayers,
        overseasCount: validationReport.summary.overseasPlayers,
        deccanLegendsCount: validationReport.summary.deccanLegendsCount,
      },
      sets: CATALOGUE_SETS,
      players: validationReport.validPlayers,
    };
    downloadTextFile(
      'stroom_players_400.json',
      JSON.stringify(payload, null, 2),
      'application/json'
    );
  }

  function handleDownloadCsv(): void {
    const headers = [
      'id',
      'globalIndex',
      'serialInSet',
      'setCode',
      'setName',
      'tier',
      'name',
      'points',
      'role',
      'country',
      'nationalityClass',
      'isOverseas',
      'basePriceDisplay',
      'basePriceInr',
      'basePriceLakhs',
      'matches',
      'span',
      'isPinnedDeccanLegend',
    ] as const;

    const escapeCell = (val: unknown): string => {
      const str = String(val ?? '');
      return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
    };

    const rows = [
      headers.join(','),
      ...validationReport.validPlayers.map((p) =>
        headers.map((h) => escapeCell(p[h])).join(',')
      ),
    ];
    downloadTextFile(
      'stroom_players_400.csv',
      `\uFEFF${rows.join('\n')}`,
      'text/csv;charset=utf-8'
    );
  }

  function handleDownloadValidationReport(): void {
    const { validPlayers: _omit, ...reportOnly } = validationReport;
    downloadTextFile(
      'stroom_validation_report.json',
      JSON.stringify(reportOnly, null, 2),
      'application/json'
    );
  }

  async function handleSeed(): Promise<void> {
    if (!uid || !validationReport.passed) return;
    setRunning(true);
    setError(null);
    try {
      const result = await seedFullAuctionDatabase({
        adminUid: uid,
        uploadLogosToStorage: uploadLogos,
        playersToImport: validationReport.validPlayers,
        sourceName: validationReport.sourceName,
        onProgress: setProgress,
      });
      setProgress(result.progress);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Database import failed.');
    } finally {
      setRunning(false);
    }
  }

  const filteredPreview = useMemo(() => {
    const q = previewSearch.trim().toLowerCase();
    return validationReport.validPlayers
      .filter((p) => {
        if (previewSetFilter !== 'ALL' && p.setCode !== previewSetFilter) {
          return false;
        }
        if (
          q &&
          !p.name.toLowerCase().includes(q) &&
          !p.id.toLowerCase().includes(q) &&
          !p.country.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .slice(0, 50);
  }, [validationReport.validPlayers, previewSearch, previewSetFilter]);

  const pct =
    progress && progress.total > 0
      ? Math.round((progress.completed / progress.total) * 100)
      : 0;

  const checkList: Array<[string, boolean]> = [
    ['Expected Total = 400 Players', validationReport.checks.expectedTotal400],
    ['Unique Player IDs', validationReport.checks.uniqueIds],
    ['No Duplicate Player Names', validationReport.checks.noDuplicateNames],
    ['No Duplicate Player Records', validationReport.checks.noDuplicateRecords],
    [
      'Single Valid Auction Set Membership',
      validationReport.checks.singleValidSetMembership,
    ],
    ['Valid Roles & Countries', validationReport.checks.validRolesAndCountries],
    [
      'Valid Integer INR + Display Base Prices',
      validationReport.checks.validBasePrices,
    ],
    [
      'All 26 Set Counts Match Source Catalogue',
      validationReport.checks.setCountsMatchCatalogue,
    ],
    ['Zero Unclear / Flagged Rows', validationReport.checks.zeroUnclearRows],
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <p className="text-xs uppercase tracking-[0.24em] text-[#D4AF37] font-semibold">
            Catalogue Validation, Review & Firestore Seeding
          </p>
          <h1 className="font-display text-3xl uppercase tracking-wide text-white mt-1">
            STROOM 400-Player Import & Review
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            Active Dataset:{' '}
            <span className="text-zinc-200 font-medium">
              {validationReport.sourceName}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#11131A] border border-white/10 text-xs font-medium text-zinc-200 hover:border-[#D4AF37]/50 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={handleDownloadJson}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#11131A] border border-white/10 text-xs font-medium text-zinc-200 hover:border-[#D4AF37]/50 cursor-pointer"
          >
            <FileJson className="w-3.5 h-3.5 text-[#F5C451]" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={handleDownloadValidationReport}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#11131A] border border-white/10 text-xs font-medium text-zinc-200 hover:border-[#D4AF37]/50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-sky-400" />
            Validation Report
          </button>
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="charcoal-surface rounded-xl p-4">
          <div className="text-xs text-zinc-400">Validated Players</div>
          <div className="mt-1 font-mono text-xl font-bold text-white">
            {validationReport.summary.totalPlayers} / 400
          </div>
        </div>
        <div className="charcoal-surface rounded-xl p-4">
          <div className="text-xs text-zinc-400">Exact Sets</div>
          <div className="mt-1 font-mono text-xl font-bold text-sky-300">
            {validationReport.summary.totalSets}
          </div>
        </div>
        <div className="charcoal-surface rounded-xl p-4">
          <div className="text-xs text-zinc-400">Indian / Overseas</div>
          <div className="mt-1 font-mono text-xl font-bold text-emerald-300">
            {validationReport.summary.indianPlayers} /{' '}
            {validationReport.summary.overseasPlayers}
          </div>
        </div>
        <div className="charcoal-surface rounded-xl p-4">
          <div className="text-xs text-zinc-400">Firestore Teams</div>
          <div className="mt-1 font-mono text-xl font-bold text-[#F5C451]">
            {teams.length} / 10
          </div>
        </div>
        <div className="charcoal-surface rounded-xl p-4">
          <div className="text-xs text-zinc-400">Firestore Players</div>
          <div className="mt-1 font-mono text-xl font-bold text-white">
            {firestorePlayers.length} / 400
          </div>
        </div>
      </div>

      {/* Validation Checklist + Upload / Import Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Validation Matrix */}
        <div className="lg:col-span-6 charcoal-surface rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck
                className={cn(
                  'w-5 h-5',
                  validationReport.passed ? 'text-emerald-400' : 'text-rose-400'
                )}
              />
              <h2 className="font-display text-lg uppercase tracking-wider text-white">
                Pre-Import Validation Report
              </h2>
            </div>
            <span
              className={cn(
                'px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider border',
                validationReport.passed
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                  : 'bg-rose-500/15 text-rose-300 border-rose-500/40'
              )}
            >
              {validationReport.passed ? 'All Checks Passed' : 'Review Required'}
            </span>
          </div>

          <ul className="space-y-2 text-xs">
            {checkList.map(([label, ok]) => (
              <li
                key={label}
                className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#0B0D12] border border-white/5"
              >
                <span className="text-zinc-300">{label}</span>
                {ok ? (
                  <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5" /> PASS
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-rose-300 font-semibold">
                    <AlertTriangle className="w-3.5 h-3.5" /> FAIL
                  </span>
                )}
              </li>
            ))}
          </ul>

          {/* Review Items / Mismatches if any */}
          {validationReport.reviewItems.length > 0 && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/35 p-4 space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-rose-300">
                Import-Review Flagged Records ({validationReport.reviewItems.length})
              </div>
              <ul className="space-y-1.5 max-h-44 overflow-y-auto text-xs text-rose-200">
                {validationReport.reviewItems.map((item, idx) => (
                  <li key={`${item.rowIndex}-${idx}`}>
                    Row {item.rowIndex}{' '}
                    {item.playerName ? `(${item.playerName})` : ''}:{' '}
                    {item.issues.join('; ')}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {validationReport.setMismatches.length > 0 && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/35 p-4 space-y-1.5 text-xs text-amber-200">
              <div className="font-bold uppercase tracking-wider">
                Set Count Mismatches
              </div>
              {validationReport.setMismatches.map((m) => (
                <div key={m.setCode}>
                  {m.setCode}: expected {m.expected}, found {m.actual}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Upload & Firestore Import */}
        <div className="lg:col-span-6 charcoal-surface gold-border-glow rounded-2xl p-6 space-y-5">
          <div className="space-y-1">
            <h2 className="font-display text-lg uppercase tracking-wider text-white">
              Upload Review & Firestore Commit
            </h2>
            <p className="text-xs text-zinc-400">
              Use the official PDF-extracted 400-player dataset or upload a generated{' '}
              <code className="text-zinc-200">.json</code> /{' '}
              <code className="text-zinc-200">.csv</code> file to validate before
              committing to Cloud Firestore.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0B0D12] border border-white/15 text-xs font-semibold text-zinc-200 hover:border-[#D4AF37] cursor-pointer">
              <Upload className="w-4 h-4 text-[#F5C451]" />
              Upload JSON / CSV to Validate
              <input
                type="file"
                accept=".json,.csv"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>

            {validationReport !== defaultValidation && (
              <button
                type="button"
                onClick={handleResetToOfficialCatalogue}
                className="px-3 py-2 rounded-xl text-xs text-zinc-400 hover:text-white border border-white/10 cursor-pointer"
              >
                Reset to Official 400-Player PDF Extract
              </button>
            )}
          </div>

          <label className="flex items-center gap-3 p-3.5 rounded-xl bg-[#0B0D12] border border-white/10 cursor-pointer">
            <input
              type="checkbox"
              checked={uploadLogos}
              onChange={(e) => setUploadLogos(e.target.checked)}
              className="accent-[#D4AF37] w-4 h-4"
            />
            <div className="text-xs">
              <div className="font-semibold text-white flex items-center gap-1.5">
                <CloudUpload className="w-3.5 h-3.5 text-[#F5C451]" />
                Verify 10 Official Franchise Logos & Supabase Seed
              </div>
              <div className="text-zinc-400 mt-0.5">
                Checks <code className="text-zinc-300">/assets/teams/*.png</code> and
                verifies live PostgreSQL counts in Supabase.
              </div>
            </div>
          </label>

          {error && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/40 p-3.5 text-xs text-rose-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {progress && (
            <div className="space-y-2 p-4 rounded-xl bg-[#0B0D12] border border-white/10">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-200 font-medium">{progress.step}</span>
                <span className="font-mono text-[#F5C451]">{pct}%</span>
              </div>
              <div className="h-2 rounded-full bg-zinc-900 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#D4AF37] to-[#F5C451] transition-all"
                  style={{ width: `${pct}%` }}
                />
              </div>
              {progress.storageLogoWarnings.length > 0 && (
                <ul className="text-[11px] text-amber-300 space-y-1 pt-1">
                  {progress.storageLogoWarnings.map((w) => (
                    <li key={w}>• {w}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <button
            type="button"
            disabled={running || !validationReport.passed}
            onClick={handleSeed}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5C451] text-[#090A0D] font-bold text-sm uppercase tracking-wider hover:brightness-110 disabled:opacity-40 transition cursor-pointer disabled:cursor-not-allowed"
          >
            <Database className="w-4 h-4" />
            {running
              ? 'Importing Validated 400 Players...'
              : !validationReport.passed
                ? 'Import Blocked — Resolve Validation Failures'
                : firestorePlayers.length > 0
                  ? 'Re-Seed Validated 400 Players & 10 Franchises'
                  : 'Import Validated 400 Players to Firestore'}
          </button>
        </div>
      </div>

      {/* Preview Table of Validated Players */}
      <div className="charcoal-surface rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg uppercase tracking-wider text-white">
              Extracted Player Review Preview (First 50 Matching)
            </h2>
            <p className="text-xs text-zinc-400">
              Verifying exact ID, original order, set label, base price display + INR
              integer, and nationality classification.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={previewSearch}
                onChange={(e) => setPreviewSearch(e.target.value)}
                placeholder="Search ID, name, country..."
                className="pl-8 pr-3 py-1.5 rounded-lg bg-[#0B0D12] border border-white/10 text-xs text-white focus:outline-none focus:border-[#D4AF37]"
              />
            </div>

            <select
              value={previewSetFilter}
              onChange={(e) => setPreviewSetFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-[#0B0D12] border border-white/10 text-xs text-zinc-200 focus:outline-none focus:border-[#D4AF37]"
            >
              <option value="ALL">All 26 Sets</option>
              {CATALOGUE_SETS.map((s) => (
                <option key={s.setId} value={s.setId}>
                  {s.setId} ({s.totalPlayers})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-white/10 bg-black/30 text-[11px] uppercase tracking-wider text-zinc-400">
                <th className="py-2.5 px-3">Order</th>
                <th className="py-2.5 px-3">Player ID</th>
                <th className="py-2.5 px-3">Name</th>
                <th className="py-2.5 px-3">Set</th>
                <th className="py-2.5 px-3">Pts</th>
                <th className="py-2.5 px-3">Role</th>
                <th className="py-2.5 px-3">Country / Class</th>
                <th className="py-2.5 px-3">Display Price</th>
                <th className="py-2.5 px-3">Integer INR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {filteredPreview.map((p) => (
                <tr key={p.id} className="hover:bg-white/[0.03]">
                  <td className="py-2.5 px-3 font-mono text-zinc-400">
                    #{p.globalIndex} ({p.setCode} #{p.serialInSet})
                  </td>
                  <td className="py-2.5 px-3 font-mono text-[11px] text-zinc-400">
                    {p.id}
                  </td>
                  <td className="py-2.5 px-3 font-medium text-white">
                    {p.name}
                    {p.isPinnedDeccanLegend ? ' ★' : ''}
                  </td>
                  <td className="py-2.5 px-3 text-zinc-300 max-w-[220px] truncate" title={p.setName}>
                    {p.setName}
                  </td>
                  <td className="py-2.5 px-3">
                    <PointsBadge points={p.points} />
                  </td>
                  <td className="py-2.5 px-3">
                    <RoleBadge role={p.role} />
                  </td>
                  <td className="py-2.5 px-3 text-zinc-300">
                    {p.country}{' '}
                    <span
                      className={cn(
                        'ml-1 px-1.5 py-0.5 rounded text-[10px] font-semibold',
                        p.nationalityClass === 'Overseas'
                          ? 'bg-sky-500/15 text-sky-300'
                          : 'bg-emerald-500/15 text-emerald-300'
                      )}
                    >
                      {p.nationalityClass}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 font-mono text-[#F5C451]">
                    {p.basePriceDisplay}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-zinc-300 tabular-nums">
                    {p.basePriceInr.toLocaleString('en-IN')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
