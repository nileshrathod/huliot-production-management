import React, { useMemo } from 'react';
import {
  ArrowRight,
  Clock,
  Eye,
  FileCheck2,
  FileEdit,
  FilePlus2,
  FolderOpen,
  Layers,
  Lock,
  Printer,
} from 'lucide-react';
import { useAppConfig } from '../../context/AppConfigContext';
import { FORM_LIST } from '../../forms/formRegistry';
import { evaluateRecordPrintEligibility } from '../../forms/validation';
import { canUserEditRecord } from '../../services/auth';
import {
  ApplicationRecord,
  DraftRecoveryEntry,
  FormTypeId,
  UserProfile,
} from '../../types/production';

interface DashboardViewProps {
  user: UserProfile;
  canCreate: boolean;
  records: ApplicationRecord[];
  autoDrafts: DraftRecoveryEntry[];
  loading: boolean;
  onCreateNew: (formType?: FormTypeId) => void;
  onOpenRecord: (record: ApplicationRecord, viewOnly: boolean) => void;
  onPrintRecord: (record: ApplicationRecord) => void;
  onNavigateSaved: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  user,
  canCreate,
  records,
  autoDrafts,
  loading,
  onCreateNew,
  onOpenRecord,
  onPrintRecord,
  onNavigateSaved,
}) => {
  const { config } = useAppConfig();
  const todayStr = new Date().toISOString().slice(0, 10);

  const stats = useMemo(() => {
    const total = records.length;
    const completed = records.filter((r) => r.status === 'completed').length;
    const archivedCompleted = records.filter(
      (r) => r.status === 'completed' && (r.archivedDocuments?.length ?? 0) > 0
    ).length;
    const drafts = records.filter((r) => r.status === 'draft').length;
    const createdToday = records.filter(
      (r) => r.createdAt.slice(0, 10) === todayStr || r.productionDate === todayStr
    ).length;
    const weekAgo = Date.now() - 7 * 86400000;
    const recentCount = records.filter((r) => new Date(r.updatedAt).getTime() >= weekAgo).length;
    const latestEditableDraft =
      records.find((r) => r.status === 'draft' && canUserEditRecord(user, r)) ?? null;

    return {
      total,
      completed,
      archivedCompleted,
      drafts,
      createdToday,
      recentCount,
      latestEditableDraft,
    };
  }, [records, todayStr, user]);

  const recentRecords = useMemo(() => records.slice(0, 6), [records]);

  return (
    <div className="space-y-8">
      {/* Header Welcome & Primary Actions */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
        <div className="space-y-1.5">
          <div className="text-xs font-medium ink-muted">
            {config.companyName} · {user.department}
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold ink-primary tracking-tight text-balance">
            Welcome, {user.displayName}
          </h1>
          <p className="text-sm sm:text-base ink-secondary max-w-2xl">
            Manage digital Extruder Production Parameter sheets, Belling Machine reports, and Daily
            Rejection logs synced securely to the factory cloud database.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {canCreate && (
            <button
              type="button"
              onClick={() => onCreateNew()}
              className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-lg bg-accent font-semibold text-sm whitespace-nowrap"
            >
              <FilePlus2 className="w-4 h-4" />
              Create New Application
            </button>
          )}
          <button
            type="button"
            onClick={onNavigateSaved}
            className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg surface-card border border-theme hover:border-accent ink-primary font-medium text-sm whitespace-nowrap"
          >
            <FolderOpen className="w-4 h-4" />
            View Saved Applications
          </button>
          {stats.latestEditableDraft && (
            <button
              type="button"
              onClick={() => onOpenRecord(stats.latestEditableDraft!, false)}
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg surface-subtle border border-theme hover:border-accent ink-primary font-medium text-sm whitespace-nowrap"
            >
              <FileEdit className="w-4 h-4 text-accent" />
              Continue Draft
            </button>
          )}
        </div>
      </div>

      {/* Summary KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="surface-card border border-theme rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium ink-muted">
            <span>Total Saved Applications</span>
            <FileCheck2 className="w-4 h-4 text-accent" />
          </div>
          <div className="text-3xl font-bold font-mono-num ink-primary">
            {loading ? '—' : stats.total}
          </div>
          <div className="text-xs ink-secondary tabular-nums">
            {stats.completed} completed ({stats.archivedCompleted} PDF archived) · {stats.drafts}{' '}
            draft{stats.drafts === 1 ? '' : 's'}
          </div>
        </div>

        <div className="surface-card border border-theme rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium ink-muted">
            <span>Applications Today</span>
            <Clock className="w-4 h-4 text-accent" />
          </div>
          <div className="text-3xl font-bold font-mono-num ink-primary">
            {loading ? '—' : stats.createdToday}
          </div>
          <div className="text-xs ink-secondary font-mono-num">Date: {todayStr}</div>
        </div>

        <div className="surface-card border border-theme rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium ink-muted">
            <span>Recently Saved (7 Days)</span>
            <FolderOpen className="w-4 h-4 text-accent" />
          </div>
          <div className="text-3xl font-bold font-mono-num ink-primary">
            {loading ? '—' : stats.recentCount}
          </div>
          <div className="text-xs ink-secondary">
            {records[0]
              ? `Latest: ${new Date(records[0].updatedAt).toLocaleDateString()}`
              : 'No saved records yet'}
          </div>
        </div>

        <div className="surface-card border border-theme rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium ink-muted">
            <span>Available Form Types</span>
            <Layers className="w-4 h-4 text-accent" />
          </div>
          <div className="text-3xl font-bold font-mono-num ink-primary">{FORM_LIST.length}</div>
          <div className="text-xs ink-secondary">Master (P1+P2), Belling &amp; Rejection</div>
        </div>
      </div>

      {/* Unsaved Cloud Auto-Recovery Drafts Callout */}
      {canCreate && autoDrafts.length > 0 && (
        <div className="surface-card border border-accent rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-sm">
            <span className="font-semibold ink-primary">
              {autoDrafts.length} unsaved form {autoDrafts.length === 1 ? 'draft' : 'drafts'}{' '}
              available to resume
            </span>
            <span className="ink-secondary">
              {' '}
              — last edited {new Date(autoDrafts[0].savedAt).toLocaleString()}.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onCreateNew(autoDrafts[0].formType)}
            className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg bg-accent text-xs font-semibold whitespace-nowrap shrink-0"
          >
            Continue Draft
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Quick Start Production Forms */}
      {canCreate && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold ink-primary">Production Forms</h2>
            <span className="text-xs ink-muted">Select a sheet to open a blank entry</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {FORM_LIST.map((form) => (
              <div
                key={form.id}
                className="surface-card border border-theme rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="text-xs font-mono-num ink-muted">
                    {form.code} · {form.pageLabel} · Updated {form.lastUpdated}
                  </div>
                  <h3 className="text-base font-semibold ink-primary">{form.title}</h3>
                  <p className="text-sm ink-secondary leading-relaxed">{form.description}</p>
                </div>
                <div className="pt-3 border-t border-theme flex items-center justify-between">
                  <span className="text-xs ink-muted">{form.writtenBy}</span>
                  <button
                    type="button"
                    onClick={() => onCreateNew(form.id)}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent hover:underline whitespace-nowrap"
                  >
                    Open Form
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Recent Activity Table */}
      <section className="surface-card border border-theme rounded-xl overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-theme flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold ink-primary">Recent Saved Applications</h2>
            <p className="text-xs sm:text-sm ink-muted">
              {user.role === 'Production Operator'
                ? 'Your most recently modified production records (strictly scoped to your account).'
                : 'Most recently modified production records across the facility.'}
            </p>
          </div>
          {records.length > 0 && (
            <button
              type="button"
              onClick={onNavigateSaved}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:underline whitespace-nowrap self-start sm:self-auto"
            >
              View all ({records.length})
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-10 rounded-lg surface-subtle animate-pulse" />
            ))}
          </div>
        ) : recentRecords.length === 0 ? (
          <div className="p-8 sm:p-12 text-center space-y-4">
            <div className="w-12 h-12 rounded-xl surface-subtle border border-theme mx-auto flex items-center justify-center ink-muted">
              <FolderOpen className="w-6 h-6" />
            </div>
            <div className="space-y-1 max-w-md mx-auto">
              <h3 className="text-base font-semibold ink-primary">No production records yet</h3>
              <p className="text-sm ink-secondary leading-relaxed">
                Start by filling out the two-sided Extruder Production Parameters Master sheet
                (Front &amp; Back), Belling Report, or Daily Rejection Report. Saved records and
                archived PDFs are stored centrally in Supabase.
              </p>
            </div>
            {canCreate && (
              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onCreateNew('extruder-master-combined')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-lg bg-accent text-sm font-semibold"
                >
                  <FilePlus2 className="w-4 h-4" />
                  Create First Application
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="surface-subtle border-b border-theme text-xs ink-muted">
                  <th className="text-left font-semibold py-3 px-4">Application ID</th>
                  <th className="text-left font-semibold py-3 px-4">Application Name</th>
                  <th className="text-left font-semibold py-3 px-4">Form Type</th>
                  <th className="text-left font-semibold py-3 px-4">Production Date</th>
                  <th className="text-left font-semibold py-3 px-4">Status &amp; PDF</th>
                  <th className="text-right font-semibold py-3 px-4">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y border-theme">
                {recentRecords.map((rec) => {
                  const printGate = evaluateRecordPrintEligibility(
                    rec,
                    config.requireBothPagesToPrintMaster
                  );
                  const canEditRow = canUserEditRecord(user, rec);
                  const latestArchive = rec.archivedDocuments?.[0];

                  return (
                    <tr
                      key={rec.dbId ?? rec.id}
                      className="hover:bg-[var(--surface-hover)]/45 transition-colors"
                    >
                      <td className="py-3 px-4 font-mono-num font-semibold text-accent whitespace-nowrap">
                        {rec.id}
                      </td>
                      <td className="py-3 px-4 ink-primary font-medium max-w-xs truncate">
                        {rec.applicationName}
                      </td>
                      <td className="py-3 px-4 ink-secondary whitespace-nowrap">{rec.formName}</td>
                      <td className="py-3 px-4 font-mono-num ink-secondary whitespace-nowrap">
                        {rec.productionDate}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex flex-col">
                          <span
                            className={`text-xs font-semibold ${
                              rec.status === 'completed'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            {rec.status === 'completed' ? 'Completed' : 'Draft'}
                          </span>
                          <span className="text-[11px] ink-muted font-mono-num">
                            {latestArchive
                              ? `PDF v${latestArchive.versionNo} archived`
                              : rec.status === 'completed'
                                ? 'PDF not archived'
                                : 'Draft only'}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onOpenRecord(rec, true)}
                            className="p-2 rounded-lg ink-secondary hover:ink-primary hover:bg-[var(--surface-hover)]"
                            title="View record"
                            aria-label={`View ${rec.id}`}
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {canEditRow && (
                            <button
                              type="button"
                              onClick={() => onOpenRecord(rec, false)}
                              className="p-2 rounded-lg ink-secondary hover:ink-primary hover:bg-[var(--surface-hover)]"
                              title="Edit record"
                              aria-label={`Edit ${rec.id}`}
                            >
                              <FileEdit className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onPrintRecord(rec)}
                            disabled={!printGate.allowed}
                            className={`p-2 rounded-lg ${
                              printGate.allowed
                                ? 'ink-secondary hover:ink-primary hover:bg-[var(--surface-hover)]'
                                : 'ink-muted opacity-45 cursor-not-allowed'
                            }`}
                            title={printGate.allowed ? 'Print / Archive PDF' : printGate.reason}
                            aria-label={`Print ${rec.id}`}
                          >
                            {printGate.allowed ? (
                              <Printer className="w-4 h-4" />
                            ) : (
                              <Lock className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
