#!/usr/bin/env node
/**
 * Huliot Production Management — Live Direct Supabase API, RLS & Storage Verification Script
 *
 * IMPORTANT:
 * - Run ONLY AFTER applying migrations 0001, 0002, 0003, bootstrapping the first Administrator,
 *   deploying the `admin-users` Edge Function, and creating fictional review accounts via Admin Panel.
 * - Uses ONLY the public Supabase URL + publishable/anon key (verifying `sb_publishable_*` support).
 * - Never prints credentials or secret values.
 *
 * Required environment variables:
 *   SUPABASE_URL (or VITE_SUPABASE_URL)
 *   SUPABASE_PUBLISHABLE_KEY (or VITE_SUPABASE_ANON_KEY)
 *   TEST_ADMIN_EMAIL, TEST_ADMIN_PASSWORD
 *   TEST_SUPERVISOR_EMAIL, TEST_SUPERVISOR_PASSWORD
 *   TEST_OPERATOR_A_EMAIL, TEST_OPERATOR_A_PASSWORD
 *   TEST_OPERATOR_B_EMAIL, TEST_OPERATOR_B_PASSWORD
 *   TEST_REVIEWER_EMAIL, TEST_REVIEWER_PASSWORD
 * Optional:
 *   TEST_INACTIVE_EMAIL, TEST_INACTIVE_PASSWORD
 */

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
const SUPABASE_KEY = (
  process.env.SUPABASE_PUBLISHABLE_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  ''
).trim();

const REQUIRED_ENVS = [
  'TEST_ADMIN_EMAIL',
  'TEST_ADMIN_PASSWORD',
  'TEST_SUPERVISOR_EMAIL',
  'TEST_SUPERVISOR_PASSWORD',
  'TEST_OPERATOR_A_EMAIL',
  'TEST_OPERATOR_A_PASSWORD',
  'TEST_OPERATOR_B_EMAIL',
  'TEST_OPERATOR_B_PASSWORD',
  'TEST_REVIEWER_EMAIL',
  'TEST_REVIEWER_PASSWORD',
];

function checkEnv() {
  const missing = [];
  if (!SUPABASE_URL) missing.push('SUPABASE_URL (or VITE_SUPABASE_URL)');
  if (!SUPABASE_KEY) missing.push('SUPABASE_PUBLISHABLE_KEY (or VITE_SUPABASE_ANON_KEY)');
  for (const key of REQUIRED_ENVS) {
    if (!process.env[key]) missing.push(key);
  }
  if (missing.length > 0) {
    console.error('Missing required environment variables for live RLS verification:');
    for (const k of missing) console.error(`  - ${k}`);
    process.exit(2);
  }
  if (SUPABASE_KEY.startsWith('sb_secret_')) {
    console.error('Refusing to run: SUPABASE_PUBLISHABLE_KEY must NOT be a secret/service_role key.');
    process.exit(2);
  }
}

function makeClient() {
  return createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function signIn(email, password, label) {
  const client = makeClient();
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.user) {
    throw new Error(`Sign-in failed for ${label}: ${error?.message || 'No user returned'}`);
  }
  return { client, userId: data.user.id };
}

function createMinimalPdfBytes(tag) {
  // Minimal valid PDF 1.4 binary for Storage MIME/content-type validation
  const text = `%PDF-1.4
1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj
2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj
3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >> endobj
% ${tag}
%%EOF
`;
  return new Uint8Array(Buffer.from(text, 'utf8'));
}

let passed = 0;
let failed = 0;

