'use client';

import { useEffect, useState } from 'react';
import { AgendaColors } from './agenda-colors';
import { eachDay } from '../lib/planner';
import { localInstant, localParts } from '../lib/agenda-time';
import { spanItems, type AgendaItem } from '../lib/planner-sources';
import { calendarRequest, endpoint, type CalendarEvent } from './google-calendar';
import { useGoogleCalendarAuth } from './google-calendar-auth';
import { GlassButton } from './design/components';
import { AppInput } from './ui-fields';
import styles from './agenda.module.css';

export function useAgendaGoogle(start: string, end: string, zone: string, revision: number) {
  const { token, expire } = useGoogleCalendarAuth();
  const [result, setResult] = useState<{ key: string; token: string; events: CalendarEvent[]; failed: boolean }>();
  const key = [start, end, zone].join(':');
  useEffect(() => {
    if (!token) return;
    let active = true;
    let generation = 0;
    async function refresh() {
      const request = ++generation;
      const events = new Map<string, CalendarEvent>();
      try {
        const url = new URL(endpoint);
        url.searchParams.set('timeMin', localInstant(start, '00:00', zone));
        url.searchParams.set('timeMax', localInstant(end, '00:00', zone));
        url.searchParams.set('singleEvents', 'true');
        url.searchParams.set('maxResults', '2500');
        let pageToken: string | undefined;
        do {
          if (pageToken) url.searchParams.set('pageToken', pageToken);
          const page = await calendarRequest<{ items?: CalendarEvent[]; nextPageToken?: string }>(token!, url.toString());
          for (const item of page.items ?? []) if (item.status !== 'cancelled') events.set(item.id, item);
          pageToken = page.nextPageToken;
        } while (active && request === generation && pageToken);
        if (active && request === generation) setResult({ key, token: token!, events: Array.from(events.values()), failed: false });
      } catch (error) {
        if (!active || request !== generation) return;
        if (error instanceof Error && error.message === 'expired') expire();
        else setResult({ key, token: token!, events: [], failed: true });
      }
    }
    void refresh();
    const timer = window.setInterval(() => { if (!document.hidden) void refresh(); }, 60000);
    window.addEventListener('focus', refresh);
    return () => { active = false; window.clearInterval(timer); window.removeEventListener('focus', refresh); };
  }, [token, key, start, end, zone, expire, revision]);
  const current = result?.key === key && result.token === token ? result : undefined;
  return { events: current?.events ?? [], failed: current?.failed, pending: !!token && !current };
}

export function googleItems(events: CalendarEvent[], start: string, end: string, zone: string) {
  const rows: AgendaItem[] = [];
  for (const event of events) {
    const title = event.summary || 'Evento privado';
    if (event.start?.dateTime && event.end?.dateTime) {
      rows.push(...spanItems('google', event.id, title, 'Google Calendar', event.start.dateTime, event.end.dateTime, start, end, zone));
    } else if (event.start?.date && event.end?.date) {
      for (const day of eachDay(event.start.date > start ? event.start.date : start, event.end.date < end ? event.end.date : end)) {
        rows.push({ key: 'google:' + event.id + ':' + day, day, id: event.id, title, source: 'google',
          detail: 'Google Calendar · Todo el día', start: null, end: null, allDay: true });
      }
    }
  }
  return rows.map(row => ({ ...row, colorId: events.find(event => event.id === row.id)?.colorId }));
}

export function GoogleEventForm({ event, zone, onSaved, onBusy }: {
  event: CalendarEvent; zone: string; onSaved: () => void; onBusy: (busy: boolean) => void;
}) {
  const { token, expire } = useGoogleCalendarAuth();
  const [error, setError] = useState('');
  const [color, setColor] = useState(event.colorId ?? null);
  const editable = !!token && event.organizer?.self && !!event.etag && !!event.start?.dateTime && !!event.end?.dateTime;
  const from = event.start?.dateTime ? localParts(event.start.dateTime, zone) : null;
  const to = event.end?.dateTime ? localParts(event.end.dateTime, zone) : null;
  if (!editable || !from || !to) return <div className={styles.editor}><strong>{event.summary}</strong>
    <p>{event.description}</p><small>Consulta este evento en Google Calendar para modificarlo.</small></div>;
  return <form className={styles.editor} onSubmit={async e => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const time = (name: string) => String(data.get(name)).split('T');
    onBusy(true);
    try {
      const [start, startTime] = time('start');
      const [end, endTime] = time('end');
      const dateTime = localInstant(start, startTime, zone);
      const finish = localInstant(end, endTime, zone);
      if (finish <= dateTime) throw new Error('La hora final debe ser posterior.');
      await calendarRequest(token!, endpoint + '/' + encodeURIComponent(event.id), 'PATCH', {
        summary: data.get('summary'), colorId: color, start: { dateTime, timeZone: zone }, end: { dateTime: finish, timeZone: zone },
      }, event.etag);
      onSaved();
    } catch (error) {
      if (error instanceof Error && error.message === 'expired') expire();
      setError(error instanceof Error && error.message === 'calendar-412' ? 'Este evento cambió en Google. Vuelve a abrirlo.' : 'Revisa el horario y los permisos de Google.');
    } finally { onBusy(false); }
  }}>
    <AppInput label="Título" name="summary" defaultValue={event.summary} required />
    <AgendaColors value={color} onChange={setColor} />
    <AppInput label="Inicio" type="datetime-local" name="start" defaultValue={from.day + 'T' + from.time} required />
    <AppInput label="Fin" type="datetime-local" name="end" defaultValue={to.day + 'T' + to.time} required />
    {event.recurringEventId && <p>Se modificará solo esta ocurrencia.</p>}
    {error && <p role="alert">{error}</p>}
    <GlassButton type="submit">Guardar en Google Calendar</GlassButton>
  </form>;
}
