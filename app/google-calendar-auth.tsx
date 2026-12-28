'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

type TokenResponse = { access_token?: string; expires_in?: number; error?: string };
type GoogleOAuth = {
  initTokenClient: (options: { client_id: string; scope: string; callback: (response: TokenResponse) => void; error_callback?: (error: { type?: string }) => void }) =>
    { requestAccessToken: (options?: { prompt?: string }) => void };
  revoke: (token: string, callback: (response: { successful?: boolean; error?: string }) => void) => void;
};
type CalendarAuth = {
  ready: boolean;
  retry: () => void;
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

export function GoogleCalendarAuthProvider({ children, userId }: { children: ReactNode; userId: string }) {
  const key = 'ourspace:google:' + userId;
  const [session] = useState(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(key) ?? 'null');
      return saved?.until > Date.now() && typeof saved.token === 'string' ? saved : null;
    } catch { return null; }
  });
  const [ready, setReady] = useState(false);
  const [token, setToken] = useState<string | null>(session?.token ?? null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => { setError(''); setReady(false); setAttempt(value => value + 1); }, []);
  const expiresAt = useRef<number>(session?.until ?? 0);
  const expire = useCallback(() => {
    setToken(null);
    setError('Google requiere renovar el acceso. Vuelve a conectar el calendario.');
    try { sessionStorage.removeItem(key); } catch { /* El navegador limita el almacenamiento. */ }
  }, [key]);

  useEffect(() => {
    if (!clientId) return;
    if (oauth()) {
      const timer = window.setTimeout(() => setReady(true), 0);
      return () => window.clearTimeout(timer);
    }
    document.querySelector('script[data-ourspace-google]')?.remove();
    const script = document.createElement('script');
    script.dataset.ourspaceGoogle = 'true';
    script.src = 'https://accounts.google.com/gsi/client'; script.async = true;
    script.onload = () => setReady(Boolean(oauth()));
    script.onerror = () => setError('No se pudo cargar la conexión con Google. Inténtalo de nuevo.');
    document.head.appendChild(script);
    return () => { script.onload = null; script.onerror = null; };
  }, [attempt]);

  useEffect(() => {
    if (!token) return;
    const check = () => { if (Date.now() >= expiresAt.current) expire(); };
    const timer = window.setTimeout(check, Math.max(0, expiresAt.current - Date.now()));
    window.addEventListener('focus', check);
    return () => { window.clearTimeout(timer); window.removeEventListener('focus', check); };
  }, [token, expire]);

  const connect = useCallback(() => {
    if (!clientId || !oauth()) { setError('La conexión con Google no está lista. Reintenta antes de conectar.'); return; }
    setError('');
    oauth()?.initTokenClient({ client_id: clientId, scope, error_callback: () => setError('No se completó la conexión. Permite la ventana de Google e inténtalo nuevamente.'), callback: (response) => {
      if (!response.access_token) { setError('Google no concedió acceso a Calendar. Puedes intentarlo otra vez.'); return; }
      expiresAt.current = Date.now() + Math.max(0, (response.expires_in ?? 3600) - 60) * 1000;
      try { sessionStorage.setItem(key, JSON.stringify({ token: response.access_token, until: expiresAt.current })); }
      catch { /* La conexión permanece en memoria. */ }
      setToken(response.access_token);
    } }).requestAccessToken({ prompt: 'select_account' });
  }, [key]);

  const revoke = useCallback(() => new Promise<void>((resolve, reject) => {
    if (!token || !oauth()) { reject(new Error('Google no está disponible')); return; }
    oauth()?.revoke(token, (result) => {
      if (!result.successful) { reject(new Error('Google no confirmó la revocación.')); return; }
      setToken(null);
      try { sessionStorage.removeItem(key); } catch { /* La conexión se revocó en Google. */ }
      resolve();
    });
  }), [key, token]);
  const value = useMemo(() => ({ ready, token, connect, revoke, expire, error, retry }), [ready, token, connect, revoke, expire, error, retry]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useGoogleCalendarAuth() {
  const value = useContext(Context);
  if (!value) throw new Error('GoogleCalendarAuthProvider is missing.');
  return value;
}
