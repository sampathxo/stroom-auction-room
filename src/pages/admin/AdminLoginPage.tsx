import { useState, type FormEvent } from 'react';
import { ArrowLeft, Lock, ShieldAlert } from 'lucide-react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { SupabaseConfigNotice } from '../../components/common/SupabaseConfigNotice';
import { LoadingScreen } from '../../components/common/LoadingScreen';
import { isSupabaseConfigured } from '../../lib/supabase';
import { useAuth } from '../../hooks/useAuth';
import { loginAdmin } from '../../services/authService';

export function AdminLoginPage() {
  const { uid, isAdmin, loading, error: authContextError } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo =
    (location.state as { from?: string } | null)?.from || '/admin';

  if (!isSupabaseConfigured) {
    return (
      <div className="min-h-screen bg-[#090A0D] p-6">
        <SupabaseConfigNotice />
      </div>
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#090A0D]">
        <LoadingScreen label="Checking Auctioneer Session..." />
      </div>
    );
  }

  if (uid && isAdmin) {
    return <Navigate to={redirectTo} replace />;
  }

  async function handleSubmit(e: FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await loginAdmin(email, password);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#090A0D] text-[#F4F1EA] flex flex-col justify-center items-center p-4 sm:p-6 relative overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(212,175,55,0.12),transparent_55%)] pointer-events-none" />

      <div className="max-w-md w-full space-y-5 relative">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-[#F5C451] transition"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Public Live Auction Portal
        </Link>

        <div className="charcoal-surface gold-border-glow rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="text-center space-y-2">
            <div className="w-16 h-16 mx-auto rounded-full overflow-hidden bg-black shadow-lg shadow-orange-500/20">
              <img
                src={`${import.meta.env.BASE_URL}assets/stroom-logo.png`}
                alt="STROOM – STRANGERS.ROOM"
                className="w-full h-full object-cover"
              />
            </div>
            <p className="text-[11px] uppercase tracking-[0.25em] text-[#D4AF37] font-semibold">
              Private Auctioneer Access
            </p>
            <h1 className="font-display text-2xl sm:text-3xl uppercase tracking-wide text-white">
              STROOM Admin Console
            </h1>
          </div>

          {(error || authContextError) && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/40 p-3.5 text-xs text-rose-200 flex items-start gap-2.5">
              <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{error || authContextError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium uppercase tracking-wider text-zinc-400">
                Admin Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="auctioneer@stroom.club"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0D12] border border-white/10 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#D4AF37]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium uppercase tracking-wider text-zinc-400">
                Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0D12] border border-white/10 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#D4AF37]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5C451] text-[#090A0D] font-bold text-sm uppercase tracking-wider hover:brightness-110 disabled:opacity-50 transition cursor-pointer"
            >
              <Lock className="w-4 h-4" />
              {submitting ? 'Authenticating...' : 'Enter Control Room'}
            </button>
          </form>

          <p className="text-[11px] text-zinc-500 text-center leading-relaxed">
            Secured by Supabase Auth & PostgreSQL{' '}
            <code className="text-zinc-400">public.users</code> role check.
          </p>
        </div>
      </div>
    </div>
  );
}
