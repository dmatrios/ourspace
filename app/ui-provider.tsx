'use client';

import { MantineProvider, createTheme } from '@mantine/core';
import { DatesProvider } from '@mantine/dates';
import { createContext, useContext, useEffect, useState } from 'react';
import 'dayjs/locale/es';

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
function textOnAccent(hex: string) {
  const channels = [1, 3, 5].map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16) / 255)
    .map((channel) => channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4);
  const luminance = channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722;
  return luminance > .42 ? '#0d123b' : '#ffffff';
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

const theme = createTheme({
  fontFamily: 'system-ui, sans-serif',
  primaryColor: 'ourspace',
  colors: {
    ourspace: ['#f2f5ee', '#e7e8c8', '#cbd8c7', '#a8bea9', '#84a48d', '#628572', '#426455', '#335347', '#294238', '#1d3029'],
  },
  defaultRadius: 0,
});

export default function UiProvider({ children }: { children: React.ReactNode }) {
  const [appTheme, setAppTheme] = useState<AppTheme>('lavender');
  const [customPalette, setCustomPaletteState] = useState<CustomPalette>(defaultCustomPalette);
  useEffect(() => {
    const saved = window.localStorage.getItem(themeStorageKey);
    const savedPalette = window.localStorage.getItem(customPaletteStorageKey);
    const timer = window.setTimeout(() => {
      if (availableThemes.includes(saved as AppTheme)) setAppTheme(saved as AppTheme);
      if (savedPalette) {
        try { const parsed: unknown = JSON.parse(savedPalette); const normalized = normalizePalette(parsed); if (normalized) setCustomPaletteState(normalized); }
        catch { window.localStorage.removeItem(customPaletteStorageKey); }
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);
  useEffect(() => {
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
  }, [appTheme, customPalette]);
  const changeTheme = (next: AppTheme) => {
    setAppTheme(next);
    window.localStorage.setItem(themeStorageKey, next);
  };
  const changeCustomPalette = (next: CustomPalette) => {
    setCustomPaletteState(next);
    window.localStorage.setItem(customPaletteStorageKey, JSON.stringify(next));
  };
  return <AppThemeContext.Provider value={{ theme: appTheme, setTheme: changeTheme,
    customPalette, setCustomPalette: changeCustomPalette }}>
    <MantineProvider theme={theme} defaultColorScheme="light"><DatesProvider settings={{ locale: 'es', firstDayOfWeek: 1 }}>{children}</DatesProvider></MantineProvider>
  </AppThemeContext.Provider>;
}
