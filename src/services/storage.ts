import {
  ApplicationRecord,
  ArchivedPdfDocument,
  BellingMachineData,
  DailyRejectionData,
  DraftRecoveryEntry,
  ExtruderMasterCombinedData,
  ExtruderPage1Data,
  ExtruderPage2Data,
  FormTypeId,
  ProductionFormData,
  RecordStatus,
  UserRole,
} from '../types/production';
import { getSupabaseClient } from './supabaseClient';

export const PDF_ARCHIVE_BUCKET = 'production-pdfs';

export interface ProductionStorageRepository {
  getAllRecords(): Promise<ApplicationRecord[]>;
  getRecordById(idOrDbId: string): Promise<ApplicationRecord | undefined>;
  saveRecord(record: ApplicationRecord): Promise<ApplicationRecord>;
  deleteRecord(dbId: string, archivedDocuments?: ArchivedPdfDocument[]): Promise<void>;
  generateNextApplicationId(formType: FormTypeId, productionDate?: string): Promise<string>;
  getDraft(userId: string, key: string): Promise<DraftRecoveryEntry | undefined>;
  getAllDrafts(userId: string): Promise<DraftRecoveryEntry[]>;
  saveDraft(userId: string, draft: DraftRecoveryEntry): Promise<void>;
  deleteDraft(userId: string, key: string): Promise<void>;
}

export interface ArchivedDocumentRow {
  id: string;
  record_id: string;
  application_code: string;
  storage_bucket: string;
  storage_path: string;
  file_name: string;
  mime_type: string;
  file_size_bytes: number;
  version_no: number;
  client_request_id: string;
  generated_by: string;
  generated_by_name: string;
  generated_at: string;
}

interface ProductionRecordRow {
  id: string;
  application_code: string;
  form_type: FormTypeId;
  form_name: string;
  document_code: string;
  application_name: string;
  production_date: string;
  shift: string;
  status: RecordStatus;
  signature: string | null;
  data: ProductionFormData;
  search_text: string;
  created_by: string;
  created_by_name: string;
  created_by_role: UserRole;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
  production_record_documents?: ArchivedDocumentRow[] | null;
}

