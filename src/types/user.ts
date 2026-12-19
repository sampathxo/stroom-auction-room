export interface UserProfile {
  uid: string;
  email: string;
  displayName?: string;
  role: 'admin' | 'viewer';
}

export interface AuthState {
  uid: string | null;
  email: string | null;
  isAdmin: boolean;
  loading: boolean;
  error: string | null;
}
