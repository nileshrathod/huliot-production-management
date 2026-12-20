import React from 'react';
import { Building2, LogOut, Shield, ShieldCheck, Sliders, User } from 'lucide-react';
import { useAppConfig } from '../../context/AppConfigContext';
import { getRolePermissions } from '../../services/auth';
import { UserProfile } from '../../types/production';

interface ProfileViewProps {
  user: UserProfile;
  userRecordCount: number;
  onOpenSettings: () => void;
  onOpenAdminPanel?: () => void;
  onLogout: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  user,
  userRecordCount,
  onOpenSettings,
  onOpenAdminPanel,
  onLogout,
}) => {
  const { config } = useAppConfig();
  const perms = getRolePermissions(user.role);

  const permissionItems = [
    {
      label: 'View all factory production records & archived PDFs',
      allowed: perms.canViewAllFactoryRecords,
    },
    {
      label: 'View, search, print & download own records and archived PDFs',
      allowed: perms.canViewOwnRecords,
    },
    { label: 'Create new production forms', allowed: perms.canCreateForms },
    { label: 'Edit own Draft production records', allowed: perms.canEditOwnDrafts },
    {
      label: 'Edit Completed records & records created by other staff',
      allowed: perms.canEditAnyRecord,
    },
    {
      label: 'Delete production records and archived PDF versions',
      allowed: perms.canDeleteRecords,
    },
    { label: 'Access Admin Panel (Users & Plant Configuration)', allowed: perms.canAccessAdminPanel },
  ];

  return (
    <div className="space-y-6 max-w-3xl pb-10">
      <div>
        <h1 className="text-2xl font-bold ink-primary tracking-tight">User Profile</h1>
        <p className="text-sm ink-secondary mt-1">
          Authenticated employee profile and server-enforced role permissions.
        </p>
      </div>

      {/* Identity Card */}
      <section className="surface-card border border-theme rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-theme">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0">
              <User className="w-7 h-7" />
            </div>
            <div>
              <h2 className="text-xl font-bold ink-primary">{user.displayName}</h2>
              <div className="text-sm ink-secondary mt-0.5">
                {user.role} · <span className="font-mono-num">{user.employeeCode}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {perms.canAccessAdminPanel && onOpenAdminPanel && (
              <button
                type="button"
                onClick={onOpenAdminPanel}
                className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-lg bg-accent text-sm font-semibold whitespace-nowrap"
              >
                <Shield className="w-4 h-4" />
                Admin Panel
              </button>
            )}
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-lg surface-subtle border border-theme hover:border-accent ink-primary text-sm font-medium whitespace-nowrap"
            >
              <Sliders className="w-4 h-4" />
              Theme &amp; Settings
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-medium whitespace-nowrap"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <span className="text-xs ink-muted block">Username</span>
            <span className="font-mono-num font-medium ink-primary">{user.username}</span>
          </div>
          <div>
            <span className="text-xs ink-muted block">Email</span>
            <span className="font-medium ink-primary">{user.email}</span>
          </div>
          <div>
            <span className="text-xs ink-muted block">Department</span>
            <span className="font-medium ink-primary">{user.department}</span>
          </div>
          <div>
            <span className="text-xs ink-muted block">Records Authored</span>
            <span className="font-mono-num font-semibold ink-primary">{userRecordCount}</span>
          </div>
        </div>
      </section>

      {/* Role Permissions */}
      <section className="surface-card border border-theme rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2.5 border-b border-theme pb-3">
          <ShieldCheck className="w-5 h-5 text-accent" />
          <div>
            <h3 className="text-base font-semibold ink-primary">Role Access Scope ({user.role})</h3>
            <p className="text-xs ink-muted">
              Enforced on the backend via PostgreSQL Row-Level Security and private Storage policies.
            </p>
          </div>
        </div>

        <ul className="divide-y border-theme text-sm">
          {permissionItems.map((item) => (
            <li key={item.label} className="py-2.5 flex items-center justify-between gap-4">
              <span className="ink-primary">{item.label}</span>
              <span
                className={`text-xs font-semibold ${
                  item.allowed ? 'text-emerald-700 dark:text-emerald-400' : 'ink-muted'
                }`}
              >
                {item.allowed ? 'Allowed' : 'Restricted'}
              </span>
            </li>
          ))}
        </ul>
      </section>

      {/* Plant Information */}
      <section className="surface-subtle border border-theme rounded-xl p-5 flex items-start gap-3 text-xs sm:text-sm ink-secondary">
        <Building2 className="w-5 h-5 text-accent shrink-0 mt-0.5" />
        <div>
          <div className="font-semibold ink-primary">{config.companyName}</div>
          <div className="mt-0.5 leading-relaxed">{config.companyAddress}</div>
        </div>
      </section>
    </div>
  );
};
