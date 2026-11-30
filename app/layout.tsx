import type { Metadata, Viewport } from 'next';
import '@mantine/core/styles.css';
import '@mantine/dates/styles.css';
import './globals.css';
import { ColorSchemeScript, mantineHtmlProps } from '@mantine/core';
import UiProvider from './ui-provider';

export const metadata: Metadata = {
  title: 'Our Space',
  description: 'Su casa y sus tareas compartidas.',
  icons: { icon: '/icon-192.png', apple: '/icon-192.png' },
  appleWebApp: { capable: true, title: 'Our Space' },
};

export const viewport: Viewport = { themeColor: '#e9e2c7' };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="es" {...mantineHtmlProps}><head><ColorSchemeScript defaultColorScheme="light" /></head><body><UiProvider>{children}</UiProvider></body></html>;
}
