import { useState } from 'react';
import { CheckCircle2, RefreshCw } from 'lucide-react';
import { LoadingScreen } from '../../components/common/LoadingScreen';
import { TeamCard } from '../../components/teams/TeamCard';
import { useAuth } from '../../hooks/useAuth';
import { useTeams } from '../../hooks/useTeams';
import { recalculateAllTeamTotals } from '../../services/teamService';

export function AdminTeamsPage() {
  const { uid } = useAuth();
  const { teams, loading } = useTeams();
  const [syncing, setSyncing] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  if (loading) return <LoadingScreen label="Loading Franchises..." />;

  async function handleRecalculate(): Promise<void> {
    setSyncing(true);
    setStatusMsg(null);
    try {
      await recalculateAllTeamTotals(uid ?? undefined);
      setStatusMsg(
        'Recalculated all 10 franchise purses, squad counts, and overseas counts from sold players.'
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Recalculation failed.');
    } finally {
      setSyncing(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <p className="text-xs uppercase tracking-[0.24em] text-[#D4AF37] font-semibold">
            Franchise Integrity
          </p>
          <h1 className="font-display text-3xl uppercase tracking-wide text-white mt-1">
            10 Franchises Management
          </h1>
        </div>

        <button
          type="button"
          disabled={syncing}
          onClick={handleRecalculate}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/15 text-[#F5C451] text-xs font-bold uppercase tracking-wider hover:bg-[#D4AF37]/25 disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw className={syncing ? 'w-4 h-4 animate-spin' : 'w-4 h-4'} />
          Reconcile Team Purses
        </button>
      </div>

      {statusMsg && (
        <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/35 px-4 py-3 text-xs text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {statusMsg}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {teams.map((team) => (
          <TeamCard key={team.teamId} team={team} />
        ))}
      </div>
    </div>
  );
}
