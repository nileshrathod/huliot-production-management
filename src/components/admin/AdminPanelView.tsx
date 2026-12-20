import React, { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Edit3,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Shield,
  Sliders,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  X,
} from 'lucide-react';
import { useAppConfig } from '../../context/AppConfigContext';
import {
  adminCreateUser,
  adminDeleteUser,
  adminListUsers,
  adminUpdateUser,
} from '../../services/auth';
import { UserProfile, UserRole } from '../../types/production';
import { ConfirmDialog } from '../common/ConfirmDialog';

interface AdminPanelViewProps {
  currentUser: UserProfile;
  onNotify: (message: string, tone?: 'success' | 'info') => void;
}

const ALL_ROLES: UserRole[] = [
  'Production Operator',
  'Supervisor',
  'Administrator',
  'Read-only Reviewer',
];

export const AdminPanelView: React.FC<AdminPanelViewProps> = ({ currentUser, onNotify }) => {
  const { config, saving: savingConfig, updateConfig, resetConfig } = useAppConfig();
  const [activeTab, setActiveTab] = useState<'users' | 'config'>('users');

  // Managed users from Supabase Edge Function
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loadingUsers, setLoadingUsers] = useState<boolean>(true);
  const [usersError, setUsersError] = useState<string | null>(null);
  const [busyUserAction, setBusyUserAction] = useState<boolean>(false);

  // Add / Edit User Modal state
  const [showUserForm, setShowUserForm] = useState(false);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [formDisplayName, setFormDisplayName] = useState('');
  const [formUsername, setFormUsername] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formRole, setFormRole] = useState<UserRole>('Production Operator');
  const [formDepartment, setFormDepartment] = useState('Extrusion Department');
  const [formEmpCode, setFormEmpCode] = useState('');
  const [formPassword, setFormPassword] = useState('');
  const [userFormError, setUserFormError] = useState<string | null>(null);

  // Confirm dialogs
  const [deleteTarget, setDeleteTarget] = useState<UserProfile | null>(null);
  const [confirmResetConfig, setConfirmResetConfig] = useState(false);

  // App Config draft state (saved explicitly to Supabase so we don't fire a DB write on every keystroke)
  const [configDraft, setConfigDraft] = useState(config);
  const [configDirty, setConfigDirty] = useState(false);
  const [configError, setConfigError] = useState<string | null>(null);
  const [newShiftText, setNewShiftText] = useState('');
  const [newLineText, setNewLineText] = useState('');

  useEffect(() => {
    setConfigDraft(config);
    setConfigDirty(false);
  }, [config]);

  const loadUsers = useCallback(async () => {
    setLoadingUsers(true);
    setUsersError(null);
    try {
      const list = await adminListUsers();
      setUsers(list);
    } catch (err) {
      setUsersError(
        err instanceof Error
          ? err.message
          : 'Could not load employee directory from the admin-users Edge Function.'
      );
    } finally {
      setLoadingUsers(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const openCreateUser = () => {
    setEditingUserId(null);
    setFormDisplayName('');
    setFormUsername('');
    setFormEmail('');
    setFormRole('Production Operator');
    setFormDepartment('Extrusion Department');
    setFormEmpCode(`HUL-OP-${String(users.length + 101).padStart(3, '0')}`);
    setFormPassword('');
    setUserFormError(null);
    setShowUserForm(true);
  };

  const openEditUser = (profile: UserProfile) => {
    setEditingUserId(profile.id);
    setFormDisplayName(profile.displayName);
    setFormUsername(profile.username);
    setFormEmail(profile.email);
    setFormRole(profile.role);
    setFormDepartment(profile.department);
    setFormEmpCode(profile.employeeCode);
    setFormPassword('');
    setUserFormError(null);
    setShowUserForm(true);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserFormError(null);
    setBusyUserAction(true);

    try {
      if (editingUserId) {
        const updated = await adminUpdateUser(editingUserId, {
          displayName: formDisplayName,
          username: formUsername,
          email: formEmail,
          role: formRole,
          department: formDepartment,
          employeeCode: formEmpCode,
          password: formPassword.trim() || undefined,
        });
        await loadUsers();
        setShowUserForm(false);
        onNotify(`Updated user "${updated.displayName}".`);
      } else {
        if (formPassword.trim().length < 10) {
          setUserFormError('Initial password must be at least 10 characters.');
          return;
        }
        const created = await adminCreateUser({
          displayName: formDisplayName,
          username: formUsername,
          email: formEmail,
          role: formRole,
          department: formDepartment,
          employeeCode: formEmpCode,
          password: formPassword.trim(),
        });
        await loadUsers();
        setShowUserForm(false);
        onNotify(`Created employee account "${created.displayName}" (@${created.username}).`);
      }
    } catch (err) {
      setUserFormError(err instanceof Error ? err.message : 'Unable to save user account.');
    } finally {
      setBusyUserAction(false);
    }
  };

  const handleToggleActive = async (profile: UserProfile) => {
    setBusyUserAction(true);
    try {
      const nextActive = !profile.active;
      await adminUpdateUser(profile.id, { active: nextActive });
      await loadUsers();
      onNotify(
        nextActive
          ? `Reactivated "${profile.displayName}".`
          : `Deactivated "${profile.displayName}". They can no longer access the application.`,
        'info'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update user status.', 'info');
    } finally {
      setBusyUserAction(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setBusyUserAction(true);
    try {
      await adminDeleteUser(deleteTarget.id);
      await loadUsers();
      onNotify(`Removed account "${deleteTarget.displayName}".`, 'info');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to delete account.', 'info');
    } finally {
      setDeleteTarget(null);
      setBusyUserAction(false);
    }
  };

  const patchConfigDraft = (patch: Partial<typeof configDraft>) => {
    setConfigDraft((prev) => ({ ...prev, ...patch }));
    setConfigDirty(true);
    setConfigError(null);
  };

  const handleSaveConfig = async () => {
    setConfigError(null);
    try {
      await updateConfig(configDraft);
      setConfigDirty(false);
      onNotify('Saved plant configuration to Supabase.');
    } catch (err) {
      setConfigError(err instanceof Error ? err.message : 'Failed to save configuration.');
    }
  };

  const handleAddShift = () => {
    const clean = newShiftText.trim();
    if (!clean) return;
    if (configDraft.shifts.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      onNotify('That shift option already exists.', 'info');
      return;
    }
    patchConfigDraft({ shifts: [...configDraft.shifts, clean] });
    setNewShiftText('');
  };

  const handleRemoveShift = (shiftToRemove: string) => {
    if (configDraft.shifts.length <= 1) {
      onNotify('At least one shift option must remain configured.', 'info');
      return;
    }
    patchConfigDraft({ shifts: configDraft.shifts.filter((s) => s !== shiftToRemove) });
  };

  const handleAddLine = () => {
    const clean = newLineText.trim();
    if (!clean) return;
    if (configDraft.productionLines.some((l) => l.toLowerCase() === clean.toLowerCase())) {
      onNotify('That production line already exists.', 'info');
      return;
    }
    patchConfigDraft({ productionLines: [...configDraft.productionLines, clean] });
    setNewLineText('');
  };

  const handleRemoveLine = (lineToRemove: string) => {
    if (configDraft.productionLines.length <= 1) {
      onNotify('At least one production line suggestion must remain configured.', 'info');
      return;
    }
    patchConfigDraft({
      productionLines: configDraft.productionLines.filter((l) => l !== lineToRemove),
    });
  };

  const activeCount = users.filter((u) => u.active).length;

  return (
    <div className="space-y-6 max-w-6xl pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent">
            <Shield className="w-3.5 h-3.5" />
            Administrator Control Center
          </div>
          <h1 className="text-2xl font-bold ink-primary tracking-tight">Admin Panel</h1>
          <p className="text-sm ink-secondary">
            Provision employee accounts via the secure server-side admin function and manage
            plant-wide configuration stored in Supabase.
          </p>
        </div>

        {/* Tab Switcher */}
        <div className="inline-flex rounded-xl surface-card border border-theme p-1 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setActiveTab('users')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
              activeTab === 'users' ? 'bg-accent' : 'ink-secondary hover:ink-primary'
            }`}
          >
            <Users className="w-4 h-4" />
            Users ({users.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('config')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
              activeTab === 'config' ? 'bg-accent' : 'ink-secondary hover:ink-primary'
            }`}
          >
            <Sliders className="w-4 h-4" />
            Application Config
          </button>
        </div>
      </div>

      {/* TAB 1: USER MANAGEMENT */}
      {activeTab === 'users' && (
        <div className="space-y-5">
          {/* Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="surface-card border border-theme rounded-xl p-4">
              <div className="text-xs ink-muted">Total Employee Accounts</div>
              <div className="text-2xl font-bold font-mono-num ink-primary mt-1">
                {loadingUsers ? '—' : users.length}
              </div>
            </div>
            <div className="surface-card border border-theme rounded-xl p-4">
              <div className="text-xs ink-muted">Active Accounts</div>
              <div className="text-2xl font-bold font-mono-num text-emerald-700 dark:text-emerald-400 mt-1">
                {loadingUsers ? '—' : activeCount}
              </div>
            </div>
            <div className="surface-card border border-theme rounded-xl p-4">
              <div className="text-xs ink-muted">Administrators</div>
              <div className="text-2xl font-bold font-mono-num ink-primary mt-1">
                {loadingUsers
                  ? '—'
                  : users.filter((u) => u.role === 'Administrator' && u.active).length}
              </div>
            </div>
          </div>

          {usersError && (
            <div
              role="alert"
              className="rounded-xl border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/35 px-4 py-3 text-sm text-red-800 dark:text-red-300 flex items-center justify-between gap-3"
            >
              <span>{usersError}</span>
              <button
                type="button"
                onClick={loadUsers}
                className="text-xs font-semibold underline whitespace-nowrap"
              >
                Retry
              </button>
            </div>
          )}

          {/* Users Card */}
          <section className="surface-card border border-theme rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-theme flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base sm:text-lg font-semibold ink-primary">
                  Employee Directory &amp; Role Access
                </h2>
                <p className="text-xs sm:text-sm ink-muted">
                  All user provisioning and role changes execute server-side in the{' '}
                  <code className="font-mono-num">admin-users</code> Edge Function.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={loadingUsers}
                  onClick={loadUsers}
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg surface-subtle border border-theme hover:border-accent ink-secondary hover:ink-primary text-xs font-medium whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingUsers ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
                <button
                  type="button"
                  onClick={openCreateUser}
                  className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-lg bg-accent text-sm font-semibold whitespace-nowrap"
                >
                  <UserPlus className="w-4 h-4" />
                  Add New User
                </button>
              </div>
            </div>

            {loadingUsers ? (
              <div className="p-6 space-y-3">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-12 rounded-lg surface-subtle animate-pulse" />
                ))}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="surface-subtle border-b border-theme text-xs ink-secondary">
                      <th className="text-left font-semibold py-3 px-4">Employee</th>
                      <th className="text-left font-semibold py-3 px-4">Username / Email</th>
                      <th className="text-left font-semibold py-3 px-4">Role</th>
                      <th className="text-left font-semibold py-3 px-4">Department</th>
                      <th className="text-left font-semibold py-3 px-4">Status</th>
                      <th className="text-right font-semibold py-3 px-4">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y border-theme">
                    {users.map((profile) => {
                      const isSelf = profile.id === currentUser.id;
                      return (
                        <tr
                          key={profile.id}
                          className="hover:bg-[var(--surface-hover)]/40 transition-colors"
                        >
                          <td className="py-3 px-4">
                            <div className="font-semibold ink-primary">
                              {profile.displayName}
                              {isSelf && (
                                <span className="ml-1.5 text-[11px] font-medium text-accent">
                                  (You)
                                </span>
                              )}
                            </div>
                            <div className="text-xs font-mono-num ink-muted">
                              {profile.employeeCode}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-mono-num font-medium ink-primary">
                              @{profile.username}
                            </div>
                            <div className="text-xs ink-muted">{profile.email}</div>
                          </td>
                          <td className="py-3 px-4 font-medium ink-primary whitespace-nowrap">
                            {profile.role}
                          </td>
                          <td className="py-3 px-4 ink-secondary">{profile.department}</td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span
                              className={`text-xs font-semibold ${
                                profile.active
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-red-600 dark:text-red-400'
                              }`}
                            >
                              {profile.active ? 'Active' : 'Deactivated'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={busyUserAction}
                                onClick={() => openEditUser(profile)}
                                title="Edit user"
                                className="p-2 rounded-lg ink-secondary hover:ink-primary hover:bg-[var(--surface-hover)]"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              {!isSelf && (
                                <button
                                  type="button"
                                  disabled={busyUserAction}
                                  onClick={() => handleToggleActive(profile)}
                                  title={profile.active ? 'Deactivate user' : 'Reactivate user'}
                                  className="p-2 rounded-lg ink-secondary hover:ink-primary hover:bg-[var(--surface-hover)]"
                                >
                                  {profile.active ? (
                                    <UserX className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                                  ) : (
                                    <UserCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                                  )}
                                </button>
                              )}
                              {!isSelf && (
                                <button
                                  type="button"
                                  disabled={busyUserAction}
                                  onClick={() => setDeleteTarget(profile)}
                                  title="Delete user"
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
            )}
          </section>

          {/* Add / Edit User Modal */}
          {showUserForm && (
            <div
              role="dialog"
              aria-modal="true"
              className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px] flex items-center justify-center p-4"
            >
              <div className="surface-card border border-theme rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden">
                <div className="px-5 py-4 border-b border-theme flex items-center justify-between">
                  <div>
                    <h3 className="text-base font-bold ink-primary">
                      {editingUserId ? 'Edit Employee Account' : 'Create New Employee Account'}
                    </h3>
                    <p className="text-xs ink-muted">
                      Provisions a Supabase Auth account and role profile server-side.
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Close modal"
                    onClick={() => setShowUserForm(false)}
                    className="p-2 rounded-lg ink-secondary hover:ink-primary"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form onSubmit={handleSaveUser} className="p-5 space-y-4">
                  {userFormError && (
                    <div
                      role="alert"
                      className="rounded-lg border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
                    >
                      {userFormError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-medium ink-primary mb-1">
                        Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Rajesh Patel"
                        value={formDisplayName}
                        onChange={(e) => setFormDisplayName(e.target.value)}
                        className="huliot-input w-full min-h-[40px] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium ink-primary mb-1">
                        Username *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. rajesh.p"
                        value={formUsername}
                        onChange={(e) => setFormUsername(e.target.value)}
                        className="huliot-input w-full min-h-[40px] px-3 py-2 text-sm font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium ink-primary mb-1">
                        Email Address *
                      </label>
                      <input
                        type="email"
                        required
                        placeholder="employee@company.com"
                        value={formEmail}
                        onChange={(e) => setFormEmail(e.target.value)}
                        className="huliot-input w-full min-h-[40px] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium ink-primary mb-1">Role *</label>
                      <select
                        value={formRole}
                        onChange={(e) => setFormRole(e.target.value as UserRole)}
                        className="huliot-input w-full min-h-[40px] px-3 py-2 text-sm"
                      >
                        {ALL_ROLES.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium ink-primary mb-1">
                        Department
                      </label>
                      <input
                        type="text"
                        placeholder="Extrusion — Line 01–04"
                        value={formDepartment}
                        onChange={(e) => setFormDepartment(e.target.value)}
                        className="huliot-input w-full min-h-[40px] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium ink-primary mb-1">
                        Employee Code *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="HUL-OP-105"
                        value={formEmpCode}
                        onChange={(e) => setFormEmpCode(e.target.value)}
                        className="huliot-input w-full min-h-[40px] px-3 py-2 text-sm font-mono-num"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium ink-primary mb-1">
                      {editingUserId
                        ? 'Set New Password (leave blank to keep existing, min 10 chars)'
                        : 'Initial Password * (min 10 characters)'}
                    </label>
                    <input
                      type="password"
                      required={!editingUserId}
                      minLength={editingUserId ? undefined : 10}
                      autoComplete="new-password"
                      placeholder={
                        editingUserId
                          ? 'Leave blank to keep current password'
                          : 'Enter a strong temporary password'
                      }
                      value={formPassword}
                      onChange={(e) => setFormPassword(e.target.value)}
                      className="huliot-input w-full min-h-[40px] px-3 py-2 text-sm"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-theme">
                    <button
                      type="button"
                      disabled={busyUserAction}
                      onClick={() => setShowUserForm(false)}
                      className="px-4 py-2 min-h-[40px] rounded-lg surface-subtle ink-secondary hover:ink-primary text-sm font-medium"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={busyUserAction}
                      className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-lg bg-accent text-sm font-semibold disabled:opacity-60"
                    >
                      {busyUserAction ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4" />
                      )}
                      {editingUserId ? 'Save Changes' : 'Create User'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: APPLICATION CONFIGURATION */}
      {activeTab === 'config' && (
        <div className="space-y-6">
          {configError && (
            <div
              role="alert"
              className="rounded-xl border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/35 px-4 py-3 text-sm text-red-800 dark:text-red-300"
            >
              {configError}
            </div>
          )}

          {/* Sticky Save Banner when unsaved config changes exist */}
          {configDirty && (
            <div className="surface-card border border-accent rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm ink-primary font-medium">
                You have unsaved plant configuration changes.
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={savingConfig}
                  onClick={() => {
                    setConfigDraft(config);
                    setConfigDirty(false);
                  }}
                  className="px-3.5 py-2 text-xs font-medium rounded-lg surface-subtle ink-secondary hover:ink-primary"
                >
                  Discard
                </button>
                <button
                  type="button"
                  disabled={savingConfig}
                  onClick={handleSaveConfig}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-accent"
                >
                  {savingConfig ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  )}
                  Save Plant Configuration
                </button>
              </div>
            </div>
          )}

          {/* Company Identity & Printed Report Metadata */}
          <section className="surface-card border border-theme rounded-xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-theme pb-3">
              <div className="flex items-center gap-2.5">
                <Building2 className="w-5 h-5 text-accent" />
                <div>
                  <h2 className="text-base sm:text-lg font-semibold ink-primary">
                    Company Identity &amp; Print Header / Footer
                  </h2>
                  <p className="text-xs sm:text-sm ink-muted">
                    Applies to all printed and archived PDF reports across all users.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={savingConfig}
                onClick={() => setConfirmResetConfig(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg surface-subtle border border-theme hover:border-accent text-xs font-medium ink-secondary hover:ink-primary"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Defaults
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium ink-primary mb-1">Company Name</label>
                <input
                  type="text"
                  value={configDraft.companyName}
                  onChange={(e) => patchConfigDraft({ companyName: e.target.value })}
                  className="huliot-input w-full min-h-[42px] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium ink-primary mb-1">
                  Division / Department Title
                </label>
                <input
                  type="text"
                  value={configDraft.companyDivision}
                  onChange={(e) => patchConfigDraft({ companyDivision: e.target.value })}
                  className="huliot-input w-full min-h-[42px] px-3 py-2 text-sm"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-medium ink-primary mb-1">
                  Registered Plant Address (Printed on Report Footer)
                </label>
                <input
                  type="text"
                  value={configDraft.companyAddress}
                  onChange={(e) => patchConfigDraft({ companyAddress: e.target.value })}
                  className="huliot-input w-full min-h-[42px] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium ink-primary mb-1">
                  Short Sidebar Address
                </label>
                <input
                  type="text"
                  value={configDraft.companyShortAddress}
                  onChange={(e) => patchConfigDraft({ companyShortAddress: e.target.value })}
                  className="huliot-input w-full min-h-[42px] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium ink-primary mb-1">
                  Custom Print Footer Note
                </label>
                <input
                  type="text"
                  value={configDraft.printFooterNote}
                  onChange={(e) => patchConfigDraft({ printFooterNote: e.target.value })}
                  className="huliot-input w-full min-h-[42px] px-3 py-2 text-sm"
                />
              </div>
            </div>
          </section>

          {/* Workflow Rules */}
          <section className="surface-card border border-theme rounded-xl p-5 sm:p-6 space-y-4">
            <div className="border-b border-theme pb-3">
              <h2 className="text-base sm:text-lg font-semibold ink-primary">
                Workflow &amp; Print Policies
              </h2>
              <p className="text-xs sm:text-sm ink-muted">
                Control duplex printing rules for the combined Extruder Master sheet.
              </p>
            </div>

            <label className="flex items-start justify-between gap-4 cursor-pointer">
              <div>
                <div className="text-sm font-medium ink-primary">
                  Require Both Front (Page 1) &amp; Back (Page 2) Before Printing Master Form
                </div>
                <p className="text-xs ink-muted mt-0.5">
                  When enabled, the two-sided Extruder Production Parameters - Master sheet unlocks
                  Print / Save PDF only after both sides are complete. Belling and Daily Rejection
                  reports remain independent.
                </p>
              </div>
              <input
                type="checkbox"
                checked={configDraft.requireBothPagesToPrintMaster}
                onChange={(e) =>
                  patchConfigDraft({ requireBothPagesToPrintMaster: e.target.checked })
                }
                className="w-5 h-5 mt-0.5 accent-[var(--accent)] cursor-pointer shrink-0"
              />
            </label>
          </section>

          {/* Shifts & Production Lines */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="surface-card border border-theme rounded-xl p-5 space-y-4">
              <div className="border-b border-theme pb-2.5">
                <h3 className="text-base font-semibold ink-primary">Shift Schedules</h3>
                <p className="text-xs ink-muted">Available shifts across all forms &amp; filters.</p>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="e.g. Shift A (06:00–14:00)"
                  value={newShiftText}
                  onChange={(e) => setNewShiftText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddShift();
                    }
                  }}
                  className="huliot-input flex-1 min-h-[40px] px-3 py-2 text-sm"
                />
                <button
                  type="button"
                  onClick={handleAddShift}
                  className="inline-flex items-center gap-1 px-3.5 py-2 min-h-[40px] rounded-lg bg-accent text-xs font-semibold whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  Add
                </button>
              </div>
              <ul className="divide-y border-theme text-sm">
                {configDraft.shifts.map((s) => (
                  <li key={s} className="py-2 flex items-center justify-between gap-2">
                    <span className="ink-primary">{s}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveShift(s)}
                      aria-label={`Remove ${s}`}
                      className="p-1.5 rounded-md ink-muted hover:text-red-600 dark:hover:text-red-400"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>

            <section className="surface-card border border-theme rounded-xl p-5 space-y-4">
              <div className="border-b border-theme pb-2.5">
                <h3 className="text-base font-semibold ink-primary">Production Lines</h3>
                <p className="text-xs ink-muted">
                  Autocomplete line suggestions for Extruder &amp; Rejection forms.
                </p>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="e.g. Line 07"
                  value={newLineText}
                  onChange={(e) => setNewLineText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddLine();
                    }
                  }}
                  className="huliot-input flex-1 min-h-[40px] px-3 py-2 text-sm"
                />
                <button
                  type="button"
                  onClick={handleAddLine}
                  className="inline-flex items-center gap-1 px-3.5 py-2 min-h-[40px] rounded-lg bg-accent text-xs font-semibold whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  Add
                </button>
              </div>
              <ul className="divide-y border-theme text-sm">
                {configDraft.productionLines.map((line) => (
                  <li key={line} className="py-2 flex items-center justify-between gap-2">
                    <span className="font-mono-num ink-primary">{line}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveLine(line)}
                      aria-label={`Remove ${line}`}
                      className="p-1.5 rounded-md ink-muted hover:text-red-600 dark:hover:text-red-400"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={!configDirty || savingConfig}
              onClick={handleSaveConfig}
              className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-lg bg-accent text-sm font-semibold disabled:opacity-50"
            >
              {savingConfig ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              Save Plant Configuration
            </button>
          </div>
        </div>
      )}

      {/* Confirmation Dialogs */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete employee account?"
        message={
          deleteTarget
            ? `Permanently delete "${deleteTarget.displayName}" (@${deleteTarget.username})? Accounts that have already authored production records cannot be deleted and should be deactivated instead.`
            : ''
        }
        confirmLabel="Delete Account"
        cancelLabel="Cancel"
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />

      <ConfirmDialog
        open={confirmResetConfig}
        title="Reset application configuration?"
        message="This will restore the default Huliot company name, Savli GIDC address, shift schedules, production lines, and print settings in Supabase."
        confirmLabel="Reset Config"
        cancelLabel="Cancel"
        destructive
        onCancel={() => setConfirmResetConfig(false)}
        onConfirm={async () => {
          setConfirmResetConfig(false);
          try {
            await resetConfig();
            onNotify('Application configuration reset to Huliot defaults.', 'info');
          } catch (err) {
            onNotify(
              err instanceof Error ? err.message : 'Failed to reset configuration.',
              'info'
            );
          }
        }}
      />
    </div>
  );
};
