import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { isFirebaseConfigured } from '../../firebase/config';
import { useAuth } from '../../hooks/useAuth';
import { FirebaseConfigNotice } from '../common/FirebaseConfigNotice';
import { LoadingScreen } from '../common/LoadingScreen';

export function ProtectedAdminRoute({ children }: { children: ReactNode }) {
  const { loading, uid, isAdmin } = useAuth();
  const location = useLocation();

  if (!isFirebaseConfigured) {
    return (
      <div className="min-h-screen bg-[#090A0D]">
        <FirebaseConfigNotice />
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
