'use client';

import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';

const duration = 5000;

export default function AppToast({ message, setMessage, tone }: {
  message: string;
  setMessage: Dispatch<SetStateAction<string>>;
  tone?: 'error' | 'success' | 'warning' | 'info';
}) {
  const [secondsLeft, setSecondsLeft] = useState(duration / 1000);
  const resolvedTone = tone ?? (/^(no se pudo|no se pudieron|no pudimos|no fue posible|error\b|falló|no se guardó|escribe|elige|revisa|completa|google no)/i.test(message.trim()) ? 'error' : /guardad|registrad|actualizad|cread|enviado|sincronizad/i.test(message) ? 'success' : 'info');
  const isError = resolvedTone === 'error' || resolvedTone === 'warning';

  useEffect(() => {
    if (isError) return;
    const deadline = performance.now() + duration;
    const interval = window.setInterval(() => {
      setSecondsLeft(Math.max(0, Math.ceil((deadline - performance.now()) / 1000)));
    }, 200);
    const timeout = window.setTimeout(() => setMessage(''), duration);
    return () => { window.clearInterval(interval); window.clearTimeout(timeout); };
  }, [message, setMessage, isError]);

  return <div key={message} className="app-toast" data-tone={resolvedTone}
    role={isError ? 'alert' : 'status'} aria-live={isError ? 'assertive' : 'polite'} aria-atomic="true">
    <span className="app-toast-message">{message}</span>
    {!isError && <span className="app-toast-timer" aria-hidden="true">
      <svg viewBox="0 0 32 32" width="32" height="32">
        <circle className="app-toast-track" cx="16" cy="16" r="12" />
        <circle className="app-toast-progress" cx="16" cy="16" r="12" />
      </svg>
      <span>{secondsLeft}</span>
    </span>}
    <button type="button" className="app-toast-close" aria-label="Cerrar aviso" onClick={() => setMessage('')}>×</button>
  </div>;
}
