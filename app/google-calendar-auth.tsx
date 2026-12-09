'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

type TokenResponse = { access_token?: string; expires_in?: number; error?: string };
type GoogleOAuth = {
  initTokenClient: (options: { client_id: string; scope: string; callback: (response: TokenResponse) => void }) =>
    { requestAccessToken: (options?: { prompt?: string }) => void };
  revoke: (token: string, callback: (response: { successful?: boolean; error?: string }) => void) => void;
};
type CalendarAuth = {
  ready: boolean;
  token: string | null;
  connect: () => void;
  revoke: () => Promise<void>;
  expire: () => void;
  error: string;
};

const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
const scope = 'https://www.googleapis.com/auth/calendar.events.owned';
const Context = createContext<CalendarAuth | null>(null);

function oauth(): GoogleOAuth | undefined {
  return (window as Window & { google?: { accounts?: { oauth2?: GoogleOAuth } } }).google?.accounts?.oauth2;
}

export function GoogleCalendarAuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState('');
  const expiresAt = useRef(0);

  useEffect(() => {
    if (!clientId) return;
    if (oauth()) {
      const timer = window.setTimeout(() => setReady(true), 0);
      return () => window.clearTimeout(timer);
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client'; script.async = true;
    script.onload = () => setReady(Boolean(oauth()));
    script.onerror = () => setError('No se pudo cargar la conexión con Google. Inténtalo de nuevo.');
    document.head.appendChild(script);
    return () => { script.onload = null; script.onerror = null; };
  }, []);

  useEffect(() => {
    if (!token) return;
    const timer = window.setTimeout(() => {
      setToken(null);
      setError('La conexión con Google caducó. Vuelve a conectar para sincronizar los avisos.');
    }, Math.max(0, expiresAt.current - Date.now()));
    return () => window.clearTimeout(timer);
  }, [token]);

  const connect = useCallback(() => {
    if (!clientId || !oauth()) return;
    setError('');
    oauth()?.initTokenClient({ client_id: clientId, scope, callback: (response) => {
      if (!response.access_token) { setError('Google no concedió acceso a Calendar. Puedes intentarlo otra vez.'); return; }
      expiresAt.current = Date.now() + Math.max(0, (response.expires_in ?? 3600) - 60) * 1000;
      setToken(response.access_token);
    } }).requestAccessToken({ prompt: 'select_account' });
  }, []);

  const revoke = useCallback(() => new Promise<void>((resolve, reject) => {
    if (!token || !oauth()) { setToken(null); resolve(); return; }
    oauth()?.revoke(token, (result) => {
      if (!result.successful) { reject(new Error('Google no confirmó la revocación.')); return; }
      setToken(null); resolve();
    });
  }), [token]);

  const expire = useCallback(() => {
    setToken(null);
    setError('La conexión con Google caducó. Vuelve a conectar para sincronizar los avisos.');
  }, []);
  const value = useMemo(() => ({ ready, token, connect, revoke, expire, error }), [ready, token, connect, revoke, expire, error]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useGoogleCalendarAuth() {
  const value = useContext(Context);
  if (!value) throw new Error('GoogleCalendarAuthProvider is missing.');
  return value;
}
