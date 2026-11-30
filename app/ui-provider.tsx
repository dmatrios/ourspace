'use client';

import { MantineProvider, createTheme } from '@mantine/core';
import { DatesProvider } from '@mantine/dates';
import 'dayjs/locale/es';

const theme = createTheme({
  fontFamily: 'system-ui, sans-serif',
  primaryColor: 'ourspace',
  colors: {
    ourspace: ['#f2f5ee', '#e7e8c8', '#cbd8c7', '#a8bea9', '#84a48d', '#628572', '#426455', '#335347', '#294238', '#1d3029'],
  },
  defaultRadius: 0,
});

export default function UiProvider({ children }: { children: React.ReactNode }) {
  return <MantineProvider theme={theme} defaultColorScheme="light"><DatesProvider settings={{ locale: 'es', firstDayOfWeek: 1 }}>{children}</DatesProvider></MantineProvider>;
}
