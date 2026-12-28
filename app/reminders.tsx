'use client';
import './styles/reminders.css';
import { LoadingState, LoadError } from './load-state';
import { confirmAction } from './confirm-action';

import { AppCheckbox, AppInput, AppLabel, AppTable, AppTimeInput } from './ui-fields';
import AppToast from './app-toast';
import StatusBadge from './status-badge';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { connect } from '../lib/supabase';

type Client = NonNullable<ReturnType<typeof connect>>;
type Reminder = { id: string; title: string; remind_at: string; weekdays: number[]; enabled: boolean };
const week = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const formatter = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short' });
function limaNow() {
  const parts = formatter.formatToParts(new Date());
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? '';
  const date = `${part('year')}-${part('month')}-${part('day')}`;
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  return { date, weekday, minutes: Number(part('hour')) * 60 + Number(part('minute')) };
}

export default function Reminders({ client, userId, visible, quickNew = false }: {
  client: Client; userId: string; visible: boolean; quickNew?: boolean;
}) {
  const [items, setItems] = useState<Reminder[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [screen, setScreen] = useState<'list' | 'new'>(quickNew ? 'new' : 'list');
  const [alert, setAlert] = useState('');
  const [selectedDays, setSelectedDays] = useState<number[]>([0,1,2,3,4,5,6]);
  const [editing, setEditing] = useState<Reminder | null>(null);
  const seen = useRef<Set<string>>(new Set());
  const refresh = useCallback(async () => {
    const { data, error } = await client.from('personal_reminders').select('id,title,remind_at,weekdays,enabled')
      .eq('owner_id', userId).order('remind_at');
    if (error) throw error;
    setItems((data ?? []) as Reminder[]); setLoaded(true); setLoadError(false);
  }, [client, userId]);
  useEffect(() => {
    const update = () => { void refresh().catch(() => { setLoadError(true); if (visible) setMessage('No se pudieron cargar los recordatorios. Comprueba tu conexión e inténtalo nuevamente.'); }); };
    const first = window.setTimeout(update, 0);
    const timer = window.setInterval(update, 60_000);
    return () => { window.clearTimeout(first); window.clearInterval(timer); };
  }, [refresh, visible]);
  useEffect(() => {
    const check = () => {
      const now = limaNow();
      for (const item of items) {
        const [hour, minute] = item.remind_at.split(':').map(Number);
        const difference = now.minutes - hour * 60 - minute;
        if (!item.enabled || !item.weekdays.includes(now.weekday) || difference < 0 || difference > 10) continue;
        const key = `ourspace-reminder:${userId}:${item.id}`;
        if (seen.current.has(`${key}:${now.date}`) || localStorage.getItem(key) === now.date) continue;
        seen.current.add(`${key}:${now.date}`); localStorage.setItem(key, now.date);
        setAlert(`Recordatorio: ${item.title}`);
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          try { new Notification('Our Space · Recordatorio', { body: item.title, icon: '/icon-192.png', tag: `${key}:${now.date}` }); }
          catch { /* El aviso dentro de la app sigue disponible. */ }
        }
      }
    };
    const first = window.setTimeout(check, 0);
    const timer = window.setInterval(check, 30_000);
    return () => { window.clearTimeout(first); window.clearInterval(timer); };
  }, [items, userId]);

  async function act(operation: () => Promise<void>, success: string) {
    setBusy(true); setMessage('');
    try { await operation(); await refresh(); setMessage(success); }
    catch { setMessage('No se pudo guardar el recordatorio. Revisa la conexión.'); }
    finally { setBusy(false); }
  }

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!selectedDays.length) { setMessage('Elige al menos un día.'); return; }
    const form = event.currentTarget; const data = new FormData(form);
    void act(async () => {
      const values = { title: String(data.get('title') ?? '').trim(), remind_at: data.get('remind_at'), weekdays: selectedDays };
      const { error } = editing ? await client.from('personal_reminders').update(values).eq('id', editing.id)
        : await client.from('personal_reminders').insert({ ...values, owner_id: userId });
      if (error) throw error;
      form.reset(); setSelectedDays([0,1,2,3,4,5,6]); setEditing(null);
    }, 'Recordatorio guardado.');
  }

  return <>
    {alert && <AppToast message={alert} setMessage={setAlert} />}
    {visible && <section className="panel reminders-panel">
      <h1>Recordatorios</h1>
      <nav className="section-tabs" aria-label="Pantallas de recordatorios">
        <button type="button" className="secondary" aria-current={screen === 'list' ? 'page' : undefined} onClick={() => { setEditing(null); setScreen('list'); }}>Mis avisos</button>
        <button type="button" className="secondary" aria-current={screen === 'new' ? 'page' : undefined} onClick={() => { setEditing(null); setScreen('new'); }}>+ Nuevo aviso</button>
      </nav>
      <p className="field-hint">Hora de Lima · avisos mientras la app esté abierta.</p>
      {typeof Notification !== 'undefined' && Notification.permission === 'default' && <button type="button" className="secondary" onClick={() => {
        void Notification.requestPermission().then((result) => setMessage(result === 'granted' ? 'Avisos del navegador activados.' : 'Los avisos seguirán dentro de la app.'));
      }}>Activar avisos del navegador</button>}
      {loadError && <LoadError busy={retrying} onRetry={() => { setRetrying(true); void refresh().catch(() => setLoadError(true)).finally(() => setRetrying(false)); }} />}
    {message && <AppToast message={message} setMessage={setMessage} />}
      {screen === 'list' && <button type="button" className="secondary" disabled={busy || items.some((item) => item.title === 'Duolingo')} onClick={() => void act(async () => {
        const { error } = await client.from('personal_reminders').insert({ owner_id: userId, title: 'Duolingo', remind_at: '20:00', weekdays: [0,1,2,3,4,5,6] });
        if (error) throw error;
      }, 'Duolingo: todos los días a las 20:00. Puedes editar su horario abajo.')}>Recordarme Duolingo a las 20:00</button>}
      {screen === 'new' && <>
      <h2>{editing ? 'Editar recordatorio' : 'Nuevo recordatorio'}</h2>
      <form className="reminder-form" onSubmit={create} key={editing?.id ?? 'new'}>
        <AppLabel>¿Qué quieres recordar?<AppInput name="title" maxLength={120} required defaultValue={editing?.title ?? ''} placeholder="Ej. Beber agua" /></AppLabel>
        <AppTimeInput label="Hora (Lima)" name="remind_at" defaultValue={editing?.remind_at.slice(0, 5) ?? '20:00'} required />
        <details className="form-more"><summary>Días: {selectedDays.length === 7 ? 'todos' : selectedDays.map((day) => week[day]).join(', ') || 'elige al menos uno'}</summary><div>
          <fieldset><legend>Días de la semana</legend><div>{week.map((day, index) => <AppLabel key={day}><AppCheckbox checked={selectedDays.includes(index)}
            onChange={(event) => setSelectedDays((current) => event.target.checked ? [...current, index] : current.filter((value) => value !== index))} />{day}</AppLabel>)}</div></fieldset>
        </div></details>
        <button disabled={busy}>{editing ? 'Guardar cambios' : 'Guardar recordatorio'}</button>
        {editing && <button type="button" className="secondary" onClick={() => { setEditing(null); setSelectedDays([0,1,2,3,4,5,6]); setScreen('list'); }}>Cancelar</button>}
      </form>
      </>}
      {screen === 'list' && <>
      <h2>Mis recordatorios</h2>
      {!loaded ? (!loadError && <LoadingState />) : items.length === 0 ? <div className="empty-state"><p>Aún no tienes recordatorios.</p>
        <button type="button" onClick={() => setScreen('new')}>Crear uno</button></div>
        : <div className="table-scroll"><AppTable className="data-table"><thead><tr><th>Recordatorio</th><th>Hora</th><th>Días</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>
          {items.map((item) => <tr key={item.id}><td data-label="Recordatorio">{item.title}</td><td data-label="Hora">{item.remind_at.slice(0, 5)}</td>
            <td data-label="Días">{item.weekdays.length === 7 ? 'Todos' : item.weekdays.map((day) => week[day]).join(', ')}</td>
            <td data-label="Estado"><StatusBadge tone={item.enabled ? 'done' : 'paused'}>{item.enabled ? 'Activo' : 'Pausado'}</StatusBadge></td><td data-label="Acciones">
              <button type="button" className="text-button" onClick={() => { setEditing(item); setSelectedDays(item.weekdays); setScreen('new'); }}>Editar</button>
              <button type="button" className="text-button" disabled={busy} onClick={() => void act(async () => {
                const { error } = await client.from('personal_reminders').update({ enabled: !item.enabled }).eq('id', item.id);
                if (error) throw error;
              }, item.enabled ? 'Pausado.' : 'Activado.')}>{item.enabled ? 'Pausar' : 'Activar'}</button>
              <button type="button" className="text-button" disabled={busy} onClick={async () => { if (!await confirmAction('¿Eliminar este recordatorio?')) return;
                void act(async () => { const { error } = await client.from('personal_reminders').delete().eq('id', item.id); if (error) throw error; }, 'Recordatorio eliminado.');
              }}>Eliminar</button></td></tr>)}
        </tbody></AppTable></div>}
      </>}
    </section>}
  </>;
}