interface FormDraftRow {
  id: string;
  user_id: string;
  draft_key: string;
  form_type: FormTypeId;
  record_id: string | null;
  application_name: string;
  production_date: string;
  shift: string;
  data: ProductionFormData;
  saved_at: string;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function mapArchivedDocumentRow(row: ArchivedDocumentRow): ArchivedPdfDocument {
  return {
    id: row.id,
    recordId: row.record_id,
    applicationCode: row.application_code,
    storageBucket: row.storage_bucket,
    storagePath: row.storage_path,
    fileName: row.file_name,
    mimeType: row.mime_type,
    fileSizeBytes: Number(row.file_size_bytes),
    versionNo: Number(row.version_no),
    clientRequestId: row.client_request_id,
    generatedByUserId: row.generated_by,
    generatedByName: row.generated_by_name,
    generatedAt: row.generated_at,
  };
}

/**
 * Builds a lowercased client-side search index across all meaningful record fields.
 * Server-side PostgreSQL also maintains a generated GIN `search_vector`.
 */
export function buildSearchIndex(
  record: Omit<ApplicationRecord, 'searchIndex'>
): string {
  const tokens: string[] = [
    record.id,
    record.applicationName,
    record.formName,
    record.formType,
    record.documentCode,
    record.productionDate,
    record.shift,
    record.createdByName,
    record.createdByRole,
    record.status,
    record.signature ?? '',
  ];

  if (record.formType === 'extruder-master-combined') {
    const c = record.data as ExtruderMasterCombinedData;
    const d1 = c.page1;
    const d2 = c.page2;
    tokens.push(
      d1.pipeDescription,
      d1.productionLineNo,
      d1.pipeHeadDescription,
      d1.lineRef,
      d1.haulOffSpeed,
      d1.productMass,
      d1.lineCapacity,
      d1.remarks,
      d2.productionLineNo,
      d2.pipeDescription,
      d2.signature,
      d2.signatureDate
    );
    for (const row of d1.rawMaterials) {
      tokens.push(row.materialName, row.ppDescription, row.notes, row.strips);
    }
  } else if (record.formType === 'extruder-master-p1') {
    const d = record.data as ExtruderPage1Data;
    tokens.push(
      d.pipeDescription,
      d.productionLineNo,
      d.pipeHeadDescription,
      d.lineRef,
      d.haulOffSpeed,
      d.productMass,
      d.lineCapacity,
      d.remarks
    );
    for (const row of d.rawMaterials) {
      tokens.push(row.materialName, row.ppDescription, row.notes, row.strips);
    }
  } else if (record.formType === 'extruder-master-p2') {
    const d = record.data as ExtruderPage2Data;
    tokens.push(d.productionLineNo, d.pipeDescription, d.signature, d.signatureDate);
  } else if (record.formType === 'belling-machine-report') {
    const d = record.data as BellingMachineData;
    tokens.push(
      d.productDetails,
      d.mandrelSelection,
      d.mandrelDetails,
      d.operatorName,
      d.signature
    );
  } else if (record.formType === 'daily-rejection-report') {
    const d = record.data as DailyRejectionData;
    tokens.push(
      d.line,
      d.productDetails,
      d.operatorSignature,
      d.productionManagerSignature,
      d.totalRemark
    );
    for (const row of d.rows) {
      if (row.weightKg.trim() || row.remark.trim()) {
        tokens.push(row.rejectionDetails, row.remark);
      }
    }
  }

  return tokens
    .filter((t) => typeof t === 'string' && t.trim().length > 0)
    .join(' ')
    .toLowerCase();
}

function mapRecordRow(row: ProductionRecordRow): ApplicationRecord {
  const docs = (row.production_record_documents ?? [])
    .map(mapArchivedDocumentRow)
    .sort((a, b) => b.versionNo - a.versionNo);

  const base: Omit<ApplicationRecord, 'searchIndex'> = {
    dbId: row.id,
    id: row.application_code,
    formType: row.form_type,
    formName: row.form_name,
    documentCode: row.document_code,
    applicationName: row.application_name,
    productionDate: row.production_date,
    shift: row.shift,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    createdByUserId: row.created_by,
    createdByName: row.created_by_name,
    createdByRole: row.created_by_role,
    updatedByUserId: row.updated_by,
    status: row.status,
    signature: row.signature ?? undefined,
    data: row.data,
    archivedDocuments: docs,
  };

  return {
    ...base,
    searchIndex: buildSearchIndex(base),
  };
}

function mapDraftRow(row: FormDraftRow): DraftRecoveryEntry {
  return {
    dbId: row.id,
    key: row.draft_key,
    formType: row.form_type,
    recordDbId: row.record_id ?? undefined,
    applicationName: row.application_name,
    productionDate: row.production_date,
    shift: row.shift,
    savedAt: row.saved_at,
    data: row.data,
  };
}

const RECORD_SELECT_WITH_DOCS = `
  id,
  application_code,
  form_type,
  form_name,
  document_code,
  application_name,
  production_date,
  shift,
  status,
  signature,
  data,
  search_text,
  created_by,
  created_by_name,
  created_by_role,
  updated_by,
  created_at,
  updated_at,
  production_record_documents (
    id,
    record_id,
    application_code,
    storage_bucket,
    storage_path,
    file_name,
    mime_type,
    file_size_bytes,
    version_no,
    client_request_id,
    generated_by,
    generated_by_name,
    generated_at
  )
`;

export const productionStorage: ProductionStorageRepository = {
  async getAllRecords(): Promise<ApplicationRecord[]> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('production_records')
      .select(RECORD_SELECT_WITH_DOCS)
      .order('updated_at', { ascending: false });

    if (error) {
      throw new Error(error.message || 'Failed to load production records from Supabase.');
    }

    return ((data ?? []) as unknown as ProductionRecordRow[]).map(mapRecordRow);
  },

  async getRecordById(idOrDbId: string): Promise<ApplicationRecord | undefined> {
    const supabase = getSupabaseClient();
    const column = UUID_REGEX.test(idOrDbId) ? 'id' : 'application_code';
    const { data, error } = await supabase
      .from('production_records')
      .select(RECORD_SELECT_WITH_DOCS)
      .eq(column, idOrDbId)
      .maybeSingle();

    if (error) {
      throw new Error(error.message || 'Failed to load production record.');
    }
    if (!data) return undefined;
    return mapRecordRow(data as unknown as ProductionRecordRow);
  },

