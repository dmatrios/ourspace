'use client';
import './styles/courier-calendar.css';

import { AppCheckbox, AppInput, AppLabel, AppTimeInput, AppSelect } from './ui-fields';

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { connect } from '../lib/supabase';
import StatusBadge from './status-badge';
import { useGoogleCalendarAuth } from './google-calendar-auth';

type Client = NonNullable<ReturnType<typeof connect>>;
type Platform = { id: string; name: string; active: boolean };
type Shift = { id: string; status: string };
export type ShiftPlan = {
  id: string;
  series_id?: string | null;
  series_exception?: boolean;
  platform_id: string;
  scheduled_start_at: string;
  scheduled_end_at: string;
  status: 'scheduled' | 'cancelled';
  started_shift_id: string | null;
  color_id?: string | null;
  google_sync_enabled: boolean;
  google_reminder_minutes: number;
  google_event_id: string | null;
  google_sync_status: 'not_requested' | 'pending' | 'synced' | 'error';
};

const dateLabel = new Intl.DateTimeFormat('es-PE', { dateStyle: 'full', timeZone: 'America/Lima' });
const timeLabel = new Intl.DateTimeFormat('es-PE', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Lima' });
const monthLabel = new Intl.DateTimeFormat('es-PE', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const weekdays = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const googleEndpoint = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';

async function googleRequest<T>(token: string, url: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(url, { method, headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  if (!response.ok) throw new Error(response.status === 401 ? 'expired' : `calendar-${response.status}`);
  return response.status === 204 ? undefined as T : await response.json() as T;
}

type GoogleEvent = {
  id: string;
  colorId?: string;
  summary?: string;
  description?: string;
  start?: { dateTime?: string };
  end?: { dateTime?: string };
  reminders?: { useDefault?: boolean; overrides?: { method: string; minutes: number }[] };
  extendedProperties?: { private?: { ourspace_shift_plan?: string } };
};

function eventId(planId: string) { return `os${planId.replaceAll('-', '')}`; }
function planEvent(plan: ShiftPlan, platform: string) {
  return { id: eventId(plan.id), colorId: plan.color_id ?? null, summary: `Our Space · Reparto · ${platform}`,
    description: 'Turno agendado en Our Space. Inicia la jornada desde la app para comenzar a contar el tiempo trabajado.',
    start: { dateTime: plan.scheduled_start_at, timeZone: 'America/Lima' }, end: { dateTime: plan.scheduled_end_at, timeZone: 'America/Lima' },
    reminders: { useDefault: false, overrides: plan.google_reminder_minutes === 0 ? [] : [{ method: 'popup', minutes: plan.google_reminder_minutes }] },
    extendedProperties: { private: { ourspace_shift_plan: plan.id } } };
}

function matchesPlanEvent(existing: GoogleEvent, expected: ReturnType<typeof planEvent>) {
  const sameTime = (actual: string | undefined, wanted: string) =>
    actual !== undefined && new Date(actual).getTime() === new Date(wanted).getTime();
  const actualReminders = existing.reminders?.overrides ?? [];
  const wantedReminders = expected.reminders.overrides;
  return (existing.colorId ?? null) === expected.colorId && existing.summary === expected.summary
    && existing.description === expected.description
    && sameTime(existing.start?.dateTime, expected.start.dateTime)
    && sameTime(existing.end?.dateTime, expected.end.dateTime)
    && existing.reminders?.useDefault === false
    && actualReminders.length === wantedReminders.length
    && wantedReminders.every((reminder, index) => actualReminders[index]?.method === reminder.method
      && actualReminders[index]?.minutes === reminder.minutes)
    && existing.extendedProperties?.private?.ourspace_shift_plan === expected.extendedProperties.private.ourspace_shift_plan;
}

function limaParts(value: Date) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(value);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? '00';
  return { date: `${part('year')}-${part('month')}-${part('day')}`, time: `${part('hour')}:${part('minute')}` };
}

function localSchedule(date: string, startTime: string, endTime: string) {
  if (!date || !startTime || !endTime || startTime === endTime) throw new Error('Elige una fecha y dos horas distintas.');
  const start = new Date(`${date}T${startTime}:00-05:00`);
  const endDate = endTime < startTime ? new Date(`${date}T12:00:00Z`) : null;
  if (endDate) endDate.setUTCDate(endDate.getUTCDate() + 1);
  const endDay = endDate ? endDate.toISOString().slice(0, 10) : date;
  const end = new Date(`${endDay}T${endTime}:00-05:00`);
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end <= start) {
    throw new Error('Revisa la fecha y las horas del turno.');
  }
  return { scheduled_start_at: start.toISOString(), scheduled_end_at: end.toISOString() };
}

function calendarMonth(value: string) {
  const [year, month] = value.split('-').map(Number);
  const first = new Date(Date.UTC(year, month - 1, 1));
  const offset = (first.getUTCDay() + 6) % 7;
  const length = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const days: { date: string; day: number; inMonth: boolean }[] = [];
  for (let index = 0; index < Math.ceil((offset + length) / 7) * 7; index++) {
    const day = index - offset + 1;
    const date = new Date(Date.UTC(year, month - 1, day));
    days.push({ date: date.toISOString().slice(0, 10), day: date.getUTCDate(), inMonth: day > 0 && day <= length });
  }
  return days;
}

function changeMonth(value: string, distance: number) {
  const [year, month] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1 + distance, 1));
  return date.toISOString().slice(0, 7);
}

