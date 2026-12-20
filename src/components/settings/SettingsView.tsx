import React, { useState } from 'react';
import {
  Check,
  Cloud,
  Moon,
  Palette,
  RotateCcw,
  Sun,
} from 'lucide-react';
import { ACCENT_PRESETS } from '../../config/company';
import { useAppConfig } from '../../context/AppConfigContext';
import { useTheme } from '../../context/ThemeContext';
import { UserProfile } from '../../types/production';

interface SettingsViewProps {
  user: UserProfile;
  totalRecordCount: number;
  archivedPdfCount: number;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  user,
  totalRecordCount,
  archivedPdfCount,
}) => {
  const { config } = useAppConfig();
  const {
    preferences,
    setThemeMode,
    setAccentColor,
    updatePreferences,
    resetPreferences,
  } = useTheme();

  const [hexDraft, setHexDraft] = useState(preferences.accentColor);

  const handleHexInputChange = (val: string) => {
    setHexDraft(val);
    if (/^#[0-9a-fA-F]{6}$/.test(val.trim())) {
      setAccentColor(val.trim());
    }
  };

  return (
    <div className="space-y-6 max-w-4xl pb-10">
      <div>
        <h1 className="text-2xl font-bold ink-primary tracking-tight">Settings &amp; Appearance</h1>
        <p className="text-sm ink-secondary mt-1">
          Personalize light/dark mode, accent colors, and table defaults for{' '}
          <strong className="ink-primary">{user.displayName}</strong>. Preferences sync to your
          account profile and never alter saved production records.
        </p>
      </div>

      {/* Theme Mode (Light / Dark) */}
      <section className="surface-card border border-theme rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-theme pb-3">
          <div>
            <h2 className="text-base sm:text-lg font-semibold ink-primary">Display Theme</h2>
            <p className="text-xs sm:text-sm ink-muted">
              Switch between crisp daylight mode for bright plant floors and low-glare dark mode.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              resetPreferences();
              setHexDraft('#00a45a');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg surface-subtle border border-theme hover:border-accent ink-primary whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset to Default
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => setThemeMode('light')}
            className={`text-left rounded-xl p-4 border-2 transition-colors flex items-start gap-3.5 ${
              preferences.themeMode === 'light'
                ? 'border-accent bg-accent-soft'
                : 'border-theme surface-card hover:border-accent'
            }`}
          >
            <div className="w-10 h-10 rounded-lg bg-white border border-slate-200 text-amber-600 flex items-center justify-center shrink-0">
              <Sun className="w-5 h-5" />
            </div>
            <div>
              <div className="font-semibold text-sm ink-primary">Light Theme</div>
              <p className="text-xs ink-secondary mt-0.5">
                High-contrast white surfaces with cool neutral canvas, modeled on Huliot India&apos;s
                corporate identity.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setThemeMode('dark')}
            className={`text-left rounded-xl p-4 border-2 transition-colors flex items-start gap-3.5 ${
              preferences.themeMode === 'dark'
                ? 'border-accent bg-accent-soft'
                : 'border-theme surface-card hover:border-accent'
            }`}
          >
            <div className="w-10 h-10 rounded-lg bg-[#0b120e] border border-[#24352b] text-emerald-400 flex items-center justify-center shrink-0">
              <Moon className="w-5 h-5" />
            </div>
            <div>
              <div className="font-semibold text-sm ink-primary">Dark Theme</div>
              <p className="text-xs ink-secondary mt-0.5">
                Reduced glare for night-shift extrusion consoles and dim control rooms with
                accessible text contrast.
              </p>
            </div>
          </button>
        </div>
      </section>

      {/* Accent Color Palette & Custom Color Picker */}
      <section className="surface-card border border-theme rounded-xl p-5 sm:p-6 space-y-5">
        <div className="border-b border-theme pb-3 flex items-center gap-2.5">
          <Palette className="w-5 h-5 text-accent" />
          <div>
            <h2 className="text-base sm:text-lg font-semibold ink-primary">Accent Color Palette</h2>
            <p className="text-xs sm:text-sm ink-muted">
              Applies consistently across navigation highlights, primary buttons, active tabs, focus
              rings, and links.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {ACCENT_PRESETS.map((preset) => {
            const active =
              preferences.accentColor.toLowerCase() === preset.hex.toLowerCase();
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setAccentColor(preset.hex);
                  setHexDraft(preset.hex);
                }}
                className={`text-left rounded-xl p-3 border transition-all flex items-center gap-3 ${
                  active
                    ? 'border-accent bg-accent-soft'
                    : 'surface-card border-theme hover:border-accent'
                }`}
              >
                <span
                  className="w-8 h-8 rounded-lg shrink-0 flex items-center justify-center text-white shadow-xs"
                  style={{ backgroundColor: preset.hex }}
                >
                  {active && <Check className="w-4 h-4" />}
                </span>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-semibold ink-primary truncate">
                    {preset.name}
                  </div>
                  <div className="text-[11px] font-mono-num ink-muted uppercase">{preset.hex}</div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Custom Color Picker */}
        <div className="pt-4 border-t border-theme flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-0.5">
            <label htmlFor="custom-accent-picker" className="text-sm font-semibold ink-primary block">
              Custom Accent Color
            </label>
            <p className="text-xs ink-muted">
              Choose any custom color; button foreground ink adjusts automatically for legibility.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <input
              id="custom-accent-picker"
              type="color"
              value={preferences.accentColor}
              onChange={(e) => {
                setAccentColor(e.target.value);
                setHexDraft(e.target.value);
              }}
              className="w-11 h-11 rounded-lg border border-theme cursor-pointer bg-transparent p-0.5"
            />
            <input
              type="text"
              aria-label="Custom accent hex code"
              value={hexDraft}
              onChange={(e) => handleHexInputChange(e.target.value)}
              className="huliot-input w-28 min-h-[42px] px-3 py-2 text-sm font-mono-num uppercase"
              placeholder="#00A45A"
            />
          </div>
        </div>
      </section>

      {/* Workspace & Table Preferences */}
      <section className="surface-card border border-theme rounded-xl p-5 sm:p-6 space-y-5">
        <div className="border-b border-theme pb-3">
          <h2 className="text-base sm:text-lg font-semibold ink-primary">
            Workflow &amp; Table Preferences
          </h2>
          <p className="text-xs sm:text-sm ink-muted">
            Saved to your employee profile in Supabase so preferences follow you across devices.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label
              htmlFor="pref-page-size"
              className="block text-sm font-medium ink-primary mb-1.5"
            >
              Default Saved Applications Page Size
            </label>
            <select
              id="pref-page-size"
              value={preferences.defaultPageSize}
              onChange={(e) =>
                updatePreferences({
                  defaultPageSize: Number(e.target.value) as 10 | 25 | 50 | 100,
                })
              }
              className="huliot-input w-full min-h-[44px] px-3.5 py-2 text-sm font-mono-num"
            >
              <option value={10}>10 records per page</option>
              <option value={25}>25 records per page</option>
              <option value={50}>50 records per page</option>
              <option value={100}>100 records per page</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="pref-default-shift"
              className="block text-sm font-medium ink-primary mb-1.5"
            >
              Default Shift for New Forms
            </label>
            <select
              id="pref-default-shift"
              value={preferences.defaultShift}
              onChange={(e) => updatePreferences({ defaultShift: e.target.value })}
              className="huliot-input w-full min-h-[44px] px-3.5 py-2 text-sm"
            >
              {config.shifts.map((shift) => (
                <option key={shift} value={shift}>
                  {shift}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="pt-2 flex items-start justify-between gap-4">
          <div>
            <div className="text-sm font-medium ink-primary">Automatic Cloud Draft Recovery</div>
            <p className="text-xs ink-muted mt-0.5">
              Periodically back up in-progress form entries to your private Supabase draft table so
              accidental refreshes or device switches do not lose operator readings.
            </p>
          </div>
          <input
            type="checkbox"
            aria-label="Enable automatic draft recovery"
            checked={preferences.autoSaveDrafts}
            onChange={(e) => updatePreferences({ autoSaveDrafts: e.target.checked })}
            className="w-5 h-5 mt-0.5 accent-[var(--accent)] cursor-pointer shrink-0"
          />
        </div>
      </section>

      {/* Cloud Storage Summary */}
      <section className="surface-card border border-theme rounded-xl p-5 sm:p-6 space-y-4">
        <div className="border-b border-theme pb-3 flex items-center gap-2.5">
          <Cloud className="w-5 h-5 text-accent" />
          <div>
            <h2 className="text-base sm:text-lg font-semibold ink-primary">
              Cloud Database &amp; Private PDF Archive
            </h2>
            <p className="text-xs sm:text-sm ink-muted">
              Production records, drafts, and archived PDF documents are persisted in Supabase
              (Mumbai, <span className="font-mono-num">ap-south-1</span>) with Row Level Security.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div className="surface-subtle border border-theme rounded-lg p-4">
            <span className="text-xs ink-muted block">Total Production Records</span>
            <span className="text-xl font-bold font-mono-num ink-primary">{totalRecordCount}</span>
          </div>
          <div className="surface-subtle border border-theme rounded-lg p-4">
            <span className="text-xs ink-muted block">Archived PDF Files</span>
            <span className="text-xl font-bold font-mono-num ink-primary">{archivedPdfCount}</span>
          </div>
        </div>

        <p className="text-xs ink-muted leading-relaxed">
          Archived PDF files are stored in the private <code className="font-mono-num">production-pdfs</code>{' '}
          bucket and delivered only via short-lived signed URLs for authorized users.
        </p>
      </section>
    </div>
  );
};
