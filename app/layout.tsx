import type { Metadata, Viewport } from 'next';
import '@mantine/core/styles.css';
import '@mantine/dates/styles.css';
import './globals.css';
import './design/surfaces.css';
import './design/feedback.css';
import './design/fields.css';
import './design/tables.css';
import './design/tokens.css';
import { ColorSchemeScript, mantineHtmlProps } from '@mantine/core';
import UiProvider from './ui-provider';
import { themeBootstrap } from './theme-bootstrap';

export const metadata: Metadata = {
  title: 'OurSpace',
  description: 'Tu dinero, tus planes y su espacio compartido.',
  icons: { icon: '/icon-192.png', apple: '/icon-192.png' },
  appleWebApp: { capable: true, title: 'OurSpace' },
};

export const viewport: Viewport = {
  viewportFit: 'cover',
  themeColor: [{ media: '(prefers-color-scheme: light)', color: '#f2eefb' },
    { media: '(prefers-color-scheme: dark)', color: '#171321' }],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="es" {...mantineHtmlProps}><head><script id="ourspace-theme" dangerouslySetInnerHTML={{ __html: themeBootstrap }} /><ColorSchemeScript defaultColorScheme="light" localStorageKey="ourspace-color-scheme" /></head><body><UiProvider>{children}</UiProvider></body></html>;
}
