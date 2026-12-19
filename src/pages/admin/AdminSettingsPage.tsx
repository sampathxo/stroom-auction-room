import { useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Database,
  Megaphone,
  RotateCcw,
  Shield,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { LoadingScreen } from '../../components/common/LoadingScreen';
import { useAuctionRoom } from '../../hooks/useAuctionRoom';
import { useAuth } from '../../hooks/useAuth';
import {
  clearStageToIdle,
  updateAnnouncement,
} from '../../services/auctionService';

export function AdminSettingsPage() {
  const { uid, email } = useAuth();
  const { room, loading } = useAuctionRoom();
  const [announcement, setAnnouncement] = useState('');
  const [roundName, setRoundName] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  if (loading) return <LoadingScreen label="Loading Admin Settings..." />;

  async function handleSaveBroadcast(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (!uid) return;
    setBusy(true);
    setNotice(null);
    try {
      await updateAnnouncement(
        announcement || room?.announcement || '',
        roundName || room?.roundName || 'Main Mega Auction',
        uid
      );
      setNotice('Broadcast banner and round label updated in Firestore.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleResetStage(): Promise<void> {
    if (!uid) return;
    setBusy(true);
    setNotice(null);
    try {
      await clearStageToIdle(uid);
      setNotice('Live stage reset to idle.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Reset failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="border-b border-white/10 pb-5">
        <p className="text-xs uppercase tracking-[0.24em] text-[#D4AF37] font-semibold">
          Room Configuration & Governance
        </p>
        <h1 className="font-display text-3xl uppercase tracking-wide text-white mt-1">
          Auction Settings
        </h1>
      </div>

      {notice && (
        <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/35 px-4 py-3 text-xs text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {notice}
        </div>
      )}

      {/* Broadcast Settings */}
      <form
        onSubmit={handleSaveBroadcast}
        className="charcoal-surface rounded-2xl p-6 space-y-4"
      >
        <div className="flex items-center gap-2">
          <Megaphone className="w-5 h-5 text-[#F5C451]" />
          <h2 className="font-display text-lg uppercase tracking-wider text-white">
            Public Ticker & Round Name
          </h2>
        </div>

        <div className="space-y-3">
          <div className="space-y-1">
            <label className="text-xs text-zinc-400">
              Live Announcement Ticker
            </label>
            <input
              type="text"
              value={announcement || room?.announcement || ''}
              onChange={(e) => setAnnouncement(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0D12] border border-white/10 text-sm text-white focus:outline-none focus:border-[#D4AF37]"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs text-zinc-400">Current Round Name</label>
            <input
              type="text"
              value={roundName || room?.roundName || ''}
              onChange={(e) => setRoundName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0D12] border border-white/10 text-sm text-white focus:outline-none focus:border-[#D4AF37]"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={busy}
          className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5C451] text-[#090A0D] font-bold text-xs uppercase tracking-wider hover:brightness-110 disabled:opacity-50 cursor-pointer"
        >
          Save Broadcast Settings
        </button>
      </form>

      {/* Stage & Database Tools */}
      <div className="charcoal-surface rounded-2xl p-6 space-y-4">
        <h2 className="font-display text-lg uppercase tracking-wider text-white">
          Stage & Catalogue Data Tools
        </h2>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={handleResetStage}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-white/15 bg-[#0B0D12] text-xs font-semibold text-zinc-200 hover:border-[#D4AF37] cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Reset Live Stage to Idle
          </button>

          <Link
            to="/admin/import"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-xs font-bold text-[#F5C451] hover:bg-[#D4AF37]/25"
          >
            <Database className="w-4 h-4" />
            Open 400-Player Data Import & Validation
          </Link>
        </div>
      </div>

      {/* Authenticated Admin Info */}
      <div className="charcoal-surface rounded-2xl p-6 space-y-2 text-xs text-zinc-400">
        <div className="flex items-center gap-2 text-white font-semibold">
          <Shield className="w-4 h-4 text-[#F5C451]" />
          Authenticated Firebase Admin Session
        </div>
        <div>
          Email: <span className="text-zinc-200 font-mono">{email}</span>
        </div>
        <div>
          UID: <span className="text-zinc-200 font-mono">{uid}</span>
        </div>
      </div>
    </div>
  );
}
