import React, { useState } from 'react';
import {
  FilePlus2,
  FolderOpen,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings,
  Shield,
  Sun,
  User,
  X,
} from 'lucide-react';
import { COMPANY_INFO } from '../../config/company';
import { useAppConfig } from '../../context/AppConfigContext';
import { useTheme } from '../../context/ThemeContext';
import { NavigationSection, UserProfile } from '../../types/production';

interface AppShellProps {
  user: UserProfile;
  canCreate: boolean;
  canAccessAdmin: boolean;
  activeSection: NavigationSection;
  breadcrumbTitle: string;
  onNavigate: (section: NavigationSection) => void;
  onLogout: () => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  user,
  canCreate,
  canAccessAdmin,
  activeSection,
  breadcrumbTitle,
  onNavigate,
  onLogout,
  children,
}) => {
  const { preferences, toggleThemeMode } = useTheme();
  const { config } = useAppConfig();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);

  const navItems: {
    id: NavigationSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    hidden?: boolean;
  }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'new-form', label: 'New Production Form', icon: FilePlus2, hidden: !canCreate },
    { id: 'saved-records', label: 'Saved Applications', icon: FolderOpen },
    { id: 'search-records', label: 'Search Records', icon: Search },
    { id: 'admin-panel', label: 'Admin Panel', icon: Shield, hidden: !canAccessAdmin },
    { id: 'settings', label: 'Settings', icon: Settings },
    { id: 'profile', label: 'User Profile', icon: User },
  ];

  const handleSelectNav = (id: NavigationSection) => {
    setMobileMenuOpen(false);
    onNavigate(id);
  };

  const renderBrandLockup = () => (
    <div className="flex items-center gap-2.5 min-w-0">
      <div className="bg-white rounded-lg px-2.5 py-1.5 border border-slate-200/80 shrink-0">
        {!logoFailed ? (
          <img
            src={COMPANY_INFO.logoPath}
            alt={COMPANY_INFO.name}
            referrerPolicy="no-referrer"
            onError={() => setLogoFailed(true)}
            className="h-6 w-auto object-contain"
          />
        ) : (
          <span className="text-sm font-bold text-[#00a45a]">Huliot India</span>
        )}
      </div>
    </div>
  );

  const renderNavList = () => (
    <nav aria-label="Main navigation" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
      {navItems
        .filter((item) => !item.hidden)
        .map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectNav(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 min-h-[44px] rounded-lg text-sm font-medium transition-colors text-left ${
                active
                  ? 'bg-accent shadow-xs'
                  : 'ink-secondary hover:ink-primary hover:bg-[var(--surface-hover)]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}

      <div className="pt-3 mt-3 border-t border-theme">
        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            onLogout();
          }}
          className="w-full flex items-center gap-3 px-3.5 py-2.5 min-h-[44px] rounded-lg text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/35 transition-colors text-left"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>Logout</span>
        </button>
      </div>
    </nav>
  );

  return (
    <div className="min-h-screen surface-canvas flex no-print">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 xl:w-[268px] shrink-0 surface-card border-r border-theme sticky top-0 h-screen">
        <div className="px-4 py-4 border-b border-theme">
          {renderBrandLockup()}
          <div className="mt-2.5 text-xs font-medium ink-muted leading-snug">
            Production Management
          </div>
        </div>

        {renderNavList()}

        <div className="px-4 py-3.5 border-t border-theme text-[11px] ink-muted leading-relaxed">
          <div className="font-semibold ink-secondary">{config.companyName}</div>
          <div className="mt-0.5">{config.companyShortAddress}</div>
        </div>
      </aside>

      {/* Mobile Slide-out Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full surface-card border-r border-theme flex flex-col shadow-2xl">
            <div className="px-4 py-3.5 border-b border-theme flex items-center justify-between gap-2">
              {renderBrandLockup()}
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 rounded-lg ink-secondary hover:ink-primary hover:bg-[var(--surface-hover)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderNavList()}
            <div className="px-4 py-3.5 border-t border-theme text-[11px] ink-muted">
              <div className="font-semibold ink-secondary">{config.companyName}</div>
              <div className="mt-0.5">{config.companyShortAddress}</div>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Compact Single-Row Top Header (keeps mobile sticky height minimal) */}
        <header className="sticky top-0 z-30 h-14 sm:h-16 surface-card border-b border-theme px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-1.5 rounded-lg ink-primary hover:bg-[var(--surface-hover)]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0 flex items-center gap-2 text-sm">
              <span className="hidden sm:inline ink-muted whitespace-nowrap">Huliot Extrusion</span>
              <span className="hidden sm:inline ink-muted" aria-hidden="true">
                /
              </span>
              <span className="font-semibold ink-primary truncate">{breadcrumbTitle}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleThemeMode}
              title={
                preferences.themeMode === 'light' ? 'Switch to dark theme' : 'Switch to light theme'
              }
              aria-label={
                preferences.themeMode === 'light' ? 'Switch to dark theme' : 'Switch to light theme'
              }
              className="p-2 min-h-[38px] min-w-[38px] rounded-lg surface-subtle border border-theme ink-primary hover:border-accent flex items-center justify-center transition-colors"
            >
              {preferences.themeMode === 'light' ? (
                <Moon className="w-4 h-4" />
              ) : (
                <Sun className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => handleSelectNav('profile')}
              className="flex items-center gap-2.5 pl-2 pr-3 py-1.5 min-h-[38px] rounded-lg surface-subtle border border-theme hover:border-accent transition-colors"
            >
              <span className="w-6 h-6 rounded-md bg-accent flex items-center justify-center text-xs font-bold shrink-0">
                {user.displayName.charAt(0).toUpperCase()}
              </span>
              <span className="hidden sm:block text-left leading-tight">
                <span className="block text-xs font-semibold ink-primary whitespace-nowrap">
                  {user.displayName}
                </span>
                <span className="block text-[10px] ink-muted whitespace-nowrap">{user.role}</span>
              </span>
            </button>
          </div>
        </header>

        {/* Scrollable Workspace Viewport */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 sm:py-8 max-w-[1360px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
};
