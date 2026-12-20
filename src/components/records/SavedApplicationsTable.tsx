import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Edit3,
  Eye,
  FilePlus2,
  FilterX,
  Lock,
  Printer,
  Search,
  Trash2,
} from 'lucide-react';
import { useAppConfig } from '../../context/AppConfigContext';
import { useTheme } from '../../context/ThemeContext';
import { ALL_FORM_DEFINITIONS_LIST } from '../../forms/formRegistry';
import { evaluateRecordPrintEligibility } from '../../forms/validation';
import { canUserEditRecord } from '../../services/auth';
import { exportRecordsToCsv } from '../../services/storage';
import {
  ApplicationRecord,
  ArchivedPdfDocument,
  FormTypeId,
  RecordStatus,
  SortDirection,
  SortField,
  TableFilterState,
  UserProfile,
} from '../../types/production';
import { ConfirmDialog } from '../common/ConfirmDialog';

interface SavedApplicationsTableProps {
  currentUser: UserProfile;
  records: ApplicationRecord[];
  loading: boolean;
  canCreate: boolean;
  canDelete: boolean;
  autoFocusSearch?: boolean;
  headingTitle?: string;
  headingSubtitle?: string;
  onView: (record: ApplicationRecord) => void;
  onEdit: (record: ApplicationRecord) => void;
  onDuplicate: (record: ApplicationRecord) => void;
  onPrint: (record: ApplicationRecord) => void;
  onDownloadArchivedPdf: (doc: ArchivedPdfDocument) => void;
  onDelete: (record: ApplicationRecord) => void;
  onCreateNew: () => void;
}

const INITIAL_FILTERS: TableFilterState = {
  search: '',
  formType: 'all',
  status: 'all',
  dateFrom: '',
  dateTo: '',
  shift: 'all',
};