  async saveRecord(record: ApplicationRecord): Promise<ApplicationRecord> {
    const supabase = getSupabaseClient();

    if (record.dbId) {
      const { data, error } = await supabase
        .from('production_records')
        .update({
          application_name: record.applicationName.trim(),
          production_date: record.productionDate,
          shift: record.shift,
          status: record.status,
          signature: record.signature?.trim() || null,
          data: record.data,
        })
        .eq('id', record.dbId)
        .select(RECORD_SELECT_WITH_DOCS)
        .single();

      if (error) {
        throw new Error(error.message || 'Unable to update production record.');
      }

      return mapRecordRow(data as unknown as ProductionRecordRow);
    }

    const applicationCode =
      record.id && /^HUL-(EXM|EX1|EX2|BLG|REJ)-\d{4}-\d{4,}$/.test(record.id)
        ? record.id
        : await this.generateNextApplicationId(record.formType, record.productionDate);

    const { data, error } = await supabase
      .from('production_records')
      .insert({
        application_code: applicationCode,
        form_type: record.formType,
        form_name: record.formName,
        document_code: record.documentCode,
        application_name: record.applicationName.trim(),
        production_date: record.productionDate,
        shift: record.shift,
        status: record.status,
        signature: record.signature?.trim() || null,
        data: record.data,
        created_by: record.createdByUserId,
        created_by_name: record.createdByName,
        created_by_role: record.createdByRole,
      })
      .select(RECORD_SELECT_WITH_DOCS)
      .single();

    if (error) {
      throw new Error(error.message || 'Unable to create production record.');
    }

    return mapRecordRow(data as unknown as ProductionRecordRow);
  },

  async deleteRecord(dbId: string, archivedDocuments?: ArchivedPdfDocument[]): Promise<void> {
    const supabase = getSupabaseClient();

    // Remove associated private Storage PDFs before deleting DB rows (cascades metadata)
    let pathsToRemove = (archivedDocuments ?? []).map((doc) => doc.storagePath);
    if (pathsToRemove.length === 0) {
      const { data: docsData } = await supabase
        .from('production_record_documents')
        .select('storage_path')
        .eq('record_id', dbId);
      pathsToRemove = (docsData ?? []).map((d: { storage_path: string }) => d.storage_path);
    }

    if (pathsToRemove.length > 0) {
      const { error: storageErr } = await supabase.storage
        .from(PDF_ARCHIVE_BUCKET)
        .remove(pathsToRemove);
      if (storageErr) {
        throw new Error(
          storageErr.message ||
            'Failed to delete archived PDF files from private storage. Only Supervisors and Administrators can delete records.'
        );
      }
    }

    const { error } = await supabase.from('production_records').delete().eq('id', dbId);
    if (error) {
      throw new Error(error.message || 'Failed to delete production record.');
    }
  },

  async generateNextApplicationId(
    formType: FormTypeId,
    productionDate?: string
  ): Promise<string> {
    const supabase = getSupabaseClient();
    const dateVal =
      productionDate && /^\d{4}-\d{2}-\d{2}$/.test(productionDate)
        ? productionDate
        : new Date().toISOString().slice(0, 10);

    const { data, error } = await supabase.rpc('generate_application_code', {
      p_form_type: formType,
      p_production_date: dateVal,
    });

    if (error || typeof data !== 'string') {
      throw new Error(error?.message || 'Failed to generate unique Application ID.');
    }

    return data;
  },

  async getDraft(userId: string, key: string): Promise<DraftRecoveryEntry | undefined> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('form_drafts')
      .select('id, user_id, draft_key, form_type, record_id, application_name, production_date, shift, data, saved_at')
      .eq('user_id', userId)
      .eq('draft_key', key)
      .maybeSingle();

    if (error || !data) return undefined;
    return mapDraftRow(data as unknown as FormDraftRow);
  },

  async getAllDrafts(userId: string): Promise<DraftRecoveryEntry[]> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('form_drafts')
      .select('id, user_id, draft_key, form_type, record_id, application_name, production_date, shift, data, saved_at')
      .eq('user_id', userId)
      .order('saved_at', { ascending: false });

    if (error || !data) return [];
    return (data as unknown as FormDraftRow[]).map(mapDraftRow);
  },

  async saveDraft(userId: string, draft: DraftRecoveryEntry): Promise<void> {
    const supabase = getSupabaseClient();
    const dateVal =
      draft.productionDate && /^\d{4}-\d{2}-\d{2}$/.test(draft.productionDate)
        ? draft.productionDate
        : new Date().toISOString().slice(0, 10);

    const { error } = await supabase.from('form_drafts').upsert(
      {
        user_id: userId,
        draft_key: draft.key,
        form_type: draft.formType,
        record_id: draft.recordDbId && UUID_REGEX.test(draft.recordDbId) ? draft.recordDbId : null,
        application_name: draft.applicationName,
        production_date: dateVal,
        shift: draft.shift,
        data: draft.data,
        saved_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,draft_key' }
    );

    if (error) {
      throw new Error(error.message || 'Failed to save cloud draft.');
    }
  },

  async deleteDraft(userId: string, key: string): Promise<void> {
    const supabase = getSupabaseClient();
    await supabase.from('form_drafts').delete().eq('user_id', userId).eq('draft_key', key);
  },
};

