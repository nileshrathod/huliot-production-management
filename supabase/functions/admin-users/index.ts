// ============================================================================
// Huliot Production Management — Supabase Edge Function: admin-users
// Handles privileged user provisioning, role updates, activation toggles,
// password resets, and user deletion strictly on the server side.
//
// Required Edge Function Secrets (set via Supabase CLI / Dashboard, NEVER in frontend):
//   - SUPABASE_URL (auto-injected by Supabase)
//   - SUPABASE_ANON_KEY (auto-injected by Supabase)
//   - SUPABASE_SERVICE_ROLE_KEY (auto-injected by Supabase)
//   - ALLOWED_ORIGINS (comma-separated allowed origins, e.g.
//       "http://localhost:3000,https://huliot-review.krusone.example")
// ============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';

type AppRole =
  | 'Administrator'
  | 'Supervisor'
  | 'Production Operator'
  | 'Read-only Reviewer';

const VALID_ROLES: ReadonlySet<AppRole> = new Set<AppRole>([
  'Administrator',
  'Supervisor',
  'Production Operator',
  'Read-only Reviewer',
]);

function normalizeOrigin(value: string): string {
  return value.trim().replace(/\/+$/, '');
}

function resolveCorsHeaders(req: Request): Record<string, string> {
  const origin = normalizeOrigin(req.headers.get('Origin') ?? '');
  const allowedRaw = Deno.env.get('ALLOWED_ORIGINS') ?? 'http://localhost:3000';
  const allowedList = allowedRaw
    .split(',')
    .map(normalizeOrigin)
    .filter(Boolean);

  const matchedOrigin = allowedList.includes(origin) ? origin : allowedList[0] ?? '';

  return {
    'Access-Control-Allow-Origin': matchedOrigin,
    'Access-Control-Allow-Headers':
      'authorization, x-client-info, apikey, content-type, x-retry-count, traceparent, tracestate, baggage',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
  corsHeaders: Record<string, string>
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
    },
  });
}

