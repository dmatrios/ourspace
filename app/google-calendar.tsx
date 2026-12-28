'use client';

import { useEffect, useRef, useState } from 'react';
import AppToast from './app-toast';
import StatusBadge from './status-badge';
import { agendaZone, localInstant } from '../lib/agenda-time';
import { useGoogleCalendarAuth } from './google-calendar-auth';

export type CalendarTask = { color_id?: string | null; space_id?: string | null; id: string; title: string; due_on: string | null; due_time: string | null; end_time: string | null; requirements: string | null; completed: boolean };
export type CalendarEvent = { etag?: string; status?: string; recurringEventId?: string; organizer?: { self?: boolean };
  colorId?: string | null; recurrence?: string[];
  id: string; summary?: string; description?: string; start?: { dateTime?: string; date?: string }; end?: { dateTime?: string; date?: string };
  extendedProperties?: { private?: { ourspace_block?: string; ourspace_task?: string; ourspace_user?: string; ourspace_shift_plan?: string; ourspace_version?: string } };
};

export const endpoint = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

export async function calendarRequest<T>(token: string, url: string, method = 'GET', body?: unknown, etag?: string): Promise<T> {
  const response = await fetch(url, {
    method, headers: { ...(etag ? { 'If-Match': etag } : {}), Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) throw new Error(response.status === 401 ? 'expired' : `calendar-${response.status}`);
  return response.status === 204 ? undefined as T : await response.json() as T;
}

export function eventBody(task: CalendarTask, userId: string) {
  const zone = agendaZone(userId);
  const start = taskStart(task, zone);
  const body = {
    id: `a${task.id.replaceAll('-', '')}`,
    summary: `Our Space · ${task.title}`,
    colorId: task.color_id ?? null,
    description: task.requirements ? `Qué hace falta: ${task.requirements}` : 'Tarea de Our Space',
    start: { dateTime: start.toISOString(), timeZone: zone },
    end: { dateTime: taskEnd(task, start, zone).toISOString(), timeZone: zone },
    reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: 30 }] },
    extendedProperties: { private: { ourspace_user: userId, ourspace_task: task.id } },
  };
  return { ...body, extendedProperties: { private: { ...body.extendedProperties.private, ourspace_version: version(body) } } };
}

export function version(event: CalendarEvent) {
  const parts = [event.summary, event.description, Date.parse(event.start?.dateTime ?? ''), Date.parse(event.end?.dateTime ?? '')];
  if (event.colorId || event.recurrence?.length) parts.push(event.colorId ?? undefined);
  if (event.recurrence?.length) parts.push(event.recurrence.join(';'));
  const value = JSON.stringify(parts);
  let hash = 0;
  for (const letter of value) hash = Math.imul(hash, 31) + letter.charCodeAt(0) | 0;
  return String(hash);
}

function taskStart(task: CalendarTask, zone: string): Date {
  return new Date(localInstant(task.due_on!, task.due_time?.slice(0, 5) ?? '09:00', zone));
}

function taskEnd(task: CalendarTask, start: Date, zone: string): Date {
  return task.end_time && task.due_on
    ? new Date(localInstant(task.due_on, task.end_time.slice(0, 5), zone))
    : new Date(start.getTime() + 15 * 60_000);
}