/**
 * Exports a list of ApplicationRecord rows to a downloadable CSV file cleanly in-browser.
 */
export function exportRecordsToCsv(records: ApplicationRecord[]): void {
  const headers = [
    'Application ID',
    'Application Name',
    'Form Type',
    'Document Code',
    'Production Date',
    'Shift',
    'Status',
    'Archived PDFs',
    'Created By',
    'Role',
    'Created At',
    'Last Modified',
    'Signature',
    'Summary Details',
  ];

  const escapeCsv = (value: string | undefined | null): string => {
    const str = String(value ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const summarize = (record: ApplicationRecord): string => {
    if (record.formType === 'extruder-master-combined') {
      const c = record.data as ExtruderMasterCombinedData;
      const d1 = c.page1;
      const d2 = c.page2;
      return `Pipe: ${d1.pipeDescription || d2.pipeDescription || '-'} | Line: ${d1.productionLineNo || d2.productionLineNo || '-'} | Haul-off: ${d1.haulOffSpeed || '-'} m/min | Capacity: ${d1.lineCapacity || '-'} Kg/hr | Sign: ${d2.signature || '-'}`;
    }
    if (record.formType === 'extruder-master-p1') {
      const d = record.data as ExtruderPage1Data;
      return `Pipe: ${d.pipeDescription || '-'} | Line: ${d.productionLineNo || '-'} | Haul-off: ${d.haulOffSpeed || '-'} m/min | Mass: ${d.productMass || '-'} gm/m | Capacity: ${d.lineCapacity || '-'} Kg/hr`;
    }
    if (record.formType === 'extruder-master-p2') {
      const d = record.data as ExtruderPage2Data;
      const filledCount = Object.values(d.parameters).reduce((acc, row) => {
        const vals = [
          row.extruderA.req,
          row.extruderA.actual,
          row.extruderB.req,
          row.extruderB.actual,
          row.extruderC.req,
          row.extruderC.actual,
          row.greenExtruder.req,
          row.greenExtruder.actual,
        ];
        return acc + vals.filter((v) => v.trim() !== '').length;
      }, 0);
      return `Pipe: ${d.pipeDescription || '-'} | Line: ${d.productionLineNo || '-'} | Recorded readings: ${filledCount}`;
    }
    if (record.formType === 'belling-machine-report') {
      const d = record.data as BellingMachineData;
      return `Product: ${d.productDetails || '-'} | Heating Time: ${d.heatingTimeSec || '-'} s | Mandrel: ${d.mandrelSelection || '-'} | Operator: ${d.operatorName || '-'}`;
    }
    const d = record.data as DailyRejectionData;
    const totalKg = d.rows.reduce((sum, r) => {
      const n = parseFloat(r.weightKg);
      return sum + (Number.isFinite(n) ? n : 0);
    }, 0);
    return `Line: ${d.line || '-'} | Product: ${d.productDetails || '-'} | Total Rejection: ${totalKg.toFixed(2)} Kg`;
  };

  const lines = [
    headers.map(escapeCsv).join(','),
    ...records.map((r) => {
      const docs = r.archivedDocuments ?? [];
      const archiveLabel =
        docs.length > 0 ? `Archived v${docs[0].versionNo} (${docs.length} file${docs.length === 1 ? '' : 's'})` : 'Not archived';

      return [
        r.id,
        r.applicationName,
        r.formName,
        r.documentCode,
        r.productionDate,
        r.shift,
        r.status === 'completed' ? 'Completed' : 'Draft',
        archiveLabel,
        r.createdByName,
        r.createdByRole,
        new Date(r.createdAt).toLocaleString(),
        new Date(r.updatedAt).toLocaleString(),
        r.signature ?? '',
        summarize(r),
      ]
        .map(escapeCsv)
        .join(',');
    }),
  ];

  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  const dateStamp = new Date().toISOString().slice(0, 10);
  link.download = `huliot-production-records-${dateStamp}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function cloneFormData<T extends ProductionFormData>(data: T): T {
  return JSON.parse(JSON.stringify(data)) as T;
}
