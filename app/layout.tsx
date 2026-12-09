import type { Metadata, Viewport } from 'next';
import '@mantine/core/styles.css';
import '@mantine/dates/styles.css';
import './globals.css';
import { ColorSchemeScript, mantineHtmlProps } from '@mantine/core';
import UiProvider from './ui-provider';
import { themeBootstrap } from './theme-bootstrap';

export const metadata: Metadata = {
  title: 'OurSpace',
  description: 'Tu dinero, tus planes y su espacio compartido.',
  icons: { icon: '/icon-192.png', apple: '/icon-192.png' },
  appleWebApp: { capable: true, title: 'OurSpace' },
};

export const viewport: Viewport = { themeColor: '#f7f6fb' };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="es" {...mantineHtmlProps}><head><script id="ourspace-theme" dangerouslySetInnerHTML={{ __html: themeBootstrap }} /><ColorSchemeScript defaultColorScheme="light" /></head><body><UiProvider>{children}</UiProvider></body></html>;
}
