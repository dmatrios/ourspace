'use client';

import { useEffect, useRef, useState } from 'react';
import AppToast from './app-toast';
import StatusBadge from './status-badge';
import { useGoogleCalendarAuth } from './google-calendar-auth';

type CalendarTask = { id: string; title: string; due_on: string | null; due_time: string | null; end_time: string | null; requirements: string | null; completed: boolean };
type CalendarEvent = {
  id: string; summary?: string; description?: string; start?: { dateTime?: string }; end?: { dateTime?: string };
  extendedProperties?: { private?: { ourspace_task?: string } };
};

const endpoint = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

async function calendarRequest<T>(token: string, url: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(url, {
    method, headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) throw new Error(response.status === 401 ? 'expired' : `calendar-${response.status}`);
  return response.status === 204 ? undefined as T : await response.json() as T;
}

function eventBody(task: CalendarTask, userId: string) {
  const start = taskStart(task);
  return {
    id: `a${task.id.replaceAll('-', '')}`,
    summary: `Our Space · ${task.title}`,
    description: task.requirements ? `Qué hace falta: ${task.requirements}` : 'Tarea de Our Space',
    start: { dateTime: start.toISOString(), timeZone: 'America/Lima' },
    end: { dateTime: taskEnd(task, start).toISOString(), timeZone: 'America/Lima' },
    reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: 30 }] },
    extendedProperties: { private: { ourspace_user: userId, ourspace_task: task.id } },
  };
}

function taskStart(task: CalendarTask): Date {
  return new Date(`${task.due_on}T${task.due_time?.slice(0, 5) ?? '09:00'}:00-05:00`);
}

function taskEnd(task: CalendarTask, start: Date): Date {
  return task.end_time && task.due_on
    ? new Date(`${task.due_on}T${task.end_time.slice(0, 5)}:00-05:00`)
    : new Date(start.getTime() + 15 * 60_000);
}

function calendarFile(tasks: CalendarTask[]): string {
  const escape = (value: string) => value.replaceAll('\\', '\\\\').replaceAll('\r', '').replaceAll('\n', '\\n')
    .replaceAll(',', '\\,').replaceAll(';', '\\;');
  const stamped = new Date().toISOString().replaceAll('-', '').replaceAll(':', '').replace(/\.\d{3}/, '');
  const events = tasks.filter((task) => !task.completed && task.due_on).map((task) => {
    const start = taskStart(task);
    const stamp = (date: Date) => date.toISOString().replaceAll('-', '').replaceAll(':', '').replace(/\.\d{3}/, '');
    return ['BEGIN:VEVENT', `UID:${task.id}@ourspace`, `DTSTAMP:${stamped}`,
      `DTSTART:${stamp(start)}`, `DTEND:${stamp(taskEnd(task, start))}`, `SUMMARY:${escape(`Our Space · ${task.title}`)}`,
      `DESCRIPTION:${escape(task.requirements ?? 'Tarea de Our Space')}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escape(task.title)}`, 'TRIGGER:-PT30M', 'END:VALARM', 'END:VEVENT'].join('\r\n');
  });
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Our Space//Tareas//ES', 'CALSCALE:GREGORIAN', ...events, 'END:VCALENDAR'].join('\r\n');
}

async function syncEvents(token: string, userId: string, tasks: CalendarTask[]): Promise<number> {
  const existing = new Map<string, CalendarEvent>();
  let pageToken: string | undefined;
  do {
    const url = new URL(endpoint);
    url.searchParams.set('privateExtendedProperty', `ourspace_user=${userId}`);
    url.searchParams.set('maxResults', '2500');
    if (pageToken) url.searchParams.set('pageToken', pageToken);
    const page = await calendarRequest<{ items?: CalendarEvent[]; nextPageToken?: string }>(token, url.toString());
    for (const event of page.items ?? []) existing.set(event.id, event);
    pageToken = page.nextPageToken;
  } while (pageToken);

  const active = new Set<string>();
  for (const task of tasks) {
    if (task.completed || !task.due_on) continue;
    const event = eventBody(task, userId);
    active.add(event.id);
    const found = existing.get(event.id);
    if (!found) {
      await calendarRequest(token, endpoint, 'POST', event);
    } else if (found.summary !== event.summary || found.description !== event.description
      || new Date(found.start?.dateTime ?? '').getTime() !== new Date(event.start.dateTime).getTime()
      || new Date(found.end?.dateTime ?? '').getTime() !== new Date(event.end.dateTime).getTime()) {
      await calendarRequest(token, `${endpoint}/${encodeURIComponent(event.id)}`, 'PATCH', event);
    }
  }
  for (const event of existing.values()) {
    if (!active.has(event.id)) await calendarRequest(token, `${endpoint}/${encodeURIComponent(event.id)}`, 'DELETE');
  }
  return active.size;
}

