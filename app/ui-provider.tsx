'use client';

import { MantineProvider, createTheme } from '@mantine/core';
import { DatesProvider } from '@mantine/dates';
import { createContext, useContext, useEffect, useState } from 'react';
import 'dayjs/locale/es';

export type AppTheme = 'lavender' | 'ocean' | 'rose';
const themeStorageKey = 'ourspace-appearance';
const availableThemes: AppTheme[] = ['lavender', 'ocean', 'rose'];
const AppThemeContext = createContext<{ theme: AppTheme; setTheme: (theme: AppTheme) => void }>({
  theme: 'lavender', setTheme: () => undefined,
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
  useEffect(() => {
    const saved = window.localStorage.getItem(themeStorageKey);
    if (!availableThemes.includes(saved as AppTheme)) return;
    const timer = window.setTimeout(() => setAppTheme(saved as AppTheme), 0);
    return () => window.clearTimeout(timer);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.osTheme = appTheme;
  }, [appTheme]);
  const changeTheme = (next: AppTheme) => {
    setAppTheme(next);
    window.localStorage.setItem(themeStorageKey, next);
  };
  return <AppThemeContext.Provider value={{ theme: appTheme, setTheme: changeTheme }}>
    <MantineProvider theme={theme} defaultColorScheme="light"><DatesProvider settings={{ locale: 'es', firstDayOfWeek: 1 }}>{children}</DatesProvider></MantineProvider>
  </AppThemeContext.Provider>;
}
