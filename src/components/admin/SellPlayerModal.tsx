import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Gavel,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { Player, Team } from '../../types';
import { cn } from '../../utils/cn';
import {
  formatInr,
  formatShortInr,
  lakhsToRupees,
  rupeesToLakhs,
} from '../../utils/currency';
import { validateDirectSale } from '../../utils/rules';
import {
  DeccanLegendBadge,
  PointsBadge,
  RoleBadge,
} from '../common/StatusBadge';
import { TeamLogo } from '../common/TeamLogo';

interface SellPlayerModalProps {
  player: Player;
  teams: Team[];
  initialTeamId?: string | null;
  initialPriceInRupees?: number;
  busy: boolean;
  onConfirmSold: (teamId: string, finalPriceInRupees: number) => Promise<void>;
  onClose: () => void;
}

export function SellPlayerModal({
  player,
  teams,
  initialTeamId = null,
  initialPriceInRupees,
  busy,
  onConfirmSold,
  onClose,
}: SellPlayerModalProps) {
  const baseLakhs = rupeesToLakhs(player.basePriceInRupees);
  const initialLakhs =
    initialPriceInRupees && initialPriceInRupees >= player.basePriceInRupees
      ? rupeesToLakhs(initialPriceInRupees)
      : baseLakhs;

  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(
    initialTeamId
  );
  const [priceInputLakhs, setPriceInputLakhs] = useState<string>(
    String(initialLakhs)
  );
  const [submitError, setSubmitError] = useState<string | null>(null);

  const selectedTeam = useMemo(
    () => teams.find((t) => t.teamId === selectedTeamId) ?? null,
    [teams, selectedTeamId]
  );

  const parsedLakhs = Number(priceInputLakhs);
  const finalPriceInRupees =
    Number.isFinite(parsedLakhs) && parsedLakhs > 0
      ? lakhsToRupees(parsedLakhs)
      : 0;

  const saleValidation = useMemo(() => {
    if (!selectedTeam) return null;
    return validateDirectSale(selectedTeam, player, finalPriceInRupees);
  }, [selectedTeam, player, finalPriceInRupees]);

  async function handleConfirm(): Promise<void> {
    if (!selectedTeam || !saleValidation?.allowed) return;
    setSubmitError(null);
    try {
      await onConfirmSold(selectedTeam.teamId, finalPriceInRupees);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Failed to commit atomic sale.'
      );
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sell-player-modal-title"
    >
      <div className="max-w-4xl w-full charcoal-surface gold-border-glow rounded-2xl overflow-hidden my-auto">
        <div className="px-6 py-4 border-b border-white/10 bg-black/40 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#D4AF37]/20 border border-[#D4AF37]/40 flex items-center justify-center text-[#F5C451]">
              <Gavel className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-[0.22em] text-[#D4AF37] font-semibold">
                Atomic Hammer Confirmation
              </p>
              <h2
                id="sell-player-modal-title"
                className="font-display text-xl uppercase tracking-wide text-white"
              >
                Confirm Player Sale
              </h2>
            </div>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5 cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-6 max-h-[82vh] overflow-y-auto">
          <div className="rounded-xl bg-[#0B0D12] border border-white/10 p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-[#D4AF37]/15 border border-[#D4AF37]/35 font-mono text-xs font-bold text-[#F5C451]">
                  {player.setId}
                </span>
                <span className="text-base sm:text-lg font-bold text-white">
                  {player.name}
                </span>
                <PointsBadge points={player.points} />
                {player.isPinnedDeccanLegend && <DeccanLegendBadge compact />}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                <RoleBadge role={player.role} />
                <span>{player.country}</span>
                <span>({player.nationalityType})</span>
              </div>
            </div>

            <div className="text-right">
              <div className="text-[11px] uppercase tracking-wider text-zinc-400">
                Base Price
              </div>
              <div className="font-mono text-xl font-bold text-[#F5C451] tabular-nums">
                {player.basePriceDisplay || formatInr(player.basePriceInRupees)}
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
              1. Select Winning Franchise (10 Official Teams)
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {teams.map((team) => {
                const isSelected = selectedTeamId === team.teamId;
                const teamFull = team.playersCount >= team.maxSquadSize;
                const osFull =
                  player.nationalityType === 'Overseas' &&
                  team.overseasPlayersCount >= team.maxOverseas;
                const cannotBuy =
                  teamFull ||
                  osFull ||
                  team.remainingPurseInRupees < player.basePriceInRupees;

                return (
                  <button
                    key={team.teamId}
                    type="button"
                    onClick={() => setSelectedTeamId(team.teamId)}
                    className={cn(
                      'rounded-xl p-3 border text-left transition flex flex-col gap-2 cursor-pointer',
                      isSelected
                        ? 'bg-[#1D180B] border-[#F5C451] ring-2 ring-[#F5C451]/60'
                        : cannotBuy
                          ? 'bg-[#0B0C10] border-white/5 opacity-55 hover:border-rose-500/40'
                          : 'bg-[#11141C] border-white/10 hover:border-[#D4AF37]'
                    )}
                  >
                    <div className="flex items-center gap-2.5">
                      <TeamLogo
                        teamId={team.teamId}
                        src={team.logoPath}
                        fallbackSrc={team.fallbackLogoPath}
                        alt={team.teamName}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="font-display text-sm uppercase font-bold text-white truncate">
                          {team.teamName}
                        </div>
                        <div className="font-mono text-[11px] text-[#F5C451] tabular-nums">
                          {formatShortInr(team.remainingPurseInRupees)}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[10px] font-mono text-zinc-400">
                      <span>Slots: {team.maxSquadSize - team.playersCount} left</span>
                      <span>
                        OS: {team.overseasPlayersCount}/{team.maxOverseas}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
            <div className="md:col-span-6 rounded-xl bg-[#0B0D12] border border-white/10 p-4 space-y-3">
              <div className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
                2. Enter Final Sold Price (Lakhs)
              </div>

              <div className="flex items-center gap-3">
                <input
                  type="number"
                  min={baseLakhs}
                  step={5}
                  value={priceInputLakhs}
                  onChange={(e) => setPriceInputLakhs(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#141720] border border-white/15 font-mono text-lg font-bold text-white focus:outline-none focus:border-[#D4AF37]"
                />
                <div className="shrink-0 text-right font-mono">
                  <div className="text-[10px] text-zinc-500">INR Display</div>
                  <div className="text-sm font-bold text-[#F5C451] tabular-nums">
                    {finalPriceInRupees > 0 ? formatInr(finalPriceInRupees) : '—'}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[5, 10, 25, 50, 100].map((inc) => (
                  <button
                    key={inc}
                    type="button"
                    onClick={() =>
                      setPriceInputLakhs(
                        String((Number.isFinite(parsedLakhs) && parsedLakhs > 0 ? parsedLakhs : baseLakhs) + inc)
                      )
                    }
                    className="px-2.5 py-1 rounded-lg bg-[#171A24] border border-white/10 text-[11px] font-mono text-zinc-200 hover:border-[#D4AF37] cursor-pointer"
                  >
                    +{inc >= 100 ? '₹1 Cr' : `₹${inc}L`}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setPriceInputLakhs(String(baseLakhs))}
                  className="px-2.5 py-1 rounded-lg bg-zinc-900 border border-white/10 text-[11px] font-mono text-zinc-400 hover:text-white cursor-pointer"
                >
                  Reset Base
                </button>
              </div>
            </div>

            <div className="md:col-span-6 rounded-xl bg-[#0B0D12] border border-white/10 p-4 space-y-3">
              <div className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
                Selected Franchise Impact
              </div>

              {selectedTeam ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    <TeamLogo
                      teamId={selectedTeam.teamId}
                      src={selectedTeam.logoPath}
                      fallbackSrc={selectedTeam.fallbackLogoPath}
                      alt={selectedTeam.teamName}
                      size="sm"
                    />
                    <div>
                      <div className="font-display text-base uppercase text-white">
                        {selectedTeam.teamName} ({selectedTeam.shortCode})
                      </div>
                      <div className="text-[11px] text-zinc-400 font-mono">
                        Squad: {selectedTeam.playersCount} →{' '}
                        {selectedTeam.playersCount + 1} / {selectedTeam.maxSquadSize}{' '}
                        • Slots Left:{' '}
                        {Math.max(0, selectedTeam.maxSquadSize - selectedTeam.playersCount)}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                    <div className="rounded-lg bg-[#141720] p-2.5">
                      <div className="text-[10px] text-zinc-500">Current Purse</div>
                      <div className="font-bold text-white tabular-nums">
                        {formatInr(selectedTeam.remainingPurseInRupees)}
                      </div>
                    </div>
                    <div className="rounded-lg bg-[#141720] p-2.5">
                      <div className="text-[10px] text-zinc-500">After Sale Purse</div>
                      <div
                        className={cn(
                          'font-bold tabular-nums',
                          selectedTeam.remainingPurseInRupees - finalPriceInRupees >= 0
                            ? 'text-emerald-300'
                            : 'text-rose-400'
                        )}
                      >
                        {formatInr(
                          Math.max(
                            0,
                            selectedTeam.remainingPurseInRupees - finalPriceInRupees
                          )
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-zinc-500 py-4">
                  Select a franchise above to inspect remaining purse and squad slots.
                </p>
              )}
            </div>
          </div>

          {selectedTeam && saleValidation && (
            <div
              className={cn(
                'rounded-xl p-3.5 border text-xs flex items-start gap-2.5',
                !saleValidation.allowed
                  ? 'bg-rose-500/10 border-rose-500/40 text-rose-200'
                  : saleValidation.warning
                    ? 'bg-amber-500/10 border-amber-500/40 text-amber-200'
                    : 'bg-emerald-500/10 border-emerald-500/40 text-emerald-200'
              )}
            >
              {!saleValidation.allowed ? (
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              ) : (
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              )}
              <div>
                {!saleValidation.allowed
                  ? saleValidation.reason
                  : saleValidation.warning ||
                    'All atomic Firestore validation checks passed. Ready to commit sale.'}
              </div>
            </div>
          )}

          {submitError && (
            <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 p-3.5 text-xs text-rose-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{submitError}</span>
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-white/10 bg-black/40 flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-white/15 text-xs font-semibold text-zinc-300 hover:bg-white/5 cursor-pointer"
          >
            Cancel
          </button>

          <button
            type="button"
            disabled={busy || !selectedTeam || !saleValidation?.allowed}
            onClick={handleConfirm}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-400 text-[#090A0D] font-bold text-xs uppercase tracking-wider hover:brightness-110 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            <CheckCircle2 className="w-4 h-4" />
            {busy ? 'Committing Atomic Sale...' : 'Confirm SOLD'}
          </button>
        </div>
      </div>
    </div>
  );
}
