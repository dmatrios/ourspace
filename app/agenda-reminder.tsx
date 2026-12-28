'use client';

import { useState } from 'react';
import { GlassButton } from './design/components';
import { AppInput, AppTimeInput } from './ui-fields';
import { weekdays } from './agenda-board';
import styles from './agenda.module.css';

export type Reminder = { id: string; title: string; remind_at: string; weekdays: number[]; enabled: boolean };
export function AgendaReminder({ item, day, busy, onSave }: {
  item?: Reminder; day: string; busy: boolean; onSave: (fields: Omit<Reminder, 'id' | 'enabled'>) => Promise<void>;
}) {
  const [days, setDays] = useState(item?.weekdays ?? [new Date(day + 'T12:00:00Z').getUTCDay()]);
  const [time, setTime] = useState(item?.remind_at.slice(0, 5) ?? '');
  const [error, setError] = useState('');
  return <form className={styles.editor} onSubmit={async event => {
    event.preventDefault();
    const title = String(new FormData(event.currentTarget).get('title')).trim();
    if (!days.length || !time || !title) { setError('Elige el nombre, la hora y al menos un día.'); return; }
    try { await onSave({ title, remind_at: time, weekdays: days }); }
    catch { setError('No se pudo guardar el recordatorio.'); }
  }}>
    <p>Recordatorio personal</p>
    <AppInput name="title" label="Nombre" defaultValue={item?.title} maxLength={160} required />
    <AppTimeInput label="Hora del aviso" value={time} onChange={setTime} required />
    <div className={styles.dates}>{weekdays.map((name, i) => {
      const value = (i + 1) % 7;
      return <GlassButton key={name} variant="secondary" aria-pressed={days.includes(value)}
        onClick={() => setDays(days.includes(value) ? days.filter(day => day !== value) : [...days, value])}>{name}</GlassButton>;
    })}</div>
    {error && <p role="alert">{error}</p>}
    <GlassButton type="submit" disabled={busy}>Guardar recordatorio</GlassButton>
  </form>;
}
