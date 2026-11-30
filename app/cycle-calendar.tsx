'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { connect } from '../lib/supabase';

type Client = NonNullable<ReturnType<typeof connect>>;
type Entry = { id: string; period_start: string; period_end: string | null; cycle_length: number; notes: string };
const dateText = new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeZone: 'UTC' });
const monthText = new Intl.DateTimeFormat('es-PE', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const asDate = (day: string) => new Date(`${day}T00:00:00Z`);
const iso = (day: Date) => day.toISOString().slice(0, 10);
const addDays = (day: string, count: number) => { const date = asDate(day); date.setUTCDate(date.getUTCDate() + count); return iso(date); };
function today() {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const part = (type: string) => parts.find((item) => item.type === type)?.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export default function CycleCalendar({ client, userId }: { client: Client; userId: string }) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [month, setMonth] = useState(() => today().slice(0, 7));
  const [editing, setEditing] = useState<Entry | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [screen, setScreen] = useState<'calendar' | 'new' | 'history'>('calendar');
  const refresh = useCallback(async () => {
    const { data, error } = await client.from('cycle_entries').select('id,period_start,period_end,cycle_length,notes')
      .order('period_start', { ascending: false }).limit(36);
    if (error) throw error;
    setEntries(data ?? []); setLoaded(true);
  }, [client]);
  useEffect(() => {
    const timer = window.setTimeout(() => { void refresh().catch(() => { setLoaded(true); setMessage('No se pudo abrir el calendario privado. Comprueba la conexión o la migración.'); }); }, 0);
    return () => window.clearTimeout(timer);
  }, [refresh]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const start = String(data.get('period_start'));
    const end = String(data.get('period_end') || '') || null;
    const length = Number(data.get('cycle_length'));
    if (end && (end < start || end > addDays(start, 14))) { setMessage('La fecha final debe estar entre el inicio y los siguientes 14 días.'); return; }
    setBusy(true); setMessage('');
    const values = { period_start: start, period_end: end, cycle_length: length, notes: String(data.get('notes') ?? '').trim() };
    const result = editing
      ? await client.from('cycle_entries').update(values).eq('id', editing.id)
      : await client.from('cycle_entries').insert({ ...values, owner_id: userId });
    if (result.error) setMessage('No se pudo guardar. Revisa las fechas; cada inicio debe ser único.');
    else { setEditing(null); form.reset(); await refresh().catch(() => setMessage('Guardado, pero no se pudo actualizar la vista.')); setMessage('Fecha guardada en tu calendario privado.'); setScreen('calendar'); }
    setBusy(false);
  }

  async function remove(entry: Entry) {
    if (!window.confirm('¿Eliminar este registro privado?')) return;
    setBusy(true);
    const { error } = await client.from('cycle_entries').delete().eq('id', entry.id);
    if (error) setMessage('No se pudo eliminar el registro.');
    else { await refresh().catch(() => setMessage('No se pudo actualizar la vista.')); setMessage('Registro eliminado.'); }
    setBusy(false);
  }

  const latest = entries[0];
  const estimated = latest ? addDays(latest.period_start, latest.cycle_length) : null;
  const first = asDate(`${month}-01`);
  const offset = (first.getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const cells = Array.from({ length: offset + days }, (_, index) => index < offset ? null : `${month}-${String(index - offset + 1).padStart(2, '0')}`);
  const moveMonth = (delta: number) => { const date = asDate(`${month}-01`); date.setUTCMonth(date.getUTCMonth() + delta); setMonth(iso(date).slice(0, 7)); };
  const recorded = (day: string) => entries.some((entry) => entry.period_start <= day && (entry.period_end ?? entry.period_start) >= day);

  return <section className="panel cycle-calendar">
    <h1>Mi calendario</h1>
    <p className="field-hint">Solo tú puedes ver estas fechas y notas.</p>
    {message && <p role="status" className="notice">{message}</p>}
    <nav className="section-tabs" aria-label="Pantallas del calendario privado">
      <button type="button" className="secondary" aria-current={screen === 'calendar' ? 'page' : undefined} onClick={() => setScreen('calendar')}>Calendario</button>
      <button type="button" className="secondary" aria-current={screen === 'new' ? 'page' : undefined} onClick={() => { setEditing(null); setScreen('new'); }}>+ Registrar</button>
      <button type="button" className="secondary" aria-current={screen === 'history' ? 'page' : undefined} onClick={() => setScreen('history')}>Historial</button>
    </nav>
    {screen === 'calendar' && <>
    {estimated && <p className="cycle-estimate">Próximo inicio estimado: <strong>{dateText.format(asDate(estimated))}</strong>. Es una aproximación basada en tu último registro, no una predicción médica.</p>}
    <div className="cycle-month-heading"><button type="button" className="secondary" onClick={() => moveMonth(-1)} aria-label="Mes anterior">‹</button>
      <h2>{monthText.format(first)}</h2><button type="button" className="secondary" onClick={() => moveMonth(1)} aria-label="Mes siguiente">›</button></div>
    <div className="cycle-grid" role="grid" aria-label={`Calendario de ${monthText.format(first)}`}>
      {['L','M','M','J','V','S','D'].map((label, index) => <strong key={index}>{label}</strong>)}
      {cells.map((day, index) => day ? <span key={day} className={`${recorded(day) ? 'cycle-recorded' : ''} ${day === estimated ? 'cycle-predicted' : ''}`}
        title={recorded(day) ? 'Registrado' : day === estimated ? 'Inicio estimado' : undefined}>{Number(day.slice(-2))}</span>
        : <span key={`empty-${index}`} />)}
    </div>
    <p className="cycle-key"><span>■ Registrado</span><span>◇ Inicio estimado</span></p>
    </>}
    {screen === 'new' && <>
    <h2>{editing ? 'Editar registro' : 'Registrar inicio del periodo'}</h2>
    <form className="cycle-form" onSubmit={save} key={editing?.id ?? 'new'}>
      <label>Inicio<input type="date" name="period_start" defaultValue={editing?.period_start ?? today()} required /></label>
      <details className="form-more"><summary>Fin, duración y notas</summary><div>
        <label>Fin (opcional)<input type="date" name="period_end" defaultValue={editing?.period_end ?? ''} /></label>
        <label>Duración habitual, en días<input type="number" name="cycle_length" min="21" max="45" defaultValue={editing?.cycle_length ?? latest?.cycle_length ?? 28} required /></label>
        <label>Notas privadas<textarea name="notes" maxLength={300} defaultValue={editing?.notes ?? ''} placeholder="Opcional" /></label>
      </div></details>
      <button disabled={busy}>{editing ? 'Guardar cambios' : 'Guardar fecha'}</button>
      {editing && <button type="button" className="secondary" onClick={() => { setEditing(null); setScreen('history'); }}>Cancelar</button>}
    </form>
    </>}
    {screen === 'history' && <>
    <h2>Mis registros</h2>
    {!loaded ? <p>Cargando…</p> : entries.length === 0 ? <div className="empty-state"><p>Aún no tienes fechas registradas.</p>
      <button type="button" onClick={() => setScreen('new')}>Registrar el inicio</button></div>
      : <div className="table-scroll"><table className="data-table"><thead><tr><th>Inicio</th><th>Fin</th><th>Ciclo</th><th>Notas</th><th>Acciones</th></tr></thead><tbody>
        {entries.map((entry) => <tr key={entry.id}><td>{dateText.format(asDate(entry.period_start))}</td>
          <td>{entry.period_end ? dateText.format(asDate(entry.period_end)) : '—'}</td><td>{entry.cycle_length} días</td><td>{entry.notes || '—'}</td>
          <td><button type="button" className="text-button" onClick={() => { setEditing(entry); setScreen('new'); }}>Editar</button>
            <button type="button" className="text-button" disabled={busy} onClick={() => void remove(entry)}>Eliminar</button></td></tr>)}
      </tbody></table></div>}
    </>}
  </section>;
}
