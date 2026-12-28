'use client';

import { useState } from 'react';
import { localParts } from '../lib/agenda-time';
import { calendarRequest, endpoint, eventBody, version, type CalendarEvent } from './google-calendar';
import { GlassButton } from './design/components';
import type { AgendaTask, TaskFields } from './agenda-task';
import type { ShiftPlan } from './courier-shift-calendar';
import type { Client } from './courier-data';
import styles from './agenda.module.css';

export function CalendarChanges({ events, tasks, plans, token, userId, zone, client, onTaskSave, onRefresh }: {
  events: CalendarEvent[]; tasks: AgendaTask[]; plans: ShiftPlan[]; token: string; userId: string; zone: string; client: Client;
  onTaskSave: (fields: TaskFields, task?: AgendaTask) => Promise<void>; onRefresh: () => void;
}) {
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const changes = events.flatMap(event => {
    const link = event.extendedProperties?.private;
    if (!event.start?.dateTime || !event.end?.dateTime || !event.etag || !event.organizer?.self) return [];
    const task = link?.ourspace_user === userId ? tasks.find(item => item.id === link.ourspace_task && !item.space_id && !item.completed && item.due_on) : undefined;
    const plan = plans.find(item => item.google_event_id === event.id && item.id === link?.ourspace_shift_plan && !item.started_shift_id && item.status === 'scheduled');
    if (!task && !plan) return [];
    const from = localParts(event.start.dateTime, zone);
    const end = localParts(event.end.dateTime, zone);
    if (task && version(eventBody(task, userId)) === version(event)) return [];
    if (plan && Date.parse(plan.scheduled_start_at) === Date.parse(event.start.dateTime) && Date.parse(plan.scheduled_end_at) === Date.parse(event.end.dateTime)
      && (plan.color_id ?? null) === (event.colorId ?? null)) return [];
    return [{ event, task, plan, from, end }];
  });
  async function resolve(change: typeof changes[number], useGoogle: boolean) {
    const { event, task, plan, from, end } = change;
    if (busy || !event.etag) return;
    setBusy(event.id);
    setMessage('');
    try {
      const url = endpoint + '/' + encodeURIComponent(event.id);
      const latest = await calendarRequest<CalendarEvent>(token, url);
      if (latest.etag !== event.etag) throw new Error('El evento cambió. Vuelve a revisar los horarios.');
      if (task) {
        const title = event.summary?.replace(/^Our Space · /, '').trim() || task.title;
        if (useGoogle && (from.day !== end.day || end.time <= from.time || title.length > 160))
          throw new Error('La tarea debe terminar el mismo día y tener un título de hasta 160 caracteres.');
        const values = useGoogle ? { ...task, title, color_id: event.colorId ?? null, due_on: from.day, due_time: from.time, end_time: end.time } : task;
        const body = eventBody(values, userId);
        await calendarRequest(token, url, 'PATCH', body, event.etag);
        if (useGoogle) await onTaskSave({ title, due_on: from.day, due_time: from.time, end_time: end.time,
          priority: task.priority, status: task.status, space_id: null, color_id: values.color_id, requirements: task.requirements }, task);
      } else if (plan) {
        const times = useGoogle ? { scheduled_start_at: event.start!.dateTime, scheduled_end_at: event.end!.dateTime } :
          { scheduled_start_at: plan.scheduled_start_at, scheduled_end_at: plan.scheduled_end_at };
        const { data, error } = await client.from('courier_shift_plans').update({ ...times, google_sync_status: 'pending',
          color_id: useGoogle ? event.colorId ?? null : plan.color_id,
          ...(useGoogle && plan.series_id ? { series_exception: true } : {}) })
          .eq('user_id', userId).eq('id', plan.id).is('started_shift_id', null).eq('status', 'scheduled')
          .eq('scheduled_start_at', plan.scheduled_start_at).eq('scheduled_end_at', plan.scheduled_end_at).select('id').maybeSingle();
        if (error || !data) throw new Error('El turno cambió o ya empezó.');
      }
      onRefresh();
    } catch (error) {
      setMessage(error instanceof Error && !error.message.startsWith('calendar-') ? error.message : 'Vuelve a comprobar la conexión y los permisos.');
    } finally { setBusy(''); }
  }
  if (!changes.length && !message) return null;
  return <section className={styles.editor}>
    {message && <p role="alert">{message}</p>}
    {changes.map(change => <details className={styles.warning} key={change.event.id}>
      <summary>Revisar cambios de Google · {change.task?.title ?? 'Turno de reparto'}</summary>
      <p>Google · {change.event.summary} · {change.from.day} {change.from.time} – {change.end.time}</p>
      <p>OurSpace · {change.task ? change.task.due_on + ' ' + (change.task.due_time ?? 'Sin hora') :
        localParts(change.plan!.scheduled_start_at, zone).day + ' ' + localParts(change.plan!.scheduled_start_at, zone).time}</p>
      <div className={styles.fields}>
        <GlassButton disabled={!!busy} onClick={() => void resolve(change, true)}>Usar Google</GlassButton>
        <GlassButton disabled={!!busy} variant="secondary" onClick={() => void resolve(change, false)}>Usar OurSpace</GlassButton>
      </div>
    </details>)}
  </section>;
}
