import { createContext } from 'react';
import type { AuthState } from '../types';

export const INITIAL_AUTH_STATE: AuthState = {
  uid: null,
  email: null,
  isAdmin: false,
  loading: true,
  error: null,
};

export const AuthContext = createContext<AuthState>(INITIAL_AUTH_STATE);
