import { CheckCircle2, ShieldCheck, Sparkles, Star } from 'lucide-react';
import { FirebaseConfigNotice } from '../../components/common/FirebaseConfigNotice';
import { LoadingScreen } from '../../components/common/LoadingScreen';
import { isFirebaseConfigured } from '../../firebase/config';
import { useSets } from '../../hooks/useSets';
import { cn } from '../../utils/cn';

const OFFICIAL_RULES = [
  '10 Franchises compete with ₹120.00 Cr virtual purse each.',
  'Squad size must be between 18 (minimum) and 25 (maximum) players.',
  'Maximum 8 Overseas players allowed per franchise squad.',
  'Maximum 4 Overseas players allowed in the Playing XI.',
  'If 4 Overseas players start in the Playing XI, the Impact Player must be Indian.',
  'Minimum ₹30 Lakh is automatically reserved per remaining mandatory slot to reach 18 players.',
  '7 Pinned Deccan Chargers Early-IPL Legends are marked with ★ across sets.',
];

export function ScheduleRulesPage() {
  const { sets, loading } = useSets();

  if (!isFirebaseConfigured) return <FirebaseConfigNotice />;
  if (loading) return <LoadingScreen label="Loading Auction Schedule & Rules..." />;

  return (
    <div className="space-y-8">
      <div className="border-b border-white/10 pb-5">
        <p className="text-xs uppercase tracking-[0.24em] text-[#D4AF37] font-semibold">
          Official Governance & Set Order
        </p>
        <h1 className="font-display text-3xl sm:text-4xl uppercase tracking-wide text-white mt-1">
          Auction Schedule & Franchise Rules
        </h1>
      </div>

      {/* Rules + Rating Scale */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 charcoal-surface gold-border-glow rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-[#F5C451]">
            <ShieldCheck className="w-5 h-5" />
            <h2 className="font-display text-xl uppercase tracking-wider text-white">
              Franchise Squad & Purse Rules
            </h2>
          </div>
          <ul className="space-y-2.5 text-sm text-zinc-300">
            {OFFICIAL_RULES.map((rule) => (
              <li key={rule} className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" />
                <span>{rule}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="lg:col-span-5 charcoal-surface rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-[#F5C451]">
            <Sparkles className="w-5 h-5" />
            <h2 className="font-display text-xl uppercase tracking-wider text-white">
              STROOM Point System
            </h2>
          </div>
          <p className="text-sm text-zinc-400">
            Every player in the 400-player pool carries a STROOM Rated Point grade
            (10, 9.5, 9, 8.5, 8, 7.5, 7, 6) anchored to IPL workload (45%) and
            capability/market value (55%).
          </p>
          <div className="grid grid-cols-4 gap-2 pt-2 text-center font-mono text-xs">
            {[
              ['10', '23'],
              ['9.5', '33'],
              ['9', '59'],
              ['8.5', '41'],
              ['8', '51'],
              ['7.5', '40'],
              ['7', '60'],
              ['6', '93'],
            ].map(([pts, count]) => (
              <div
                key={pts}
                className="rounded-xl bg-[#0B0D12] border border-white/10 p-2.5"
              >
                <div className="text-[#F5C451] font-bold">{pts} Pts</div>
                <div className="text-zinc-400 text-[11px]">{count} players</div>
              </div>
            ))}
          </div>
          <div className="flex items-center gap-2 text-xs text-amber-300 pt-1">
            <Star className="w-4 h-4 fill-amber-400 text-amber-400 shrink-0" />
            <span>
              7 Pinned Deccan Legends: Gilchrist, Gibbs, VVS Laxman, Styris, Symonds,
              Sangakkara, Vaas
            </span>
          </div>
        </div>
      </div>

      {/* 26-Set Official Schedule */}
      <div className="charcoal-surface rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between">
          <h2 className="font-display text-xl uppercase tracking-wider text-white">
            Complete Auction Set Sequence ({sets.length} Sets • 400 Players)
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-white/10 bg-black/30 text-[11px] uppercase tracking-wider text-zinc-400">
                <th className="py-3 px-4">#</th>
                <th className="py-3 px-4">Set</th>
                <th className="py-3 px-4">Set Name</th>
                <th className="py-3 px-4">Tier</th>
                <th className="py-3 px-4">Players</th>
                <th className="py-3 px-4">IND / OS</th>
                <th className="py-3 px-4">Avg Pts</th>
                <th className="py-3 px-4">Room Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {sets.map((s) => (
                <tr key={s.setId} className="hover:bg-white/[0.03]">
                  <td className="py-3 px-4 font-mono text-xs text-zinc-500">
                    {s.order}
                  </td>
                  <td className="py-3 px-4 font-mono font-bold text-[#F5C451]">
                    {s.setId}
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-medium text-white">{s.name}</div>
                    {s.subtitle && (
                      <div className="text-xs text-zinc-500">{s.subtitle}</div>
                    )}
                  </td>
                  <td className="py-3 px-4 text-xs text-zinc-300">{s.tier}</td>
                  <td className="py-3 px-4 font-mono text-xs text-white">
                    {s.totalPlayers}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-zinc-300">
                    {s.indCount} / {s.osCount}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-[#F5C451]">
                    {s.avgPoints.toFixed(2)}
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={cn(
                        'px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wider border',
                        s.status === 'completed'
                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                          : s.status === 'active'
                            ? 'bg-amber-500/20 text-amber-300 border-amber-400/50'
                            : 'bg-zinc-800 text-zinc-400 border-zinc-700'
                      )}
                    >
                      {s.status}
                    </span>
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
