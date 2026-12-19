import { FirebaseConfigNotice } from '../../components/common/FirebaseConfigNotice';
import { LoadingScreen } from '../../components/common/LoadingScreen';
import { TeamCard } from '../../components/teams/TeamCard';
import { isFirebaseConfigured } from '../../firebase/config';
import { useTeams } from '../../hooks/useTeams';
import { formatInr } from '../../utils/currency';

export function TeamsPage() {
  const { teams, loading, error } = useTeams();

  if (!isFirebaseConfigured) return <FirebaseConfigNotice />;
  if (loading) return <LoadingScreen label="Loading 10 STROOM Franchises..." />;
  if (error) {
    return (
      <div className="charcoal-surface rounded-2xl p-6 border border-rose-500/40 text-rose-200 text-sm">
        Failed to load teams: {error}
      </div>
    );
  }

  const totalRemaining = teams.reduce((s, t) => s + t.remainingPurseInRupees, 0);
  const totalSigned = teams.reduce((s, t) => s + t.playersCount, 0);
  const totalOverseas = teams.reduce((s, t) => s + t.overseasPlayersCount, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <p className="text-xs uppercase tracking-[0.24em] text-[#D4AF37] font-semibold">
            STROOM Mega Auction Franchises
          </p>
          <h1 className="font-display text-3xl sm:text-4xl uppercase tracking-wide text-white mt-1">
            10 Official Teams & Purses
          </h1>
        </div>

        <div className="flex flex-wrap gap-4 text-xs font-mono">
          <div className="px-3.5 py-2 rounded-xl bg-[#11131A] border border-white/10">
            <span className="text-zinc-400">Room Purse Left: </span>
            <span className="text-[#F5C451] font-bold">
              {formatInr(totalRemaining)}
            </span>
          </div>
          <div className="px-3.5 py-2 rounded-xl bg-[#11131A] border border-white/10">
            <span className="text-zinc-400">Signed: </span>
            <span className="text-white font-bold">{totalSigned}</span>
          </div>
          <div className="px-3.5 py-2 rounded-xl bg-[#11131A] border border-white/10">
            <span className="text-zinc-400">Overseas Signed: </span>
            <span className="text-sky-300 font-bold">{totalOverseas}</span>
          </div>
        </div>
      </div>

      {teams.length === 0 ? (
        <div className="charcoal-surface rounded-2xl p-10 text-center text-sm text-zinc-400">
          No franchises found in Firestore. Run the Admin Data Import to initialize
          all 10 STROOM teams.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {teams.map((team) => (
            <TeamCard key={team.teamId} team={team} />
          ))}
        </div>
      )}
    </div>
  );
}
