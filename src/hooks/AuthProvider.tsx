import { useEffect, useState, type ReactNode } from 'react';
import { subscribeToAuthState } from '../services/authService';
import type { AuthState } from '../types';
import { AuthContext, INITIAL_AUTH_STATE } from './authContext';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>(INITIAL_AUTH_STATE);

  useEffect(() => {
    const unsubscribe = subscribeToAuthState((next) => {
      setState({
        uid: next.uid,
        email: next.email,
        isAdmin: next.isAdmin,
        loading: false,
        error: next.error,
      });
    });
    return () => unsubscribe();
  }, []);

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}