export function usePlanSync({ client, userId, platforms, plans, unavailable, onSaved }: {
  client: Client; userId: string; platforms: Platform[]; plans: ShiftPlan[]; unavailable: boolean; onSaved: () => Promise<void>;
}) {
  const { token: googleToken, expire: expireGoogle } = useGoogleCalendarAuth();
  const syncRunning = useRef(false);
  const verifiedEvents = useRef<{ token: string | null; plans: Map<string, string> }>({ token: null, plans: new Map() });
  useEffect(() => {
    if (!googleToken || unavailable || syncRunning.current) return;
    if (verifiedEvents.current.token !== googleToken) {
      verifiedEvents.current = { token: googleToken, plans: new Map() };
    }
    syncRunning.current = true;
    const sync = async () => {
      let changed = false;
      for (const plan of plans) {
        const shouldHaveEvent = plan.google_sync_enabled && plan.status === 'scheduled';
        const version = JSON.stringify([plan.platform_id, plan.scheduled_start_at, plan.scheduled_end_at,
          plan.google_reminder_minutes, plan.google_event_id, plan.color_id]);
        if (shouldHaveEvent && plan.google_sync_status === 'synced' && plan.google_event_id
          && verifiedEvents.current.plans.get(plan.id) === version) continue;
        if (!shouldHaveEvent && !plan.google_event_id && plan.google_sync_status === 'not_requested') continue;
        if (plan.google_sync_status === 'error') continue;
        try {
          if (!shouldHaveEvent) {
            if (plan.google_event_id) {
              try { await googleRequest(googleToken, `${googleEndpoint}/${encodeURIComponent(plan.google_event_id)}`, 'DELETE'); }
              catch (error) { if (!(error instanceof Error && error.message === 'calendar-404')) throw error; }
            }
            const { error } = await client.from('courier_shift_plans').update({ google_event_id: null,
              google_sync_status: 'not_requested' }).eq('id', plan.id).eq('user_id', userId);
            if (error) throw error;
            verifiedEvents.current.plans.delete(plan.id);
            changed = true;
            continue;
          }

          const id = plan.google_event_id ?? eventId(plan.id);
          const body = planEvent(plan, platforms.find((item) => item.id === plan.platform_id)?.name ?? 'Plataforma');
          let existing: GoogleEvent | null = null;
          try { existing = await googleRequest<GoogleEvent>(googleToken, `${googleEndpoint}/${encodeURIComponent(id)}`); }
          catch (error) { if (!(error instanceof Error && error.message === 'calendar-404')) throw error; }
          if (existing && matchesPlanEvent(existing, body) && plan.google_sync_status === 'synced'
            && plan.google_event_id === existing.id) {
            verifiedEvents.current.plans.set(plan.id, version);
            continue;
          }
          let event = existing;
          if (!event && plan.google_sync_status === 'synced') throw new Error('conflict');
          if (!event) event = await googleRequest<GoogleEvent>(googleToken, googleEndpoint, 'POST', body);
          else if (!matchesPlanEvent(event, body)) {
            if (plan.google_sync_status === 'synced') throw new Error('conflict');
            event = await googleRequest<GoogleEvent>(googleToken, `${googleEndpoint}/${encodeURIComponent(id)}`, 'PATCH', body);
          }
          const { error } = await client.from('courier_shift_plans').update({ google_event_id: event.id,
            google_sync_status: 'synced' }).eq('id', plan.id).eq('user_id', userId);
          if (error) throw error;
          verifiedEvents.current.plans.set(plan.id, version);
          changed = true;
        } catch (error) {
          verifiedEvents.current.plans.delete(plan.id);
          const expired = error instanceof Error && error.message === 'expired';
          if (expired) expireGoogle();
          await client.from('courier_shift_plans').update({ google_sync_status: expired ? 'pending' : 'error' })
            .eq('id', plan.id).eq('user_id', userId);
          changed = true;
        }
      }
      if (changed) await onSaved();
    };
    void sync().catch(() => undefined).finally(() => { syncRunning.current = false; });
  }, [googleToken, unavailable, plans, client, userId, platforms, onSaved, expireGoogle]);

}

