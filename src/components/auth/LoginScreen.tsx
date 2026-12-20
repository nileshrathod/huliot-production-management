import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  MapPin,
} from 'lucide-react';
import { COMPANY_INFO } from '../../config/company';
import { useAppConfig } from '../../context/AppConfigContext';
import { requestPasswordReset, signInWithEmailPassword } from '../../services/auth';
import { isSupabaseConfigured, supabaseConfigError } from '../../services/supabaseClient';
import { UserProfile } from '../../types/production';

interface LoginScreenProps {
  externalNotice?: string | null;
  onLoginSuccess: (user: UserProfile) => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  externalNotice = null,
  onLoginSuccess,
}) => {
  const { config } = useAppConfig();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetMode, setResetMode] = useState(false);
  const [resetSentMessage, setResetSentMessage] = useState<string | null>(null);
  const [logoFailed, setLogoFailed] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResetSentMessage(null);
    setSubmitting(true);

    try {
      if (resetMode) {
        const res = await requestPasswordReset(email);
        if (res.success) {
          setResetSentMessage(
            'If an active account exists for that email address, a password reset link has been sent.'
          );
        } else {
          setError(res.error);
        }
        return;
      }

      const result = await signInWithEmailPassword(email, password);
      if (result.success) {
        onLoginSuccess(result.user);
      } else {
        setError(result.error);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen surface-canvas flex flex-col lg:flex-row">
      {/* Left Brand Panel (Desktop) */}
      <div
        className="lg:w-[44%] xl:w-[46%] text-white p-8 sm:p-12 flex flex-col justify-between gap-10"
        style={{
          background: 'linear-gradient(155deg, #005c32 0%, #113020 62%, #0a1f14 100%)',
        }}
      >
        <div className="space-y-8">
          <div className="inline-flex items-center bg-white rounded-xl px-4 py-2.5 shadow-sm">
            {!logoFailed ? (
              <img
                src={COMPANY_INFO.logoPath}
                alt={config.companyName}
                referrerPolicy="no-referrer"
                onError={() => setLogoFailed(true)}
                className="h-9 w-auto object-contain"
              />
            ) : (
              <span className="text-xl font-bold text-[#00a45a] tracking-tight">
                {config.companyShortName}
              </span>
            )}
          </div>

          <div className="space-y-4 max-w-md">
            <h1 className="text-3xl sm:text-4xl font-bold leading-tight tracking-tight text-balance">
              Extrusion Production Parameter Management
            </h1>
            <p className="text-sm sm:text-base text-white/80 leading-relaxed">
              Digital production records for {config.companyName}. Complete Front &amp; Back
              Extruder Master sheets, Belling Machine reports, and Daily Rejection reports with
              centralized cloud storage and archived PDF records.
            </p>
          </div>
        </div>

        <div className="space-y-4 border-t border-white/15 pt-6 text-xs sm:text-sm text-white/75">
          <div className="flex items-start gap-2.5">
            <MapPin className="w-4 h-4 text-[#5fd246] shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-white">{config.companyName}</div>
              <div className="mt-0.5 leading-relaxed">{config.companyAddress}</div>
            </div>
          </div>
          <div className="text-xs text-white/60">
            Authorized Personnel Only · Accounts are provisioned by the Plant Administrator
          </div>
        </div>
      </div>

      {/* Right Login Form Panel */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10 lg:p-14">
        <div className="w-full max-w-md space-y-6">
          <div className="space-y-1.5">
            <h2 className="text-2xl font-bold ink-primary tracking-tight">
              {resetMode ? 'Reset Password' : 'Sign in to Workspace'}
            </h2>
            <p className="text-sm ink-secondary">
              {resetMode
                ? 'Enter your registered employee email to receive a password reset link.'
                : 'Sign in with your assigned employee email and password.'}
            </p>
          </div>

          {!isSupabaseConfigured && (
            <div
              role="alert"
              className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-4 flex items-start gap-3 text-xs sm:text-sm text-amber-900 dark:text-amber-200 leading-relaxed"
            >
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-semibold">Backend Configuration Required</div>
                <div>{supabaseConfigError}</div>
              </div>
            </div>
          )}

          {externalNotice && (
            <div
              role="alert"
              className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-xs sm:text-sm text-amber-900 dark:text-amber-200"
            >
              {externalNotice}
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className="surface-card border border-theme rounded-xl p-6 space-y-4"
          >
            {error && (
              <div
                role="alert"
                className="rounded-lg border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs sm:text-sm text-red-700 dark:text-red-300"
              >
                {error}
              </div>
            )}

            {resetSentMessage && (
              <div
                role="status"
                className="rounded-lg border border-emerald-300 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 text-xs sm:text-sm text-emerald-800 dark:text-emerald-200 flex items-start gap-2"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{resetSentMessage}</span>
              </div>
            )}

            <div>
              <label htmlFor="login-email" className="block text-sm font-medium ink-primary mb-1.5">
                Employee Email
              </label>
              <input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                disabled={!isSupabaseConfigured || submitting}
                placeholder="name@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="huliot-input w-full min-h-[46px] px-3.5 py-2.5 text-base"
              />
            </div>

            {!resetMode && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="login-password" className="block text-sm font-medium ink-primary">
                    Password
                  </label>
                  <button
                    type="button"
                    disabled={!isSupabaseConfigured || submitting}
                    onClick={() => {
                      setResetMode(true);
                      setError(null);
                      setResetSentMessage(null);
                    }}
                    className="text-xs font-medium text-accent hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    disabled={!isSupabaseConfigured || submitting}
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="huliot-input w-full min-h-[46px] pl-3.5 pr-12 py-2.5 text-base"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-md ink-muted hover:ink-primary transition-colors"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={!isSupabaseConfigured || submitting}
              className="w-full min-h-[46px] rounded-lg bg-accent font-semibold text-base flex items-center justify-center gap-2 transition-colors mt-2 disabled:opacity-55 disabled:cursor-not-allowed"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : resetMode ? (
                <KeyRound className="w-4 h-4" />
              ) : (
                <Lock className="w-4 h-4" />
              )}
              {submitting
                ? resetMode
                  ? 'Sending Reset Link...'
                  : 'Signing In...'
                : resetMode
                  ? 'Send Password Reset Link'
                  : 'Sign In'}
            </button>

            {resetMode && (
              <button
                type="button"
                onClick={() => {
                  setResetMode(false);
                  setError(null);
                  setResetSentMessage(null);
                }}
                className="w-full text-center text-xs font-medium ink-secondary hover:ink-primary pt-1"
              >
                Return to Sign In
              </button>
            )}
          </form>

          <p className="text-xs ink-muted text-center leading-relaxed">
            Need an account or role update? Contact your Plant Administrator. Public self-registration
            is disabled.
          </p>
        </div>
      </div>
    </div>
  );
};
