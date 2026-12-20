import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Archive,
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Edit3,
  FilePlus2,
  FileText,
  Loader2,
  Lock,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
} from 'lucide-react';
import { useAppConfig } from '../../context/AppConfigContext';
import { useTheme } from '../../context/ThemeContext';
import {
  FORM_DEFINITIONS,
  FORM_LIST,
  buildAutoApplicationName,
  createBlankFormData,
} from '../../forms/formRegistry';
import {
  ValidationErrors,
  calculateFormCompletion,
  evaluateRecordPrintEligibility,
  getErrorSideForMaster,
  validateProductionForm,
} from '../../forms/validation';
import { canUserArchivePdfForRecord, canUserEditRecord } from '../../services/auth';
import {
  PendingPdfArchiveAttempt,
  archiveRecordPdf,
  downloadArchivedPdf,
  formatFileSize,
} from '../../services/pdfArchive';
import { cloneFormData, productionStorage } from '../../services/storage';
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
  UserProfile,
} from '../../types/production';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { BellingMachineForm } from './BellingMachineForm';
import { DailyRejectionForm } from './DailyRejectionForm';
import { ExtruderMasterCombinedForm } from './ExtruderMasterCombinedForm';
import { ExtruderPage1Form } from './ExtruderPage1Form';
import { ExtruderPage2Form } from './ExtruderPage2Form';

interface FormWorkspaceProps {
  user: UserProfile;
  canCreate: boolean;
  initialFormType?: FormTypeId | null;
  existingRecord?: ApplicationRecord | null;
  initialViewOnly?: boolean;
  onSaved: (record: ApplicationRecord) => void;
  onCancel: () => void;
  onPrintRecord: (record: ApplicationRecord) => void;
  onNavigateSaved: () => void;
}

type AutoArchiveStatus = 'idle' | 'archiving' | 'archived' | 'failed' | 'skipped';

