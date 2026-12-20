# Supabase Setup, Bootstrap, Recovery & Pre-Deployment Test Guide

**Project:** Huliot Production Management  
**Target Region:** South Asia (Mumbai), `ap-south-1`  
**Initial Tier:** Supabase Free (for development & client review; upgrade to Pro before plant production)

---

## 1. Apply Database Migrations (In Order)

Run the three SQL migrations against your empty Mumbai (`ap-south-1`) Supabase project using either **Supabase CLI** (`supabase db push`) or the **Supabase Dashboard → SQL Editor**:

1. `supabase/migrations/0001_initial_schema.sql` — Enums, tables (`profiles`, `app_configuration`, `application_counters`, `production_records`, `form_drafts`, `production_record_documents`), GIN full-text search index, atomic `generate_application_code` RPC, idempotent `register_archived_pdf` RPC, and backend validation triggers.
2. `supabase/migrations/0002_rls_policies.sql` — Active-user & role helpers + strict Row-Level Security policies on all 6 tables.
3. `supabase/migrations/0003_storage_bucket_and_policies.sql` — Private `production-pdfs` Storage bucket (`public = false`, PDF-only, 10 MB limit) + `storage.objects` RLS policies.

---

## 2. Configure Authentication Settings

In **Supabase Dashboard → Authentication**:

1. **Providers → Email**:
   - Keep **Email** enabled.
   - **Disable "Confirm email" self-signup** OR disable public signups (**Authentication → Settings → User Signups → Disable "Allow new users to sign up"**) so accounts can ONLY be provisioned by an Administrator.
2. **URL Configuration**:
   - Set **Site URL** to your review URL (e.g., `http://localhost:3000` during local testing; later `https://<review-subdomain>.krusone.<tld>`).
   - Add allowed **Redirect URLs** for password reset links.

---

## 3. Securely Bootstrap the First Administrator

There is intentionally **no public Administrator registration endpoint** and users cannot modify their own roles. Perform this one-time bootstrap directly inside the Supabase Dashboard:

1. Go to **Supabase Dashboard → Authentication → Users → Add user → Create new user**.
2. Enter the initial Administrator's email and a strong password (minimum 12+ characters), check **Auto Confirm User**, and click **Create user**.
3. Copy the generated **User UID** (`uuid`).
4. Open **Supabase Dashboard → SQL Editor**, paste the contents of `supabase/bootstrap/bootstrap_first_admin.sql`, replace the placeholder UUID, username, email, display name, and employee code, and click **Run**.
5. Confirm the verification `SELECT` returns `role = 'Administrator'` and `active = true`.
6. Once signed into the web app as this Administrator, use the **Admin Panel** to create all remaining fictional review accounts (Supervisor, Production Operator, Read-only Reviewer).

---

## 4. Deploy the Server-Side `admin-users` Edge Function

User creation, role changes, deactivation, password resets, and deletion execute exclusively in `supabase/functions/admin-users/index.ts` using the server-side `SUPABASE_SERVICE_ROLE_KEY`.

```bash
# 1. Link your local project to your Mumbai Supabase project
supabase link --project-ref <YOUR_PROJECT_REF>

# 2. Set the strict CORS origin allowlist (comma-separated, no trailing slash)
#    Include your local preview origin and your KRUSONE review domain.
supabase secrets set ALLOWED_ORIGINS="http://localhost:3000,https://<your-review-domain>"

# 3. Deploy the Edge Function
#    Note: For Supabase projects using publishable keys (sb_publishable_*) with
#    asymmetric JWT signing keys, pass --no-verify-jwt at the gateway because
#    admin-users/index.ts verifies the caller's Bearer JWT directly via
#    adminClient.auth.getUser(token) and enforces profiles.role = 'Administrator'
#    AND profiles.active = true before executing any action.
supabase functions deploy admin-users --no-verify-jwt
```

