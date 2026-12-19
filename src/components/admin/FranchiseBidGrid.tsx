import type { AuctionSettings, Player, Team } from '../../types';
import { cn } from '../../utils/cn';
import { formatInr, formatShortInr } from '../../utils/currency';
import { evaluateBidEligibility } from '../../utils/rules';
import { TeamLogo } from '../common/TeamLogo';

interface FranchiseBidGridProps {
  teams: Team[];
  room: AuctionSettings | null;
  player: Player | null;
  nextBidInRupees: number;
  busy: boolean;
  onPlaceBid: (teamId: string, amountInRupees: number) => Promise<void>;
}

export function FranchiseBidGrid({
  teams,
  room,
  player,
  nextBidInRupees,
  busy,
  onPlaceBid,
}: FranchiseBidGridProps) {
  const canBidOnRoom = room?.auctionStatus === 'live' && Boolean(player);

  return (
    <div className="charcoal-surface rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-lg uppercase tracking-wider text-white">
            Franchise Bidding Paddles
          </h3>
          <p className="text-xs text-zinc-400">
            Click a franchise to place{' '}
            <span className="text-[#F5C451] font-mono font-bold">
              {player ? formatInr(nextBidInRupees) : '—'}
            </span>
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {teams.map((team) => {
          const isLeading = room?.currentLeadingTeamId === team.teamId;
          const eligibility = player
            ? evaluateBidEligibility(team, player, nextBidInRupees)
            : {
                allowed: false,
                reason: 'No player on stage',
                maxAllowedBidRupees: 0,
              };

          const disabled =
            busy || !canBidOnRoom || isLeading || !eligibility.allowed;

          return (
            <button
              key={team.teamId}
              type="button"
              disabled={disabled}
              onClick={() => onPlaceBid(team.teamId, nextBidInRupees)}
              className={cn(
                'text-left rounded-xl p-3.5 border transition flex flex-col gap-2.5',
                isLeading
                  ? 'bg-[#1D180B] border-[#F5C451] ring-1 ring-[#F5C451]/60'
                  : disabled
                    ? 'bg-[#0B0C10] border-white/5 opacity-55 cursor-not-allowed'
                    : 'bg-[#11141C] border-white/10 hover:border-[#D4AF37] hover:bg-[#171B26] cursor-pointer active:scale-[0.99]'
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
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-display text-sm uppercase tracking-wider font-bold text-white">
                      {team.shortCode}
                    </span>
                    {isLeading && (
                      <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#F5C451] text-[#090A0D]">
                        Leading
                      </span>
                    )}
                  </div>
                  <div className="font-mono text-xs font-semibold text-[#F5C451] tabular-nums">
                    {formatShortInr(team.remainingPurseInRupees)} left
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] text-zinc-400 font-mono tabular-nums">
                <span>
                  Squad {team.playersCount}/{team.maxSquadSize}
                </span>
                <span>
                  OS {team.overseasPlayersCount}/{team.maxOverseas}
                </span>
              </div>

              {!isLeading && player && !eligibility.allowed && (
                <div className="text-[10px] text-rose-300 leading-tight">
                  {eligibility.reason}
                </div>
              )}
              {!isLeading && player && eligibility.allowed && eligibility.warning && (
                <div className="text-[10px] text-amber-300 leading-tight">
                  {eligibility.warning}
                </div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
