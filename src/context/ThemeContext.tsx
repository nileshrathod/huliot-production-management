import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_USER_PREFERENCES } from '../config/company';
import { saveUserPreferencesToProfile } from '../services/auth';
import { ThemeMode, UserPreferences } from '../types/production';

interface ThemeContextValue {
  preferences: UserPreferences;
  setThemeMode: (mode: ThemeMode) => void;
  toggleThemeMode: () => void;
  setAccentColor: (hex: string) => void;
  updatePreferences: (patch: Partial<UserPreferences>) => void;
  resetPreferences: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function normalizeHex(hex: string): string {
  const clean = hex.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(clean)) return clean.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(clean)) {
    const r = clean[1];
    const g = clean[2];
    const b = clean[3];
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return DEFAULT_USER_PREFERENCES.accentColor;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const norm = normalizeHex(hex).slice(1);
  return {
    r: parseInt(norm.slice(0, 2), 16),
    g: parseInt(norm.slice(2, 4), 16),
    b: parseInt(norm.slice(4, 6), 16),
  };
}

function darkenHex(hex: string, factor: number): string {
  const { r, g, b } = hexToRgb(hex);
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  const nr = clamp(r * (1 - factor));
  const ng = clamp(g * (1 - factor));
  const nb = clamp(b * (1 - factor));
  return `#${nr.toString(16).padStart(2, '0')}${ng.toString(16).padStart(2, '0')}${nb.toString(16).padStart(2, '0')}`;
}

/**
 * Computes WCAG relative luminance to pick readable foreground ink (#ffffff or #0b120e)
 * on top of any user-selected custom accent color.
 */
function getAccessibleForeground(hex: string): string {
  const { r, g, b } = hexToRgb(hex);
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const lum = 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  return lum > 0.42 ? '#0b120e' : '#ffffff';
}

function getCacheKey(userId: string | null): string {
  return `huliot_ui_theme_cache_${userId ?? 'guest'}`;
}

function mergePreferences(raw?: Partial<UserPreferences> | null): UserPreferences {
  if (!raw) return { ...DEFAULT_USER_PREFERENCES };
  const validPageSizes = [10, 25, 50, 100];
  return {
    ...DEFAULT_USER_PREFERENCES,
    ...raw,
    accentColor: normalizeHex(raw.accentColor ?? DEFAULT_USER_PREFERENCES.accentColor),
    themeMode: raw.themeMode === 'dark' ? 'dark' : 'light',
    defaultPageSize: validPageSizes.includes(Number(raw.defaultPageSize))
      ? (Number(raw.defaultPageSize) as 10 | 25 | 50 | 100)
      : DEFAULT_USER_PREFERENCES.defaultPageSize,
    autoSaveDrafts:
      typeof raw.autoSaveDrafts === 'boolean'
        ? raw.autoSaveDrafts
        : DEFAULT_USER_PREFERENCES.autoSaveDrafts,
  };
}

function loadCachedPreferences(userId: string | null): UserPreferences {
  try {
    const raw = localStorage.getItem(getCacheKey(userId));
    if (!raw) return { ...DEFAULT_USER_PREFERENCES };
    return mergePreferences(JSON.parse(raw) as Partial<UserPreferences>);
  } catch {
    return { ...DEFAULT_USER_PREFERENCES };
  }
}

export const ThemeProvider: React.FC<{
  userId: string | null;
  initialPreferences?: Partial<UserPreferences>;
  children: React.ReactNode;
}> = ({ userId, initialPreferences, children }) => {
  const [preferences, setPreferences] = useState<UserPreferences>(() =>
    initialPreferences ? mergePreferences(initialPreferences) : loadCachedPreferences(userId)
  );
  const syncTimerRef = useRef<number | null>(null);
  const hasUserMutatedRef = useRef(false);

  // Sync preferences when active user changes or cloud profile preferences arrive
  useEffect(() => {
    hasUserMutatedRef.current = false;
    if (initialPreferences && Object.keys(initialPreferences).length > 0) {
      setPreferences(mergePreferences(initialPreferences));
    } else {
      setPreferences(loadCachedPreferences(userId));
    }
  }, [userId, initialPreferences]);

  // Apply theme mode & CSS custom properties to documentElement and update non-sensitive UI cache
  useEffect(() => {
    const root = document.documentElement;
    if (preferences.themeMode === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }

    const accent = normalizeHex(preferences.accentColor);
    const { r, g, b } = hexToRgb(accent);
    const hover = darkenHex(accent, 0.14);
    const deep = darkenHex(accent, 0.36);
    const fg = getAccessibleForeground(accent);

    root.style.setProperty('--accent', accent);
    root.style.setProperty('--accent-hover', hover);
    root.style.setProperty('--accent-deep', deep);
    root.style.setProperty('--accent-fg', fg);
    root.style.setProperty(
      '--accent-soft',
      preferences.themeMode === 'dark' ? `rgba(${r}, ${g}, ${b}, 0.18)` : `rgba(${r}, ${g}, ${b}, 0.11)`
    );
    root.style.setProperty(
      '--accent-soft-strong',
      preferences.themeMode === 'dark' ? `rgba(${r}, ${g}, ${b}, 0.28)` : `rgba(${r}, ${g}, ${b}, 0.18)`
    );
    root.style.setProperty('--accent-ring', `rgba(${r}, ${g}, ${b}, 0.32)`);

    try {
      localStorage.setItem(getCacheKey(userId), JSON.stringify(preferences));
    } catch {
      // Ignore storage errors
    }

    if (userId && hasUserMutatedRef.current) {
      if (syncTimerRef.current) {
        window.clearTimeout(syncTimerRef.current);
      }
      syncTimerRef.current = window.setTimeout(() => {
        void saveUserPreferencesToProfile(userId, preferences).catch(() => {
          // Non-fatal UI preference sync failure
        });
      }, 450);
    }

    return () => {
      if (syncTimerRef.current) {
        window.clearTimeout(syncTimerRef.current);
      }
    };
  }, [preferences, userId]);

  const setThemeMode = useCallback((mode: ThemeMode) => {
    hasUserMutatedRef.current = true;
    setPreferences((prev) => ({ ...prev, themeMode: mode }));
  }, []);

  const toggleThemeMode = useCallback(() => {
    hasUserMutatedRef.current = true;
    setPreferences((prev) => ({
      ...prev,
      themeMode: prev.themeMode === 'light' ? 'dark' : 'light',
    }));
  }, []);

  const setAccentColor = useCallback((hex: string) => {
    hasUserMutatedRef.current = true;
    setPreferences((prev) => ({ ...prev, accentColor: normalizeHex(hex) }));
  }, []);

  const updatePreferences = useCallback((patch: Partial<UserPreferences>) => {
    hasUserMutatedRef.current = true;
    setPreferences((prev) => ({
      ...prev,
      ...patch,
      accentColor: patch.accentColor ? normalizeHex(patch.accentColor) : prev.accentColor,
    }));
  }, []);

  const resetPreferences = useCallback(() => {
    hasUserMutatedRef.current = true;
    setPreferences({ ...DEFAULT_USER_PREFERENCES });
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      preferences,
      setThemeMode,
      toggleThemeMode,
      setAccentColor,
      updatePreferences,
      resetPreferences,
    }),
    [preferences, setThemeMode, toggleThemeMode, setAccentColor, updatePreferences, resetPreferences]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within a ThemeProvider');
  return ctx;
}