function calendarFile(tasks: CalendarTask[], zone: string): string {
  const escape = (value: string) => value.replaceAll('\\', '\\\\').replaceAll('\r', '').replaceAll('\n', '\\n')
    .replaceAll(',', '\\,').replaceAll(';', '\\;');
  const stamped = new Date().toISOString().replaceAll('-', '').replaceAll(':', '').replace(/\.\d{3}/, '');
  const events = tasks.filter((task) => !task.completed && task.due_on).map((task) => {
    const start = taskStart(task, zone);
    const stamp = (date: Date) => date.toISOString().replaceAll('-', '').replaceAll(':', '').replace(/\.\d{3}/, '');
    return ['BEGIN:VEVENT', `UID:${task.id}@ourspace`, `DTSTAMP:${stamped}`,
      `DTSTART:${stamp(start)}`, `DTEND:${stamp(taskEnd(task, start, zone))}`, `SUMMARY:${escape(`Our Space · ${task.title}`)}`,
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
  let conflicts = 0;
  for (const task of tasks) {
    if (task.space_id || task.completed || !task.due_on) continue;
    const event = eventBody(task, userId);
    active.add(event.id);
    const found = existing.get(event.id);
    if (found && (found.extendedProperties?.private?.ourspace_task !== task.id || !found.etag)) { conflicts++; continue; }
    if (!found) {
      await calendarRequest(token, endpoint, 'POST', event);
    } else if (version(found) !== version(event)) {
      if (found.extendedProperties?.private?.ourspace_version !== version(found)) { conflicts++; continue; }
      await calendarRequest(token, `${endpoint}/${encodeURIComponent(event.id)}`, 'PATCH', event, found.etag);
    } else if (!found.extendedProperties?.private?.ourspace_version) {
      await calendarRequest(token, `${endpoint}/${encodeURIComponent(event.id)}`, 'PATCH', { extendedProperties: event.extendedProperties }, found.etag);
    }
  }
  for (const event of existing.values()) {
    const link = event.extendedProperties?.private;
    const task = tasks.find(item => item.id === link?.ourspace_task);
    if (!active.has(event.id) && event.etag && task && !task.space_id && link?.ourspace_version === version(event))
      await calendarRequest(token, `${endpoint}/${encodeURIComponent(event.id)}`, 'DELETE', undefined, event.etag);
  }
  if (conflicts) throw new Error('conflict');
  return active.size;
}

export default function GoogleCalendar({ userId, tasks, dataReady = false, active = false }: { userId: string; tasks: CalendarTask[]; dataReady?: boolean; active?: boolean }) {
  const { ready, token, connect, revoke: revokeAccess, expire, retry, error: authError } = useGoogleCalendarAuth();
  const [syncRequest, setSyncRequest] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [message, setMessage] = useState('');
  const lastSync = useRef('');
  const fingerprint = agendaZone(userId) + JSON.stringify(tasks.filter(task => !task.space_id).map(({ id, title, due_on, due_time, end_time, requirements, completed, color_id }) =>
    [id, title, due_on, due_time, end_time, requirements, completed, color_id]).sort((a, b) => String(a[0]).localeCompare(String(b[0]))));

  useEffect(() => {
    if (!token || syncing || !dataReady) return;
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
      } else if (error instanceof Error && error.message === 'conflict') {
        setMessage('Hay cambios en Google. Revisa los eventos vinculados en Agenda antes de sincronizar.');
      } else setMessage('No se pudieron sincronizar las tareas. Revisa los permisos de Calendar y vuelve a intentar.');
      lastSync.current = key;
    }).finally(() => setSyncing(false));
  }, [token, syncing, fingerprint, syncRequest, userId, tasks, expire, dataReady]);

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
    const file = new Blob([calendarFile(tasks.filter(task => !task.space_id), agendaZone(userId))], { type: 'text/calendar;charset=utf-8' });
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
      <p>Al sincronizar, tus tareas personales pendientes con fecha se reflejan en tu calendario principal. Los eventos de Google son privados. Las tareas compartidas quedan en OurSpace.</p>
      {!clientId ? <div className="calendar-actions"><p>La sincronización automática aún necesita el cliente OAuth de Google.</p>
        <button type="button" className="secondary" disabled={!tasks.some((task) => !task.space_id && !task.completed && task.due_on)} onClick={downloadCalendar}>
          Descargar tareas para Google Calendar (.ics)
        </button></div> : <div className="calendar-actions">
        {!token ? <button type="button" className="secondary" disabled={!ready} onClick={() => { setMessage(''); connect(); }}>
          {ready ? 'Conectar mi Google Calendar' : 'Preparando Google Calendar…'}
        </button> : <>
          <button type="button" disabled={syncing || !dataReady || !active} onClick={() => setSyncRequest((value) => value + 1)}>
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