> **Security rule:** Never place `SUPABASE_SERVICE_ROLE_KEY` or your Postgres database password in `.env`, frontend `VITE_*` variables, or GitHub source code. Supabase automatically injects `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` into the Edge Function runtime.

---

## 5. Configure Local Environment Variables (Local Dev Only)

Copy `.env.example` to `.env.local` (already git-ignored via `.env*`) and enter the **public** values from **Supabase Dashboard → Project Settings → API**:

```bash
VITE_SUPABASE_URL="https://<YOUR_PROJECT_REF>.supabase.co"
VITE_SUPABASE_ANON_KEY="<YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY>"
VITE_BASE_PATH="/"
```

---

## 6. Backup & Recovery Procedure

### Free Tier (Development & Client Review)
- Supabase Free does **not** include automated daily backups or Point-in-Time Recovery (PITR), and pauses projects after 7 days of inactivity.
- Before major schema changes or weekly during review, export a logical backup locally using `pg_dump` (keep backups outside the Git repo):
  ```bash
  pg_dump --format=custom --no-owner --no-privileges "$SUPABASE_DB_URL" > huliot_backup_$(date +%Y%m%d).dump
  ```
- Export Storage bucket files (`production-pdfs`) via Supabase CLI or an authenticated admin script into secure offline storage.
- **Restore**: Run `pg_restore --clean --if-exists --no-owner --no-privileges -d "$SUPABASE_DB_URL" huliot_backup_YYYYMMDD.dump` on a fresh or target database, then verify `profiles` ↔ `auth.users` alignment and Storage object keys.

### Production Readiness (Post-Approval)
- Upgrade to **Supabase Pro** before live factory cutover to eliminate auto-pause and enable automated daily backups (and optionally PITR for ISO/quality audit retention).

---

## 7. Pre-Deployment Verification Checklist (Fictional Test Data Only)

Do **not** mark Supabase Auth, RLS, Storage, or backups as production-ready until every check below passes against the live Mumbai (`ap-south-1`) project:

### A. Initial Setup & Authentication
- [ ] Migrations `0001`, `0002`, `0003` applied with zero SQL errors.
- [ ] First Administrator bootstrapped via Dashboard + SQL Editor; login succeeds with email + password.
- [ ] Zero demo accounts, quick-fill buttons, or plaintext passwords appear anywhere on the Login screen or compiled `dist/` bundle.
- [ ] Refreshing the browser preserves the authenticated session; signing out clears session state and returns to Login.
- [ ] Creating fictional accounts for all 4 roles (`Administrator`, `Supervisor`, `Production Operator`, `Read-only Reviewer`) via Admin Panel succeeds via `admin-users` Edge Function.
- [ ] Deactivating a user (`active = false`) immediately blocks them from signing in and prevents any active JWT from reading or writing records, settings, or PDFs.

### B. Role Permissions & Backend RLS Denial Tests
- [ ] Run local automated RBAC + SQL/RLS static invariant tests: `npm test`
- [ ] After migrations and fictional test account setup, run live direct Supabase API/RLS/Storage verification: `npm run test:rls` (see `scripts/verify-supabase-rls.mjs` for required env vars)
- [ ] **Production Operator (Operator A vs. Operator B Isolation)**:
  - Can create a new Draft record and receives a unique server-generated code (`HUL-EXM-2026-0001`).
  - Can view, edit, and save updates on their own Draft record and finalize it to `Completed`.
  - Can archive and download PDFs for their own records via short-lived signed URLs.
  - **Denied (Read Isolation)**: Cannot read Operator B's records (`production_records`), drafts (`form_drafts`), archived PDF metadata (`production_record_documents`), or generate signed URLs for Operator B's PDFs in `production-pdfs` Storage (both UI and direct Supabase API return 0 rows / access denied).
  - **Denied (Write/Delete Isolation)**: Cannot edit their own record once marked `Completed`, cannot edit another user's record, cannot link `form_drafts.record_id` to another user's or Completed record, cannot upload/register PDFs for another user's record, cannot delete any record or archived PDF, and cannot call `admin-users` Edge Function (returns HTTP `403`).
