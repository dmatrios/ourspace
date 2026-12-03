'use client';

import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';

const duration = 5000;

export default function AppToast({ message, setMessage }: {
  message: string;
  setMessage: Dispatch<SetStateAction<string>>;
}) {
  const [secondsLeft, setSecondsLeft] = useState(duration / 1000);

  useEffect(() => {
    const deadline = performance.now() + duration;
    const interval = window.setInterval(() => {
      setSecondsLeft(Math.max(0, Math.ceil((deadline - performance.now()) / 1000)));
    }, 200);
    const timeout = window.setTimeout(() => setMessage(''), duration);
    return () => { window.clearInterval(interval); window.clearTimeout(timeout); };
  }, [message, setMessage]);

  return <div key={message} className="app-toast" role="status">
    <span className="app-toast-message">{message}</span>
    <span className="app-toast-timer" aria-hidden="true">
      <svg viewBox="0 0 32 32" width="32" height="32">
        <circle className="app-toast-track" cx="16" cy="16" r="12" />
        <circle className="app-toast-progress" cx="16" cy="16" r="12" />
      </svg>
      <span>{secondsLeft}</span>
    </span>
    <button type="button" className="app-toast-close" aria-label="Cerrar aviso" onClick={() => setMessage('')}>×</button>
  </div>;
}
