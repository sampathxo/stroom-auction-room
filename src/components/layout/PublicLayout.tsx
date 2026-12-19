import { useState } from 'react';
import {
  Award,
  BookOpen,
  Gavel,
  Lock,
  Menu,
  Radio,
  Shield,
  Users,
  X,
} from 'lucide-react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { useAuctionRoom } from '../../hooks/useAuctionRoom';
import { cn } from '../../utils/cn';

const PUBLIC_NAV_ITEMS = [
  { to: '/', label: 'Live Room', icon: Radio, end: true },
  { to: '/teams', label: 'Teams', icon: Shield, end: false },
  { to: '/players', label: 'Players', icon: Users, end: false },
  { to: '/results', label: 'Results', icon: Award, end: false },
  { to: '/rules', label: 'Rules', icon: BookOpen, end: false },
];

export function PublicLayout() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { room } = useAuctionRoom();

  const isLive = room?.auctionStatus === 'live';

  return (
    <div className="min-h-screen bg-[#090A0D] text-[#F4F1EA] flex flex-col">
      {/* Top Broadcast Announcement Bar */}
      <div className="bg-gradient-to-r from-[#12141B] via-[#1B170D] to-[#12141B] border-b border-[#D4AF37]/25 px-4 py-1.5">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4 text-[11px] sm:text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={cn(
                'inline-flex items-center gap-1.5 px-2 py-0.5 rounded font-semibold uppercase tracking-wider shrink-0',
                isLive
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                  : 'bg-[#D4AF37]/15 text-[#F5C451] border border-[#D4AF37]/30'
              )}
            >
              <span
                className={cn(
                  'w-1.5 h-1.5 rounded-full',
                  isLive ? 'bg-emerald-400 animate-live-dot' : 'bg-[#F5C451]'
                )}
              />
              {room?.auctionStatus?.toUpperCase() ?? 'READY'}
            </span>
            <p className="truncate text-zinc-300">
              {room?.announcement ||
                'STROOM – THE AUCTION ROOM | Strangers Room Official Mega Auction'}
            </p>
          </div>
          <span className="hidden md:inline-block shrink-0 text-[#D4AF37]/80 font-mono uppercase tracking-wider">
            {room?.roundName || 'Main Mega Auction'}
          </span>
        </div>
      </div>

      {/* Main Header */}
      <header className="sticky top-0 z-40 bg-[#0B0C10]/95 backdrop-blur-md border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-3 group">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#F5C451] via-[#D4AF37] to-[#8D6E1B] p-[1px] shadow-lg shadow-[#D4AF37]/15">
              <div className="w-full h-full rounded-[11px] bg-[#0B0C10] flex items-center justify-center">
                <Gavel className="w-5 h-5 text-[#F5C451] group-hover:rotate-[-12deg] transition-transform" />
              </div>
            </div>
            <div className="leading-tight">
              <div className="font-crest text-base sm:text-lg font-bold tracking-wider gold-gradient-text">
                STROOM
              </div>
              <div className="text-[10px] uppercase tracking-[0.22em] text-zinc-400">
                The Auction Room
              </div>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-1">
            {PUBLIC_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    cn(
                      'inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition',
                      isActive
                        ? 'bg-[#D4AF37]/15 text-[#F5C451] border border-[#D4AF37]/35'
                        : 'text-zinc-300 hover:text-white hover:bg-white/5 border border-transparent'
                    )
                  }
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </NavLink>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <Link
              to="/admin"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D4AF37]/30 bg-[#151821] text-xs font-semibold text-[#F5C451] hover:bg-[#D4AF37]/15 transition"
            >
              <Lock className="w-3.5 h-3.5" />
              Admin Console
            </Link>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden p-2 rounded-lg border border-white/10 text-zinc-300 hover:text-white hover:bg-white/5"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-white/10 bg-[#0D0F14] px-4 py-3 space-y-1.5">
            {PUBLIC_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium',
                      isActive
                        ? 'bg-[#D4AF37]/15 text-[#F5C451] border border-[#D4AF37]/35'
                        : 'text-zinc-300 hover:bg-white/5'
                    )
                  }
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </NavLink>
              );
            })}
            <Link
              to="/admin"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-semibold text-[#F5C451] bg-[#D4AF37]/10 border border-[#D4AF37]/25"
            >
              <Lock className="w-4 h-4" />
              Admin Console
            </Link>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 pb-24 md:pb-10">
        <Outlet />
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#0B0C10]/95 backdrop-blur-md border-t border-white/10 grid grid-cols-5">
        {PUBLIC_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  'flex flex-col items-center justify-center py-2.5 gap-1 text-[10px] font-medium',
                  isActive ? 'text-[#F5C451]' : 'text-zinc-400'
                )
              }
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      {/* Footer */}
      <footer className="hidden md:block border-t border-white/10 bg-[#0B0C10] py-5 px-6">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4 text-xs text-zinc-500">
          <span>
            STROOM – THE AUCTION ROOM • Strangers Room Official Mega Auction
          </span>
          <span>10 Franchises • ₹120 Cr Purse • 400 Players • 26 Sets</span>
        </div>
      </footer>
    </div>
  );
}
