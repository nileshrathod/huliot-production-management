import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

async function loadRbacModule() {
  const result = await esbuild.build({
    entryPoints: [path.join(ROOT, 'src/services/rbac.ts')],
    bundle: true,
    format: 'esm',
    platform: 'neutral',
    write: false,
  });
  const code = result.outputFiles[0].text;
  const dataUrl = `data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`;
  return import(dataUrl);
}

function readText(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

describe('RBAC Policy Mirror (src/services/rbac.ts)', async () => {
  const rbac = await loadRbacModule();

  const users = {
    admin: { id: 'uid-admin', role: 'Administrator', active: true },
    supervisor: { id: 'uid-supervisor', role: 'Supervisor', active: true },
    operatorA: { id: 'uid-op-a', role: 'Production Operator', active: true },
    operatorB: { id: 'uid-op-b', role: 'Production Operator', active: true },
    reviewer: { id: 'uid-reviewer', role: 'Read-only Reviewer', active: true },
    inactiveAdmin: { id: 'uid-inactive-admin', role: 'Administrator', active: false },
    inactiveOperator: { id: 'uid-inactive-op', role: 'Production Operator', active: false },
  };

  const records = {
    opADraft: { createdByUserId: 'uid-op-a', status: 'draft' },
    opACompleted: { createdByUserId: 'uid-op-a', status: 'completed' },
    opBDraft: { createdByUserId: 'uid-op-b', status: 'draft' },
    opBCompleted: { createdByUserId: 'uid-op-b', status: 'completed' },
  };

  it('grants Administrators full factory access including admin panel and app configuration', () => {
    const perms = rbac.getRolePermissions('Administrator');
    assert.equal(perms.canViewAllFactoryRecords, true);
    assert.equal(perms.canCreateForms, true);
    assert.equal(perms.canEditAnyRecord, true);
    assert.equal(perms.canDeleteRecords, true);
    assert.equal(perms.canDeleteArchivedPdfs, true);
    assert.equal(perms.canArchiveAnyPdf, true);
    assert.equal(perms.canAccessAdminPanel, true);
    assert.equal(perms.canUpdateAppConfig, true);

    assert.equal(rbac.canUserViewRecord(users.admin, records.opADraft), true);
    assert.equal(rbac.canUserEditRecord(users.admin, records.opACompleted), true);
    assert.equal(rbac.canUserArchivePdfForRecord(users.admin, records.opBCompleted), true);
    assert.equal(rbac.canUserDeleteRecord(users.admin), true);
    assert.equal(rbac.canUserDeleteArchivedPdf(users.admin), true);
  });

  it('grants Supervisors factory-wide record & PDF management while denying Admin Panel and config updates', () => {
    const perms = rbac.getRolePermissions('Supervisor');
    assert.equal(perms.canViewAllFactoryRecords, true);
    assert.equal(perms.canCreateForms, true);
    assert.equal(perms.canEditAnyRecord, true);
    assert.equal(perms.canDeleteRecords, true);
    assert.equal(perms.canDeleteArchivedPdfs, true);
    assert.equal(perms.canArchiveAnyPdf, true);
    assert.equal(perms.canAccessAdminPanel, false);
    assert.equal(perms.canUpdateAppConfig, false);

    assert.equal(rbac.canUserViewRecord(users.supervisor, records.opBDraft), true);
    assert.equal(rbac.canUserEditRecord(users.supervisor, records.opACompleted), true);
    assert.equal(rbac.canUserArchivePdfForRecord(users.supervisor, records.opADraft), true);
    assert.equal(rbac.canUserDeleteRecord(users.supervisor), true);
  });

  it('enforces strict Operator-to-Operator read isolation, own-draft edit lock, and delete denials', () => {
    const perms = rbac.getRolePermissions('Production Operator');
    assert.equal(perms.canViewAllFactoryRecords, false);
    assert.equal(perms.canViewOwnRecords, true);
    assert.equal(perms.canCreateForms, true);
    assert.equal(perms.canEditAnyRecord, false);
    assert.equal(perms.canEditOwnDrafts, true);
    assert.equal(perms.canDeleteRecords, false);
    assert.equal(perms.canDeleteArchivedPdfs, false);
    assert.equal(perms.canArchiveAnyPdf, false);
    assert.equal(perms.canArchiveOwnPdf, true);
    assert.equal(perms.canAccessAdminPanel, false);
    assert.equal(perms.canUpdateAppConfig, false);

    // Operator A authorized on own records
    assert.equal(rbac.canUserViewRecord(users.operatorA, records.opADraft), true);
    assert.equal(rbac.canUserViewRecord(users.operatorA, records.opACompleted), true);
    assert.equal(rbac.canUserEditRecord(users.operatorA, records.opADraft), true);
    assert.equal(rbac.canUserArchivePdfForRecord(users.operatorA, records.opACompleted), true);

    // Operator A DENIED on own Completed edit
    assert.equal(rbac.canUserEditRecord(users.operatorA, records.opACompleted), false);

    // Operator A DENIED on Operator B records & PDFs (read, edit, archive)
    assert.equal(rbac.canUserViewRecord(users.operatorA, records.opBDraft), false);
    assert.equal(rbac.canUserViewRecord(users.operatorA, records.opBCompleted), false);
    assert.equal(rbac.canUserEditRecord(users.operatorA, records.opBDraft), false);
    assert.equal(rbac.canUserEditRecord(users.operatorA, records.opBCompleted), false);
    assert.equal(rbac.canUserArchivePdfForRecord(users.operatorA, records.opBDraft), false);
    assert.equal(rbac.canUserArchivePdfForRecord(users.operatorA, records.opBCompleted), false);

    // Operator A DENIED deletes
    assert.equal(rbac.canUserDeleteRecord(users.operatorA), false);
    assert.equal(rbac.canUserDeleteArchivedPdf(users.operatorA), false);
  });

  it('grants Read-only Reviewers factory-wide read visibility while denying all mutations', () => {
    const perms = rbac.getRolePermissions('Read-only Reviewer');
    assert.equal(perms.canViewAllFactoryRecords, true);
    assert.equal(perms.canCreateForms, false);
    assert.equal(perms.canEditAnyRecord, false);
    assert.equal(perms.canEditOwnDrafts, false);
    assert.equal(perms.canDeleteRecords, false);
    assert.equal(perms.canDeleteArchivedPdfs, false);
    assert.equal(perms.canArchiveAnyPdf, false);
    assert.equal(perms.canArchiveOwnPdf, false);
    assert.equal(perms.canAccessAdminPanel, false);
    assert.equal(perms.canUpdateAppConfig, false);

    assert.equal(rbac.canUserViewRecord(users.reviewer, records.opADraft), true);
    assert.equal(rbac.canUserViewRecord(users.reviewer, records.opBCompleted), true);
    assert.equal(rbac.canUserEditRecord(users.reviewer, records.opADraft), false);
    assert.equal(rbac.canUserArchivePdfForRecord(users.reviewer, records.opACompleted), false);
    assert.equal(rbac.canUserDeleteRecord(users.reviewer), false);
  });

  it('denies all record and PDF actions for deactivated accounts regardless of role', () => {
    for (const inactiveUser of [users.inactiveAdmin, users.inactiveOperator]) {
      assert.equal(rbac.canUserViewRecord(inactiveUser, records.opADraft), false);
      assert.equal(rbac.canUserEditRecord(inactiveUser, records.opADraft), false);
      assert.equal(rbac.canUserArchivePdfForRecord(inactiveUser, records.opADraft), false);
      assert.equal(rbac.canUserDeleteRecord(inactiveUser), false);
      assert.equal(rbac.canUserDeleteArchivedPdf(inactiveUser), false);
    }
  });
});

describe('SQL Migrations & Bootstrap Static Security Invariants', () => {
  const sql0001 = readText('supabase/migrations/0001_initial_schema.sql');
  const sql0002 = readText('supabase/migrations/0002_rls_policies.sql');
  const sql0003 = readText('supabase/migrations/0003_storage_bucket_and_policies.sql');
  const sqlBootstrap = readText('supabase/bootstrap/bootstrap_first_admin.sql');

  it('0001 enforces JSONB size caps, audit triggers, NULL-safe role checks, and orphan PDF prevention', () => {
    // JSONB size caps
    assert.match(sql0001, /octet_length\(preferences::text\)\s*<=\s*8192/);
    const dataCaps = sql0001.match(/octet_length\(data::text\)\s*<=\s*262144/g) ?? [];
    assert.equal(dataCaps.length, 2, 'Expected 256 KB JSONB cap on both production_records and form_drafts');

    // Trigger NULL-safety: never use bare `auth.role() <> 'service_role'`
    assert.doesNotMatch(sql0001, /AND\s+auth\.role\(\)\s*<>\s*'service_role'/);
    const safeRoleChecks = sql0001.match(/coalesce\(auth\.role\(\),\s*''\)\s*<>\s*'service_role'/g) ?? [];
    assert.ok(safeRoleChecks.length >= 5, 'All 5 mutation triggers must use NULL-safe coalesce(auth.role(), ...)');

    // app_configuration trigger enforces updated_by/updated_at & Administrator role
    assert.match(sql0001, /CREATE OR REPLACE FUNCTION public\.enforce_app_configuration_rules\(\)/);
    assert.match(sql0001, /CREATE TRIGGER trg_app_configuration_rules\s+BEFORE UPDATE ON public\.app_configuration/);
    assert.match(sql0001, /NEW\.updated_by\s*:=\s*v_actor\.id;/);

    // form_drafts trigger validates linked record ownership and draft status for Operators
    assert.match(sql0001, /CREATE OR REPLACE FUNCTION public\.enforce_form_draft_rules\(\)/);
    assert.match(sql0001, /CREATE TRIGGER trg_form_drafts_rules\s+BEFORE INSERT OR UPDATE ON public\.form_drafts/);
    assert.match(sql0001, /v_record\.created_by\s*<>\s*v_actor\.id\s+OR\s+v_record\.status\s*<>\s*'draft'/);

    // document metadata trigger checks storage.objects existence AND Operator ownership
    assert.match(sql0001, /SET search_path = public, storage/);
    assert.match(sql0001, /FROM storage\.objects so\s+WHERE so\.bucket_id = 'production-pdfs'\s+AND so\.name = NEW\.storage_path/);
    assert.match(sql0001, /v_actor\.role = 'Production Operator' AND v_record\.created_by <> v_actor\.id/);
    assert.match(sql0001, /split_part\(NEW\.storage_path, '\/', 4\)\s*<>\s*NEW\.file_name/);

    // Trigger functions revoked from PUBLIC, anon, authenticated
    const revokedTriggers = sql0001.match(/REVOKE ALL ON FUNCTION public\.enforce_[a-z_]+\(\) FROM PUBLIC, anon, authenticated;/g) ?? [];
    assert.equal(revokedTriggers.length, 5, 'All 5 trigger functions must revoke direct EXECUTE from PUBLIC, anon, authenticated');

    // PostgreSQL 42P17 regression guard: search_vector must NOT use non-immutable GENERATED ALWAYS AS
    assert.doesNotMatch(sql0001, /search_vector\s+tsvector\s+GENERATED ALWAYS AS/i);
    assert.match(sql0001, /search_vector\s+tsvector\s+NOT NULL\s+DEFAULT\s+''::tsvector/);
    assert.match(sql0001, /NEW\.search_vector\s*:=\s*to_tsvector\(/);
    assert.match(sql0001, /CREATE INDEX IF NOT EXISTS idx_prod_records_search_vec ON public\.production_records USING GIN \(search_vector\);/);
  });

  it('0002 enforces RLS + anon revocation + strict Operator read isolation on records, documents, and drafts', () => {
    // Explicit anon table privilege revocation on all 6 tables
    assert.match(sql0002, /REVOKE ALL ON TABLE[\s\S]*public\.profiles[\s\S]*public\.production_records[\s\S]*public\.production_record_documents[\s\S]*FROM anon;/);

    // RLS enabled on all 6 tables
    for (const table of [
      'profiles',
      'app_configuration',
      'application_counters',
      'production_records',
      'form_drafts',
      'production_record_documents',
    ]) {
      assert.match(sql0002, new RegExp(`ALTER TABLE public\\.${table} ENABLE ROW LEVEL SECURITY;`));
    }

    // Old overly permissive policies dropped and NOT recreated
    assert.doesNotMatch(sql0002, /CREATE POLICY prod_records_select_active\b/);
    assert.doesNotMatch(sql0002, /CREATE POLICY prod_docs_select_active\b/);

    // Scoped SELECT policies isolate Production Operators to created_by = auth.uid()
    assert.match(
      sql0002,
      /CREATE POLICY prod_records_select_scoped[\s\S]*public\.current_user_role\(\) IN \('Administrator', 'Supervisor', 'Read-only Reviewer'\)[\s\S]*public\.current_user_role\(\) = 'Production Operator'\s+AND created_by = auth\.uid\(\)/
    );
    assert.match(
      sql0002,
      /CREATE POLICY prod_docs_select_scoped[\s\S]*public\.current_user_role\(\) IN \('Administrator', 'Supervisor', 'Read-only Reviewer'\)[\s\S]*public\.current_user_role\(\) = 'Production Operator'[\s\S]*FROM public\.production_records pr[\s\S]*pr\.id = record_id[\s\S]*pr\.created_by = auth\.uid\(\)/
    );

    // form_drafts RLS enforces record_id ownership & status = 'draft' for Operators
    const draftOwnershipChecks = sql0002.match(/pr\.created_by = auth\.uid\(\)\s+AND pr\.status = 'draft'/g) ?? [];
    assert.equal(draftOwnershipChecks.length, 2, 'form_drafts INSERT and UPDATE policies must verify Operator owns Draft record');

    // No client INSERT or DELETE policy on profiles, no UPDATE policy on documents
    assert.doesNotMatch(sql0002, /ON public\.profiles\s+FOR INSERT/);
    assert.doesNotMatch(sql0002, /ON public\.profiles\s+FOR DELETE/);
    assert.doesNotMatch(sql0002, /ON public\.production_record_documents\s+FOR UPDATE/);
  });

  it('0003 enforces private bucket, operator PDF read isolation, cross-year read stability, and bounded uploads', () => {
    // Private bucket
    assert.match(sql0003, /public\s*=\s*false/);
    assert.match(sql0003, /allowed_mime_types\s*=\s*ARRAY\['application\/pdf'\]/);

    // Old overly permissive Storage SELECT policy dropped and NOT recreated
    assert.doesNotMatch(sql0003, /CREATE POLICY prod_pdfs_storage_select_active\b/);
    assert.match(sql0003, /CREATE POLICY prod_pdfs_storage_select_scoped[\s\S]*public\.can_read_record_pdf\(name\)/);

    // can_read_record_pdf joins production_record_documents -> production_records (cross-year safe!)
    const readFnMatch = sql0003.match(/CREATE OR REPLACE FUNCTION public\.can_read_record_pdf[\s\S]*?\$\$;/);
    assert.ok(readFnMatch, 'can_read_record_pdf function must exist');
    assert.match(readFnMatch[0], /JOIN public\.production_records pr ON pr\.id = d\.record_id/);
    assert.match(readFnMatch[0], /AND pr\.created_by = v_actor\.id/);
    assert.doesNotMatch(
      readFnMatch[0],
      /to_char\(pr\.production_date/,
      'can_read_record_pdf must NOT depend on current production_date year so cross-year edits never break downloads'
    );

    // can_upload_record_pdf verifies record existence for ALL roles + Operator ownership + unregistered cap
    const uploadFnMatch = sql0003.match(/CREATE OR REPLACE FUNCTION public\.can_upload_record_pdf[\s\S]*?\$\$;/);
    assert.ok(uploadFnMatch, 'can_upload_record_pdf function must exist');
    assert.match(uploadFnMatch[0], /FROM public\.production_records pr/);
    assert.match(uploadFnMatch[0], /IF v_actor\.role = 'Production Operator' AND v_record\.created_by <> v_actor\.id THEN/);
    assert.match(uploadFnMatch[0], /v_pending_unregistered\s*>=\s*3/);
  });

  it('bootstrap_first_admin.sql validates placeholders, single-bootstrap guard, and auth.users email alignment', () => {
    assert.match(sqlBootstrap, /00000000-0000-0000-0000-000000000000/);
    assert.match(sqlBootstrap, /RAISE EXCEPTION 'Bootstrap aborted: replace v_admin_id/);
    assert.match(sqlBootstrap, /FROM auth\.users\s+WHERE id = v_admin_id/);
    assert.match(sqlBootstrap, /IF v_auth_email <> v_expected_email THEN/);
    assert.match(sqlBootstrap, /IF v_confirmed_at IS NULL THEN/);
    assert.match(sqlBootstrap, /IF v_existing_admin > 0 THEN/);
  });

  it('keeps public assets and frontend source free of sensitive scans, demo credentials, and service_role keys', () => {
    assert.equal(
      fs.existsSync(path.join(ROOT, 'public/assets/aistudio')),
      false,
      'Uploaded scans folder public/assets/aistudio must not exist'
    );

    const supabaseClientTs = readText('src/services/supabaseClient.ts');
    assert.match(supabaseClientTs, /sb_secret_/);
    assert.doesNotMatch(supabaseClientTs, /SUPABASE_SERVICE_ROLE_KEY/);

    const loginScreenTsx = readText('src/components/auth/LoginScreen.tsx');
    assert.doesNotMatch(loginScreenTsx, /Quick Fill|demo password|123456/i);
  });

  it('admin-users Edge Function enforces JWT verification, active Admin role, normalized CORS, and rollback safety', () => {
    const fnCode = readText('supabase/functions/admin-users/index.ts');
    assert.match(fnCode, /function normalizeOrigin/);
    assert.match(fnCode, /Origin not allowed\./);
    assert.match(fnCode, /adminClient\.auth\.getUser\(token\)/);
    assert.match(fnCode, /callerProfile\.active !== true \|\| callerProfile\.role !== 'Administrator'/);
    assert.match(fnCode, /adminClient\.auth\.admin\.deleteUser\(newUserId\)/);
    assert.match(fnCode, /Roll back profile row to previous state/);
    assert.match(fnCode, /production_record_documents/);
  });

  it('dist hygiene scanner allows Supabase SDK prefix checks & sb_publishable_* while catching real secrets', async () => {
    const { scanTextForSecrets } = await import('../scripts/verify-dist-hygiene.mjs');

    // Legitimate Supabase SDK code & publishable key must NOT trigger false positives
    const safeSdkBundle = `
      const k = "sb_publishable_AbCdEfGh1234567890_XyZ";
      const isSecret = (e) => e.startsWith("sb_publishable_") || e.startsWith("sb_secret_");
      if (key.startsWith('sb_secret_')) return true;
    `;
    assert.deepEqual(scanTextForSecrets(safeSdkBundle, 'safe.js'), []);

    // Real sb_secret_<token> MUST be caught
    assert.ok(
      scanTextForSecrets('const s = "sb_secret_1234567890abcdef";', 'leak.js').length > 0,
      'Must catch real sb_secret_<token> key'
    );

    // Privileged service_role JWT MUST be caught
    const hdr = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
    const srvPayload = Buffer.from(JSON.stringify({ role: 'service_role', iss: 'supabase' })).toString('base64url');
    const anonPayload = Buffer.from(JSON.stringify({ role: 'anon', iss: 'supabase' })).toString('base64url');
    const sig = 'fakeSignatureToken12345';
    assert.ok(
      scanTextForSecrets(`const tok = "${hdr}.${srvPayload}.${sig}";`, 'jwt.js').length > 0,
      'Must catch service_role JWT'
    );
    assert.deepEqual(
      scanTextForSecrets(`const tok = "${hdr}.${anonPayload}.${sig}";`, 'anon-jwt.js'),
      [],
      'Must allow public anon JWT'
    );

    // PostgreSQL URI with password, PEM private key, and legacy demo password MUST be caught
    assert.ok(
      scanTextForSecrets('postgresql://postgres:Sup3rSecret@db.example.supabase.co:5432/postgres', 'db.js').length > 0,
      'Must catch PostgreSQL URI with embedded password'
    );
    assert.ok(
      scanTextForSecrets('-----BEGIN PRIVATE KEY-----', 'pem.js').length > 0,
      'Must catch PEM private key'
    );
    assert.ok(
      scanTextForSecrets('const pw = "huliot123";', 'demo.js').length > 0,
      'Must catch legacy demo password'
    );
  });
});