export const SavedApplicationsTable: React.FC<SavedApplicationsTableProps> = ({
  currentUser,
  records,
  loading,
  canCreate,
  canDelete,
  autoFocusSearch = false,
  headingTitle = 'Saved Applications',
  headingSubtitle,
  onView,
  onEdit,
  onDuplicate,
  onPrint,
  onDownloadArchivedPdf,
  onDelete,
  onCreateNew,
}) => {
  const effectiveSubtitle =
    headingSubtitle ??
    (currentUser.role === 'Production Operator'
      ? 'Search, filter, view, edit your Draft records, print, or download your own archived PDFs.'
      : 'Search, filter, sort, view, edit, print, download archived PDFs, or export factory production records.');
  const { config } = useAppConfig();
  const { preferences } = useTheme();
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [filters, setFilters] = useState<TableFilterState>(INITIAL_FILTERS);
  const [sortField, setSortField] = useState<SortField>('updatedAt');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');
  const [pageSize, setPageSize] = useState<number>(preferences.defaultPageSize);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [deleteTarget, setDeleteTarget] = useState<ApplicationRecord | null>(null);

  useEffect(() => {
    setPageSize(preferences.defaultPageSize);
  }, [preferences.defaultPageSize]);

  useEffect(() => {
    if (autoFocusSearch && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [autoFocusSearch]);

  const hasActiveFilters =
    filters.search.trim() !== '' ||
    filters.formType !== 'all' ||
    filters.status !== 'all' ||
    filters.shift !== 'all' ||
    filters.dateFrom !== '' ||
    filters.dateTo !== '';

  const filteredAndSorted = useMemo(() => {
    const query = filters.search.trim().toLowerCase();
    const terms = query ? query.split(/\s+/).filter(Boolean) : [];

    const filtered = records.filter((rec) => {
      if (filters.formType !== 'all' && rec.formType !== filters.formType) return false;
      if (filters.status !== 'all' && rec.status !== filters.status) return false;
      if (filters.shift !== 'all' && rec.shift !== filters.shift) return false;
      if (filters.dateFrom && rec.productionDate < filters.dateFrom) return false;
      if (filters.dateTo && rec.productionDate > filters.dateTo) return false;

      if (terms.length > 0) {
        const haystack =
          rec.searchIndex ||
          `${rec.id} ${rec.applicationName} ${rec.formName} ${rec.productionDate} ${rec.shift} ${rec.createdByName} ${rec.status}`.toLowerCase();
        return terms.every((t) => haystack.includes(t));
      }
      return true;
    });

    const sorted = [...filtered].sort((a, b) => {
      const valA = String(a[sortField] ?? '').toLowerCase();
      const valB = String(b[sortField] ?? '').toLowerCase();
      const cmp = valA.localeCompare(valB, undefined, { numeric: true });
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return sorted;
  }, [records, filters, sortField, sortDir]);

  useEffect(() => {
    setCurrentPage(1);
  }, [filters, pageSize]);

  const totalMatches = filteredAndSorted.length;
  const totalPages = Math.max(1, Math.ceil(totalMatches / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const pageRecords = filteredAndSorted.slice(startIdx, startIdx + pageSize);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('asc');
    }
  };

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) {
      return <ArrowUpDown className="w-3.5 h-3.5 opacity-45 shrink-0" />;
    }
    return sortDir === 'asc' ? (
      <ArrowUp className="w-3.5 h-3.5 text-accent shrink-0" />
    ) : (
      <ArrowDown className="w-3.5 h-3.5 text-accent shrink-0" />
    );
  };

  const columns: { field: SortField; label: string }[] = [
    { field: 'id', label: 'Application ID' },
    { field: 'applicationName', label: 'Application Name' },
    { field: 'formName', label: 'Form Type' },
    { field: 'productionDate', label: 'Production Date' },
    { field: 'shift', label: 'Shift' },
    { field: 'updatedAt', label: 'Last Modified' },
    { field: 'createdByName', label: 'Created By' },
    { field: 'status', label: 'Status' },
  ];

  return (
    <div className="space-y-5">
      {/* Page Heading & Top Actions */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold ink-primary tracking-tight">{headingTitle}</h1>
          <p className="text-sm ink-secondary mt-1">{effectiveSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {filteredAndSorted.length > 0 && (
            <button
              type="button"
              onClick={() => exportRecordsToCsv(filteredAndSorted)}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 min-h-[42px] rounded-lg surface-card border border-theme hover:border-accent ink-primary text-sm font-medium whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              Export CSV ({filteredAndSorted.length})
            </button>
          )}
          {canCreate && (
            <button
              type="button"
              onClick={onCreateNew}
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-lg bg-accent text-sm font-semibold whitespace-nowrap"
            >
              <FilePlus2 className="w-4 h-4" />
              New Application
            </button>
          )}
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="surface-card border border-theme rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="search"
              aria-label="Global search saved applications"
              placeholder="Search by Application ID, pipe description, line number, shift, operator, date, or status..."
              value={filters.search}
              onChange={(e) => setFilters((prev) => ({ ...prev, search: e.target.value }))}
              className="huliot-input w-full min-h-[44px] pl-10 pr-4 py-2.5 text-sm sm:text-base"
            />
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => setFilters(INITIAL_FILTERS)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg surface-subtle border border-theme hover:border-accent ink-primary text-sm font-medium whitespace-nowrap shrink-0"
            >
              <FilterX className="w-4 h-4" />
              Clear Filters
            </button>
          )}
        </div>

        {/* Faceted Filter Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label htmlFor="filter-form-type" className="block text-xs font-medium ink-muted mb-1">
              Form Type
            </label>
            <select
              id="filter-form-type"
              value={filters.formType}
              onChange={(e) =>
                setFilters((prev) => ({
                  ...prev,
                  formType: e.target.value as FormTypeId | 'all',
                }))
              }
              className="huliot-input w-full min-h-[40px] px-3 py-2 text-sm"
            >
              <option value="all">All Form Types</option>
              {ALL_FORM_DEFINITIONS_LIST.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.shortName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="filter-status" className="block text-xs font-medium ink-muted mb-1">
              Status
            </label>
            <select
              id="filter-status"
              value={filters.status}
              onChange={(e) =>
                setFilters((prev) => ({
                  ...prev,
                  status: e.target.value as RecordStatus | 'all',
                }))
              }
              className="huliot-input w-full min-h-[40px] px-3 py-2 text-sm"
            >
              <option value="all">All Statuses</option>
              <option value="completed">Completed</option>
              <option value="draft">Draft</option>
            </select>
          </div>

          <div>
            <label htmlFor="filter-shift" className="block text-xs font-medium ink-muted mb-1">
              Shift
            </label>
            <select
              id="filter-shift"
              value={filters.shift}
              onChange={(e) => setFilters((prev) => ({ ...prev, shift: e.target.value }))}
              className="huliot-input w-full min-h-[40px] px-3 py-2 text-sm"
            >
              <option value="all">All Shifts</option>
              {config.shifts.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="filter-date-from" className="block text-xs font-medium ink-muted mb-1">
              Production Date From
            </label>
            <input
              id="filter-date-from"
              type="date"
              value={filters.dateFrom}
              onChange={(e) => setFilters((prev) => ({ ...prev, dateFrom: e.target.value }))}
              className="huliot-input w-full min-h-[40px] px-3 py-2 text-sm font-mono-num"
            />
          </div>

          <div>
            <label htmlFor="filter-date-to" className="block text-xs font-medium ink-muted mb-1">
              Production Date To
            </label>
            <input
              id="filter-date-to"
              type="date"
              value={filters.dateTo}
              onChange={(e) => setFilters((prev) => ({ ...prev, dateTo: e.target.value }))}
              className="huliot-input w-full min-h-[40px] px-3 py-2 text-sm font-mono-num"
            />
          </div>
        </div>
      </div>

      {/* Data Table Card */}
      <div className="surface-card border border-theme rounded-xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3 border-b border-theme flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
          <div className="flex items-center gap-2 ink-secondary">
            <span>Show</span>
            <select
              aria-label="Records per page"
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
              className="huliot-input min-h-[34px] px-2.5 py-1 text-sm font-mono-num"
            >
              {[10, 25, 50, 100].map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
            <span>entries</span>
          </div>

          <div className="ink-secondary tabular-nums">
            {totalMatches === 0
              ? '0 matching records'
              : `Showing ${startIdx + 1}–${Math.min(startIdx + pageSize, totalMatches)} of ${totalMatches} record${totalMatches === 1 ? '' : 's'}`}
            {records.length !== totalMatches && (
              <span className="ink-muted"> (filtered from {records.length} total)</span>
            )}
          </div>
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-11 rounded-lg surface-subtle animate-pulse" />
            ))}
          </div>
        ) : pageRecords.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <h3 className="text-base font-semibold ink-primary">
              {records.length === 0
                ? 'No saved applications yet'
                : 'No records match your current search or filters'}
            </h3>
            <p className="text-sm ink-secondary max-w-md mx-auto">
              {records.length === 0
                ? 'Create your first Extruder Production Parameters form and save it to populate this cloud-synced register.'
                : 'Try adjusting your search keywords, date range, form type, or status filters.'}
            </p>
            <div className="pt-2 flex flex-wrap justify-center gap-2.5">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => setFilters(INITIAL_FILTERS)}
                  className="px-4 py-2 min-h-[40px] rounded-lg surface-subtle border border-theme ink-primary text-sm font-medium"
                >
                  Reset All Filters
                </button>
              )}
              {records.length === 0 && canCreate && (
                <button
                  type="button"
                  onClick={onCreateNew}
                  className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-lg bg-accent text-sm font-semibold"
                >
                  <FilePlus2 className="w-4 h-4" />
                  Create First Application
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Desktop & Tablet Table View (md+) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="surface-subtle border-b border-theme text-xs">
                    {columns.map((col) => (
                      <th key={col.field} className="text-left font-semibold ink-secondary p-0">
                        <button
                          type="button"
                          onClick={() => toggleSort(col.field)}
                          className="w-full flex items-center gap-1.5 py-3 px-3.5 hover:ink-primary transition-colors whitespace-nowrap"
                        >
                          <span>{col.label}</span>
                          {renderSortIcon(col.field)}
                        </button>
                      </th>
                    ))}
                    <th className="text-left font-semibold ink-secondary py-3 px-3.5 whitespace-nowrap">
                      PDF Archive
                    </th>
                    <th className="text-right font-semibold ink-secondary py-3 px-4 whitespace-nowrap">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y border-theme">
                  {pageRecords.map((rec) => {
                    const printGate = evaluateRecordPrintEligibility(
                      rec,
                      config.requireBothPagesToPrintMaster
                    );
                    const canEditRow = canUserEditRecord(currentUser, rec);
                    const latestArchive = rec.archivedDocuments?.[0];

                    return (
                      <tr
                        key={rec.dbId ?? rec.id}
                        className="hover:bg-[var(--surface-hover)]/45 transition-colors"
                      >
                        <td className="py-3 px-3.5 font-mono-num font-semibold text-accent whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onView(rec)}
                            className="hover:underline text-left"
                          >
                            {rec.id}
                          </button>
                        </td>
                        <td className="py-3 px-3.5 ink-primary font-medium max-w-[230px] truncate">
                          {rec.applicationName}
                        </td>
                        <td className="py-3 px-3.5 ink-secondary whitespace-nowrap">
                          {rec.formName}
                        </td>
                        <td className="py-3 px-3.5 font-mono-num ink-primary whitespace-nowrap">
                          {rec.productionDate}
                        </td>
                        <td className="py-3 px-3.5 ink-secondary max-w-[150px] truncate">
                          {rec.shift}
                        </td>
                        <td className="py-3 px-3.5 font-mono-num text-xs ink-muted whitespace-nowrap">
                          {new Date(rec.updatedAt).toLocaleString([], {
                            year: 'numeric',
                            month: '2-digit',
                            day: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                        <td className="py-3 px-3.5 ink-secondary whitespace-nowrap">
                          {rec.createdByName}
                        </td>
                        <td className="py-3 px-3.5 whitespace-nowrap">
                          <span
                            className={`text-xs font-semibold ${
                              rec.status === 'completed'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            {rec.status === 'completed' ? 'Completed' : 'Draft'}
                          </span>
                        </td>
                        <td className="py-3 px-3.5 whitespace-nowrap">
                          {latestArchive ? (
                            <button
                              type="button"
                              onClick={() => onDownloadArchivedPdf(latestArchive)}
                              title={`Download archived PDF v${latestArchive.versionNo} (${latestArchive.fileName})`}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline font-mono-num"
                            >
                              <Archive className="w-3.5 h-3.5" />
                              v{latestArchive.versionNo} PDF
                            </button>
                          ) : rec.status === 'completed' ? (
                            <span className="text-xs font-medium text-amber-700 dark:text-amber-400">
                              Not archived
                            </span>
                          ) : (
                            <span className="text-xs ink-muted">—</span>
                          )}
                        </td>
                        <td className="py-3 px-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => onView(rec)}
                              title="View"
                              aria-label={`View ${rec.id}`}
                              className="p-2 rounded-lg ink-secondary hover:ink-primary hover:bg-[var(--surface-hover)]"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            {canEditRow && (
                              <button
                                type="button"
                                onClick={() => onEdit(rec)}
                                title="Edit"
                                aria-label={`Edit ${rec.id}`}
                                className="p-2 rounded-lg ink-secondary hover:ink-primary hover:bg-[var(--surface-hover)]"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                            )}
                            {canCreate && (
                              <button
                                type="button"
                                onClick={() => onDuplicate(rec)}
                                title="Duplicate as new draft"
                                aria-label={`Duplicate ${rec.id}`}
                                className="p-2 rounded-lg ink-secondary hover:ink-primary hover:bg-[var(--surface-hover)]"
                              >
                                <Copy className="w-4 h-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onPrint(rec)}
                              disabled={!printGate.allowed}
                              title={printGate.allowed ? 'Print / Archive PDF' : printGate.reason}
                              aria-label={`Print ${rec.id}`}
                              className={`p-2 rounded-lg ${
                                printGate.allowed
                                  ? 'ink-secondary hover:ink-primary hover:bg-[var(--surface-hover)]'
                                  : 'ink-muted opacity-45 cursor-not-allowed'
                              }`}
                            >
                              {printGate.allowed ? (
                                <Printer className="w-4 h-4" />
                              ) : (
                                <Lock className="w-4 h-4" />
                              )}
                            </button>
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(rec)}
                                title="Delete"
                                aria-label={`Delete ${rec.id}`}
                                className="p-2 rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List (< md) */}
            <div className="md:hidden divide-y border-theme">
              {pageRecords.map((rec) => {
                const printGate = evaluateRecordPrintEligibility(
                  rec,
                  config.requireBothPagesToPrintMaster
                );
                const canEditRow = canUserEditRecord(currentUser, rec);
                const latestArchive = rec.archivedDocuments?.[0];

                return (
                  <div key={rec.dbId ?? rec.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-mono-num text-xs font-semibold text-accent">
                          {rec.id} · {rec.productionDate}
                        </div>
                        <h3 className="font-semibold text-base ink-primary truncate mt-0.5">
                          {rec.applicationName}
                        </h3>
                        <div className="text-xs ink-muted mt-0.5">
                          {rec.formName} · {rec.createdByName}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div
                          className={`text-xs font-semibold ${
                            rec.status === 'completed'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {rec.status === 'completed' ? 'Completed' : 'Draft'}
                        </div>
                        <div className="text-[11px] font-mono-num ink-muted">
                          {latestArchive
                            ? `PDF v${latestArchive.versionNo}`
                            : rec.status === 'completed'
                              ? 'Not archived'
                              : '—'}
                        </div>
                      </div>
                    </div>

                    <div className="text-xs ink-secondary">
                      Shift: {rec.shift} · Updated{' '}
                      <span className="font-mono-num">
                        {new Date(rec.updatedAt).toLocaleDateString()}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onView(rec)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg surface-subtle ink-primary text-xs font-medium"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        View
                      </button>
                      {canEditRow && (
                        <button
                          type="button"
                          onClick={() => onEdit(rec)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg surface-subtle ink-primary text-xs font-medium"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Edit
                        </button>
                      )}
                      {latestArchive && (
                        <button
                          type="button"
                          onClick={() => onDownloadArchivedPdf(latestArchive)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg surface-subtle border border-accent/40 text-accent text-xs font-semibold"
                        >
                          <Archive className="w-3.5 h-3.5" />
                          PDF v{latestArchive.versionNo}
                        </button>
                      )}
                      {canCreate && (
                        <button
                          type="button"
                          onClick={() => onDuplicate(rec)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg surface-subtle ink-primary text-xs font-medium"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          Duplicate
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onPrint(rec)}
                        disabled={!printGate.allowed}
                        title={printGate.allowed ? 'Print / Archive PDF' : printGate.reason}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg surface-subtle text-xs font-medium ${
                          printGate.allowed
                            ? 'ink-primary'
                            : 'ink-muted opacity-50 cursor-not-allowed'
                        }`}
                      >
                        {printGate.allowed ? (
                          <Printer className="w-3.5 h-3.5" />
                        ) : (
                          <Lock className="w-3.5 h-3.5" />
                        )}
                        {printGate.allowed ? 'Print' : 'Locked'}
                      </button>
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(rec)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 text-xs font-medium"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Pagination Footer */}
            <div className="px-4 sm:px-5 py-3.5 border-t border-theme flex flex-wrap items-center justify-between gap-3 text-sm">
              <div className="text-xs sm:text-sm ink-secondary tabular-nums">
                Page <strong className="ink-primary">{safePage}</strong> of{' '}
                <strong className="ink-primary">{totalPages}</strong>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 px-3 py-2 min-h-[38px] rounded-lg surface-card border border-theme ink-primary text-xs font-medium disabled:opacity-40"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Previous
                </button>

                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 px-3 py-2 min-h-[38px] rounded-lg surface-card border border-theme ink-primary text-xs font-medium disabled:opacity-40"
                >
                  Next
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete production record?"
        message={
          deleteTarget
            ? `Are you sure you want to permanently delete "${deleteTarget.applicationName}" (${deleteTarget.id}) and any associated archived PDF files from Supabase? This action cannot be undone.`
            : ''
        }
        confirmLabel="Delete Record"
        cancelLabel="Cancel"
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            onDelete(deleteTarget);
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
};
