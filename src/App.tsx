import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Info, Loader2, X } from 'lucide-react';
import { AdminPanelView } from './components/admin/AdminPanelView';
import { LoginScreen } from './components/auth/LoginScreen';
import { DashboardView } from './components/dashboard/DashboardView';
import { FormWorkspace } from './components/forms/FormWorkspace';
import { AppShell } from './components/layout/AppShell';
import { PrintPreviewModal } from './components/print/PrintPreviewModal';
import { ProfileView } from './components/profile/ProfileView';
import { SavedApplicationsTable } from './components/records/SavedApplicationsTable';
import { SettingsView } from './components/settings/SettingsView';
import { AppConfigProvider, useAppConfig } from './context/AppConfigContext';
import { ThemeProvider } from './context/ThemeContext';
import { evaluateRecordPrintEligibility } from './forms/validation';
import {
  canUserArchivePdfForRecord,
  canUserEditRecord,
  getActiveSessionProfile,
  getRolePermissions,
  signOutUser,
  subscribeToAuthChanges,
} from './services/auth';
import { downloadArchivedPdf } from './services/pdfArchive';
import { cloneFormData, productionStorage } from './services/storage';
import {
  ApplicationRecord,
  ArchivedPdfDocument,
  DraftRecoveryEntry,
  FormTypeId,
  NavigationSection,
  UserProfile,
} from './types/production';

interface ToastNotice {
  id: number;
  message: string;
  tone: 'success' | 'info';
}

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(true);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    const loadSession = async () => {
      try {
        const res = await getActiveSessionProfile();
        if (!mounted) return;
        setUser(res.user);
        setAuthNotice(res.error ?? null);
      } catch {
        if (!mounted) return;
        setUser(null);
      } finally {
        if (mounted) setAuthChecking(false);
      }
    };

    void loadSession();

    const unsubscribe = subscribeToAuthChanges((event, userId) => {
      if (!mounted) return;
      if (event === 'SIGNED_OUT' || !userId) {
        setUser(null);
        return;
      }
      if (event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        void getActiveSessionProfile().then((res) => {
          if (!mounted) return;
          setUser(res.user);
          if (res.error) setAuthNotice(res.error);
        });
      }
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);

  const handleLogout = useCallback(async () => {
    await signOutUser();
    setUser(null);
    setAuthNotice(null);
  }, []);

  return (
    <AppConfigProvider isAuthenticated={Boolean(user)}>
      <ThemeProvider userId={user?.id ?? null} initialPreferences={user?.preferences}>
        {authChecking ? (
          <div className="min-h-screen app-canvas flex flex-col items-center justify-center gap-3 p-6">
            <Loader2 className="w-7 h-7 text-accent animate-spin" />
            <p className="text-sm ink-secondary">Verifying employee session...</p>
          </div>
        ) : user ? (
          <AuthenticatedApp user={user} onLogout={() => void handleLogout()} />
        ) : (
          <LoginScreen
            externalNotice={authNotice}
            onLoginSuccess={(loggedInUser) => {
              setAuthNotice(null);
              setUser(loggedInUser);
            }}
          />
        )}
      </ThemeProvider>
    </AppConfigProvider>
  );
}

interface AuthenticatedAppProps {
  user: UserProfile;
  onLogout: () => void;
}

