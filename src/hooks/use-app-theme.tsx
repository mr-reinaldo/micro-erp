import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { Appearance, useColorScheme as useRNColorScheme } from 'react-native';
import * as SystemUI from 'expo-system-ui';
import { Colors, type ThemeColors } from '@/constants/theme';
import {
  AppSettingsService,
  type ThemePreference,
} from '@/services/app-settings.service';

interface AppThemeContextValue {
  themeMode: ThemePreference;
  effectiveScheme: 'light' | 'dark';
  isDark: boolean;
  colors: ThemeColors;
  setThemeMode: (mode: ThemePreference) => Promise<void>;
  toggleLightDark: () => Promise<void>;
}

const AppThemeContext = createContext<AppThemeContextValue | null>(null);

function syncNativeColorScheme(mode: ThemePreference) {
  try {
    if (typeof Appearance.setColorScheme === 'function') {
      Appearance.setColorScheme(mode === 'system' ? 'unspecified' : mode);
    }
  } catch {
    // fallback seguro caso plataforma não suporte override imperativo
  }
}

export function AppThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useRNColorScheme();
  const [themeMode, setThemeModeState] = useState<ThemePreference>('system');

  useEffect(() => {
    let mounted = true;
    AppSettingsService.getThemePreference().then((saved) => {
      if (!mounted) return;
      setThemeModeState(saved);
      syncNativeColorScheme(saved);
    });

    const unsub = AppSettingsService.subscribeThemePreference((next) => {
      setThemeModeState(next);
      syncNativeColorScheme(next);
    });

    return () => {
      mounted = false;
      unsub();
    };
  }, []);

  const effectiveScheme: 'light' | 'dark' =
    themeMode === 'system'
      ? systemScheme === 'dark'
        ? 'dark'
        : 'light'
      : themeMode;

  const isDark = effectiveScheme === 'dark';
  const colors = Colors[effectiveScheme];

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(colors.background).catch(() => {});
  }, [colors.background]);

  const setThemeMode = useCallback(async (next: ThemePreference) => {
    setThemeModeState(next);
    syncNativeColorScheme(next);
    await AppSettingsService.setThemePreference(next);
  }, []);

  const toggleLightDark = useCallback(async () => {
    const proximo: ThemePreference = isDark ? 'light' : 'dark';
    await setThemeMode(proximo);
  }, [isDark, setThemeMode]);

  const value = useMemo<AppThemeContextValue>(
    () => ({
      themeMode,
      effectiveScheme,
      isDark,
      colors,
      setThemeMode,
      toggleLightDark,
    }),
    [themeMode, effectiveScheme, isDark, colors, setThemeMode, toggleLightDark],
  );

  return <AppThemeContext.Provider value={value}>{children}</AppThemeContext.Provider>;
}

export function useAppTheme(): AppThemeContextValue {
  const ctx = useContext(AppThemeContext);
  const rnScheme = useRNColorScheme();
  if (ctx) return ctx;

  const fallbackScheme: 'light' | 'dark' = rnScheme === 'dark' ? 'dark' : 'light';
  return {
    themeMode: 'system',
    effectiveScheme: fallbackScheme,
    isDark: fallbackScheme === 'dark',
    colors: Colors[fallbackScheme],
    setThemeMode: async (m) => {
      syncNativeColorScheme(m);
      await AppSettingsService.setThemePreference(m);
    },
    toggleLightDark: async () => {
      const next = fallbackScheme === 'dark' ? 'light' : 'dark';
      syncNativeColorScheme(next);
      await AppSettingsService.setThemePreference(next);
    },
  };
}
