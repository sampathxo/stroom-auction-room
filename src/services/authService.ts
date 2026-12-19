import { getSupabaseClient, isSupabaseConfigured } from '../lib/supabase';

export async function verifyAdminRecord(uid: string): Promise<boolean> {
  if (!isSupabaseConfigured || !uid) return false;
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('users')
    .select('role')
    .eq('id', uid)
    .maybeSingle();

  if (error || !data) return false;
  return data.role === 'admin';
}

export async function loginAdmin(email: string, password: string): Promise<void> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) {
    throw new Error(error.message);
  }
  const user = data.user;
  if (!user) {
    throw new Error('Authentication succeeded without a user session.');
  }

  const isAdmin = await verifyAdminRecord(user.id);
  if (!isAdmin) {
    await supabase.auth.signOut();
    throw new Error(
      `Account authenticated (${user.email ?? user.id}), but UID "${user.id}" does not have role="admin" in public.users.`
    );
  }
}

export async function logoutAdmin(): Promise<void> {
  if (!isSupabaseConfigured) return;
  const supabase = getSupabaseClient();
  const { error } = await supabase.auth.signOut();
  if (error) {
    throw new Error(error.message);
  }
}

export function subscribeToAuthState(
  callback: (state: {
    uid: string | null;
    email: string | null;
    isAdmin: boolean;
    error: string | null;
  }) => void
): () => void {
  if (!isSupabaseConfigured) {
    callback({ uid: null, email: null, isAdmin: false, error: null });
    return () => {};
  }

  const supabase = getSupabaseClient();
  let disposed = false;

  const resolveUser = async (user: { id: string; email?: string | null } | null) => {
    if (disposed) return;
    if (!user) {
      callback({ uid: null, email: null, isAdmin: false, error: null });
      return;
    }
    try {
      const isAdmin = await verifyAdminRecord(user.id);
      if (disposed) return;
      callback({
        uid: user.id,
        email: user.email ?? null,
        isAdmin,
        error: isAdmin
          ? null
          : `Signed in as ${user.email ?? user.id}, but missing admin role in public.users.`,
      });
    } catch (err) {
      if (disposed) return;
      const message =
        err instanceof Error ? err.message : 'Failed to verify admin permissions.';
      callback({
        uid: user.id,
        email: user.email ?? null,
        isAdmin: false,
        error: message,
      });
    }
  };

  void supabase.auth.getSession().then(({ data, error }) => {
    if (disposed) return;
    if (error) {
      callback({ uid: null, email: null, isAdmin: false, error: error.message });
      return;
    }
    void resolveUser(data.session?.user ?? null);
  });

  const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
    void resolveUser(session?.user ?? null);
  });

  return () => {
    disposed = true;
    listener.subscription.unsubscribe();
  };
}
