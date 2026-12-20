import { UserPreferences, UserProfile, UserRole } from '../types/production';
import { getSupabaseClient, isSupabaseConfigured } from './supabaseClient';
export {
  canUserArchivePdfForRecord,
  canUserDeleteArchivedPdf,
  canUserDeleteRecord,
  canUserEditRecord,
  canUserViewRecord,
  getRolePermissions,
  type RolePermissions,
} from './rbac';

interface ProfileRow {
  id: string;
  username: string;
  email: string;
  display_name: string;
  employee_code: string;
  department: string;
  role: UserRole;
  active: boolean;
  preferences?: Partial<UserPreferences> | null;
}

function mapProfileRow(row: ProfileRow): UserProfile {
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    displayName: row.display_name,
    employeeCode: row.employee_code,
    department: row.department,
    role: row.role,
    active: row.active === true,
    preferences: row.preferences ?? undefined,
  };
}

async function fetchProfileByUserId(
  userId: string
): Promise<{ profile: UserProfile | null; error?: string }> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('profiles')
    .select('id, username, email, display_name, employee_code, department, role, active, preferences')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    return { profile: null, error: error.message };
  }
  if (!data) {
    return {
      profile: null,
      error:
        'Your authentication account has no assigned employee profile yet. Contact your Plant Administrator.',
    };
  }
  const profile = mapProfileRow(data as ProfileRow);
  if (!profile.active) {
    return {
      profile: null,
      error: 'Your account has been deactivated by an Administrator. Contact your Plant Administrator.',
    };
  }
  return { profile };
}

export async function signInWithEmailPassword(
  email: string,
  password: string
): Promise<{ success: true; user: UserProfile } | { success: false; error: string }> {
  if (!isSupabaseConfigured) {
    return {
      success: false,
      error: 'Supabase authentication is not configured yet.',
    };
  }

  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return { success: false, error: 'Please enter a valid employee email address.' };
  }
  if (!password) {
    return { success: false, error: 'Please enter your password.' };
  }

  const supabase = getSupabaseClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: cleanEmail,
    password,
  });

  if (error || !data.user) {
    return {
      success: false,
      error: error?.message ?? 'Invalid email or password.',
    };
  }

  const profileRes = await fetchProfileByUserId(data.user.id);
  if (!profileRes.profile) {
    await supabase.auth.signOut();
    return {
      success: false,
      error: profileRes.error ?? 'Account is not authorized to access this application.',
    };
  }

  return { success: true, user: profileRes.profile };
}

export async function requestPasswordReset(
  email: string
): Promise<{ success: true } | { success: false; error: string }> {
  if (!isSupabaseConfigured) {
    return { success: false, error: 'Supabase authentication is not configured yet.' };
  }
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return { success: false, error: 'Enter your registered email address first.' };
  }

  const supabase = getSupabaseClient();
  const redirectTo = `${window.location.origin}${import.meta.env.BASE_URL || '/'}`;
  const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, { redirectTo });
  if (error) {
    return { success: false, error: error.message };
  }
  return { success: true };
}

export async function getActiveSessionProfile(): Promise<{
  user: UserProfile | null;
  error?: string;
}> {
  if (!isSupabaseConfigured) {
    return { user: null };
  }
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.user) {
    return { user: null };
  }

  const profileRes = await fetchProfileByUserId(data.session.user.id);
  if (!profileRes.profile) {
    await supabase.auth.signOut();
    return { user: null, error: profileRes.error };
  }

  return { user: profileRes.profile };
}

export async function signOutUser(): Promise<void> {
  if (!isSupabaseConfigured) return;
  const supabase = getSupabaseClient();
  await supabase.auth.signOut();
}

export function subscribeToAuthChanges(
  onAuthChange: (event: string, userId: string | null) => void
): () => void {
  if (!isSupabaseConfigured) return () => {};
  const supabase = getSupabaseClient();
  const { data } = supabase.auth.onAuthStateChange((event, session) => {
    onAuthChange(event, session?.user?.id ?? null);
  });
  return () => {
    data.subscription.unsubscribe();
  };
}

export async function saveUserPreferencesToProfile(
  userId: string,
  preferences: UserPreferences
): Promise<void> {
  if (!isSupabaseConfigured) return;
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from('profiles')
    .update({ preferences })
    .eq('id', userId);
  if (error) {
    throw new Error(error.message);
  }
}

// ============================================================================
// Privileged Administrator User Management (Server-Side Edge Function ONLY)
// ============================================================================

export interface CreateUserInput {
  displayName: string;
  username: string;
  email: string;
  role: UserRole;
  department: string;
  employeeCode: string;
  password: string;
}

export interface UpdateUserInput {
  displayName?: string;
  username?: string;
  email?: string;
  role?: UserRole;
  department?: string;
  employeeCode?: string;
  active?: boolean;
  password?: string;
}

async function invokeAdminUsersFunction<T>(body: Record<string, unknown>): Promise<T> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.functions.invoke('admin-users', {
    body,
  });

  if (error) {
    // Extract JSON error payload from Edge Function error response if available
    const maybeContext = (error as { context?: Response }).context;
    if (maybeContext && typeof maybeContext.json === 'function') {
      try {
        const parsed = (await maybeContext.json()) as { error?: string };
        if (parsed?.error) throw new Error(parsed.error);
      } catch (inner) {
        if (inner instanceof Error && inner.message !== error.message) throw inner;
      }
    }
    const rawMsg = error.message || 'Admin user service request failed.';
    if (rawMsg.toLowerCase().includes('failed to send a request to the edge function')) {
      const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
      throw new Error(
        `Could not reach the Supabase "admin-users" Edge Function. Verify that "admin-users" is deployed with JWT gateway verification disabled (it verifies Bearer tokens internally) and that the ALLOWED_ORIGINS secret includes ${currentOrigin || 'this app URL'}.`
      );
    }
    throw new Error(rawMsg);
  }

  const parsed = data as { error?: string } & T;
  if (parsed?.error) {
    throw new Error(parsed.error);
  }
  return parsed;
}

export async function adminListUsers(): Promise<UserProfile[]> {
  const res = await invokeAdminUsersFunction<{ users: ProfileRow[] }>({ action: 'list' });
  return (res.users ?? []).map(mapProfileRow);
}

export async function adminCreateUser(input: CreateUserInput): Promise<UserProfile> {
  const res = await invokeAdminUsersFunction<{ user: ProfileRow }>({
    action: 'create',
    ...input,
  });
  return mapProfileRow(res.user);
}

export async function adminUpdateUser(
  userId: string,
  patch: UpdateUserInput
): Promise<UserProfile> {
  const res = await invokeAdminUsersFunction<{ user: ProfileRow }>({
    action: 'update',
    userId,
    ...patch,
  });
  return mapProfileRow(res.user);
}

export async function adminDeleteUser(userId: string): Promise<void> {
  await invokeAdminUsersFunction<{ deleted: boolean }>({
    action: 'delete',
    userId,
  });
}
