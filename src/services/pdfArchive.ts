import {
  AppConfiguration,
  ApplicationRecord,
  ArchivedPdfDocument,
  UserProfile,
} from '../types/production';
import { buildRecordPdfBlob } from './pdfExporter';
import {
  ArchivedDocumentRow,
  PDF_ARCHIVE_BUCKET,
  mapArchivedDocumentRow,
} from './storage';
import { getSupabaseClient } from './supabaseClient';

const SIGNED_URL_EXPIRY_SECONDS = 120;

export interface PendingPdfArchiveAttempt {
  recordDbId: string;
  clientRequestId: string;
  storagePath: string;
  fileName: string;
  fileSizeBytes: number;
  uploadedToStorage: boolean;
}

export type PdfArchiveResult =
  | { ok: true; document: ArchivedPdfDocument }
  | { ok: false; error: string; retryState: PendingPdfArchiveAttempt };

function generateUuidV4(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // RFC 4122 v4 fallback for older browsers
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const rand = (Math.random() * 16) | 0;
    const val = ch === 'x' ? rand : (rand & 0x3) | 0x8;
    return val.toString(16);
  });
}

function buildArchiveStoragePath(
  record: ApplicationRecord,
  clientRequestId: string
): { storagePath: string; fileName: string } {
  const year = /^\d{4}/.test(record.productionDate)
    ? record.productionDate.slice(0, 4)
    : String(new Date().getFullYear());
  const safeCode = record.id.replace(/[^a-zA-Z0-9_-]/g, '_');
  const stamp = new Date()
    .toISOString()
    .replace(/[-:T.Z]/g, '')
    .slice(0, 14);
  const shortReq = clientRequestId.replace(/-/g, '').slice(0, 8);
  const fileName = `${safeCode}_${record.formType}_${stamp}_${shortReq}.pdf`;
  // Strictly matches the Storage RLS regex in 0003_storage_bucket_and_policies.sql:
  // ^{formType}/{YYYY}/{applicationCode}/{safeFileName}.pdf$
  const storagePath = `${record.formType}/${year}/${record.id}/${fileName}`;
  return { storagePath, fileName };
}

/**
 * Generates the exact branded A4 PDF and archives it into the private `production-pdfs`
 * Supabase Storage bucket, then registers immutable version metadata via the idempotent
 * `register_archived_pdf` PostgreSQL RPC.
 *
 * Safe retry guarantee:
 * - Pass `existingAttempt` from a failed result to retry cleanly.
 * - If the file was already uploaded to Storage, retry skips re-upload and re-runs only
 *   the idempotent metadata RPC with the same `client_request_id` (zero duplicate files
 *   and zero duplicate version rows).
 */