const AuthenticatedApp: React.FC<AuthenticatedAppProps> = ({ user, onLogout }) => {
  const { config } = useAppConfig();
  const perms = useMemo(() => getRolePermissions(user.role), [user.role]);

  const [activeSection, setActiveSection] = useState<NavigationSection>('dashboard');
  const [records, setRecords] = useState<ApplicationRecord[]>([]);
  const [autoDrafts, setAutoDrafts] = useState<DraftRecoveryEntry[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [storageError, setStorageError] = useState<string | null>(null);

  // Form editor state
  const [activeFormType, setActiveFormType] = useState<FormTypeId | null>(null);
  const [editingRecord, setEditingRecord] = useState<ApplicationRecord | null>(null);
  const [viewOnlyMode, setViewOnlyMode] = useState<boolean>(false);

  // Print & PDF archive modal state
  const [printRecord, setPrintRecord] = useState<ApplicationRecord | null>(null);

  // Toast feedback
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const showToast = useCallback((message: string, tone: 'success' | 'info' = 'success') => {
    const id = Date.now();
    setToast({ id, message, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(t);
  }, [toast]);

  const refreshCloudData = useCallback(async () => {
    try {
      setStorageError(null);
      const [allRecords, userDrafts] = await Promise.all([
        productionStorage.getAllRecords(),
        productionStorage.getAllDrafts(user.id),
      ]);
      setRecords(allRecords);
      setAutoDrafts(userDrafts);
    } catch (err) {
      setStorageError(
        err instanceof Error
          ? err.message
          : 'Could not connect to Supabase to load production records.'
      );
    } finally {
      setLoading(false);
    }
  }, [user.id]);

  useEffect(() => {
    void refreshCloudData();
  }, [refreshCloudData]);

  // Open isolated A4 Print Preview & PDF Archival Modal after verifying print eligibility
  const handlePrintRecord = useCallback(
    (record: ApplicationRecord) => {
      const eligibility = evaluateRecordPrintEligibility(
        record,
        config.requireBothPagesToPrintMaster
      );
      if (!eligibility.allowed) {
        showToast(
          eligibility.reason || 'Complete both Page 1 (Front) and Page 2 (Back) before printing.',
          'info'
        );
        return;
      }
      setPrintRecord(record);
    },
    [config.requireBothPagesToPrintMaster, showToast]
  );

  const handleNavigate = (section: NavigationSection) => {
    if (section === 'new-form') {
      setEditingRecord(null);
      setActiveFormType(null);
      setViewOnlyMode(false);
    }
    setActiveSection(section);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCreateNew = (formType?: FormTypeId) => {
    if (!perms.canCreateForms) {
      showToast('Read-only Reviewer role cannot create new forms.', 'info');
      return;
    }
    setEditingRecord(null);
    setActiveFormType(formType ?? null);
    setViewOnlyMode(false);
    setActiveSection('new-form');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenRecord = (record: ApplicationRecord, viewOnly: boolean) => {
    const allowedToEdit = canUserEditRecord(user, record);
    setEditingRecord(record);
    setActiveFormType(record.formType);
    setViewOnlyMode(viewOnly || !allowedToEdit);
    setActiveSection('new-form');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDuplicateRecord = async (record: ApplicationRecord) => {
    if (!perms.canCreateForms) return;
    try {
      const today = new Date().toISOString().slice(0, 10);
      const newId = await productionStorage.generateNextApplicationId(record.formType, today);
      const nowIso = new Date().toISOString();
      const copy: ApplicationRecord = {
        ...record,
        dbId: undefined,
        archivedDocuments: [],
        id: newId,
        applicationName: `${record.applicationName} (Copy)`,
        productionDate: today,
        createdAt: nowIso,
        updatedAt: nowIso,
        createdByUserId: user.id,
        createdByName: user.displayName,
        createdByRole: user.role,
        status: 'draft',
        data: cloneFormData(record.data),
        searchIndex: '',
      };
      await productionStorage.saveRecord(copy);
      await refreshCloudData();
      showToast(`Duplicated as draft ${newId}.`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to duplicate production record.',
        'info'
      );
    }
  };

  const handleDeleteRecord = async (record: ApplicationRecord) => {
    if (!perms.canDeleteRecords || !record.dbId) return;
    try {
      await productionStorage.deleteRecord(record.dbId, record.archivedDocuments);
      await refreshCloudData();
      showToast(`Deleted record ${record.id}.`, 'info');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to delete production record.',
        'info'
      );
    }
  };

  const handleDownloadArchivedPdf = useCallback(
    async (doc: ArchivedPdfDocument) => {
      try {
        await downloadArchivedPdf(doc);
        showToast(`Downloaded archived PDF v${doc.versionNo} (${doc.applicationCode}).`);
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Unable to download archived PDF.',
          'info'
        );
      }
    },
    [showToast]
  );

  const handleArchivedDocumentAdded = useCallback(
    (recordDbId: string, doc: ArchivedPdfDocument) => {
      setRecords((prev) =>
        prev.map((rec) => {
          if (rec.dbId !== recordDbId) return rec;
          const nextDocs = [
            doc,
            ...(rec.archivedDocuments ?? []).filter((d) => d.id !== doc.id),
          ].sort((a, b) => b.versionNo - a.versionNo);
          return { ...rec, archivedDocuments: nextDocs };
        })
      );
      setPrintRecord((prev) => {
        if (!prev || prev.dbId !== recordDbId) return prev;
        const nextDocs = [
          doc,
          ...(prev.archivedDocuments ?? []).filter((d) => d.id !== doc.id),
        ].sort((a, b) => b.versionNo - a.versionNo);
        return { ...prev, archivedDocuments: nextDocs };
      });
    },
    []
  );

  const handleArchivedDocumentDeleted = useCallback(
    (recordDbId: string, docId: string) => {
      setRecords((prev) =>
        prev.map((rec) => {
          if (rec.dbId !== recordDbId) return rec;
          return {
            ...rec,
            archivedDocuments: (rec.archivedDocuments ?? []).filter((d) => d.id !== docId),
          };
        })
      );
      setPrintRecord((prev) => {
        if (!prev || prev.dbId !== recordDbId) return prev;
        return {
          ...prev,
          archivedDocuments: (prev.archivedDocuments ?? []).filter((d) => d.id !== docId),
        };
      });
    },
    []
  );

  const archivedPdfCount = useMemo(
    () => records.reduce((sum, r) => sum + (r.archivedDocuments?.length ?? 0), 0),
    [records]
  );

  const userRecordCount = useMemo(
    () => records.filter((r) => r.createdByUserId === user.id).length,
    [records, user.id]
  );

  const breadcrumbTitle = useMemo(() => {
    switch (activeSection) {
      case 'dashboard':
        return 'Dashboard';
      case 'new-form':
        if (editingRecord) {
          return viewOnlyMode
            ? `View Record · ${editingRecord.id}`
            : `Edit Record · ${editingRecord.id}`;
        }
        return 'New Production Form';
      case 'saved-records':
        return 'Saved Applications';
      case 'search-records':
        return 'Search Records';
      case 'settings':
        return 'Settings';
      case 'profile':
        return 'User Profile';
      case 'admin-panel':
        return 'Admin Panel';
    }
  }, [activeSection, editingRecord, viewOnlyMode]);

  return (
    <>
      <AppShell
        user={user}
        canCreate={perms.canCreateForms}
        canAccessAdmin={perms.canAccessAdminPanel}
        activeSection={activeSection}
        breadcrumbTitle={breadcrumbTitle}
        onNavigate={handleNavigate}
        onLogout={onLogout}
      >
        {storageError && (
          <div
            role="alert"
            className="mb-6 rounded-xl border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300"
          >
            {storageError}
          </div>
        )}

        {activeSection === 'dashboard' && (
          <DashboardView
            user={user}
            canCreate={perms.canCreateForms}
            records={records}
            autoDrafts={autoDrafts}
            loading={loading}
            onCreateNew={handleCreateNew}
            onOpenRecord={handleOpenRecord}
            onPrintRecord={handlePrintRecord}
            onNavigateSaved={() => handleNavigate('saved-records')}
          />
        )}

        {activeSection === 'new-form' && (
          <FormWorkspace
            user={user}
            canCreate={perms.canCreateForms}
            initialFormType={activeFormType}
            existingRecord={editingRecord}
            initialViewOnly={viewOnlyMode}
            onSaved={async (saved) => {
              setEditingRecord(saved);
              await refreshCloudData();
              showToast(`Saved ${saved.id} to Supabase.`);
            }}
            onCancel={() => {
              setEditingRecord(null);
              setActiveFormType(null);
              handleNavigate(editingRecord ? 'saved-records' : 'dashboard');
            }}
            onPrintRecord={handlePrintRecord}
            onNavigateSaved={() => {
              setEditingRecord(null);
              setActiveFormType(null);
              handleNavigate('saved-records');
            }}
          />
        )}

        {(activeSection === 'saved-records' || activeSection === 'search-records') && (
          <SavedApplicationsTable
            currentUser={user}
            records={records}
            loading={loading}
            canCreate={perms.canCreateForms}
            canDelete={perms.canDeleteRecords}
            autoFocusSearch={activeSection === 'search-records'}
            headingTitle={
              activeSection === 'search-records' ? 'Search Production Records' : 'Saved Applications'
            }
            headingSubtitle={
              activeSection === 'search-records'
                ? 'Type any Application ID, pipe description, line number, shift, operator name, or date to locate records immediately.'
                : 'Review, sort, filter, edit, duplicate, print, download archived PDFs, or export production applications.'
            }
            onView={(rec) => handleOpenRecord(rec, true)}
            onEdit={(rec) => handleOpenRecord(rec, false)}
            onDuplicate={handleDuplicateRecord}
            onPrint={handlePrintRecord}
            onDownloadArchivedPdf={(doc) => void handleDownloadArchivedPdf(doc)}
            onDelete={(rec) => void handleDeleteRecord(rec)}
            onCreateNew={() => handleCreateNew()}
          />
        )}

        {activeSection === 'settings' && (
          <SettingsView
            user={user}
            totalRecordCount={records.length}
            archivedPdfCount={archivedPdfCount}
          />
        )}

        {activeSection === 'profile' && (
          <ProfileView
            user={user}
            userRecordCount={userRecordCount}
            onOpenSettings={() => handleNavigate('settings')}
            onOpenAdminPanel={() => handleNavigate('admin-panel')}
            onLogout={onLogout}
          />
        )}

        {activeSection === 'admin-panel' && perms.canAccessAdminPanel && (
          <AdminPanelView currentUser={user} onNotify={showToast} />
        )}
      </AppShell>

      {/* Isolated A4 Print Preview, Branded Document Engine & Private PDF Archive */}
      <PrintPreviewModal
        record={printRecord}
        printedBy={user}
        canArchive={Boolean(printRecord?.dbId && canUserArchivePdfForRecord(user, printRecord))}
        canDeleteArchive={perms.canDeleteArchivedPdfs}
        onArchivedDocument={handleArchivedDocumentAdded}
        onDeletedDocument={handleArchivedDocumentDeleted}
        onClose={() => setPrintRecord(null)}
      />

      {/* Non-intrusive Toast Feedback */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 no-print surface-card border border-accent rounded-xl shadow-lg px-4 py-3 flex items-center gap-3 max-w-sm"
        >
          {toast.tone === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-accent shrink-0" />
          ) : (
            <Info className="w-4 h-4 text-accent shrink-0" />
          )}
          <span className="text-sm font-medium ink-primary">{toast.message}</span>
          <button
            type="button"
            aria-label="Dismiss message"
            onClick={() => setToast(null)}
            className="p-1 rounded-md ink-muted hover:ink-primary"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </>
  );
};
