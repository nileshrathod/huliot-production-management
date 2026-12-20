import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Archive,
  CheckCircle2,
  Download,
  FileDown,
  Loader2,
  Printer,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { useAppConfig } from '../../context/AppConfigContext';
import {
  PendingPdfArchiveAttempt,
  archiveRecordPdf,
  deleteArchivedPdf,
  downloadArchivedPdf,
  formatFileSize,
} from '../../services/pdfArchive';
import { downloadRecordAsPdf } from '../../services/pdfExporter';
import {
  buildPrintableHtmlDocument,
  buildPrintableSheetsHtml,
} from '../../services/printEngine';
import { ApplicationRecord, ArchivedPdfDocument, UserProfile } from '../../types/production';
import { ConfirmDialog } from '../common/ConfirmDialog';

interface PrintPreviewModalProps {
  record: ApplicationRecord | null;
  printedBy: UserProfile;
  canArchive: boolean;
  canDeleteArchive: boolean;
  onArchivedDocument?: (recordDbId: string, doc: ArchivedPdfDocument) => void;
  onDeletedDocument?: (recordDbId: string, docId: string) => void;
  onClose: () => void;
}

export const PrintPreviewModal: React.FC<PrintPreviewModalProps> = ({
  record,
  printedBy,
  canArchive,
  canDeleteArchive,
  onArchivedDocument,
  onDeletedDocument,
  onClose,
}) => {
  const { config } = useAppConfig();
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  // Cloud PDF archival state
  const [archivedDocs, setArchivedDocs] = useState<ArchivedPdfDocument[]>([]);
  const [archiving, setArchiving] = useState(false);
  const [archiveError, setArchiveError] = useState<string | null>(null);
  const [pendingRetry, setPendingRetry] = useState<PendingPdfArchiveAttempt | null>(null);
  const [downloadingDocId, setDownloadingDocId] = useState<string | null>(null);
  const [deleteDocTarget, setDeleteDocTarget] = useState<ArchivedPdfDocument | null>(null);
  const [deletingDoc, setDeletingDoc] = useState(false);
  const [showAllVersions, setShowAllVersions] = useState(false);

  const printedTimestamp = useMemo(() => {
    if (!record) return '';
    return new Date().toLocaleString([], {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  }, [record]);

  useEffect(() => {
    if (!record) return;
    setStatusNotice(null);
    setArchiveError(null);
    setPendingRetry(null);
    setShowAllVersions(false);
    setArchivedDocs(record.archivedDocuments ?? []);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [record, onClose]);

  const printableHtml = useMemo(() => {
    if (!record) return '';
    return buildPrintableHtmlDocument({
      record,
      config,
      printedBy,
      printedAt: printedTimestamp,
    });
  }, [record, config, printedBy, printedTimestamp]);

  const nativeSheets = useMemo(() => {
    if (!record) return null;
    return buildPrintableSheetsHtml({
      record,
      config,
      printedBy,
      printedAt: printedTimestamp,
    });
  }, [record, config, printedBy, printedTimestamp]);

  if (!record || !nativeSheets) return null;

  const handleDownloadPdf = () => {
    setStatusNotice(null);
    setDownloadingPdf(true);
    try {
      downloadRecordAsPdf({
        record,
        config,
        printedBy,
        printedAt: printedTimestamp,
      });
      setStatusNotice(
        `Saved ${record.id}_${record.formType}.pdf with the official Huliot logo and branded footer.`
      );
    } catch {
      setStatusNotice(
        'Could not generate the PDF automatically. You can still use Print or Download Sheet (.html).'
      );
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleArchivePdf = async (isRetry = false) => {
    if (!record.dbId || !canArchive) return;
    setArchiving(true);
    setArchiveError(null);
    setStatusNotice(null);
    try {
      const result = await archiveRecordPdf({
        record,
        config,
        printedBy,
        printedAt: printedTimestamp,
        existingAttempt: isRetry ? pendingRetry : null,
      });
      if (result.ok) {
        setPendingRetry(null);
        setArchivedDocs((prev) => {
          const withoutDup = prev.filter((d) => d.id !== result.document.id);
          return [result.document, ...withoutDup].sort((a, b) => b.versionNo - a.versionNo);
        });
        setStatusNotice(
          `Archived PDF version v${result.document.versionNo} (${formatFileSize(
            result.document.fileSizeBytes
          )}) into private Supabase Storage.`
        );
        onArchivedDocument?.(record.dbId, result.document);
      } else {
        setArchiveError(result.error);
        setPendingRetry(result.retryState);
      }
    } finally {
      setArchiving(false);
    }
  };

  const handleDownloadArchivedDoc = async (doc: ArchivedPdfDocument) => {
    setDownloadingDocId(doc.id);
    setArchiveError(null);
    try {
      await downloadArchivedPdf(doc);
      setStatusNotice(`Downloaded archived PDF v${doc.versionNo} (${doc.fileName}).`);
    } catch (err) {
      setArchiveError(
        err instanceof Error ? err.message : 'Unable to download archived PDF.'
      );
    } finally {
      setDownloadingDocId(null);
    }
  };

  const handleConfirmDeleteDoc = async () => {
    if (!deleteDocTarget || !record.dbId) return;
    setDeletingDoc(true);
    setArchiveError(null);
    try {
      await deleteArchivedPdf(deleteDocTarget);
      const removedId = deleteDocTarget.id;
      const removedVersion = deleteDocTarget.versionNo;
      setArchivedDocs((prev) => prev.filter((d) => d.id !== removedId));
      setStatusNotice(`Removed archived PDF v${removedVersion} from private storage.`);
      onDeletedDocument?.(record.dbId, removedId);
    } catch (err) {
      setArchiveError(
        err instanceof Error ? err.message : 'Failed to delete archived PDF.'
      );
    } finally {
      setDeletingDoc(false);
      setDeleteDocTarget(null);
    }
  };

  const handleTriggerPrint = () => {
    setStatusNotice(null);
    try {
      window.print();
    } catch {
      try {
        const frame = iframeRef.current;
        if (frame && frame.contentWindow) {
          frame.contentWindow.focus();
          frame.contentWindow.print();
          return;
        }
      } catch {
        // Handled below
      }
      setStatusNotice(
        'Your browser restricted direct printing inside this embedded preview. Click "Save PDF" to download and print the exact A4 report.'
      );
    }
  };

  const handleDownloadHtml = () => {
    setStatusNotice(null);
    const blob = new Blob([printableHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${record.id}-${record.formType}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setStatusNotice(`Downloaded standalone printable sheet ${record.id}-${record.formType}.html.`);
  };

  const isTwoSided = record.formType === 'extruder-master-combined';
  const latestArchived = archivedDocs[0] ?? null;

  return (
    <>
      {/* Interactive Preview Modal (hidden automatically during @media print) */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="print-preview-title"
        className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[2px] flex flex-col p-3 sm:p-6 no-print"
      >
        <div className="surface-card border border-theme rounded-2xl shadow-2xl flex flex-col w-full max-w-6xl mx-auto h-full max-h-[92vh] overflow-hidden">
          {/* Preview Toolbar */}
          <div className="px-4 sm:px-6 py-3.5 border-b border-theme flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h2
                id="print-preview-title"
                className="text-base sm:text-lg font-bold ink-primary truncate"
              >
                Print Preview — {record.id}
              </h2>
              <p className="text-xs ink-muted truncate">
                {isTwoSided
                  ? 'Two-sided A4 output (Side 1: Page 1 Front · Side 2: Page 2 Back) · '
                  : 'Single-page A4 output · '}
                Printed by {printedBy.displayName} (@{printedBy.username})
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {record.dbId && canArchive && (
                <button
                  type="button"
                  disabled={archiving}
                  onClick={() => void handleArchivePdf(false)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg surface-subtle border border-theme hover:border-accent ink-primary text-xs sm:text-sm font-semibold whitespace-nowrap disabled:opacity-60"
                >
                  {archiving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Archive className="w-4 h-4 text-accent" />
                  )}
                  {archiving
                    ? 'Archiving...'
                    : latestArchived
                      ? 'Archive New Version'
                      : 'Archive PDF'}
                </button>
              )}
              <button
                type="button"
                onClick={handleDownloadHtml}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg surface-subtle border border-theme hover:border-accent ink-primary text-xs sm:text-sm font-medium whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                HTML Sheet
              </button>
              <button
                type="button"
                disabled={downloadingPdf}
                onClick={handleDownloadPdf}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg surface-card border border-accent text-accent hover:bg-accent-soft text-xs sm:text-sm font-semibold whitespace-nowrap"
              >
                <FileDown className="w-4 h-4" />
                {downloadingPdf ? 'Generating PDF...' : 'Save PDF'}
              </button>
              <button
                type="button"
                onClick={handleTriggerPrint}
                className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-lg bg-accent text-xs sm:text-sm font-semibold whitespace-nowrap"
              >
                <Printer className="w-4 h-4" />
                Print Report
              </button>
              <button
                type="button"
                aria-label="Close print preview"
                onClick={onClose}
                className="p-2 min-h-[40px] min-w-[40px] rounded-lg surface-subtle ink-secondary hover:ink-primary flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Private PDF Archive Status Bar (for persisted records) */}
          {record.dbId && (
            <div className="px-4 sm:px-6 py-2.5 surface-subtle border-b border-theme text-xs space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {latestArchived ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span className="ink-primary font-medium truncate">
                        Private Archive: <strong>v{latestArchived.versionNo}</strong> saved{' '}
                        {new Date(latestArchived.generatedAt).toLocaleString([], {
                          month: 'short',
                          day: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        by {latestArchived.generatedByName} ({formatFileSize(latestArchived.fileSizeBytes)})
                      </span>
                    </>
                  ) : (
                    <>
                      <Archive className="w-4 h-4 ink-muted shrink-0" />
                      <span className="ink-secondary">
                        {record.status === 'completed'
                          ? 'Record is Completed, but no PDF is archived in private storage yet.'
                          : 'No archived PDF version stored for this draft yet.'}
                      </span>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {latestArchived && (
                    <button
                      type="button"
                      disabled={downloadingDocId === latestArchived.id}
                      onClick={() => void handleDownloadArchivedDoc(latestArchived)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md surface-card border border-theme hover:border-accent ink-primary font-semibold whitespace-nowrap disabled:opacity-60"
                    >
                      {downloadingDocId === latestArchived.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Download className="w-3.5 h-3.5 text-accent" />
                      )}
                      Download v{latestArchived.versionNo}
                    </button>
                  )}
                  {archivedDocs.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setShowAllVersions((prev) => !prev)}
                      className="text-accent font-semibold hover:underline whitespace-nowrap"
                    >
                      {showAllVersions
                        ? 'Hide versions'
                        : `All versions (${archivedDocs.length})`}
                    </button>
                  )}
                  {latestArchived && canDeleteArchive && !showAllVersions && (
                    <button
                      type="button"
                      onClick={() => setDeleteDocTarget(latestArchived)}
                      title={`Delete archived PDF v${latestArchived.versionNo}`}
                      className="p-1.5 rounded-md text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {showAllVersions && archivedDocs.length > 0 && (
                <div className="border-t border-theme pt-2 space-y-1.5 max-h-36 overflow-y-auto">
                  {archivedDocs.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg surface-card border border-theme"
                    >
                      <div className="min-w-0 truncate ink-secondary">
                        <strong className="font-mono-num ink-primary">v{doc.versionNo}</strong> ·{' '}
                        <span className="font-mono-num">{doc.fileName}</span> ·{' '}
                        {formatFileSize(doc.fileSizeBytes)} · {doc.generatedByName} ·{' '}
                        {new Date(doc.generatedAt).toLocaleString()}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={downloadingDocId === doc.id}
                          onClick={() => void handleDownloadArchivedDoc(doc)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded surface-subtle hover:border-accent border border-theme ink-primary font-medium"
                        >
                          <Download className="w-3 h-3" />
                          Download
                        </button>
                        {canDeleteArchive && (
                          <button
                            type="button"
                            onClick={() => setDeleteDocTarget(doc)}
                            title={`Delete v${doc.versionNo}`}
                            className="p-1 rounded text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Safe Retry Banner if Archive Failed */}
          {archiveError && (
            <div
              role="alert"
              className="px-5 py-2.5 bg-red-50 dark:bg-red-950/45 border-b border-red-200 dark:border-red-900 text-xs sm:text-sm text-red-800 dark:text-red-200 flex flex-wrap items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2 min-w-0">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-600 dark:text-red-400" />
                <span>{archiveError}</span>
              </div>
              {pendingRetry && canArchive && (
                <button
                  type="button"
                  disabled={archiving}
                  onClick={() => void handleArchivePdf(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${archiving ? 'animate-spin' : ''}`} />
                  Retry PDF Archive
                </button>
              )}
            </div>
          )}

          {statusNotice && (
            <div className="px-5 py-2.5 bg-accent-soft border-b border-theme text-xs sm:text-sm ink-primary">
              {statusNotice}
            </div>
          )}

          {/* Live Iframe Preview of Exact Printed A4 Document */}
          <div className="flex-1 bg-[#d8e0db] dark:bg-[#0e1612] overflow-hidden">
            <iframe
              ref={iframeRef}
              title="Huliot Printable Document Preview"
              srcDoc={printableHtml}
              className="w-full h-full border-0"
            />
          </div>
        </div>
      </div>

      {/* Dedicated Top-Level Native Print Mount (shown ONLY during @media print) */}
      <div
        id="huliot-native-print-area"
        className={`print-only huliot-print-surface ${
          nativeSheets.isLandscapeOnly ? 'huliot-print-landscape' : ''
        }`}
        dangerouslySetInnerHTML={{ __html: nativeSheets.sheetsHtml }}
      />

      <ConfirmDialog
        open={Boolean(deleteDocTarget)}
        title="Delete archived PDF version?"
        message={
          deleteDocTarget
            ? `Permanently delete archived PDF version v${deleteDocTarget.versionNo} (${deleteDocTarget.fileName}) from private storage? The underlying production record will remain intact.`
            : ''
        }
        confirmLabel={deletingDoc ? 'Deleting...' : 'Delete Archived PDF'}
        cancelLabel="Cancel"
        destructive
        onCancel={() => !deletingDoc && setDeleteDocTarget(null)}
        onConfirm={() => void handleConfirmDeleteDoc()}
      />
    </>
  );
};