export async function archiveRecordPdf(params: {
  record: ApplicationRecord;
  config: AppConfiguration;
  printedBy: UserProfile;
  printedAt: string;
  existingAttempt?: PendingPdfArchiveAttempt | null;
}): Promise<PdfArchiveResult> {
  const { record, config, printedBy, printedAt, existingAttempt } = params;

  if (!record.dbId) {
    const fallbackId = generateUuidV4();
    return {
      ok: false,
      error: 'Save the production record to the database before archiving its PDF.',
      retryState: {
        recordDbId: '',
        clientRequestId: fallbackId,
        storagePath: '',
        fileName: `${record.id}_${record.formType}.pdf`,
        fileSizeBytes: 0,
        uploadedToStorage: false,
      },
    };
  }

  let pdfBlob: Blob;
  try {
    const built = buildRecordPdfBlob({ record, config, printedBy, printedAt });
    pdfBlob = built.blob;
  } catch (err) {
    const fallbackId = existingAttempt?.clientRequestId ?? generateUuidV4();
    const fallbackPaths = existingAttempt
      ? { storagePath: existingAttempt.storagePath, fileName: existingAttempt.fileName }
      : buildArchiveStoragePath(record, fallbackId);
    return {
      ok: false,
      error:
        err instanceof Error
          ? `PDF generation failed: ${err.message}`
          : 'Unable to render the PDF file for archiving.',
      retryState: {
        recordDbId: record.dbId,
        clientRequestId: fallbackId,
        storagePath: fallbackPaths.storagePath,
        fileName: fallbackPaths.fileName,
        fileSizeBytes: 0,
        uploadedToStorage: false,
      },
    };
  }

  const reuseAttempt = existingAttempt && existingAttempt.recordDbId === record.dbId;
  const clientRequestId = reuseAttempt ? existingAttempt.clientRequestId : generateUuidV4();
  const pathInfo = reuseAttempt
    ? { storagePath: existingAttempt.storagePath, fileName: existingAttempt.fileName }
    : buildArchiveStoragePath(record, clientRequestId);

  const attempt: PendingPdfArchiveAttempt = {
    recordDbId: record.dbId,
    clientRequestId,
    storagePath: pathInfo.storagePath,
    fileName: pathInfo.fileName,
    fileSizeBytes: pdfBlob.size,
    uploadedToStorage: reuseAttempt ? existingAttempt.uploadedToStorage : false,
  };

  const supabase = getSupabaseClient();

  // Step 1: Upload PDF binary to private Storage bucket (skip if already uploaded on prior attempt)
  if (!attempt.uploadedToStorage) {
    const { error: uploadError } = await supabase.storage
      .from(PDF_ARCHIVE_BUCKET)
      .upload(attempt.storagePath, pdfBlob, {
        contentType: 'application/pdf',
        upsert: false,
      });

    if (uploadError) {
      const msg = uploadError.message || 'Storage upload failed.';
      const alreadyUploaded =
        msg.toLowerCase().includes('already exists') ||
        msg.toLowerCase().includes('duplicate');
      if (!alreadyUploaded) {
        return {
          ok: false,
          error: `PDF upload to private storage failed: ${msg}`,
          retryState: { ...attempt, uploadedToStorage: false },
        };
      }
    }
    attempt.uploadedToStorage = true;
  }

  // Step 2: Register immutable version metadata via idempotent RPC (keyed by client_request_id)
  const { data: docRow, error: rpcError } = await supabase.rpc('register_archived_pdf', {
    p_record_id: record.dbId,
    p_storage_path: attempt.storagePath,
    p_file_name: attempt.fileName,
    p_file_size_bytes: attempt.fileSizeBytes,
    p_client_request_id: attempt.clientRequestId,
  });

  if (rpcError || !docRow) {
    return {
      ok: false,
      error: `PDF file uploaded, but registering archive metadata failed: ${
        rpcError?.message || 'Database rejected metadata registration.'
      }`,
      retryState: { ...attempt, uploadedToStorage: true },
    };
  }

  return {
    ok: true,
    document: mapArchivedDocumentRow(docRow as unknown as ArchivedDocumentRow),
  };
}

/**
 * Fetches all archived PDF metadata versions for a given production record UUID.
 */
export async function listRecordArchivedPdfs(recordDbId: string): Promise<ArchivedPdfDocument[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('production_record_documents')
    .select(
      'id, record_id, application_code, storage_bucket, storage_path, file_name, mime_type, file_size_bytes, version_no, client_request_id, generated_by, generated_by_name, generated_at'
    )
    .eq('record_id', recordDbId)
    .order('version_no', { ascending: false });

  if (error) {
    throw new Error(error.message || 'Failed to load archived PDF versions.');
  }

  return ((data ?? []) as unknown as ArchivedDocumentRow[]).map(mapArchivedDocumentRow);
}

/**
 * Downloads an archived PDF from the private `production-pdfs` bucket using a
 * short-lived signed URL (120 seconds) without calling window.open.
 */
export async function downloadArchivedPdf(doc: ArchivedPdfDocument): Promise<void> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.storage
    .from(doc.storageBucket || PDF_ARCHIVE_BUCKET)
    .createSignedUrl(doc.storagePath, SIGNED_URL_EXPIRY_SECONDS, {
      download: doc.fileName,
    });

  if (error || !data?.signedUrl) {
    throw new Error(
      error?.message || 'Unable to create authorized download link for this archived PDF.'
    );
  }

  const response = await fetch(data.signedUrl);
  if (!response.ok) {
    throw new Error(`Failed to download archived PDF (HTTP ${response.status}).`);
  }

  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = doc.fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(objectUrl);
}

/**
 * Deletes an archived PDF from private Storage and removes its metadata row.
 * Enforced server-side for Supervisors and Administrators only.
 */
export async function deleteArchivedPdf(doc: ArchivedPdfDocument): Promise<void> {
  const supabase = getSupabaseClient();
  const { error: storageErr } = await supabase.storage
    .from(doc.storageBucket || PDF_ARCHIVE_BUCKET)
    .remove([doc.storagePath]);

  if (storageErr) {
    throw new Error(
      storageErr.message ||
        'Could not delete archived PDF from private storage. Only Supervisors and Administrators can delete archived PDFs.'
    );
  }

  const { error: dbErr } = await supabase
    .from('production_record_documents')
    .delete()
    .eq('id', doc.id);

  if (dbErr) {
    throw new Error(dbErr.message || 'Deleted storage object, but failed to remove metadata row.');
  }
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}