export const FormWorkspace: React.FC<FormWorkspaceProps> = ({
  user,
  canCreate,
  initialFormType = null,
  existingRecord = null,
  initialViewOnly = false,
  onSaved,
  onCancel,
  onPrintRecord,
  onNavigateSaved,
}) => {
  const { preferences } = useTheme();
  const { config } = useAppConfig();
  const todayStr = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const canEditThisRecord = useMemo(() => {
    if (existingRecord) {
      return canUserEditRecord(user, existingRecord);
    }
    return canCreate;
  }, [user, existingRecord, canCreate]);

  const [selectedFormType, setSelectedFormType] = useState<FormTypeId | null>(
    existingRecord ? existingRecord.formType : initialFormType
  );
  const [viewOnly, setViewOnly] = useState<boolean>(
    !canEditThisRecord || (Boolean(existingRecord) && initialViewOnly)
  );
  const [applicationName, setApplicationName] = useState<string>(
    existingRecord?.applicationName ?? ''
  );
  const [productionDate, setProductionDate] = useState<string>(
    existingRecord?.productionDate ?? todayStr
  );
  const [shift, setShift] = useState<string>(
    existingRecord?.shift ?? preferences.defaultShift
  );
  const [formData, setFormData] = useState<ProductionFormData>(() => {
    if (existingRecord) return cloneFormData(existingRecord.data);
    return createBlankFormData(initialFormType ?? 'extruder-master-combined');
  });

  const [errors, setErrors] = useState<ValidationErrors>({});
  const [lastValidatedStatus, setLastValidatedStatus] = useState<RecordStatus | null>(null);
  const [masterActiveSide, setMasterActiveSide] = useState<'front' | 'back'>('front');
  const [page2ShowAllToken, setPage2ShowAllToken] = useState<number>(0);
  const [showAllErrors, setShowAllErrors] = useState<boolean>(false);
  const jumpTimerRef = useRef<number | null>(null);
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedRecord, setSavedRecord] = useState<ApplicationRecord | null>(null);
  const [showReview, setShowReview] = useState<boolean>(false);
  const [recoverableDraft, setRecoverableDraft] = useState<DraftRecoveryEntry | null>(null);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState<boolean>(false);
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);

  // Automatic & retryable PDF archival state on completion
  const [archiveStatus, setArchiveStatus] = useState<AutoArchiveStatus>('idle');
  const [archivedDoc, setArchivedDoc] = useState<ArchivedPdfDocument | null>(null);
  const [archiveError, setArchiveError] = useState<string | null>(null);
  const [archiveSkipReason, setArchiveSkipReason] = useState<string | null>(null);
  const [archiveRetryState, setArchiveRetryState] = useState<PendingPdfArchiveAttempt | null>(null);
  const [downloadingArchive, setDownloadingArchive] = useState<boolean>(false);

  // Sync if parent switches record or form type
  useEffect(() => {
    if (existingRecord) {
      const editable = canUserEditRecord(user, existingRecord);
      setSelectedFormType(existingRecord.formType);
      setApplicationName(existingRecord.applicationName);
      setProductionDate(existingRecord.productionDate);
      setShift(existingRecord.shift);
      setFormData(cloneFormData(existingRecord.data));
      setViewOnly(!editable || initialViewOnly);
      setErrors({});
      setLastValidatedStatus(null);
      setMasterActiveSide('front');
      setShowAllErrors(false);
      setIsDirty(false);
      setSavedRecord(null);
      setShowReview(false);
      setArchiveStatus('idle');
      setArchivedDoc(null);
      setArchiveError(null);
      setArchiveSkipReason(null);
      setArchiveRetryState(null);
    } else if (initialFormType) {
      setSelectedFormType(initialFormType);
      setApplicationName('');
      setProductionDate(todayStr);
      setShift(preferences.defaultShift);
      setFormData(createBlankFormData(initialFormType));
      setViewOnly(!canCreate);
      setErrors({});
      setLastValidatedStatus(null);
      setMasterActiveSide('front');
      setShowAllErrors(false);
      setIsDirty(false);
      setSavedRecord(null);
      setShowReview(false);
      setArchiveStatus('idle');
      setArchivedDoc(null);
      setArchiveError(null);
      setArchiveSkipReason(null);
      setArchiveRetryState(null);
    }
  }, [existingRecord, initialFormType, initialViewOnly, canCreate, user, todayStr, preferences.defaultShift]);

  // Clear pending jump timer on unmount
  useEffect(() => {
    return () => {
      if (jumpTimerRef.current !== null) {
        window.clearTimeout(jumpTimerRef.current);
      }
    };
  }, []);

  // Live-prune already-flagged validation errors as the operator corrects them
  useEffect(() => {
    if (!lastValidatedStatus || !selectedFormType || Object.keys(errors).length === 0) return;
    const latest = validateProductionForm({
      formType: selectedFormType,
      productionDate,
      shift,
      status: lastValidatedStatus,
      data: formData,
    });
    const nextErrors: ValidationErrors = {};
    let changed = false;
    for (const key of Object.keys(errors)) {
      if (latest[key]) {
        nextErrors[key] = latest[key];
      } else {
        changed = true;
      }
    }
    if (changed) {
      setErrors(nextErrors);
    }
  }, [formData, productionDate, shift, selectedFormType, lastValidatedStatus, errors]);

  // Click-to-focus navigation: flips Front/Back side if needed, reveals hidden Page 2 groups, scrolls, focuses & flashes
  const handleJumpToField = useCallback(
    (errorKey: string, explicitSide?: 'front' | 'back') => {
      setShowReview(false);

      if (selectedFormType === 'extruder-master-combined') {
        const targetSide = explicitSide ?? getErrorSideForMaster(errorKey);
        if (targetSide === 'front' || targetSide === 'back') {
          setMasterActiveSide(targetSide);
        }
      }

      if (errorKey.startsWith('param.')) {
        setPage2ShowAllToken((t) => t + 1);
      }

      if (jumpTimerRef.current !== null) {
        window.clearTimeout(jumpTimerRef.current);
      }

      jumpTimerRef.current = window.setTimeout(() => {
        const escaped =
          typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
            ? CSS.escape(errorKey)
            : errorKey.replace(/["\\]/g, '\\$&');
        const matches = Array.from(
          document.querySelectorAll<HTMLElement>(`[data-error-key="${escaped}"]`)
        );
        const visibleTarget =
          matches.find((el) => el.offsetParent !== null || el.getClientRects().length > 0) ??
          matches[0];

        if (!visibleTarget) return;

        visibleTarget.scrollIntoView({ behavior: 'smooth', block: 'center' });
        try {
          visibleTarget.focus({ preventScroll: true });
        } catch {
          visibleTarget.focus();
        }
        if (
          visibleTarget instanceof HTMLInputElement &&
          visibleTarget.type !== 'date' &&
          typeof visibleTarget.select === 'function'
        ) {
          try {
            visibleTarget.select();
          } catch {
            // Ignore selection errors on unsupported input types
          }
        }

        visibleTarget.classList.remove('huliot-field-jump-flash');
        void visibleTarget.offsetWidth;
        visibleTarget.classList.add('huliot-field-jump-flash');
        window.setTimeout(() => {
          visibleTarget.classList.remove('huliot-field-jump-flash');
        }, 1800);
      }, 90);
    },
    [selectedFormType]
  );

  const draftKey = selectedFormType
    ? `${selectedFormType}:${existingRecord?.dbId ?? 'new'}`
    : null;

  // Check for cloud auto-recovered draft when entering a form
  useEffect(() => {
    if (!draftKey || viewOnly) {
      setRecoverableDraft(null);
      return;
    }
    let active = true;
    productionStorage
      .getDraft(user.id, draftKey)
      .then((draft) => {
        if (!active) return;
        if (draft) setRecoverableDraft(draft);
        else setRecoverableDraft(null);
      })
      .catch(() => {
        // Ignore draft read failure
      });
    return () => {
      active = false;
    };
  }, [user.id, draftKey, viewOnly]);

  // Auto-save recovery draft to Supabase form_drafts on edits (debounced 1200ms)
  useEffect(() => {
    if (!isDirty || viewOnly || !draftKey || !selectedFormType || !preferences.autoSaveDrafts) {
      return;
    }
    const timer = window.setTimeout(() => {
      productionStorage
        .saveDraft(user.id, {
          key: draftKey,
          formType: selectedFormType,
          recordDbId: existingRecord?.dbId,
          applicationName,
          productionDate,
          shift,
          savedAt: new Date().toISOString(),
          data: formData,
        })
        .catch(() => {
          // Ignore silent draft autosave errors
        });
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [
    user.id,
    isDirty,
    viewOnly,
    draftKey,
    selectedFormType,
    existingRecord?.dbId,
    applicationName,
    productionDate,
    shift,
    formData,
    preferences.autoSaveDrafts,
  ]);

  // Warn browser tab close when unsaved edits exist
  useEffect(() => {
    if (!isDirty || viewOnly) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty, viewOnly]);

  const guardNavigation = (action: () => void) => {
    if (isDirty && !viewOnly && !savedRecord) {
      setPendingAction(() => action);
      setConfirmDiscardOpen(true);
    } else {
      action();
    }
  };

  const handleSelectFormType = (formType: FormTypeId) => {
    setSelectedFormType(formType);
    setApplicationName('');
    setProductionDate(todayStr);
    setShift(preferences.defaultShift);
    setFormData(createBlankFormData(formType));
    setErrors({});
    setLastValidatedStatus(null);
    setMasterActiveSide('front');
    setShowAllErrors(false);
    setIsDirty(false);
    setSavedRecord(null);
    setShowReview(false);
    setArchiveStatus('idle');
    setArchivedDoc(null);
    setArchiveError(null);
    setArchiveSkipReason(null);
    setArchiveRetryState(null);
  };

  const handleRecoverDraft = () => {
    if (!recoverableDraft) return;
    setApplicationName(recoverableDraft.applicationName);
    setProductionDate(recoverableDraft.productionDate);
    setShift(recoverableDraft.shift);
    setFormData(cloneFormData(recoverableDraft.data));
    setIsDirty(true);
    setRecoverableDraft(null);
  };

  const handleDismissDraft = () => {
    if (draftKey) {
      productionStorage.deleteDraft(user.id, draftKey).catch(() => {});
    }
    setRecoverableDraft(null);
  };

  const runPdfArchive = useCallback(
    async (record: ApplicationRecord, existingAttempt: PendingPdfArchiveAttempt | null) => {
      setArchiveStatus('archiving');
      setArchiveError(null);
      setArchiveSkipReason(null);

      const printedAt = new Date().toLocaleString([], {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });

      const result = await archiveRecordPdf({
        record,
        config,
        printedBy: user,
        printedAt,
        existingAttempt,
      });

      if (result.ok) {
        setArchiveStatus('archived');
        setArchivedDoc(result.document);
        setArchiveRetryState(null);
        setArchiveError(null);

        const nextDocs = [
          result.document,
          ...(record.archivedDocuments ?? []).filter((d) => d.id !== result.document.id),
        ].sort((a, b) => b.versionNo - a.versionNo);
        const updatedRecord: ApplicationRecord = {
          ...record,
          archivedDocuments: nextDocs,
        };
        setSavedRecord(updatedRecord);
        onSaved(updatedRecord);
      } else {
        setArchiveStatus('failed');
        setArchiveError(result.error);
        setArchiveRetryState(result.retryState);
      }
    },
    [config, user, onSaved]
  );

  const handleSave = async (targetStatus: RecordStatus) => {
    if (!selectedFormType || !canEditThisRecord) return;
    setSaveError(null);

    const validation = validateProductionForm({
      formType: selectedFormType,
      productionDate,
      shift,
      status: targetStatus,
      data: formData,
    });
    setErrors(validation);
    setLastValidatedStatus(targetStatus);
    setShowAllErrors(false);

    if (Object.keys(validation).length > 0) {
      setShowReview(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setIsSaving(true);
    try {
      const meta = FORM_DEFINITIONS[selectedFormType];
      const nowIso = new Date().toISOString();
      const recordId =
        existingRecord?.id ??
        (await productionStorage.generateNextApplicationId(selectedFormType, productionDate));

      const resolvedName =
        applicationName.trim() ||
        buildAutoApplicationName(selectedFormType, formData, productionDate);

      let signature: string | undefined;
      if (selectedFormType === 'extruder-master-combined') {
        signature =
          (formData as ExtruderMasterCombinedData).page2.signature.trim() || undefined;
      } else if (selectedFormType === 'extruder-master-p2') {
        signature = (formData as ExtruderPage2Data).signature.trim() || undefined;
      } else if (selectedFormType === 'belling-machine-report') {
        const b = formData as BellingMachineData;
        signature = (b.signature.trim() || b.operatorName.trim()) || undefined;
      } else if (selectedFormType === 'daily-rejection-report') {
        const r = formData as DailyRejectionData;
        signature = r.operatorSignature.trim() || undefined;
      }

      const recordToSave: ApplicationRecord = {
        dbId: existingRecord?.dbId,
        id: recordId,
        formType: selectedFormType,
        formName: meta.shortName,
        documentCode: meta.code,
        applicationName: resolvedName,
        productionDate,
        shift,
        createdAt: existingRecord?.createdAt ?? nowIso,
        updatedAt: nowIso,
        createdByUserId: existingRecord?.createdByUserId ?? user.id,
        createdByName: existingRecord?.createdByName ?? user.displayName,
        createdByRole: existingRecord?.createdByRole ?? user.role,
        status: targetStatus,
        signature,
        data: cloneFormData(formData),
        searchIndex: '',
      };

      const persisted = await productionStorage.saveRecord(recordToSave);
      if (draftKey) {
        await productionStorage.deleteDraft(user.id, draftKey).catch(() => {});
      }
      setIsDirty(false);
      setShowReview(false);
      setSavedRecord(persisted);
      onSaved(persisted);
      window.scrollTo({ top: 0, behavior: 'smooth' });

      // Automatically archive PDF whenever a record is successfully marked Completed
      if (targetStatus === 'completed') {
        const printGate = evaluateRecordPrintEligibility(
          persisted,
          config.requireBothPagesToPrintMaster
        );
        if (!printGate.allowed) {
          setArchiveStatus('skipped');
          setArchiveSkipReason(
            printGate.reason ||
              'PDF auto-archiving was skipped because duplex print eligibility requirements are not met.'
          );
        } else if (!canUserArchivePdfForRecord(user, persisted)) {
          setArchiveStatus('skipped');
          setArchiveSkipReason(
            'Your account does not have permission to archive a PDF for this record.'
          );
        } else {
          void runPdfArchive(persisted, null);
        }
      } else {
        setArchiveStatus('idle');
        setArchivedDoc(null);
        setArchiveError(null);
        setArchiveSkipReason(null);
        setArchiveRetryState(null);
      }
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? err.message
          : 'Unable to save production record to Supabase. Check your connection and permissions, then try again.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  // STEP 1: Form Type Selector (when creating a new form and none selected yet)
  if (!selectedFormType) {
    return (
      <div className="space-y-6 max-w-5xl">
        <div>
          <h1 className="text-2xl font-bold ink-primary tracking-tight">New Production Form</h1>
          <p className="text-sm sm:text-base ink-secondary mt-1">
            Step 1 of 3 — Select the production parameter sheet you want to fill out.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {FORM_LIST.map((form) => (
            <button
              key={form.id}
              type="button"
              onClick={() => handleSelectFormType(form.id)}
              className="text-left surface-card border border-theme hover:border-accent rounded-xl p-6 transition-all group flex flex-col justify-between gap-5"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-mono-num font-semibold text-accent">
                    {form.code} · {form.pageLabel}
                  </span>
                  <span className="text-xs ink-muted font-mono-num">
                    Rev. {form.version} · {form.lastUpdated}
                  </span>
                </div>
                <h2 className="text-lg font-semibold ink-primary group-hover:text-accent transition-colors">
                  {form.title}
                </h2>
                <p className="text-sm ink-secondary leading-relaxed">{form.description}</p>
              </div>

              <div className="pt-4 border-t border-theme flex items-center justify-between text-sm font-medium text-accent">
                <span>Start blank form</span>
                <FilePlus2 className="w-4 h-4" />
              </div>
            </button>
          ))}
        </div>

        <div className="surface-subtle border border-theme rounded-xl px-5 py-4 text-sm ink-secondary">
          <strong className="ink-primary">Front &amp; Back Duplex Printing:</strong> Extruder
          Production Parameters - Master combines Page 1 (Front) and Page 2 (Back) into one unified
          application — complete both sides to print. Daily Belling Machine Report and Daily
          Rejection Report operate independently.
        </div>
      </div>
    );
  }

  const meta = FORM_DEFINITIONS[selectedFormType];
  const completion = calculateFormCompletion(selectedFormType, productionDate, shift, formData);
  const errorCount = Object.keys(errors).length;

  const currentPrintCheck = evaluateRecordPrintEligibility(
    {
      formType: selectedFormType,
      productionDate,
      shift,
      data: formData,
    },
    config.requireBothPagesToPrintMaster
  );

  const buildCurrentPrintableSnapshot = (): ApplicationRecord => {
    const nowIso = new Date().toISOString();
    return {
      dbId: existingRecord?.dbId,
      id: existingRecord?.id ?? 'PREVIEW-UNSAVED',
      formType: selectedFormType,
      formName: meta.shortName,
      documentCode: meta.code,
      applicationName:
        applicationName.trim() ||
        buildAutoApplicationName(selectedFormType, formData, productionDate),
      productionDate,
      shift,
      createdAt: existingRecord?.createdAt ?? nowIso,
      updatedAt: nowIso,
      createdByUserId: existingRecord?.createdByUserId ?? user.id,
      createdByName: existingRecord?.createdByName ?? user.displayName,
      createdByRole: existingRecord?.createdByRole ?? user.role,
      status: existingRecord?.status ?? 'draft',
      data: formData,
      searchIndex: '',
      archivedDocuments: existingRecord?.archivedDocuments,
    };
  };

  // SAVED CONFIRMATION VIEW — Clearly separates Record Status vs PDF Archive Status
  if (savedRecord) {
    const savedPrintCheck = evaluateRecordPrintEligibility(
      savedRecord,
      config.requireBothPagesToPrintMaster
    );
    return (
      <div className="max-w-2xl mx-auto surface-card border border-theme rounded-xl p-6 sm:p-8 space-y-6">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h1 className="text-xl sm:text-2xl font-bold ink-primary">
              {savedRecord.status === 'completed'
                ? 'Production Application Completed'
                : 'Draft Saved to Cloud'}
            </h1>
            <p className="text-sm ink-secondary">
              {savedRecord.status === 'completed'
                ? 'Your production record has been saved to Supabase PostgreSQL.'
                : 'Your draft is stored in Supabase PostgreSQL. You can return to finish and submit it later.'}
            </p>
          </div>
        </div>

        {/* Record Metadata Summary */}
        <div className="surface-subtle border border-theme rounded-xl p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <span className="text-xs ink-muted block">Application Reference ID</span>
            <span className="font-bold font-mono-num text-base text-accent">{savedRecord.id}</span>
          </div>
          <div>
            <span className="text-xs ink-muted block">Record Status</span>
            <span
              className={`font-semibold ${
                savedRecord.status === 'completed'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-amber-700 dark:text-amber-400'
              }`}
            >
              {savedRecord.status === 'completed' ? 'Completed (Saved)' : 'Draft (Editable)'}
            </span>
          </div>
          <div className="sm:col-span-2">
            <span className="text-xs ink-muted block">Application Name</span>
            <span className="font-medium ink-primary">{savedRecord.applicationName}</span>
          </div>
          <div>
            <span className="text-xs ink-muted block">Form Type</span>
            <span className="ink-primary">{savedRecord.formName}</span>
          </div>
          <div>
            <span className="text-xs ink-muted block">Production Date &amp; Shift</span>
            <span className="font-mono-num ink-primary">
              {savedRecord.productionDate} · {savedRecord.shift}
            </span>
          </div>
        </div>

        {/* Distinct PDF Archive Status Panel (for Completed records) */}
        {savedRecord.status === 'completed' && (
          <div
            className={`rounded-xl border px-4 py-4 space-y-3 text-sm ${
              archiveStatus === 'archived'
                ? 'border-emerald-300 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30'
                : archiveStatus === 'failed'
                  ? 'border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/35'
                  : archiveStatus === 'skipped'
                    ? 'border-amber-300 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30'
                    : 'surface-subtle border-theme'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                {archiveStatus === 'archiving' ? (
                  <Loader2 className="w-4 h-4 text-accent animate-spin mt-0.5 shrink-0" />
                ) : archiveStatus === 'archived' ? (
                  <Archive className="w-4 h-4 text-emerald-700 dark:text-emerald-400 mt-0.5 shrink-0" />
                ) : archiveStatus === 'failed' ? (
                  <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 mt-0.5 shrink-0" />
                ) : (
                  <Lock className="w-4 h-4 text-amber-700 dark:text-amber-400 mt-0.5 shrink-0" />
                )}
                <div className="space-y-0.5">
                  <div className="font-semibold ink-primary">
                    {archiveStatus === 'archiving' && 'Archiving PDF to Private Storage...'}
                    {archiveStatus === 'archived' &&
                      archivedDoc &&
                      `PDF Archived Successfully (Version v${archivedDoc.versionNo})`}
                    {archiveStatus === 'failed' && 'PDF Archive Failed — Record Is Still Completed'}
                    {archiveStatus === 'skipped' && 'PDF Auto-Archive Skipped'}
                  </div>
                  <p className="text-xs ink-secondary leading-relaxed">
                    {archiveStatus === 'archiving' &&
                      'Generating the official A4 PDF with Huliot logo and uploading it to the private production-pdfs bucket.'}
                    {archiveStatus === 'archived' &&
                      archivedDoc &&
                      `${archivedDoc.fileName} (${formatFileSize(
                        archivedDoc.fileSizeBytes
                      )}) stored in private production-pdfs bucket. Authorized users can download it via short-lived signed URLs.`}
                    {archiveStatus === 'failed' &&
                      (archiveError ||
                        'The production record is safely marked Completed in the database, but PDF archiving could not finish. Retry below without creating duplicates.')}
                    {archiveStatus === 'skipped' && archiveSkipReason}
                  </p>
                </div>
              </div>
            </div>

            {archiveStatus === 'archived' && archivedDoc && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={downloadingArchive}
                  onClick={async () => {
                    setDownloadingArchive(true);
                    try {
                      await downloadArchivedPdf(archivedDoc);
                    } catch (err) {
                      setArchiveError(
                        err instanceof Error ? err.message : 'Unable to download archived PDF.'
                      );
                    } finally {
                      setDownloadingArchive(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold whitespace-nowrap disabled:opacity-60"
                >
                  {downloadingArchive ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  Download Archived PDF (v{archivedDoc.versionNo})
                </button>
              </div>
            )}

            {archiveStatus === 'failed' && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void runPdfArchive(savedRecord, archiveRetryState)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Retry PDF Archive
                </button>
              </div>
            )}
          </div>
        )}

        {!savedPrintCheck.allowed && (
          <div className="rounded-xl border border-amber-300 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/35 px-4 py-3 text-xs sm:text-sm text-amber-800 dark:text-amber-300">
            <strong>Printing Locked:</strong> {savedPrintCheck.reason}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="button"
            disabled={!savedPrintCheck.allowed}
            onClick={() => onPrintRecord(savedRecord)}
            className={`inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg text-sm font-medium whitespace-nowrap ${
              savedPrintCheck.allowed
                ? 'bg-accent'
                : 'surface-subtle border border-theme ink-muted cursor-not-allowed'
            }`}
          >
            {savedPrintCheck.allowed ? <Printer className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
            Print / Archive Preview
          </button>
          <button
            type="button"
            onClick={onNavigateSaved}
            className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg surface-card border border-theme hover:border-accent ink-primary text-sm font-medium whitespace-nowrap"
          >
            <FileText className="w-4 h-4" />
            View Saved Applications
          </button>
          {canCreate && (
            <button
              type="button"
              onClick={() => {
                setSavedRecord(null);
                setSelectedFormType(null);
                setArchiveStatus('idle');
                setArchivedDoc(null);
                setArchiveError(null);
                setArchiveRetryState(null);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg surface-subtle hover:bg-[var(--surface-hover)] ink-primary text-sm font-medium whitespace-nowrap"
            >
              <FilePlus2 className="w-4 h-4" />
              Create Another Form
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-10">
      {/* Top Action Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs ink-muted">
            <button
              type="button"
              onClick={() =>
                guardNavigation(() => {
                  if (!existingRecord) setSelectedFormType(null);
                  else onCancel();
                })
              }
              className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              {existingRecord ? 'Back to Records' : 'Change Form Type'}
            </button>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">{meta.code}</span>
            <span aria-hidden="true">·</span>
            <span>{meta.pageLabel}</span>
            {existingRecord && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num font-semibold ink-primary">{existingRecord.id}</span>
              </>
            )}
          </div>
          <h1 className="text-xl sm:text-2xl font-bold ink-primary tracking-tight">{meta.title}</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={!currentPrintCheck.allowed}
            title={currentPrintCheck.allowed ? 'Preview, Print & Archive PDF' : currentPrintCheck.reason}
            onClick={() => onPrintRecord(buildCurrentPrintableSnapshot())}
            className={`inline-flex items-center gap-2 px-3.5 py-2 min-h-[42px] rounded-lg border text-sm font-medium whitespace-nowrap ${
              currentPrintCheck.allowed
                ? 'surface-card border-theme hover:border-accent ink-primary'
                : 'surface-subtle border-theme ink-muted cursor-not-allowed'
            }`}
          >
            {currentPrintCheck.allowed ? (
              <Printer className="w-4 h-4" />
            ) : (
              <Lock className="w-4 h-4" />
            )}
            Print / PDF
          </button>

          {viewOnly && canEditThisRecord && (
            <button
              type="button"
              onClick={() => setViewOnly(false)}
              className="inline-flex items-center gap-2 px-4 py-2 min-h-[42px] rounded-lg bg-accent text-sm font-medium whitespace-nowrap"
            >
              <Edit3 className="w-4 h-4" />
              Edit Record
            </button>
          )}

          {!viewOnly && canEditThisRecord && (
            <>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => handleSave('draft')}
                className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[42px] rounded-lg surface-card border border-theme hover:border-accent ink-primary text-sm font-medium whitespace-nowrap"
              >
                <Save className="w-4 h-4" />
                Save Draft
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => setShowReview((prev) => !prev)}
                className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[42px] rounded-lg surface-subtle border border-theme hover:border-accent ink-primary text-sm font-medium whitespace-nowrap"
              >
                <ClipboardCheck className="w-4 h-4" />
                {showReview ? 'Back to Edit' : 'Review'}
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => handleSave('completed')}
                className="inline-flex items-center gap-2 px-4 py-2 min-h-[42px] rounded-lg bg-accent text-sm font-medium whitespace-nowrap"
              >
                <CheckCircle2 className="w-4 h-4" />
                {isSaving
                  ? 'Saving...'
                  : existingRecord
                    ? 'Complete & Archive PDF'
                    : 'Save & Archive PDF'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Role-Based Read-Only Notice for Operators Viewing Completed or Other Users' Records */}
      {existingRecord && !canEditThisRecord && (
        <div className="rounded-xl border border-theme surface-subtle px-4 py-3 text-xs sm:text-sm ink-secondary flex items-center gap-2.5">
          <Lock className="w-4 h-4 text-accent shrink-0" />
          <span>
            {user.role === 'Production Operator' && existingRecord.status === 'completed'
              ? 'Read-only: Completed records cannot be edited by Production Operators. Contact a Supervisor or Administrator if changes are required.'
              : user.role === 'Production Operator' && existingRecord.createdByUserId !== user.id
                ? 'Read-only: Production Operators can only edit their own Draft records.'
                : 'Read-only view: Your role permits viewing records and downloading authorized archived PDFs.'}
          </span>
        </div>
      )}

      {/* Auto-recovery Draft Banner */}
      {recoverableDraft && !viewOnly && (
        <div className="surface-card border border-accent rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-sm">
            <span className="font-semibold ink-primary">Unsaved cloud draft found</span>
            <span className="ink-secondary">
              {' '}
              from {new Date(recoverableDraft.savedAt).toLocaleString()}. Would you like to restore
              your entered readings?
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleRecoverDraft}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-accent whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restore Draft
            </button>
            <button
              type="button"
              onClick={handleDismissDraft}
              className="px-3 py-2 text-xs font-medium rounded-lg surface-subtle ink-secondary hover:ink-primary whitespace-nowrap"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Validation Error Summary — Clickable Jump-to-Field Navigation */}
      {errorCount > 0 && (() => {
        const errorEntries = Object.entries(errors);
        const visibleEntries = showAllErrors ? errorEntries : errorEntries.slice(0, 6);
        const remainingCount = errorEntries.length - visibleEntries.length;

        return (
          <div
            role="alert"
            className="rounded-xl border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/35 px-4 py-3.5 text-sm text-red-900 dark:text-red-200 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold">
                <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                <span>
                  Please fix {errorCount} highlighted {errorCount === 1 ? 'field' : 'fields'} before
                  saving:
                </span>
              </div>
              <span className="text-xs text-red-700 dark:text-red-300">
                Click any item to jump straight to that box
              </span>
            </div>

            <div className="space-y-1.5">
              {visibleEntries.map(([errorKey, msg]) => {
                const sideTarget =
                  selectedFormType === 'extruder-master-combined'
                    ? getErrorSideForMaster(errorKey)
                    : 'either';
                const sideLabel =
                  sideTarget === 'front'
                    ? 'Front (Page 1)'
                    : sideTarget === 'back'
                      ? 'Back (Page 2)'
                      : null;

                return (
                  <button
                    key={errorKey}
                    type="button"
                    onClick={() =>
                      handleJumpToField(
                        errorKey,
                        sideTarget === 'either' ? undefined : sideTarget
                      )
                    }
                    className="w-full text-left flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-white/80 dark:bg-red-950/55 border border-red-200 dark:border-red-800/80 hover:border-red-500 dark:hover:border-red-500 hover:bg-white dark:hover:bg-red-950/80 transition-colors group"
                  >
                    <span className="text-xs sm:text-sm text-red-900 dark:text-red-100 leading-snug">
                      {sideLabel && (
                        <strong className="font-semibold text-red-700 dark:text-red-300 mr-1.5">
                          [{sideLabel}]
                        </strong>
                      )}
                      {msg}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 dark:text-red-300 group-hover:underline whitespace-nowrap shrink-0">
                      Go to field
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </span>
                  </button>
                );
              })}
            </div>

            {remainingCount > 0 && (
              <button
                type="button"
                onClick={() => setShowAllErrors(true)}
                className="text-xs font-semibold text-red-700 dark:text-red-300 hover:underline"
              >
                Show {remainingCount} more {remainingCount === 1 ? 'issue' : 'issues'}
              </button>
            )}
          </div>
        );
      })()}

      {/* Storage Error */}
      {saveError && (
        <div
          role="alert"
          className="rounded-xl border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/35 px-4 py-3 text-sm text-red-800 dark:text-red-300"
        >
          {saveError}
        </div>
      )}

      {/* Application Name & Completion Bar */}
      <div className="surface-card border border-theme rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="flex-1">
          <label htmlFor="app-title-input" className="block text-sm font-medium ink-primary mb-1.5">
            Application Name / Run Title{' '}
            <span className="ink-muted text-xs font-normal">
              (Optional — auto-generated from Pipe &amp; Line if left blank)
            </span>
          </label>
          <input
            id="app-title-input"
            type="text"
            placeholder={buildAutoApplicationName(selectedFormType, formData, productionDate)}
            value={applicationName}
            disabled={viewOnly}
            onChange={(e) => {
              setApplicationName(e.target.value);
              setIsDirty(true);
            }}
            className="huliot-input w-full min-h-[42px] px-3.5 py-2 text-sm sm:text-base"
          />
        </div>

        <div className="lg:w-64 space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="ink-secondary font-medium">Completion Progress</span>
            <span className="font-mono-num font-semibold ink-primary">{completion.percent}%</span>
          </div>
          <div className="h-2 rounded-full surface-subtle overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${completion.percent}%`,
                backgroundColor: 'var(--accent)',
              }}
            />
          </div>
        </div>
      </div>

      {/* Review Summary Panel OR Full Form */}
      {showReview ? (
        <div className="surface-card border border-theme rounded-xl p-6 space-y-5">
          <div className="border-b border-theme pb-3 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold ink-primary">Review Before Saving</h2>
              <p className="text-sm ink-muted">
                Verify key production run details before saving to Supabase. Marking as Completed
                automatically archives the official PDF in private storage.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowReview(false)}
              className="px-3.5 py-2 text-sm font-medium rounded-lg surface-subtle ink-primary hover:bg-[var(--surface-hover)]"
            >
              Return to Form
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
            <div className="surface-subtle rounded-lg p-3.5 border border-theme">
              <span className="text-xs ink-muted block">Form Type</span>
              <span className="font-semibold ink-primary">{meta.shortName}</span>
            </div>
            <div className="surface-subtle rounded-lg p-3.5 border border-theme">
              <span className="text-xs ink-muted block">Production Date</span>
              <span className="font-semibold font-mono-num ink-primary">
                {productionDate || 'Not set'}
              </span>
            </div>
            <div className="surface-subtle rounded-lg p-3.5 border border-theme">
              <span className="text-xs ink-muted block">Shift</span>
              <span className="font-semibold ink-primary">{shift || 'Not selected'}</span>
            </div>
            <div className="surface-subtle rounded-lg p-3.5 border border-theme">
              <span className="text-xs ink-muted block">Filled Progress</span>
              <span className="font-semibold font-mono-num ink-primary">
                {completion.filled} / {completion.total} ({completion.percent}%)
              </span>
            </div>
          </div>

          {selectedFormType === 'extruder-master-combined' ? (
            <div className="text-sm space-y-2 ink-secondary">
              <p>
                <strong className="ink-primary">Front Side (Page 1):</strong> Pipe{' '}
                {(formData as ExtruderMasterCombinedData).page1.pipeDescription || '—'} · Line{' '}
                {(formData as ExtruderMasterCombinedData).page1.productionLineNo || '—'} · Haul-off{' '}
                <span className="font-mono-num">
                  {(formData as ExtruderMasterCombinedData).page1.haulOffSpeed || '—'} m/min
                </span>{' '}
                · Capacity{' '}
                <span className="font-mono-num">
                  {(formData as ExtruderMasterCombinedData).page1.lineCapacity || '—'} Kg/hr
                </span>
              </p>
              <p>
                <strong className="ink-primary">Back Side (Page 2):</strong> Sign-off{' '}
                {(formData as ExtruderMasterCombinedData).page2.signature || 'Not entered'} · Date{' '}
                <span className="font-mono-num">
                  {(formData as ExtruderMasterCombinedData).page2.signatureDate || '—'}
                </span>
              </p>
              <p>
                <strong className="ink-primary">2-Sided Print Readiness:</strong>{' '}
                {currentPrintCheck.allowed
                  ? 'Both Front & Back sides are ready for duplex A4 printing and PDF archival.'
                  : currentPrintCheck.reason}
              </p>
            </div>
          ) : selectedFormType === 'extruder-master-p1' ? (
            <div className="text-sm space-y-2 ink-secondary">
              <p>
                <strong className="ink-primary">Pipe Description:</strong>{' '}
                {(formData as ExtruderPage1Data).pipeDescription || '—'}
              </p>
              <p>
                <strong className="ink-primary">Production Line No.:</strong>{' '}
                {(formData as ExtruderPage1Data).productionLineNo || '—'}
              </p>
              <p>
                <strong className="ink-primary">Line Parameters:</strong> Haul-off{' '}
                <span className="font-mono-num">
                  {(formData as ExtruderPage1Data).haulOffSpeed || '—'} m/min
                </span>{' '}
                · Product Mass{' '}
                <span className="font-mono-num">
                  {(formData as ExtruderPage1Data).productMass || '—'} gm/m
                </span>{' '}
                · Line Capacity{' '}
                <span className="font-mono-num">
                  {(formData as ExtruderPage1Data).lineCapacity || '—'} Kg/hr
                </span>
              </p>
            </div>
          ) : selectedFormType === 'extruder-master-p2' ? (
            <div className="text-sm space-y-2 ink-secondary">
              <p>
                <strong className="ink-primary">Production Line No.:</strong>{' '}
                {(formData as ExtruderPage2Data).productionLineNo || '—'}
              </p>
              <p>
                <strong className="ink-primary">Pipe Description:</strong>{' '}
                {(formData as ExtruderPage2Data).pipeDescription || '—'}
              </p>
              <p>
                <strong className="ink-primary">Sign-off Signature:</strong>{' '}
                {(formData as ExtruderPage2Data).signature || 'Not entered'} · Date:{' '}
                <span className="font-mono-num">
                  {(formData as ExtruderPage2Data).signatureDate || '—'}
                </span>
              </p>
            </div>
          ) : selectedFormType === 'belling-machine-report' ? (
            <div className="text-sm space-y-2 ink-secondary">
              <p>
                <strong className="ink-primary">Product Details:</strong>{' '}
                {(formData as BellingMachineData).productDetails || '—'}
              </p>
              <p>
                <strong className="ink-primary">Heating &amp; Socket Setup:</strong> Heating Time{' '}
                <span className="font-mono-num">
                  {(formData as BellingMachineData).heatingTimeSec || '—'} Sec
                </span>{' '}
                · Mandrel:{' '}
                {(formData as BellingMachineData).mandrelSelection || 'Not selected'} · Blowing
                Time:{' '}
                <span className="font-mono-num">
                  {(formData as BellingMachineData).blowingTimeSec || '—'} sec
                </span>
              </p>
              <p>
                <strong className="ink-primary">Operator / Signature:</strong>{' '}
                {(formData as BellingMachineData).operatorName ||
                  (formData as BellingMachineData).signature ||
                  'Not entered'}
              </p>
            </div>
          ) : (
            <div className="text-sm space-y-2 ink-secondary">
              <p>
                <strong className="ink-primary">Line &amp; Product:</strong>{' '}
                {(formData as DailyRejectionData).line || '—'} ·{' '}
                {(formData as DailyRejectionData).productDetails || '—'}
              </p>
              <p>
                <strong className="ink-primary">Total Calculated Rejection Weight:</strong>{' '}
                <span className="font-mono-num font-semibold text-accent">
                  {(formData as DailyRejectionData).rows
                    .reduce((sum, r) => {
                      const n = parseFloat(r.weightKg);
                      return sum + (Number.isFinite(n) && n >= 0 ? n : 0);
                    }, 0)
                    .toFixed(2)}{' '}
                  Kg
                </span>
              </p>
              <p>
                <strong className="ink-primary">Signatures:</strong> Operator:{' '}
                {(formData as DailyRejectionData).operatorSignature || 'Not entered'} · Production
                Manager: {(formData as DailyRejectionData).productionManagerSignature || '—'}
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-theme">
            <button
              type="button"
              disabled={isSaving}
              onClick={() => handleSave('draft')}
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg surface-card border border-theme ink-primary text-sm font-medium"
            >
              <Save className="w-4 h-4" />
              Save as Draft
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={() => handleSave('completed')}
              className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-lg bg-accent text-sm font-semibold"
            >
              <CheckCircle2 className="w-4 h-4" />
              {isSaving ? 'Saving...' : 'Confirm, Complete & Archive PDF'}
            </button>
          </div>
        </div>
      ) : selectedFormType === 'extruder-master-combined' ? (
        <ExtruderMasterCombinedForm
          data={formData as ExtruderMasterCombinedData}
          productionDate={productionDate}
          shift={shift}
          errors={errors}
          readOnly={viewOnly}
          requireBothToPrint={config.requireBothPagesToPrintMaster}
          activeSide={masterActiveSide}
          onChangeSide={setMasterActiveSide}
          forceShowAllGroupsToken={page2ShowAllToken}
          onJumpToField={handleJumpToField}
          onChangeData={(next) => {
            setFormData(next);
            setIsDirty(true);
          }}
          onChangeDate={(d) => {
            setProductionDate(d);
            setIsDirty(true);
          }}
          onChangeShift={(s) => {
            setShift(s);
            setIsDirty(true);
          }}
          onRequestPrint={() => onPrintRecord(buildCurrentPrintableSnapshot())}
        />
      ) : selectedFormType === 'extruder-master-p1' ? (
        <ExtruderPage1Form
          data={formData as ExtruderPage1Data}
          productionDate={productionDate}
          shift={shift}
          errors={errors}
          readOnly={viewOnly}
          onChangeData={(next) => {
            setFormData(next);
            setIsDirty(true);
          }}
          onChangeDate={(d) => {
            setProductionDate(d);
            setIsDirty(true);
          }}
          onChangeShift={(s) => {
            setShift(s);
            setIsDirty(true);
          }}
        />
      ) : selectedFormType === 'extruder-master-p2' ? (
        <ExtruderPage2Form
          data={formData as ExtruderPage2Data}
          productionDate={productionDate}
          shift={shift}
          errors={errors}
          readOnly={viewOnly}
          forceShowAllGroupsToken={page2ShowAllToken}
          onChangeData={(next) => {
            setFormData(next);
            setIsDirty(true);
          }}
          onChangeDate={(d) => {
            setProductionDate(d);
            setIsDirty(true);
          }}
          onChangeShift={(s) => {
            setShift(s);
            setIsDirty(true);
          }}
        />
      ) : selectedFormType === 'belling-machine-report' ? (
        <BellingMachineForm
          data={formData as BellingMachineData}
          productionDate={productionDate}
          shift={shift}
          errors={errors}
          readOnly={viewOnly}
          onChangeData={(next) => {
            setFormData(next);
            setIsDirty(true);
          }}
          onChangeDate={(d) => {
            setProductionDate(d);
            setIsDirty(true);
          }}
          onChangeShift={(s) => {
            setShift(s);
            setIsDirty(true);
          }}
        />
      ) : (
        <DailyRejectionForm
          data={formData as DailyRejectionData}
          productionDate={productionDate}
          shift={shift}
          errors={errors}
          readOnly={viewOnly}
          onChangeData={(next) => {
            setFormData(next);
            setIsDirty(true);
          }}
          onChangeDate={(d) => {
            setProductionDate(d);
            setIsDirty(true);
          }}
          onChangeShift={(s) => {
            setShift(s);
            setIsDirty(true);
          }}
        />
      )}

      {/* Bottom Save Bar */}
      {!viewOnly && canEditThisRecord && !showReview && (
        <div className="surface-card border border-theme rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs sm:text-sm ink-muted">
            {isDirty
              ? 'You have unsaved changes. Save as Draft to keep editing later, or Complete to finalize and archive the PDF.'
              : 'All changes up to date.'}
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => guardNavigation(onCancel)}
              className="px-4 py-2.5 min-h-[44px] rounded-lg surface-subtle ink-secondary hover:ink-primary text-sm font-medium whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={() => handleSave('draft')}
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg surface-card border border-theme hover:border-accent ink-primary text-sm font-medium whitespace-nowrap"
            >
              <Save className="w-4 h-4" />
              Save Draft
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={() => handleSave('completed')}
              className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-lg bg-accent text-sm font-semibold whitespace-nowrap"
            >
              <CheckCircle2 className="w-4 h-4" />
              {isSaving
                ? 'Saving...'
                : existingRecord
                  ? 'Complete & Archive PDF'
                  : 'Save & Archive PDF'}
            </button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmDiscardOpen}
        title="Discard unsaved changes?"
        message="You have entered readings that have not been saved yet. If you leave now, unsaved changes may be discarded unless recovered from your cloud draft."
        confirmLabel="Leave Without Saving"
        cancelLabel="Stay on Form"
        destructive
        onCancel={() => {
          setConfirmDiscardOpen(false);
          setPendingAction(null);
        }}
        onConfirm={() => {
          setConfirmDiscardOpen(false);
          setIsDirty(false);
          const fn = pendingAction;
          setPendingAction(null);
          fn?.();
        }}
      />
    </div>
  );
};
