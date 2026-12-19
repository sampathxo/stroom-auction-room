import { useContext } from 'react';
import type { AuthState } from '../types';
import { AuthContext } from './authContext';

export function useAuth(): AuthState {
  return useContext(AuthContext);
}
