import { useState } from 'react';
import {
  Award,
  BarChart3,
  Clock,
  ExternalLink,
  Gavel,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Shield,
  Users,
  X,
} from 'lucide-react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuctionRoom } from '../../hooks/useAuctionRoom';
import { useAuth } from '../../hooks/useAuth';
import { logoutAdmin } from '../../services/authService';
import { cn } from '../../utils/cn';

const ADMIN_NAV_ITEMS = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/admin/auction', label: 'Live Auction', icon: Gavel, end: false },
  { to: '/admin/players', label: 'Player Catalogue', icon: Users, end: false },
  { to: '/admin/sets', label: 'Auction Sets', icon: Layers, end: false },
  { to: '/admin/teams', label: 'Team Management', icon: Shield, end: false },
  { to: '/admin/squads', label: 'Team Squads', icon: Award, end: false },
  { to: '/admin/history', label: 'Auction History', icon: Clock, end: false },
  { to: '/admin/reports', label: 'Reports', icon: BarChart3, end: false },
  { to: '/admin/settings', label: 'Settings', icon: Settings, end: false },
];

export function AdminLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { email } = useAuth();
  const { room } = useAuctionRoom();
  const navigate = useNavigate();

  async function handleLogout(): Promise<void> {
    await logoutAdmin();
    navigate('/admin/login');
  }

  return (
    <div className="min-h-screen bg-[#090A0D] text-[#F4F1EA] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col border-r border-white/10 bg-[#0C0E13] sticky top-0 h-screen">
        <div className="h-16 px-5 border-b border-white/10 flex items-center gap-3 shrink-0">
          <div className="w-10 h-10 rounded-full overflow-hidden bg-black shrink-0 shadow-md shadow-orange-500/15">
            <img
              src={`${import.meta.env.BASE_URL}assets/stroom-logo.png`}
              alt="STROOM – STRANGERS.ROOM"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="leading-tight">
            <div className="font-crest text-sm font-bold tracking-wider gold-gradient-text">
              STROOM ADMIN
            </div>
            <div className="text-[10px] uppercase tracking-[0.2em] text-zinc-400">
              Auctioneer Console
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {ADMIN_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition',
                    isActive
                      ? 'bg-[#D4AF37]/15 text-[#F5C451] border border-[#D4AF37]/35 shadow-sm'
                      : 'text-zinc-300 hover:bg-white/5 hover:text-white border border-transparent'
                  )
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3 shrink-0">
          <div className="text-xs text-zinc-400 truncate">
            Signed in as <span className="text-zinc-200 font-medium">{email}</span>
          </div>
          <Link
            to="/"
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-white/10 text-xs font-medium text-zinc-200 hover:bg-white/5 transition"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Public Live Portal
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 border-b border-white/10 bg-[#0B0C10]/95 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              className="lg:hidden p-2 rounded-lg border border-white/10 text-zinc-300 hover:text-white"
              aria-label="Toggle admin navigation"
            >
              {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <img
              src={`${import.meta.env.BASE_URL}assets/stroom-logo.png`}
              alt="STROOM – STRANGERS.ROOM"
              className="lg:hidden w-8 h-8 rounded-full object-cover bg-black shrink-0"
            />
            <span className="text-xs uppercase tracking-[0.2em] text-[#D4AF37] font-semibold">
              STROOM – The Auction Room • Admin Control
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold uppercase tracking-wider bg-[#171A21] border border-[#D4AF37]/30 text-[#F5C451]">
              <span
                className={cn(
                  'w-1.5 h-1.5 rounded-full',
                  room?.auctionStatus === 'live'
                    ? 'bg-emerald-400 animate-live-dot'
                    : 'bg-amber-400'
                )}
              />
              Room: {room?.auctionStatus ?? 'idle'}
            </span>
            <Link
              to="/"
              className="lg:hidden inline-flex items-center gap-1 text-xs text-[#F5C451]"
            >
              Public <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          </div>
        </header>

        {/* Mobile Admin Drawer */}
        {sidebarOpen && (
          <div className="lg:hidden border-b border-white/10 bg-[#0D0F14] p-4 space-y-1.5">
            {ADMIN_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={() => setSidebarOpen(false)}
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
            <button
              type="button"
              onClick={handleLogout}
              className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-semibold text-rose-300 bg-rose-500/10 border border-rose-500/30 mt-2"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