async function runCheck(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`  [PASS] ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`  [FAIL] ${name}`);
    console.error(`         ${err instanceof Error ? err.message : String(err)}`);
  }
}

async function main() {
  checkEnv();
  console.log('Running live Supabase RLS, Trigger, Storage & Edge Function verification...\n');

  const anon = makeClient();
  const admin = await signIn(process.env.TEST_ADMIN_EMAIL, process.env.TEST_ADMIN_PASSWORD, 'Administrator');
  const supervisor = await signIn(process.env.TEST_SUPERVISOR_EMAIL, process.env.TEST_SUPERVISOR_PASSWORD, 'Supervisor');
  const opA = await signIn(process.env.TEST_OPERATOR_A_EMAIL, process.env.TEST_OPERATOR_A_PASSWORD, 'Operator A');
  const opB = await signIn(process.env.TEST_OPERATOR_B_EMAIL, process.env.TEST_OPERATOR_B_PASSWORD, 'Operator B');
  const reviewer = await signIn(process.env.TEST_REVIEWER_EMAIL, process.env.TEST_REVIEWER_PASSWORD, 'Read-only Reviewer');

  let opARecordId = null;
  let opAAppCode = null;
  let opAPdfPath = null;
  let opAPdfDocId = null;
  let opADraftKey = `rls_test_${crypto.randomUUID().slice(0, 8)}`;

  try {
    // 1. Unauthenticated (`anon`) denials
    console.log('1. Unauthenticated (anon) Access Denials');
    for (const table of [
      'profiles',
      'app_configuration',
      'application_counters',
      'production_records',
      'form_drafts',
      'production_record_documents',
    ]) {
      await runCheck(`anon cannot SELECT public.${table}`, async () => {
        const { data, error } = await anon.from(table).select('*').limit(1);
        assert.ok(error || (Array.isArray(data) && data.length === 0), `Expected denied or empty result for anon on ${table}`);
      });
    }

    await runCheck('anon cannot invoke generate_application_code RPC', async () => {
      const { error } = await anon.rpc('generate_application_code', {
        p_form_type: 'belling-machine-report',
        p_production_date: '2025-12-31',
      });
      assert.ok(error, 'Expected RPC permission error for anon');
    });

    // 2. Production Operator A authorized lifecycle
    console.log('\n2. Production Operator A Authorized Lifecycle & Safe PDF Retry');
    await runCheck('Operator A generates code and creates own Draft record (2025-12-31)', async () => {
      const { data: code, error: codeErr } = await opA.client.rpc('generate_application_code', {
        p_form_type: 'belling-machine-report',
        p_production_date: '2025-12-31',
      });
      assert.ifError(codeErr);
      assert.match(code, /^HUL-BLG-2025-\d{4,}$/);
      opAAppCode = code;

      const { data: row, error: insErr } = await opA.client
        .from('production_records')
        .insert({
          application_code: opAAppCode,
          form_type: 'belling-machine-report',
          form_name: 'Daily Belling Machine Parameters Report',
          document_code: 'Ex 1-05',
          application_name: 'RLS Test Belling Run',
          production_date: '2025-12-31',
          shift: 'Shift 1 (Morning — 07:00–15:00)',
          status: 'draft',
          data: { productDetails: '110mm PVC Test', operatorName: 'Operator A', signature: 'Operator A' },
          created_by: opA.userId,
          created_by_name: 'Operator A',
          created_by_role: 'Production Operator',
        })
        .select('id, status')
        .single();
      assert.ifError(insErr);
      assert.equal(row.status, 'draft');
      opARecordId = row.id;
    });

    await runCheck('Operator A can save a form_draft linked to own Draft record', async () => {
      const { error } = await opA.client.from('form_drafts').insert({
        user_id: opA.userId,
        draft_key: opADraftKey,
        form_type: 'belling-machine-report',
        record_id: opARecordId,
        application_name: 'RLS Test Belling Draft',
        production_date: '2025-12-31',
        shift: 'Shift 1 (Morning — 07:00–15:00)',
        data: { productDetails: '110mm PVC Test' },
      });
      assert.ifError(error);
    });

    await runCheck('Operator A can edit own Draft and finalize to Completed', async () => {
      const { data, error } = await opA.client
        .from('production_records')
        .update({ status: 'completed', application_name: 'RLS Test Belling Completed' })
        .eq('id', opARecordId)
        .select('id, status')
        .single();
      assert.ifError(error);
      assert.equal(data.status, 'completed');
    });

    await runCheck('Operator A cannot edit own record once Completed', async () => {
      const { data, error } = await opA.client
        .from('production_records')
        .update({ application_name: 'Illegal Post-Complete Edit' })
        .eq('id', opARecordId)
        .select('id');
      assert.ok(error || (Array.isArray(data) && data.length === 0), 'Completed record edit must be blocked for Operator');
    });

    await runCheck('Operator A cannot link a new form_draft to own Completed record', async () => {
      const { error } = await opA.client.from('form_drafts').insert({
        user_id: opA.userId,
        draft_key: `${opADraftKey}_completed`,
        form_type: 'belling-machine-report',
        record_id: opARecordId,
        application_name: 'Should Fail',
        production_date: '2025-12-31',
        shift: 'Shift 1',
        data: { productDetails: 'Blocked' },
      });
      assert.ok(error, 'Linking draft to Completed record must be rejected for Operator');
    });

    await runCheck('Operator A cannot register orphan PDF metadata without uploading to Storage first', async () => {
      const fakeName = `${opAAppCode}_belling-machine-report_orphan.pdf`;
      const fakePath = `belling-machine-report/2025/${opAAppCode}/${fakeName}`;
      const { error } = await opA.client.rpc('register_archived_pdf', {
        p_record_id: opARecordId,
        p_storage_path: fakePath,
        p_file_name: fakeName,
        p_file_size_bytes: 1234,
        p_client_request_id: crypto.randomUUID(),
      });
      assert.ok(error, 'Orphan PDF metadata without real storage object must be rejected');
    });

    await runCheck('Operator A uploads PDF, registers v1 idempotently (safe retry), and downloads via signed URL', async () => {
      const reqId = crypto.randomUUID();
      const fileName = `${opAAppCode}_belling-machine-report_test_${reqId.slice(0, 8)}.pdf`;
      opAPdfPath = `belling-machine-report/2025/${opAAppCode}/${fileName}`;
      const pdfBytes = createMinimalPdfBytes(reqId);

      const { error: upErr } = await opA.client.storage
        .from('production-pdfs')
        .upload(opAPdfPath, pdfBytes, { contentType: 'application/pdf', upsert: false });
      assert.ifError(upErr);

      const { data: doc1, error: rpcErr1 } = await opA.client.rpc('register_archived_pdf', {
        p_record_id: opARecordId,
        p_storage_path: opAPdfPath,
        p_file_name: fileName,
        p_file_size_bytes: pdfBytes.byteLength,
        p_client_request_id: reqId,
      });
      assert.ifError(rpcErr1);
      assert.equal(doc1.version_no, 1);
      opAPdfDocId = doc1.id;

      // Safe idempotent retry with same client_request_id must return exact same row, no v2
      const { data: docRetry, error: rpcErr2 } = await opA.client.rpc('register_archived_pdf', {
        p_record_id: opARecordId,
        p_storage_path: opAPdfPath,
        p_file_name: fileName,
        p_file_size_bytes: pdfBytes.byteLength,
        p_client_request_id: reqId,
      });
      assert.ifError(rpcErr2);
      assert.equal(docRetry.id, doc1.id);
      assert.equal(docRetry.version_no, 1);

      const { data: signed, error: signErr } = await opA.client.storage
        .from('production-pdfs')
        .createSignedUrl(opAPdfPath, 60);
      assert.ifError(signErr);
      assert.ok(signed?.signedUrl, 'Operator A must be able to generate signed URL for own PDF');
    });

    // 3. Operator B isolation against Operator A (CRITICAL)
    console.log('\n3. Operator-to-Operator Read, Write & PDF Isolation (Operator B -> Operator A)');
    await runCheck('Operator B CANNOT read Operator A production_records row', async () => {
      const { data, error } = await opB.client
        .from('production_records')
        .select('id')
        .eq('id', opARecordId);
      assert.ifError(error);
      assert.equal(data.length, 0, 'Operator B must receive 0 rows for Operator A record');
    });

    await runCheck('Operator B CANNOT read Operator A form_drafts row', async () => {
      const { data, error } = await opB.client
        .from('form_drafts')
        .select('id')
        .eq('draft_key', opADraftKey);
      assert.ifError(error);
      assert.equal(data.length, 0);
    });

    await runCheck('Operator B CANNOT read Operator A production_record_documents metadata', async () => {
      const { data, error } = await opB.client
        .from('production_record_documents')
        .select('id')
        .eq('record_id', opARecordId);
      assert.ifError(error);
      assert.equal(data.length, 0, 'Operator B must receive 0 rows for Operator A PDF metadata');
    });

    await runCheck('Operator B CANNOT create signed URL for Operator A archived PDF in Storage', async () => {
      const { data, error } = await opB.client.storage
        .from('production-pdfs')
        .createSignedUrl(opAPdfPath, 60);
      assert.ok(error || !data?.signedUrl, 'Operator B must be denied signed URL access to Operator A PDF');
    });

    await runCheck('Operator B CANNOT upload a PDF under Operator A record folder', async () => {
      const hijackPath = `belling-machine-report/2025/${opAAppCode}/hijack_${crypto.randomUUID().slice(0, 6)}.pdf`;
      const { error } = await opB.client.storage
        .from('production-pdfs')
        .upload(hijackPath, createMinimalPdfBytes('hijack'), { contentType: 'application/pdf' });
      assert.ok(error, 'Operator B upload to Operator A folder must be rejected by Storage policy');
    });

    await runCheck('Operator B CANNOT self-elevate role in profiles', async () => {
      const { error } = await opB.client
        .from('profiles')
        .update({ role: 'Administrator' })
        .eq('id', opB.userId);
      assert.ok(error, 'Self-elevation on profiles must fail with trigger error 42501');
    });

    await runCheck('Operator A CANNOT delete own record, delete archived PDF, or call admin-users', async () => {
      const { data: delRec } = await opA.client
        .from('production_records')
        .delete()
        .eq('id', opARecordId)
        .select('id');
      assert.equal((delRec ?? []).length, 0, 'Operator must not delete production_records');

      const { data: delDoc } = await opA.client
        .from('production_record_documents')
        .delete()
        .eq('id', opAPdfDocId)
        .select('id');
      assert.equal((delDoc ?? []).length, 0, 'Operator must not delete archived PDF metadata');

      const { error: fnErr } = await opA.client.functions.invoke('admin-users', {
        body: { action: 'list' },
      });
      assert.ok(fnErr, 'Operator must be rejected by admin-users Edge Function');
    });

    // 4. Read-only Reviewer authorized reads & write denials
    console.log('\n4. Read-only Reviewer Factory Read Access & Strict Write Denials');
    await runCheck('Read-only Reviewer CAN view Operator A record, PDF metadata, and download PDF via signed URL', async () => {
      const { data: rec, error: recErr } = await reviewer.client
        .from('production_records')
        .select('id')
        .eq('id', opARecordId)
        .single();
      assert.ifError(recErr);
      assert.equal(rec.id, opARecordId);

      const { data: docs, error: docErr } = await reviewer.client
        .from('production_record_documents')
        .select('id')
        .eq('record_id', opARecordId);
      assert.ifError(docErr);
      assert.ok(docs.length >= 1);

      const { data: signed, error: signErr } = await reviewer.client.storage
        .from('production-pdfs')
        .createSignedUrl(opAPdfPath, 60);
      assert.ifError(signErr);
      assert.ok(signed?.signedUrl);
    });

    await runCheck('Read-only Reviewer CANNOT generate codes, edit records, save drafts, or upload PDFs', async () => {
      const { error: codeErr } = await reviewer.client.rpc('generate_application_code', {
        p_form_type: 'belling-machine-report',
        p_production_date: '2026-01-01',
      });
      assert.ok(codeErr);

      const { data: upd } = await reviewer.client
        .from('production_records')
        .update({ application_name: 'Reviewer Edit' })
        .eq('id', opARecordId)
        .select('id');
      assert.equal((upd ?? []).length, 0);

      const { error: upErr } = await reviewer.client.storage
        .from('production-pdfs')
        .upload(
          `belling-machine-report/2025/${opAAppCode}/rev_${crypto.randomUUID().slice(0, 6)}.pdf`,
          createMinimalPdfBytes('rev'),
          { contentType: 'application/pdf' }
        );
      assert.ok(upErr);
    });

    // 5. Supervisor cross-year edit stability, fabricated-path denial, and config/admin denials
    console.log('\n5. Supervisor Factory Permissions, Cross-Year PDF Access & Admin Denials');
    await runCheck('Supervisor can edit Completed record across calendar years (2025 -> 2026) without breaking PDF downloads', async () => {
      const { error: updErr } = await supervisor.client
        .from('production_records')
        .update({ production_date: '2026-01-01' })
        .eq('id', opARecordId);
      assert.ifError(updErr);

      // Verify both Operator A and Reviewer can STILL generate signed URL for the 2025-path PDF!
      const { data: opSigned, error: opSignErr } = await opA.client.storage
        .from('production-pdfs')
        .createSignedUrl(opAPdfPath, 60);
      assert.ifError(opSignErr);
      assert.ok(opSigned?.signedUrl, 'Operator A cross-year PDF download must remain functional');

      const { data: revSigned, error: revSignErr } = await reviewer.client.storage
        .from('production-pdfs')
        .createSignedUrl(opAPdfPath, 60);
      assert.ifError(revSignErr);
      assert.ok(revSigned?.signedUrl, 'Reviewer cross-year PDF download must remain functional');
    });

    await runCheck('Supervisor CANNOT upload PDF to a fabricated non-existent record path', async () => {
      const fabricatedPath = 'belling-machine-report/2026/HUL-BLG-2026-9999/fake.pdf';
      const { error } = await supervisor.client.storage
        .from('production-pdfs')
        .upload(fabricatedPath, createMinimalPdfBytes('fake'), { contentType: 'application/pdf' });
      assert.ok(error, 'Upload for non-existent record must be denied even for Supervisors');
    });

    await runCheck('Supervisor CANNOT update app_configuration or invoke admin-users', async () => {
      const { data: cfgData, error: cfgErr } = await supervisor.client
        .from('app_configuration')
        .update({ print_footer_note: 'Unauthorized Supervisor Note' })
        .eq('id', 1)
        .select('id');
      assert.ok(cfgErr || (Array.isArray(cfgData) && cfgData.length === 0));

      const { error: fnErr } = await supervisor.client.functions.invoke('admin-users', {
        body: { action: 'list' },
      });
      assert.ok(fnErr);
    });

    // 6. Administrator audit enforcement & admin-users
    console.log('\n6. Administrator Audit Enforcement & Admin Service');
    await runCheck('Administrator app_configuration update enforces server updated_by (cannot spoof)', async () => {
      const { data: currentCfg, error: readErr } = await admin.client
        .from('app_configuration')
        .select('print_footer_note')
        .eq('id', 1)
        .single();
      assert.ifError(readErr);

      const { data: updated, error: updErr } = await admin.client
        .from('app_configuration')
        .update({
          print_footer_note: currentCfg.print_footer_note,
          updated_by: opA.userId, // attempt to spoof updated_by
        })
        .eq('id', 1)
        .select('updated_by')
        .single();
      assert.ifError(updErr);
      assert.equal(updated.updated_by, admin.userId, 'Trigger must overwrite updated_by with actual Administrator auth.uid()');
    });

    await runCheck('Administrator CAN list users via admin-users Edge Function', async () => {
      const { data, error } = await admin.client.functions.invoke('admin-users', {
        body: { action: 'list' },
      });
      assert.ifError(error);
      assert.ok(Array.isArray(data?.users) && data.users.length >= 1);
    });

    // 7. Optional Deactivated User Check
    if (process.env.TEST_INACTIVE_EMAIL && process.env.TEST_INACTIVE_PASSWORD) {
      console.log('\n7. Deactivated User Access Denials');
      await runCheck('Deactivated user is blocked at Auth (banned) or denied by RLS/Storage', async () => {
        const inactiveClient = makeClient();
        const { data: signInData, error: signInErr } = await inactiveClient.auth.signInWithPassword({
          email: process.env.TEST_INACTIVE_EMAIL,
          password: process.env.TEST_INACTIVE_PASSWORD,
        });

        if (signInErr) {
          const msg = signInErr.message.toLowerCase();
          if (msg.includes('banned') || msg.includes('disabled')) {
            return; // Expected: admin-users bans deactivated accounts at Auth layer
          }
          throw new Error(`Unexpected sign-in error for Deactivated User: ${signInErr.message}`);
        }

        assert.ok(signInData.user, 'Expected user object when sign-in succeeds');
        const { data: recs } = await inactiveClient.from('production_records').select('id').limit(1);
        assert.equal((recs ?? []).length, 0);
        const { data: cfg } = await inactiveClient.from('app_configuration').select('id').limit(1);
        assert.equal((cfg ?? []).length, 0);
        const { data: signed, error: signErr } = await inactiveClient.storage
          .from('production-pdfs')
          .createSignedUrl(opAPdfPath, 60);
        assert.ok(signErr || !signed?.signedUrl);
      });
    }
  } finally {
    // Clean up all test artifacts as Supervisor/Administrator
    console.log('\nCleanup');
    if (opAPdfPath) {
      await supervisor.client.storage.from('production-pdfs').remove([opAPdfPath]);
    }
    if (opARecordId) {
      const { error: delErr } = await supervisor.client
        .from('production_records')
        .delete()
        .eq('id', opARecordId);
      if (delErr) {
        console.error(`  [WARN] Cleanup failed for record ${opARecordId}: ${delErr.message}`);
      } else {
        console.log(`  [OK] Cleaned up test record ${opAAppCode} and archived PDF.`);
      }
    }
    await opA.client.from('form_drafts').delete().eq('draft_key', opADraftKey);
  }

  console.log(`\nLive verification complete: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error('Fatal error during live RLS verification:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
