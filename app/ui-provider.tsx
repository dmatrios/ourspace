'use client';

import { MantineProvider, createTheme, localStorageColorSchemeManager } from '@mantine/core';
import { DatesProvider } from '@mantine/dates';
import { createContext, useContext, useEffect, useState } from 'react';
import 'dayjs/locale/es';
import { textOnAccent } from '../lib/palette';
import { ConfirmProvider } from './confirm-action';

export type AppTheme = 'lavender' | 'ocean' | 'rose' | 'custom';
export type CustomPalette = { canvas: string; surface: string; ink: string; border: string; accent: string; success: string; warning: string; danger: string };
const themeStorageKey = 'ourspace-appearance';
const customPaletteStorageKey = 'ourspace-custom-palette';
const availableThemes: AppTheme[] = ['lavender', 'ocean', 'rose', 'custom'];
export const defaultCustomPalette: CustomPalette = {
  canvas: '#f7f6fb', surface: '#ffffff', ink: '#0d123b', border: '#dcd8fa', accent: '#5d55e7',
  success: '#287a54', warning: '#a8660b', danger: '#b9435b',
};
const paletteKeys: (keyof CustomPalette)[] = ['canvas', 'surface', 'ink', 'border', 'accent', 'success', 'warning', 'danger'];
const corePaletteKeys: (keyof CustomPalette)[] = ['canvas', 'surface', 'ink', 'border', 'accent'];
const isHexColor = (value: unknown) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
function normalizePalette(value: unknown): CustomPalette | null {
  if (!value || typeof value !== 'object') return null;
  const saved = value as Record<string, unknown>;
  if (!corePaletteKeys.every((key) => isHexColor(saved[key]))) return null;
  return Object.fromEntries(paletteKeys.map((key) => [key, isHexColor(saved[key]) ? saved[key] : defaultCustomPalette[key]])) as CustomPalette;
}
const AppThemeContext = createContext<{
  theme: AppTheme;
  setTheme: (theme: AppTheme) => void;
  customPalette: CustomPalette;
  setCustomPalette: (palette: CustomPalette) => void;
}>({
  theme: 'lavender', setTheme: () => undefined, customPalette: defaultCustomPalette, setCustomPalette: () => undefined,
});

export function useAppTheme() { return useContext(AppThemeContext); }

const colorSchemeManager = localStorageColorSchemeManager({ key: 'ourspace-color-scheme' });
const theme = createTheme({
  fontFamily: 'var(--os-font)',
  primaryColor: 'ourspace',
  colors: {
    ourspace: ['#f2f5ee', '#e7e8c8', '#cbd8c7', '#a8bea9', '#84a48d', '#628572', '#426455', '#335347', '#294238', '#1d3029'],
  },
  defaultRadius: 'md',
});

export default function UiProvider({ children }: { children: React.ReactNode }) {
  const [appTheme, setAppTheme] = useState<AppTheme>('lavender');
  const [customPalette, setCustomPaletteState] = useState<CustomPalette>(defaultCustomPalette);
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    let saved: string | null = null, savedPalette: string | null = null;
    try { saved = window.localStorage.getItem(themeStorageKey); savedPalette = window.localStorage.getItem(customPaletteStorageKey); } catch { /* Settings remain usable when browser storage is unavailable. */ }

    const timer = window.setTimeout(() => {
      setHydrated(true);
      if (availableThemes.includes(saved as AppTheme)) setAppTheme(saved as AppTheme);
      if (savedPalette) {
        try { const parsed: unknown = JSON.parse(savedPalette); const normalized = normalizePalette(parsed); if (normalized) setCustomPaletteState(normalized); }
        catch { try { window.localStorage.removeItem(customPaletteStorageKey); } catch {} }
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (!hydrated) return;
    const root = document.documentElement;
    root.dataset.osTheme = appTheme;
    if (appTheme === 'custom') {
      root.style.setProperty('--os-custom-canvas', customPalette.canvas);
      root.style.setProperty('--os-custom-surface', customPalette.surface);
      root.style.setProperty('--os-custom-ink', customPalette.ink);
      root.style.setProperty('--os-custom-border', customPalette.border);
      root.style.setProperty('--os-custom-accent', customPalette.accent);
      root.style.setProperty('--os-custom-on-accent', textOnAccent(customPalette.accent));
      root.style.setProperty('--os-custom-success', customPalette.success);
      root.style.setProperty('--os-custom-warning', customPalette.warning);
      root.style.setProperty('--os-custom-danger', customPalette.danger);
      root.style.setProperty('--os-custom-on-success', textOnAccent(customPalette.success));
      root.style.setProperty('--os-custom-on-warning', textOnAccent(customPalette.warning));
      root.style.setProperty('--os-custom-on-danger', textOnAccent(customPalette.danger));
    }
  }, [appTheme, customPalette, hydrated]);
  const changeTheme = (next: AppTheme) => {
    setAppTheme(next);
    try { window.localStorage.setItem(themeStorageKey, next); } catch {}
  };
  const changeCustomPalette = (next: CustomPalette) => {
    setCustomPaletteState(next);
    try { window.localStorage.setItem(customPaletteStorageKey, JSON.stringify(next)); } catch {}
  };
  return <AppThemeContext.Provider value={{ theme: appTheme, setTheme: changeTheme,
    customPalette, setCustomPalette: changeCustomPalette }}>
    <MantineProvider theme={theme} colorSchemeManager={colorSchemeManager} defaultColorScheme="light"><DatesProvider settings={{ locale: 'es', firstDayOfWeek: 1 }}><ConfirmProvider>{children}</ConfirmProvider></DatesProvider></MantineProvider>
  </AppThemeContext.Provider>;
}
