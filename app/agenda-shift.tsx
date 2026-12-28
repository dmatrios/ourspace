'use client';
import { AgendaColors } from './agenda-colors';

import { useRef, useState } from 'react';
import { eachDay, shiftDay } from '../lib/planner';
import { localParts, planTimes } from '../lib/agenda-time';
import type { AgendaItem } from '../lib/planner-sources';
import type { ShiftPlan } from './courier-shift-calendar';
import { GlassButton, GlassSelector } from './design/components';
import { AppCheckbox, AppInput, AppSelect, AppTimeInput } from './ui-fields';
import styles from './agenda.module.css';

type Hours = { start: string; end: string };
export type ShiftBatch = { day: string; start: string; end: string; platform: string; sync: boolean; reminder: number; color_id: string | null }[];
export function AgendaShiftForm({ day, plan, plans, platforms, zone, onSave, onCancel, onStart, busy, connected, conflicts }: {
  day: string; plan?: ShiftPlan; plans: ShiftPlan[]; platforms: { id: string; name: string; active: boolean }[];
  zone: string; onSave: (batch: ShiftBatch, targets: ShiftPlan[], series: boolean) => Promise<void>;
  onCancel?: () => void; onStart?: () => void; busy: boolean; connected: boolean;
  conflicts: (start: string, end: string) => AgendaItem[];
}) {
  const initial = plan ? localParts(plan.scheduled_start_at, zone) : { day, time: '12:00' };
  const [date, setDate] = useState(initial.day);
  const [platform, setPlatform] = useState(plan?.platform_id ?? platforms.find(item => item.active)?.id ?? '');
  const [hours, setHours] = useState<Hours>({ start: initial.time, end: plan ? localParts(plan.scheduled_end_at, zone).time : '16:00' });
  const [extra, setExtra] = useState<string[]>([]);
  const [overrides, setOverrides] = useState<Record<string, Hours>>({});
  const [repeat, setRepeat] = useState('0');
  const [custom, setCustom] = useState('2');
  const interval = repeat === 'custom' ? custom : repeat;
  const [until, setUntil] = useState(shiftDay(initial.day, 21));
  const [series, setSeries] = useState(false);
  const [sync, setSync] = useState(plan?.google_sync_enabled ?? connected);
  const [color, setColor] = useState(plan?.color_id ?? null);
  const [reminder, setReminder] = useState(String(plan?.google_reminder_minutes ?? 30));
  const [error, setError] = useState('');
  const [warning, setWarning] = useState('');
  const running = useRef(false);
  const [openedAt] = useState(Date.now);
  const targets = !plan ? [] : !series ? [plan] : plans.filter(item => item.series_id === plan.series_id &&
    item.status === 'scheduled' && !item.started_shift_id && !item.series_exception && Date.parse(item.scheduled_end_at) >= openedAt);
  const dates = series ? targets.map(item => localParts(item.scheduled_start_at, zone).day) :
    Array.from(new Set([date, ...extra, ...(Number(interval) > 0 && date && until >= date && until <= shiftDay(date, 365)
      ? eachDay(date, shiftDay(until, 1)).filter((_, i) => i % Number(interval) === 0) : [])])).sort();
  const batch = dates.map(day => ({ day, ...(overrides[day] ?? hours), platform, sync, reminder: Number(reminder), color_id: color }));
  const active = platforms.filter(item => item.active);
  const start = (value: string) => { setWarning(''); setHours({ ...hours, start: value }); };
  const end = (value: string) => { setWarning(''); setHours({ ...hours, end: value }); };
  async function submit() {
    if (running.current || busy) return;
    setError('');
    try {
      if (!platform || !date || (interval !== '0' && (!Number.isInteger(Number(interval)) || Number(interval) < 1 || until < date || until > shiftDay(date, 365)))) {
        throw new Error('Revisa la plataforma, el intervalo y la fecha final.');
      }
      if (!dates.length || dates.length > 366) throw new Error('Elige entre 1 y 366 turnos.');
      const ranges = batch.map(row => planTimes(row.day, row.start, row.end, zone));
      const overlap = ranges.find((time, index) => {
        const first = batch[index].day;
        const next = shiftDay(first, 2);
        const external = conflicts(first, next).some(item => {
          if (!item.start || item.done || (item.source === 'plan' && targets.some(target => target.id === item.id))) return false;
          const from = item.day + 'T' + item.start;
          const until = item.day + 'T' + (item.end ?? item.start + ':59');
          const start = rowStart(batch[index]);
          const end = rowEnd(batch[index]);
          return from < end && until > start;
        });
        return external || ranges.some((other, position) => position !== index &&
          other.scheduled_start_at < time.scheduled_end_at && time.scheduled_start_at < other.scheduled_end_at);
      });
      const key = JSON.stringify(batch);
      if (overlap && warning !== key) { setWarning(key); return; }
      running.current = true;
      await onSave(batch, targets, series);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'No se pudo guardar el turno.'); }
    finally { running.current = false; }
  }

  return <form className={styles.editor} onSubmit={event => { event.preventDefault(); void submit(); }}>
    {plan?.series_id && <GlassSelector label="Aplicar a" value={series ? 'series' : 'one'}
      onChange={value => { setSeries(value === 'series'); setOverrides({}); setWarning(''); }}
      options={[{ value: 'one', label: 'Solo este turno' }, { value: 'series', label: 'Serie pendiente' }]} />}
    {series && <p>Se conservan las fechas, excepciones y jornadas iniciadas. Se actualiza el horario de {targets.length} turnos pendientes.</p>}
    <AppSelect label="Plataforma" name="platform" value={platform} onValueChange={setPlatform}
      options={active.map(item => ({ value: item.id, label: item.name }))} />
    {!series && <AppInput label="Fecha" type="date" value={date} required onChange={event => {
      setDate(event.target.value); setWarning('');
    }} />}
    <div className={styles.fields}>
      <AppTimeInput label="Hora de inicio" value={hours.start} onChange={start} required />
      <AppTimeInput label="Hora de fin" value={hours.end} onChange={end} required />
    </div>
    {hours.end < hours.start && <small>Termina al día siguiente.</small>}
    {!plan && <>
      <AppSelect label="Repetir" name="repeat" value={repeat} onValueChange={setRepeat}
        options={[{ value: '0', label: 'No repetir' }, { value: '1', label: 'Cada día' }, { value: '3', label: 'Cada 3 días' },
          { value: '7', label: 'Cada semana' }, { value: 'custom', label: 'Intervalo personalizado' }]} />
      {repeat === 'custom' && <AppInput type="number" min={1} max={365} label="Cada cuántos días"
        value={custom} onChange={event => setCustom(event.target.value)} required />}
      {interval !== '0' && <AppInput type="date" label="Hasta" value={until} min={date} max={date ? shiftDay(date, 365) : undefined}
        onChange={event => setUntil(event.target.value)} required />}
      <AppInput type="date" label="Añadir otra fecha" value="" onChange={event => {
        if (event.target.value) setExtra([...new Set([...extra, event.target.value])]);
      }} />
      {extra.length > 0 && <div className={styles.dates}>{extra.map(value => <GlassButton variant="secondary" key={value}
        onClick={() => setExtra(extra.filter(item => item !== value))}>{value.split('-').reverse().join('/')} ×</GlassButton>)}</div>}
      {dates.length > 1 && <details><summary>{dates.length} turnos · Revisar horarios por fecha</summary>
        {batch.map(row => <div key={row.day} className={styles.fields}>
          <AppTimeInput label={row.day.split('-').reverse().join('/')} value={row.start} onChange={start => setOverrides({ ...overrides, [row.day]: { start, end: row.end } })} />
          <AppTimeInput label="Fin" value={row.end} onChange={end => setOverrides({ ...overrides, [row.day]: { start: row.start, end } })} />
        </div>)}
      </details>}
    </>}
    <AgendaColors value={color} onChange={setColor} />
    <AppCheckbox label="Sincronizar con Google Calendar" checked={sync} onChange={event => setSync(event.currentTarget.checked)} />
    {sync && <AppSelect label="Aviso antes del turno" name="notice" value={reminder} onValueChange={setReminder}
      options={[0, 5, 10, 15, 30, 60, 120].map(minutes => ({ value: String(minutes), label: minutes ? minutes + ' min antes' : 'Sin aviso' }))} />}
    {sync && !connected && <small>El aviso quedará pendiente hasta conectar Google Calendar.</small>}
    {error && <p role="alert">{error}</p>}
    {warning === JSON.stringify(batch) && <p className={styles.warning}>Hay horarios que se cruzan. Revisa los turnos y confirma si quieres conservarlos.</p>}
    <GlassButton type="submit" disabled={busy || !platform}>{warning === JSON.stringify(batch) ? 'Guardar con solapamiento' :
      plan ? 'Guardar cambios' : dates.length > 1 ? 'Guardar ' + dates.length + ' turnos' : 'Guardar turno'}</GlassButton>
    {onStart && <GlassButton variant="secondary" onClick={onStart}>Iniciar jornada</GlassButton>}
    {onCancel && <GlassButton variant="danger" onClick={onCancel}>Cancelar turno</GlassButton>}
  </form>;
}

const rowStart = (row: ShiftBatch[number]) => row.day + 'T' + row.start;
const rowEnd = (row: ShiftBatch[number]) => (row.end < row.start ? shiftDay(row.day, 1) : row.day) + 'T' + row.end;
