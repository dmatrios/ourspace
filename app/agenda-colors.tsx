'use client';

import { eventColors } from '../lib/calendar-colors';
import styles from './agenda.module.css';

export function AgendaColors({ value, onChange }: { value?: string | null; onChange: (id: string | null) => void }) {
  return <fieldset className={styles.colors}>
    <legend>Color del evento</legend>
    <button type="button" aria-pressed={!value} onClick={() => onChange(null)}>Automático</button>
    {eventColors.map(([id, name, color]) => <button key={id} type="button" aria-label={name} title={name}
      aria-pressed={value === id} onClick={() => onChange(id)} style={{ background: color }} />)}
  </fieldset>;
}
