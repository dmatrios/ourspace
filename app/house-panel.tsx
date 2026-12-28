'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { GlassButton, GlassCard, GlassProgress } from './design/components';
import { LavenderIcon } from './lavender-ui';
import styles from './house.module.css';

export function HouseStage({ children, onDecor }: { children: ReactNode; onDecor?: () => void }) {
  const stage = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    if (!expanded) return;
    const root = stage.current;
    const original = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    function close(event: KeyboardEvent) {
      if (event.key === 'Escape') setExpanded(false);
      if (event.key === 'Tab') {
        event.preventDefault();
        root?.querySelector('button')?.focus();
      }
    }
    document.addEventListener('keydown', close);
    return () => {
      document.body.style.overflow = original;
      document.removeEventListener('keydown', close);
    };
  }, [expanded]);
  return <div ref={stage} className={styles.stage} data-expanded={expanded}
    role={expanded ? 'dialog' : undefined} aria-modal={expanded || undefined} aria-label="Nuestra casa">
    {children}
    <div className={styles.tools}>
      <GlassButton variant="icon" aria-label={expanded ? 'Salir de pantalla completa' : 'Pantalla completa'}
        aria-pressed={expanded} onClick={() => setExpanded(value => !value)}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d={expanded ? 'M3 8h5V3m8 0v5h5m0 8h-5v5m-8 0v-5H3' : 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6'} />
        </svg>
      </GlassButton>
      {!expanded && onDecor && <GlassButton variant="icon" aria-label="Decoración" onClick={onDecor}><LavenderIcon name="sofa" /></GlassButton>}
    </div>
  </div>;
}

export function Presence({ names, status, reconnect }: {
  names: string[]; status: 'connecting' | 'connected' | 'error' | 'away'; reconnect?: () => void;
}) {
  const live = status === 'connected';
  return <GlassCard className={styles.presence} role="status">
    <strong>{live ? 'En casa' : status === 'away' ? 'En casa' : status === 'error' ? 'Sin conexión' : 'Conectando…'}</strong>
    {names.map((name, index) => <span key={index} data-online={index === 0 || live}>
      <i aria-hidden="true" />{name}{index !== 0 && !live && <small>{status === 'away' ? 'Fuera' : 'Sin confirmar'}</small>}
    </span>)}
    {status === 'error' && <button type="button" onClick={reconnect}>Reconectar</button>}
  </GlassCard>;
}

export function HouseProgress({ completed, total, percent, onTasks, onGoals }: {
  completed: number; total: number; percent: number; onTasks: () => void; onGoals: () => void;
}) {
  return <GlassCard className={styles.progress}>
    <h2>Progreso del hogar</h2>
    <button type="button" onClick={onTasks}>Tareas de la casa <strong>{completed}/{total}</strong>
      <GlassProgress value={completed} max={total} label="Tareas de la casa" tone="success" />
    </button>
    <button type="button" onClick={onGoals}>Metas compartidas <strong>{percent}%</strong>
      <GlassProgress value={percent} label="Metas compartidas" tone="success" />
    </button>
  </GlassCard>;
}
