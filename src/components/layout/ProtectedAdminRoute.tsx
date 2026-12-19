import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { isSupabaseConfigured } from '../../lib/supabase';
import { useAuth } from '../../hooks/useAuth';
import { SupabaseConfigNotice } from '../common/SupabaseConfigNotice';
import { LoadingScreen } from '../common/LoadingScreen';

export function ProtectedAdminRoute({ children }: { children: ReactNode }) {
  const { loading, uid, isAdmin } = useAuth();
  const location = useLocation();

  if (!isSupabaseConfigured) {
    return (
      <div className="min-h-screen bg-[#090A0D]">
        <SupabaseConfigNotice />
      </div>
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#090A0D]">
        <LoadingScreen label="Verifying Auctioneer Credentials..." />
      </div>
    );
  }

  if (!uid || !isAdmin) {
    return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />;
  }

  return <>{children}</>;
}