- [ ] **Supervisor**:
  - Can view, create, edit (Draft and Completed), and delete production records across the factory.
  - Can archive PDFs and delete archived PDF versions.
  - **Denied**: Cannot update `app_configuration` or call `admin-users` Edge Function (returns HTTP `403`).
- [ ] **Administrator**:
  - Can perform all Supervisor actions, edit `app_configuration` (server trigger enforces `updated_by` and `updated_at`), and manage users/roles via `admin-users`.
  - **Denied**: Cannot demote, deactivate, or delete the last active Administrator.
- [ ] **Read-only Reviewer**:
  - Can view Dashboard, search/filter all factory Saved Applications, inspect records, and download authorized registered archived PDFs via signed URLs.
  - **Denied**: Cannot create, edit, delete, or archive records/PDFs (UI hidden AND direct API `INSERT`/`UPDATE`/`DELETE`, Storage `INSERT`, and `generate_application_code` RPC denied).
- [ ] **Self-Elevation & Tampering Denial Tests**:
  - Calling `supabase.from('profiles').update({ role: 'Administrator' }).eq('id', user.id)` as an Operator/Reviewer fails at the database trigger (`42501`).
  - Calling `register_archived_pdf` for a storage path that was never uploaded to `production-pdfs` fails at `enforce_document_metadata_rules()` (`22023`).
  - Uploading a PDF to a fabricated non-existent `application_code` path fails at `storage.objects` RLS for ALL roles (including Admin/Supervisor).
  - Unauthenticated (`anon`) requests to all 6 tables, RPCs, and Storage return zero data / permission denied.

### C. Cross-Device Persistence & Search
- [ ] Create a record in Browser/Device A, log out, log in on Browser/Device B (or incognito), and verify the record, application configuration, and user theme preferences persist identically.
- [ ] Verify concurrent creation from 2 sessions produces sequential unique codes (`...-0001`, `...-0002`) with no duplicates.
- [ ] Search by Application Code, Pipe Description, Line No., Shift, Operator Name, and Date Range returns accurate results from Postgres.

### D. Private PDF Archiving, Retry Safety & Signed Downloads
- [ ] Marking a record `Completed` automatically generates the PDF (with Huliot logo, form tables, calculations, and footer), uploads it to private `production-pdfs`, and records Version 1 in `production_record_documents`.
- [ ] Record status (`Completed`) and PDF archive status (`Archived v1` vs. `Not Archived / Retry Needed`) are visually distinct.
- [ ] Simulate a failed archive upload (e.g., browser Offline mode during finalize): confirm the record saves as `Completed`, UI clearly reports archive failure (never silently reports success), and clicking **Retry PDF Archive** after reconnecting creates exactly **one** archive version (no duplicates via `client_request_id`).
- [ ] Clicking **Archive New Version** in Print Preview increments to Version 2 without overwriting Version 1.
- [ ] Verify cross-year stability: editing a record's `production_date` across a year boundary (e.g., `2025-12-31` → `2026-01-01`) as Supervisor/Admin still allows authorized users to download previously archived PDFs.
- [ ] Verify direct unauthenticated URL access to `storage/v1/object/public/production-pdfs/...` fails (bucket is strictly private).
- [ ] Downloading an archived PDF generates a short-lived signed URL (120 seconds) for authorized users (all factory PDFs for Admin/Supervisor/Reviewer; own PDFs only for Operators).
- [ ] Deleting an archived PDF as Supervisor/Admin removes both the Storage object and metadata row.

### E. Build & Public Repo Hygiene
- [ ] Confirm `public/assets/aistudio/` does not exist and no sensitive scans/screenshots appear in `dist/`.
- [ ] Confirm no `.env` file or `service_role` key exists anywhere in the repository or compiled `dist/` assets.
