import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { COMPANY_INFO, PRODUCTION_LINE_SUGGESTIONS, SHIFT_OPTIONS } from '../config/company';
import { getSupabaseClient, isSupabaseConfigured } from '../services/supabaseClient';
import { AppConfiguration } from '../types/production';

export const DEFAULT_APP_CONFIG: AppConfiguration = {
  companyName: COMPANY_INFO.name,
  companyShortName: COMPANY_INFO.shortName,
  companyDivision: COMPANY_INFO.division,
  companyAddress: COMPANY_INFO.address,
  companyShortAddress: COMPANY_INFO.shortAddress,
  shifts: [...SHIFT_OPTIONS],
  productionLines: [...PRODUCTION_LINE_SUGGESTIONS],
  requireBothPagesToPrintMaster: true,
  printFooterNote: 'Controlled Quality Document — Huliot Production Management System',
};

interface AppConfigRow {
  company_name: string;
  company_short_name: string;
  company_division: string;
  company_address: string;
  company_short_address: string;
  shifts: string[] | null;
  production_lines: string[] | null;
  require_both_pages_to_print_master: boolean;
  print_footer_note: string;
}

function mapConfigRow(row: AppConfigRow): AppConfiguration {
  return {
    companyName: row.company_name || DEFAULT_APP_CONFIG.companyName,
    companyShortName: row.company_short_name || DEFAULT_APP_CONFIG.companyShortName,
    companyDivision: row.company_division || DEFAULT_APP_CONFIG.companyDivision,
    companyAddress: row.company_address || DEFAULT_APP_CONFIG.companyAddress,
    companyShortAddress: row.company_short_address || DEFAULT_APP_CONFIG.companyShortAddress,
    shifts:
      Array.isArray(row.shifts) && row.shifts.length > 0
        ? row.shifts
        : [...DEFAULT_APP_CONFIG.shifts],
    productionLines:
      Array.isArray(row.production_lines) && row.production_lines.length > 0
        ? row.production_lines
        : [...DEFAULT_APP_CONFIG.productionLines],
    requireBothPagesToPrintMaster:
      typeof row.require_both_pages_to_print_master === 'boolean'
        ? row.require_both_pages_to_print_master
        : DEFAULT_APP_CONFIG.requireBothPagesToPrintMaster,
    printFooterNote: row.print_footer_note ?? DEFAULT_APP_CONFIG.printFooterNote,
  };
}

interface AppConfigContextValue {
  config: AppConfiguration;
  loading: boolean;
  saving: boolean;
  refreshConfig: () => Promise<void>;
  updateConfig: (patch: Partial<AppConfiguration>) => Promise<void>;
  resetConfig: () => Promise<void>;
}

const AppConfigContext = createContext<AppConfigContextValue | null>(null);

export const AppConfigProvider: React.FC<{
  isAuthenticated?: boolean;
  children: React.ReactNode;
}> = ({ isAuthenticated = false, children }) => {
  const [config, setConfig] = useState<AppConfiguration>(() => ({ ...DEFAULT_APP_CONFIG }));
  const [loading, setLoading] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);

  const refreshConfig = useCallback(async () => {
    if (!isSupabaseConfigured || !isAuthenticated) {
      setConfig({ ...DEFAULT_APP_CONFIG });
      return;
    }

    setLoading(true);
    try {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('app_configuration')
        .select(
          'company_name, company_short_name, company_division, company_address, company_short_address, shifts, production_lines, require_both_pages_to_print_master, print_footer_note'
        )
        .eq('id', 1)
        .maybeSingle();

      if (!error && data) {
        setConfig(mapConfigRow(data as AppConfigRow));
      }
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    void refreshConfig();
  }, [refreshConfig]);

  const persistConfig = useCallback(async (next: AppConfiguration) => {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase is not configured.');
    }
    setSaving(true);
    try {
      const supabase = getSupabaseClient();
      const { data: userRes } = await supabase.auth.getUser();
      const { data, error } = await supabase
        .from('app_configuration')
        .update({
          company_name: next.companyName.trim(),
          company_short_name: next.companyShortName.trim(),
          company_division: next.companyDivision.trim(),
          company_address: next.companyAddress.trim(),
          company_short_address: next.companyShortAddress.trim(),
          shifts: next.shifts,
          production_lines: next.productionLines,
          require_both_pages_to_print_master: next.requireBothPagesToPrintMaster,
          print_footer_note: next.printFooterNote.trim(),
          updated_by: userRes.user?.id ?? null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', 1)
        .select(
          'company_name, company_short_name, company_division, company_address, company_short_address, shifts, production_lines, require_both_pages_to_print_master, print_footer_note'
        )
        .single();

      if (error) {
        throw new Error(error.message || 'Failed to save plant configuration.');
      }
      setConfig(mapConfigRow(data as AppConfigRow));
    } finally {
      setSaving(false);
    }
  }, []);

  const updateConfig = useCallback(
    async (patch: Partial<AppConfiguration>) => {
      const next: AppConfiguration = {
        ...config,
        ...patch,
        shifts:
          Array.isArray(patch.shifts) && patch.shifts.length > 0 ? patch.shifts : config.shifts,
        productionLines:
          Array.isArray(patch.productionLines) && patch.productionLines.length > 0
            ? patch.productionLines
            : config.productionLines,
      };
      await persistConfig(next);
    },
    [config, persistConfig]
  );

  const resetConfig = useCallback(async () => {
    await persistConfig({ ...DEFAULT_APP_CONFIG });
  }, [persistConfig]);

  const value = useMemo(
    () => ({ config, loading, saving, refreshConfig, updateConfig, resetConfig }),
    [config, loading, saving, refreshConfig, updateConfig, resetConfig]
  );

  return <AppConfigContext.Provider value={value}>{children}</AppConfigContext.Provider>;
};

export function useAppConfig(): AppConfigContextValue {
  const ctx = useContext(AppConfigContext);
  if (!ctx) throw new Error('useAppConfig must be used within AppConfigProvider');
  return ctx;
}