export default function GoogleCalendar({ userId, tasks, dataReady = false, active = false }: { userId: string; tasks: CalendarTask[]; dataReady?: boolean; active?: boolean }) {
  const { ready, token, connect, revoke: revokeAccess, expire, retry, error: authError } = useGoogleCalendarAuth();
  const [syncRequest, setSyncRequest] = useState(0);
  const [syncEnabled, setSyncEnabled] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [message, setMessage] = useState('');
  const lastSync = useRef('');
  const fingerprint = JSON.stringify(tasks.map(({ id, title, due_on, due_time, end_time, requirements, completed }) =>
    [id, title, due_on, due_time, end_time, requirements, completed]).sort((a, b) => String(a[0]).localeCompare(String(b[0]))));

  useEffect(() => {
    if (!token || syncing || !dataReady || !syncEnabled) return;
    const key = `${token}:${fingerprint}:${syncRequest}`;
    if (lastSync.current === key) return;
    setSyncing(true);
    void syncEvents(token, userId, tasks).then((count) => {
      lastSync.current = key;
      setMessage(`${count} ${count === 1 ? 'tarea pendiente sincronizada' : 'tareas pendientes sincronizadas'} con Google Calendar.`);
    }).catch((error: unknown) => {
      if (error instanceof Error && error.message === 'expired') {
        expire();
        setMessage('La sesión de Google caducó. Vuelve a conectar el calendario.');
      } else setMessage('No se pudieron sincronizar las tareas. Revisa los permisos de Calendar y vuelve a intentar.');
      lastSync.current = key;
    }).finally(() => setSyncing(false));
  }, [token, syncing, fingerprint, syncRequest, userId, tasks, expire, dataReady, syncEnabled]);

  async function revoke() {
    try {
      await revokeAccess();
      lastSync.current = '';
      setMessage('Acceso a Google Calendar revocado. Los eventos ya creados permanecen en tu calendario.');
    } catch {
      setMessage('Google no confirmó la revocación. Inténtalo otra vez.');
    }
  }

  function downloadCalendar() {
    const file = new Blob([calendarFile(tasks)], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url; link.download = 'our-space-tareas.ics'; link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMessage('Archivo descargado. Impórtalo en Google Calendar para crear los eventos; los cambios futuros requieren una nueva importación.');
  }

  return (
    <section className="calendar-connect" aria-labelledby="calendar-connect-title">
      <h2 id="calendar-connect-title">Google Calendar</h2>
      <StatusBadge tone={!clientId ? 'pending' : syncing || !ready ? 'progress' : token ? 'done' : 'paused'}>{!clientId ? 'Pendiente de configurar' : syncing ? 'Sincronizando' : !ready ? 'Conectando' : token ? 'Conectado' : 'Sin conectar'}</StatusBadge>
      <p>Al conectar tu cuenta, las actividades pendientes de OurSpace se reflejan en tu calendario principal con su horario y un aviso 30 minutos antes. Tu pareja conecta su propia cuenta. La conexión se renueva al volver a entrar.</p>
      {!clientId ? <div className="calendar-actions"><p>La sincronización automática aún necesita el cliente OAuth de Google.</p>
        <button type="button" className="secondary" disabled={!tasks.some((task) => !task.completed && task.due_on)} onClick={downloadCalendar}>
          Descargar tareas para Google Calendar (.ics)
        </button></div> : <div className="calendar-actions">
        {!token ? <button type="button" className="secondary" disabled={!ready} onClick={() => { setMessage(''); setSyncEnabled(true); connect(); }}>
          {ready ? 'Conectar mi Google Calendar' : 'Preparando Google Calendar…'}
        </button> : <>
          <button type="button" disabled={syncing || !dataReady || !active} onClick={() => { setSyncEnabled(true); setSyncRequest((value) => value + 1); }}>
            {syncing ? 'Sincronizando…' : 'Sincronizar ahora'}
          </button>
          <button type="button" className="secondary" disabled={syncing} onClick={revoke}>Revocar acceso</button>
        </>}
      </div>}
      {authError && <div className="notice" role="alert"><p>{authError}</p><button type="button" className="secondary" onClick={retry}>Reintentar conexión</button></div>}
      {message && <AppToast message={message} setMessage={setMessage} />}
    </section>
  );
}
