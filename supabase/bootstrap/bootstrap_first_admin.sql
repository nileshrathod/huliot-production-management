-- ============================================================================
-- Huliot Production Management — Secure Initial Administrator Bootstrap
--
-- IMPORTANT:
--   1. There is intentionally NO public admin-registration endpoint in the app.
--   2. First create the initial Administrator login in Supabase Dashboard:
--        Authentication -> Users -> Add user -> Create new user
--        (Use a strong password and check "Auto Confirm User").
--   3. Copy the new user's UUID and exact email from Authentication -> Users,
--      replace ALL placeholder values in the DECLARE block below, and execute
--      ONCE in Supabase SQL Editor.
--   4. Do NOT commit real emails or UUIDs back into a public Git repository.
-- ============================================================================

DO $$
DECLARE
  -- REPLACE ALL PLACEHOLDER VALUES BELOW BEFORE RUNNING
  v_admin_id       uuid := '00000000-0000-0000-0000-000000000000'::uuid;
  v_expected_email text := 'replace-with-admin@example.com';
  v_username       text := 'replace_admin_username';
  v_display_name   text := 'Replace With Full Name';
  v_employee_code  text := 'HUL-AD-001';
  v_department     text := 'Plant Operations — Savli GIDC';

  v_auth_email     text;
  v_confirmed_at   timestamptz;
  v_existing_admin integer;
BEGIN
  -- 1. Reject untouched placeholder values
  IF v_admin_id = '00000000-0000-0000-0000-000000000000'::uuid THEN
    RAISE EXCEPTION 'Bootstrap aborted: replace v_admin_id with the actual Auth User UUID from Supabase Authentication -> Users.';
  END IF;

  v_expected_email := lower(trim(v_expected_email));
  v_username := lower(trim(v_username));
  v_display_name := trim(v_display_name);
  v_employee_code := trim(v_employee_code);
  v_department := trim(v_department);

  IF v_expected_email = ''
    OR v_expected_email LIKE '%example.com'
    OR v_expected_email LIKE 'replace-with%'
    OR position('@' IN v_expected_email) <= 1
  THEN
    RAISE EXCEPTION 'Bootstrap aborted: replace v_expected_email with the exact Auth user email address.';
  END IF;

  IF v_username = 'replace_admin_username' OR v_username !~ '^[a-z0-9._-]{3,32}$' THEN
    RAISE EXCEPTION 'Bootstrap aborted: replace v_username with a valid lowercase username (3-32 chars: a-z, 0-9, ., _, -).';
  END IF;

  IF char_length(v_display_name) < 2 OR lower(v_display_name) LIKE 'replace with%' THEN
    RAISE EXCEPTION 'Bootstrap aborted: replace v_display_name with the Administrator full name.';
  END IF;

  IF char_length(v_employee_code) < 2 THEN
    RAISE EXCEPTION 'Bootstrap aborted: v_employee_code must be at least 2 characters.';
  END IF;

  -- 2. Prevent accidental re-bootstrap once an active Administrator already exists
  SELECT count(*) INTO v_existing_admin
  FROM public.profiles
  WHERE role = 'Administrator'
    AND active = true;

  IF v_existing_admin > 0 THEN
    RAISE EXCEPTION 'Bootstrap aborted: % active Administrator account(s) already exist. Use the Admin Panel to create additional Administrators.',
      v_existing_admin;
  END IF;

  -- 3. Fetch authoritative email & confirmation state directly from auth.users
  SELECT lower(trim(email)), email_confirmed_at
  INTO v_auth_email, v_confirmed_at
  FROM auth.users
  WHERE id = v_admin_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Bootstrap aborted: no auth.users record found with id %. Create the user in Authentication -> Users first.',
      v_admin_id;
  END IF;

  IF v_auth_email IS NULL OR v_auth_email = '' THEN
    RAISE EXCEPTION 'Bootstrap aborted: auth.users record % does not have an email address.', v_admin_id;
  END IF;

  IF v_auth_email <> v_expected_email THEN
    RAISE EXCEPTION 'Bootstrap aborted: auth.users email (%) does not match v_expected_email (%). Verify you copied the correct User UUID.',
      v_auth_email, v_expected_email;
  END IF;

  IF v_confirmed_at IS NULL THEN
    RAISE EXCEPTION 'Bootstrap aborted: auth.users account % is not email-confirmed. Enable "Auto Confirm User" or confirm the user before bootstrapping.',
      v_auth_email;
  END IF;

  -- 4. Insert initial Administrator profile using authoritative auth.users email
  INSERT INTO public.profiles (
    id,
    username,
    email,
    display_name,
    employee_code,
    department,
    role,
    active
  )
  VALUES (
    v_admin_id,
    v_username,
    v_auth_email,
    v_display_name,
    v_employee_code,
    v_department,
    'Administrator',
    true
  );

  RAISE NOTICE 'Initial Administrator profile bootstrapped successfully for % (%).', v_display_name, v_auth_email;
END
$$;

-- Verify the Administrator profile was created and is active:
SELECT id, username, email, display_name, employee_code, role, active, created_at
FROM public.profiles
WHERE role = 'Administrator';