export default function CourierShiftCalendar({ client, userId, platforms, plans, shifts, unavailable, activeShift, onSaved, onStartPlan }: {
  client: Client;
  userId: string;
  platforms: Platform[];
  plans: ShiftPlan[];
  shifts: Shift[];
  unavailable: boolean;
  activeShift: boolean;
  onSaved: () => Promise<void>;
  onStartPlan: (plan: ShiftPlan) => void;
}) {
  const today = limaParts(new Date()).date;
  const [month, setMonth] = useState(today.slice(0, 7));
  const [selectedDate, setSelectedDate] = useState(today);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [platformId, setPlatformId] = useState(platforms.find((item) => item.active)?.id ?? '');
  const [startTime, setStartTime] = useState('18:00');
  const [endTime, setEndTime] = useState('22:00');
  const { ready: googleReady, token: googleToken, connect: connectGoogle, error: googleError } = useGoogleCalendarAuth();
  const [googleSyncEnabled, setGoogleSyncEnabled] = useState(!!googleToken);
  const [reminderMinutes, setReminderMinutes] = useState(30);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const days = useMemo(() => calendarMonth(month), [month]);
  const plansByDate = useMemo(() => plans.reduce<Record<string, ShiftPlan[]>>((all, plan) => {
    const key = limaParts(new Date(plan.scheduled_start_at)).date;
    all[key] = [...(all[key] ?? []), plan];
    return all;
  }, {}), [plans]);
  const selectedPlans = plansByDate[selectedDate] ?? [];
  const selectedLabel = dateLabel.format(new Date(`${selectedDate}T12:00:00Z`));
  usePlanSync({ client, userId, platforms, plans, unavailable, onSaved });

  function resetForm(date = selectedDate) {
    setEditingId(null); setPlatformId(platforms.find((item) => item.active)?.id ?? '');
    setSelectedDate(date); setStartTime('18:00'); setEndTime('22:00'); setGoogleSyncEnabled(!!googleToken); setReminderMinutes(30); setMessage('');
  }

  function editPlan(plan: ShiftPlan) {
    const start = limaParts(new Date(plan.scheduled_start_at));
    const end = limaParts(new Date(plan.scheduled_end_at));
    setEditingId(plan.id); setSelectedDate(start.date); setPlatformId(plan.platform_id);
    setStartTime(start.time); setEndTime(end.time); setGoogleSyncEnabled(plan.google_sync_enabled);
    setReminderMinutes(plan.google_reminder_minutes); setMessage('');
  }

  async function savePlan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!platformId) { setMessage('Añade una plataforma antes de agendar.'); return; }
    setBusy(true); setMessage('');
    try {
      const times = localSchedule(selectedDate, startTime, endTime);
      if (editingId) {
        const { data, error } = await client.from('courier_shift_plans').update({ platform_id: platformId, ...times,
          google_sync_enabled: googleSyncEnabled, google_reminder_minutes: reminderMinutes,
          google_sync_status: googleSyncEnabled || plans.find((plan) => plan.id === editingId)?.google_event_id ? 'pending' : 'not_requested' })
          .eq('id', editingId).eq('user_id', userId).eq('status', 'scheduled').is('started_shift_id', null).select('id').maybeSingle();
        if (error || !data) throw error ?? new Error('Este turno ya inició y no se puede cambiar.');
        setMessage('Turno actualizado.');
      } else {
        const { error } = await client.from('courier_shift_plans').insert({ user_id: userId, platform_id: platformId, ...times,
          google_sync_enabled: googleSyncEnabled, google_reminder_minutes: reminderMinutes,
          google_sync_status: googleSyncEnabled ? 'pending' : 'not_requested' });
        if (error) throw error;
        setMessage('Turno agendado.');
      }
      setEditingId(null);
      await onSaved();
    } catch (error) {
      setMessage(error instanceof Error && error.message.includes('relation')
        ? 'El calendario aún no está disponible.'
        : error instanceof Error ? error.message : 'No se pudo guardar el turno. Revisa la conexión.');
    } finally { setBusy(false); }
  }

  async function cancelPlan(plan: ShiftPlan) {
    setBusy(true); setMessage('');
    try {
      const { data, error } = await client.from('courier_shift_plans').update({ status: 'cancelled',
        google_sync_status: plan.google_event_id ? 'pending' : 'not_requested' })
        .eq('id', plan.id).eq('user_id', userId).eq('status', 'scheduled').is('started_shift_id', null).select('id').maybeSingle();
      if (error || !data) throw error ?? new Error('Este turno ya inició o fue cancelado.');
      if (editingId === plan.id) resetForm();
      setMessage('Turno cancelado.');
      await onSaved();
    } catch (error) { setMessage(error instanceof Error ? error.message : 'No se pudo cancelar el turno.'); }
    finally { setBusy(false); }
  }

  function planState(plan: ShiftPlan) {
    if (plan.status === 'cancelled') return { tone: 'neutral' as const, label: 'Cancelado' };
    if (!plan.started_shift_id) return { tone: 'pending' as const, label: 'Sin iniciar · 0 min trabajados' };
    const shift = shifts.find((item) => item.id === plan.started_shift_id);
    if (shift?.status === 'completed') return { tone: 'done' as const, label: 'Jornada finalizada' };
    if (shift?.status === 'paused') return { tone: 'paused' as const, label: 'Jornada en pausa' };
    return { tone: 'progress' as const, label: 'Jornada en curso' };
  }

  const activePlatforms = platforms.filter((item) => item.active);
  const platformOptions = [
    ...activePlatforms.map((item) => ({ value: item.id, label: item.name })),
    ...(editingId && !activePlatforms.some((item) => item.id === platformId)
      ? platforms.filter((item) => item.id === platformId).map((item) => ({ value: item.id, label: `${item.name} · Inactiva` })) : []),
  ];
  return <section className="courier-section courier-agenda" aria-labelledby="courier-agenda-title">
    <div className="courier-agenda-heading">
      <div><p className="field-hint">Tus planes de trabajo</p><h2 id="courier-agenda-title">Calendario de turnos</h2>
        <p>Agenda el horario que tienes previsto. El tiempo trabajado empieza cuando inicias la jornada.</p></div>
      <div className="courier-actions" aria-label="Conexión con Google Calendar">
        <StatusBadge tone={googleToken ? 'done' : googleReady ? 'paused' : 'pending'}>{googleToken ? 'Google conectado' : googleReady ? 'Google sin conectar' : 'Google no disponible'}</StatusBadge>
        {!googleToken && <button type="button" className="secondary" disabled={!googleReady} onClick={connectGoogle}>Conectar Google Calendar</button>}
      </div>
    </div>
    {googleError && <p className="notice" role="status">{googleError}</p>}
    {unavailable ? <p className="notice" role="status">El calendario de turnos necesita actualizarse antes de poder guardar cambios.</p> : <>
      <section className="courier-calendar-panel" aria-label="Calendario mensual de turnos">
        <div className="courier-calendar-month">
          <button type="button" className="secondary" aria-label="Mes anterior" onClick={() => setMonth((value) => changeMonth(value, -1))}>‹</button>
          <h3>{monthLabel.format(new Date(`${month}-01T00:00:00Z`))}</h3>
          <button type="button" className="secondary" aria-label="Mes siguiente" onClick={() => setMonth((value) => changeMonth(value, 1))}>›</button>
        </div>
        <div className="courier-calendar-grid" role="grid" aria-label={monthLabel.format(new Date(`${month}-01T00:00:00Z`))}>
          {weekdays.map((day) => <span key={day} className="courier-calendar-weekday" role="columnheader">{day}</span>)}
          {days.map((day) => {
            const count = (plansByDate[day.date] ?? []).filter((plan) => plan.status === 'scheduled').length;
            return <button key={day.date} type="button" role="gridcell" aria-label={`${day.day} ${monthLabel.format(new Date(`${day.date}T12:00:00Z`))}${count ? `, ${count} turnos` : ''}`}
              aria-selected={selectedDate === day.date} data-in-month={day.inMonth} data-today={day.date === today} data-has-plans={count > 0}
              className="courier-calendar-day" onClick={() => { setSelectedDate(day.date); setMonth(day.date.slice(0, 7)); setMessage(''); }}>
              <span>{day.day}</span>{count > 0 && <small>{count} {count === 1 ? 'turno' : 'turnos'}</small>}
            </button>;
          })}
        </div>
      </section>

      <section className="courier-calendar-day-plans" aria-labelledby="courier-selected-date">
        <div className="courier-agenda-day-heading"><h3 id="courier-selected-date">{selectedLabel}</h3>
          <button type="button" disabled={busy || activePlatforms.length === 0} onClick={() => resetForm(selectedDate)}>Agendar en este día</button></div>
        {selectedPlans.length === 0 ? <p>No hay turnos en esta fecha. Puedes agendar uno aquí.</p> :
          <ul className="courier-list">{selectedPlans.map((plan) => {
            const state = planState(plan);
            const start = new Date(plan.scheduled_start_at); const end = new Date(plan.scheduled_end_at);
            const nextDay = limaParts(start).date !== limaParts(end).date;
            return <li key={plan.id}>
              <div className="courier-plan-title"><strong>{platforms.find((item) => item.id === plan.platform_id)?.name ?? 'Plataforma'}</strong>
                <StatusBadge tone={state.tone}>{state.label}</StatusBadge></div>
              <p>{timeLabel.format(start)}–{timeLabel.format(end)}{nextDay ? ' · termina al día siguiente' : ''}</p>
              {plan.google_sync_enabled || plan.google_event_id ? <p role="status">
                <StatusBadge tone={plan.google_sync_status === 'synced' ? 'done' : plan.google_sync_status === 'error' ? 'paused' : 'pending'}>
                  {plan.google_sync_status === 'synced' ? 'Aviso sincronizado' : plan.google_sync_status === 'error' ? 'No se pudo sincronizar' : 'Pendiente de sincronizar'}
                </StatusBadge>{plan.google_sync_enabled && plan.google_sync_status !== 'synced'
                  ? ` · Aviso ${plan.google_reminder_minutes ? `${plan.google_reminder_minutes} min antes` : 'desactivado'}` : ''}
                {plan.google_sync_status === 'error' && <button type="button" className="text-button" disabled={busy} onClick={() => {
                  void client.from('courier_shift_plans').update({ google_sync_status: 'pending' }).eq('id', plan.id).eq('user_id', userId)
                    .then(({ error }) => { if (error) setMessage('No se pudo reintentar el aviso.'); else return onSaved(); });
                }}>Reintentar aviso</button>}
              </p> : null}
              {!plan.started_shift_id && plan.status === 'scheduled' && <div className="courier-actions">
                <button type="button" disabled={busy || activeShift || !platforms.some((item) => item.id === plan.platform_id && item.active)}
                  onClick={() => onStartPlan(plan)}>{activeShift ? 'Termina la jornada actual primero' : 'Iniciar jornada'}</button>
                <button type="button" className="secondary" disabled={busy} onClick={() => editPlan(plan)}>Editar</button>
                <button type="button" className="secondary" disabled={busy} onClick={() => void cancelPlan(plan)}>Cancelar</button>
              </div>}
            </li>;
          })}</ul>}
      </section>

      <form className="courier-form courier-plan-form" onSubmit={(event) => void savePlan(event)}>
        <h3>{editingId ? 'Editar turno previsto' : 'Nuevo turno'}</h3>
        <AppSelect label="Plataforma" name="plan_platform" value={platformId} options={platformOptions}
          onValueChange={setPlatformId} />
        <AppLabel>Fecha<AppInput type="date" value={selectedDate} onChange={(event) => setSelectedDate(event.currentTarget.value)} required /></AppLabel>
        <AppTimeInput label="Hora de inicio" value={startTime} onChange={setStartTime} required />
        <AppTimeInput label="Hora prevista de fin" value={endTime} onChange={setEndTime} required />
        <AppLabel className="courier-check"><AppCheckbox checked={googleSyncEnabled} onChange={(event) => setGoogleSyncEnabled(event.currentTarget.checked)} /> Sincronizar con Google Calendar</AppLabel>
        {googleSyncEnabled && <AppSelect label="Avisarme con anticipación" name="google_reminder_minutes" value={String(reminderMinutes)}
          options={[{ value: '0', label: 'Sin aviso' }, { value: '5', label: '5 minutos antes' }, { value: '10', label: '10 minutos antes' },
            { value: '15', label: '15 minutos antes' }, { value: '30', label: '30 minutos antes' }, { value: '60', label: '1 hora antes' },
            { value: '120', label: '2 horas antes' }]} onValueChange={(value) => setReminderMinutes(Number(value))} />}
        {googleSyncEnabled && !googleToken && <p role="status" className="courier-plan-help">El turno se guardará. Conecta Google Calendar para programar el aviso; todavía no está sincronizado.</p>}
        <p className="courier-plan-help">Si terminas después de medianoche, elige una hora de fin anterior a la de inicio. Agendar no inicia el cronómetro ni cierra tu jornada.</p>
        <div className="courier-actions"><button disabled={busy || activePlatforms.length === 0 || unavailable}>{busy ? 'Guardando…' : editingId ? 'Guardar cambios' : 'Agendar turno'}</button>
          {editingId && <button type="button" className="secondary" disabled={busy} onClick={() => resetForm()}>Dejar de editar</button>}</div>
      </form>
      {message && <p role="status" className="courier-agenda-message">{message}</p>}
    </>}
  </section>;
}
