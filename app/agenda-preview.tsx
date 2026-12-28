'use client';

import { useState } from 'react';
import { shiftDay } from '../lib/planner';
import type { AgendaItem } from '../lib/planner-sources';
import { AgendaBoard, type View } from './agenda-board';
import { AgendaShiftForm } from './agenda-shift';
import { AgendaTaskForm } from './agenda-task';
import { GlassButton } from './design/components';
import { BottomSheet } from './design/bottom-sheet';
import styles from './agenda.module.css';

// Illustrative records for the public preview only.
export function AgendaPreview({ today, onStart, onDetail }: { today: string; onStart: () => void; onDetail: (name: string) => void }) {
  const [day, setDay] = useState(today);
  const [view, setView] = useState<View>('month');
  const [panel, setPanel] = useState<'new' | 'task' | 'shift' | null>(null);
  const [done, setDone] = useState<string[]>([]);
  const [error, setError] = useState('');
  const rows: AgendaItem[] = [
    { key: 'expenses', id: 'expenses', day: today, title: 'Revisar gastos', source: 'task', start: '09:00', end: '10:00', detail: 'Personal' },
    { key: 'meeting', id: 'meeting', day: today, title: 'Reunión', source: 'google', start: '17:00', end: '18:00', detail: 'Google Calendar' },
    { key: 'shopping', id: 'shopping', day: today, title: 'Compras del hogar', source: 'task', start: '19:00', end: '20:00', detail: 'Pareja', shared: true },
    { key: 'class', id: 'class', day: shiftDay(today, -3), title: 'Clase', source: 'google', start: '18:00', end: '19:00', detail: 'Google Calendar' },
    { key: 'movie', id: 'movie', day: shiftDay(today, -1), title: 'Cine', source: 'block', start: '19:00', end: '21:00', detail: 'Pareja', shared: true },
    ...[-4, -1, 0, 1].map(offset => ({ key: 'plan' + offset, id: 'plan' + offset, day: shiftDay(today, offset),
      title: 'Turno de reparto', source: 'plan' as const, start: '12:00', end: '16:00', detail: 'PedidosYa · 4 h' })),
  ];
  const items = rows.map(item => ({ ...item, done: done.includes(item.id) })).sort((a, b) => (a.start ?? '').localeCompare(b.start ?? ''));
  const unavailable = async () => { setError('Entra a tu cuenta para guardar los cambios.'); };
  return <>
    <AgendaBoard today={today} day={day} onDay={setDay} view={view} onView={setView} items={items} categories={[]} undated={[]}
      scope="all" busy={false} connected={false} onNew={() => setPanel('new')} onSettings={() => onDetail('Ajustes de Agenda')}
      onGoogle={() => onDetail('Google Calendar')} onSlot={day => { setDay(day); setPanel('new'); }}
      onToggle={item => setDone(done.includes(item.id) ? done.filter(id => id !== item.id) : [...done, item.id])}
      onItem={item => { if (item.source === 'plan') setPanel('shift'); else onDetail(item.title); }}
      onStart={onStart} canStart={item => item.source === 'plan'} />
    {panel && <BottomSheet title={panel === 'shift' ? 'Nuevo turno' : panel === 'task' ? 'Nueva tarea' : 'Nuevo evento'}
      onClose={() => { setPanel(null); setError(''); }}>
      {panel === 'new' && <div className={styles.editor}>
        <GlassButton onClick={() => setPanel('task')}>Tarea</GlassButton>
        <GlassButton variant="secondary" onClick={() => setPanel('shift')}>Turno de reparto</GlassButton>
        <GlassButton variant="secondary" onClick={() => onDetail('Bloque de tiempo')}>Bloque de tiempo</GlassButton>
        <GlassButton variant="secondary" onClick={() => onDetail('Recordatorio personal')}>Recordatorio personal</GlassButton>
      </div>}
      {panel === 'task' && <AgendaTaskForm day={day} items={items} spaceId="demo" shared={false} busy={false} onSave={unavailable} />}
      {panel === 'shift' && <AgendaShiftForm day={day} platforms={[{ name: 'PedidosYa', id: 'demo', active: true }]} plans={[]}
        zone="America/Lima" onSave={unavailable} busy={false} connected={false} conflicts={() => items} />}
      {error && <p role="alert">{error}</p>}
    </BottomSheet>}
  </>;
}