Deno.serve(async (req: Request) => {
  const corsHeaders = resolveCorsHeaders(req);

  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed.' }, 405, corsHeaders);
  }

  // Enforce strict origin allowlist for browser calls
  const requestOrigin = normalizeOrigin(req.headers.get('Origin') ?? '');
  if (requestOrigin && corsHeaders['Access-Control-Allow-Origin'] !== requestOrigin) {
    return jsonResponse({ error: 'Origin not allowed.' }, 403, corsHeaders);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: 'Server environment is misconfigured.' }, 500, corsHeaders);
  }

  // 1. Verify caller JWT explicitly (compatible with both publishable keys and legacy anon keys)
  const authHeader = req.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return jsonResponse({ error: 'Missing Authorization header.' }, 401, corsHeaders);
  }
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!token) {
    return jsonResponse({ error: 'Empty Authorization bearer token.' }, 401, corsHeaders);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: userData, error: userErr } = await adminClient.auth.getUser(token);
  if (userErr || !userData?.user) {
    return jsonResponse({ error: 'Invalid or expired authentication session.' }, 401, corsHeaders);
  }

  const callerId = userData.user.id;

  // 2. Verify caller is an ACTIVE Administrator using service_role client

  const { data: callerProfile, error: profileErr } = await adminClient
    .from('profiles')
    .select('id, role, active')
    .eq('id', callerId)
    .single();

  if (profileErr || !callerProfile || callerProfile.active !== true || callerProfile.role !== 'Administrator') {
    return jsonResponse(
      { error: 'Administrator privileges are required for this operation.' },
      403,
      corsHeaders
    );
  }

  let payload: Record<string, unknown>;
  try {
    payload = (await req.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body.' }, 400, corsHeaders);
  }

  const action = String(payload.action ?? '');

  try {
    // ACTION: LIST USERS
    if (action === 'list') {
      const { data: profiles, error } = await adminClient
        .from('profiles')
        .select('id, username, email, display_name, employee_code, department, role, active, created_at, updated_at')
        .order('created_at', { ascending: true });

      if (error) {
        return jsonResponse({ error: error.message }, 400, corsHeaders);
      }
      return jsonResponse({ users: profiles ?? [] }, 200, corsHeaders);
    }

    // ACTION: CREATE USER
    if (action === 'create') {
      const displayName = String(payload.displayName ?? '').trim();
      const username = String(payload.username ?? '').trim().toLowerCase();
      const email = String(payload.email ?? '').trim().toLowerCase();
      const department = String(payload.department ?? 'Extrusion Department').trim() || 'Extrusion Department';
      const employeeCode = String(payload.employeeCode ?? '').trim();
      const role = String(payload.role ?? '') as AppRole;
      const password = String(payload.password ?? '');

      if (!displayName) {
        return jsonResponse({ error: 'Display name is required.' }, 400, corsHeaders);
      }
      if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
        return jsonResponse(
          { error: 'Username must be 3–32 characters (lowercase letters, numbers, dot, underscore, hyphen).' },
          400,
          corsHeaders
        );
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return jsonResponse({ error: 'A valid email address is required.' }, 400, corsHeaders);
      }
      if (!employeeCode || employeeCode.length < 2) {
        return jsonResponse({ error: 'Employee code must be at least 2 characters.' }, 400, corsHeaders);
      }
      if (!VALID_ROLES.has(role)) {
        return jsonResponse({ error: 'Invalid role selected.' }, 400, corsHeaders);
      }
      if (password.length < 10) {
        return jsonResponse(
          { error: 'Initial password must be at least 10 characters.' },
          400,
          corsHeaders
        );
      }

      // Create Supabase Auth user
      const { data: createdAuth, error: createAuthErr } = await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { display_name: displayName, username },
      });

      if (createAuthErr || !createdAuth.user) {
        return jsonResponse(
          { error: createAuthErr?.message ?? 'Could not create authentication account.' },
          400,
          corsHeaders
        );
      }

      const newUserId = createdAuth.user.id;
      const { data: createdProfile, error: insertProfileErr } = await adminClient
        .from('profiles')
        .insert({
          id: newUserId,
          username,
          email,
          display_name: displayName,
          employee_code: employeeCode,
          department,
          role,
          active: true,
        })
        .select('id, username, email, display_name, employee_code, department, role, active, created_at, updated_at')
        .single();

      if (insertProfileErr) {
        // Roll back Auth user cleanly if profile insert fails (e.g. duplicate username/employee_code)
        await adminClient.auth.admin.deleteUser(newUserId);
        return jsonResponse({ error: insertProfileErr.message }, 400, corsHeaders);
      }

      return jsonResponse({ user: createdProfile }, 201, corsHeaders);
    }

    // ACTION: UPDATE USER
    if (action === 'update') {
      const userId = String(payload.userId ?? '').trim();
      if (!userId) {
        return jsonResponse({ error: 'userId is required.' }, 400, corsHeaders);
      }

      const { data: existing, error: fetchErr } = await adminClient
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();

      if (fetchErr || !existing) {
        return jsonResponse({ error: 'Target user profile not found.' }, 404, corsHeaders);
      }

      const nextDisplayName =
        payload.displayName !== undefined ? String(payload.displayName).trim() : existing.display_name;
      const nextUsername =
        payload.username !== undefined ? String(payload.username).trim().toLowerCase() : existing.username;
      const nextEmail =
        payload.email !== undefined ? String(payload.email).trim().toLowerCase() : existing.email;
      const nextDepartment =
        payload.department !== undefined ? String(payload.department).trim() : existing.department;
      const nextEmpCode =
        payload.employeeCode !== undefined ? String(payload.employeeCode).trim() : existing.employee_code;
      const nextRole = (payload.role !== undefined ? String(payload.role) : existing.role) as AppRole;
      const nextActive = payload.active !== undefined ? Boolean(payload.active) : existing.active;
      const newPassword = payload.password !== undefined ? String(payload.password) : '';

      if (!nextDisplayName) {
        return jsonResponse({ error: 'Display name cannot be empty.' }, 400, corsHeaders);
      }
      if (!/^[a-z0-9._-]{3,32}$/.test(nextUsername)) {
        return jsonResponse({ error: 'Invalid username format.' }, 400, corsHeaders);
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
        return jsonResponse({ error: 'Invalid email address.' }, 400, corsHeaders);
      }
      if (!nextEmpCode || nextEmpCode.length < 2) {
        return jsonResponse({ error: 'Employee code must be at least 2 characters.' }, 400, corsHeaders);
      }
      if (!VALID_ROLES.has(nextRole)) {
        return jsonResponse({ error: 'Invalid role.' }, 400, corsHeaders);
      }
      if (newPassword && newPassword.length < 10) {
        return jsonResponse({ error: 'New password must be at least 10 characters.' }, 400, corsHeaders);
      }

      // Guard: admin cannot deactivate or demote themselves
      if (userId === callerId && (nextRole !== 'Administrator' || !nextActive)) {
        return jsonResponse(
          { error: 'You cannot deactivate or remove Administrator privileges from your own account.' },
          400,
          corsHeaders
        );
      }

      // Update profile first (DB trigger also enforces last-active-admin protection)
      const { data: updatedProfile, error: updateProfileErr } = await adminClient
        .from('profiles')
        .update({
          display_name: nextDisplayName,
          username: nextUsername,
          email: nextEmail,
          department: nextDepartment,
          employee_code: nextEmpCode,
          role: nextRole,
          active: nextActive,
        })
        .eq('id', userId)
        .select('id, username, email, display_name, employee_code, department, role, active, created_at, updated_at')
        .single();

      if (updateProfileErr) {
        return jsonResponse({ error: updateProfileErr.message }, 400, corsHeaders);
      }

      // Sync Auth email, password, and ban status (banned when active = false)
      const authUpdate: Record<string, unknown> = {
        email: nextEmail,
        email_confirm: true,
        ban_duration: nextActive ? 'none' : '876000h', // ~100 years ban when deactivated
        user_metadata: { display_name: nextDisplayName, username: nextUsername },
      };
      if (newPassword) {
        authUpdate.password = newPassword;
      }

      const { error: authUpdateErr } = await adminClient.auth.admin.updateUserById(userId, authUpdate);
      if (authUpdateErr) {
        // Roll back profile row to previous state so profiles and auth.users remain synchronized
        await adminClient
          .from('profiles')
          .update({
            display_name: existing.display_name,
            username: existing.username,
            email: existing.email,
            department: existing.department,
            employee_code: existing.employee_code,
            role: existing.role,
            active: existing.active,
          })
          .eq('id', userId);
        return jsonResponse({ error: authUpdateErr.message }, 400, corsHeaders);
      }

      return jsonResponse({ user: updatedProfile }, 200, corsHeaders);
    }

    // ACTION: DELETE USER
    if (action === 'delete') {
      const userId = String(payload.userId ?? '').trim();
      if (!userId) {
        return jsonResponse({ error: 'userId is required.' }, 400, corsHeaders);
      }
      if (userId === callerId) {
        return jsonResponse(
          { error: 'You cannot delete the currently signed-in Administrator account.' },
          400,
          corsHeaders
        );
      }

      // Prevent deleting a user who already owns production records or archived PDFs
      const [{ count: ownedRecords }, { count: archivedPdfs }] = await Promise.all([
        adminClient
          .from('production_records')
          .select('id', { count: 'exact', head: true })
          .eq('created_by', userId),
        adminClient
          .from('production_record_documents')
          .select('id', { count: 'exact', head: true })
          .eq('generated_by', userId),
      ]);

      if ((ownedRecords ?? 0) > 0 || (archivedPdfs ?? 0) > 0) {
        return jsonResponse(
          {
            error:
              'This user has authored production records or archived PDFs. Deactivate the account instead of deleting it to preserve audit history.',
          },
          409,
          corsHeaders
        );
      }

      // Check last-active-admin guard before removing from auth.users
      const { data: target } = await adminClient
        .from('profiles')
        .select('role, active')
        .eq('id', userId)
        .single();

      if (target?.role === 'Administrator' && target.active) {
        const { count: otherAdmins } = await adminClient
          .from('profiles')
          .select('id', { count: 'exact', head: true })
          .eq('role', 'Administrator')
          .eq('active', true)
          .neq('id', userId);

        if ((otherAdmins ?? 0) === 0) {
          return jsonResponse(
            { error: 'Cannot delete the last active Administrator account.' },
            400,
            corsHeaders
          );
        }
      }

      const { error: delErr } = await adminClient.auth.admin.deleteUser(userId);
      if (delErr) {
        return jsonResponse({ error: delErr.message }, 400, corsHeaders);
      }

      return jsonResponse({ deleted: true, userId }, 200, corsHeaders);
    }

    return jsonResponse({ error: `Unsupported action: ${action}` }, 400, corsHeaders);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error.';
    return jsonResponse({ error: message }, 500, corsHeaders);
  }
});
