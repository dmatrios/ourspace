'use client';
import './styles/task-agenda.css';

import { useState } from 'react';
import { Calendar } from '@mantine/dates';

type Task = {
  id: string;
  title: string;
  due_on: string | null;
  due_time: string | null;
  end_time: string | null;
  space_id: string | null;
  status: 'pending' | 'in_progress' | 'done';
};
type TimedTask = { task: Task; start: number; end: number; column: number; columns: number };
const label = (date: string) => new Intl.DateTimeFormat('es-PE', { dateStyle: 'full', timeZone: 'UTC' })
  .format(new Date(`${date}T12:00:00Z`));
const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const hour = (value: number) => `${String(value).padStart(2, '0')}:00`;
function todayLima() {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const part = (name: string) => parts.find((item) => item.type === name)?.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}
function moveDay(day: string, amount: number) {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}
function layout(tasks: Task[]): TimedTask[] {
  const sorted = tasks.filter((task) => task.due_time).map((task) => ({
    task, start: minutes(task.due_time!), end: task.end_time ? minutes(task.end_time) : Math.min(minutes(task.due_time!) + 30, 1440),
    column: 0, columns: 1,
  })).sort((a, b) => a.start - b.start || a.end - b.end);
  let group: TimedTask[] = [];
  let groupEnd = -1;
  const finishGroup = () => {
    if (!group.length) return;
    const occupied: number[] = [];
    for (const item of group) {
      let column = occupied.findIndex((end) => end <= item.start);
      if (column < 0) column = occupied.length;
      occupied[column] = item.end;
      item.column = column;
    }
    for (const item of group) item.columns = occupied.length;
    group = [];
  };
  for (const item of sorted) {
    if (item.start >= groupEnd) finishGroup();
    group.push(item);
    groupEnd = Math.max(groupEnd, item.end);
  }
  finishGroup();
  return sorted;
}

export default function TaskDayAgenda({ tasks, day, onDay, onOpen, onCreate }: {
  tasks: Task[];
  day: string;
  onDay: (day: string) => void;
  onOpen: (id: string) => void;
  onCreate: (day: string, time?: string) => void;
}) {
  const [view, setView] = useState<'day' | 'month'>('day');
  const chosen = tasks.filter((task) => task.due_on === day);
  const timed = layout(chosen);
  const withoutTime = chosen.filter((task) => !task.due_time);
  const firstHour = Math.min(6, ...timed.map((item) => Math.floor(item.start / 60)));
  const lastHour = Math.max(22, ...timed.map((item) => Math.ceil(item.end / 60)));
  const hours = Array.from({ length: lastHour - firstHour }, (_, index) => firstHour + index);
  const pxPerMinute = 0.9;
  return <section className="task-day-agenda" aria-label="Agenda de actividades por día">
    <div className="task-agenda-header">
      <div><h2>Mi agenda</h2><p>Elige un día y organiza tus actividades por horas.</p></div>
      <div className="task-agenda-view" role="group" aria-label="Vista del calendario">
        <button type="button" aria-pressed={view === 'day'} onClick={() => setView('day')}>Día</button>
        <button type="button" aria-pressed={view === 'month'} onClick={() => setView('month')}>Mes</button>
      </div>
    </div>
    <div className="task-agenda-nav">
      <button type="button" className="secondary" aria-label="Día anterior" onClick={() => onDay(moveDay(day, -1))}>‹</button>
      <strong>{label(day)}</strong>
      <button type="button" className="secondary" aria-label="Día siguiente" onClick={() => onDay(moveDay(day, 1))}>›</button>
      <button type="button" className="secondary" onClick={() => onDay(todayLima())}>Hoy</button>
    </div>
    {view === 'month' && <div className="task-calendar-card">
      <Calendar fullWidth maxLevel="month" date={day} onDateChange={onDay}
        ariaLabels={{ nextMonth: 'Mes siguiente', previousMonth: 'Mes anterior' }}
        getDayProps={(date) => ({ onClick: () => { onDay(date); setView('day'); }, 'aria-pressed': date === day,
          'aria-label': `${label(date)}, ${tasks.filter((task) => task.due_on === date).length} actividades`,
          className: date === day ? 'task-calendar-selected' : undefined })}
        renderDay={(date) => <span className="task-calendar-number">{Number(date.slice(-2))}{tasks.some((task) => task.due_on === date) && <small>{tasks.filter((task) => task.due_on === date).length}</small>}</span>} />
    </div>}
    {view === 'day' && <div className="task-day-detail">
      <div className="task-day-heading"><p>{chosen.length} {chosen.length === 1 ? 'actividad' : 'actividades'} este día</p>
        <button type="button" onClick={() => onCreate(day)}>+ Agendar</button></div>
      <div className="task-timeline-scroll" aria-label="Horario del día">
        <div className="task-timeline" style={{ height: hours.length * 54 }}>
          {hours.map((value) => <div className="task-timeline-hour" key={value} style={{ top: (value - firstHour) * 54 }}>
            <time>{hour(value)}</time><button type="button" aria-label={`Agendar a las ${hour(value)}`} onClick={() => onCreate(day, hour(value))}><span>+ Agendar</span></button>
          </div>)}
          <div className="task-timeline-events">
            {timed.map(({ task, start, end, column, columns }) => <button key={task.id} type="button"
              className="task-timeline-event" data-scope={task.space_id ? 'shared' : 'personal'} data-status={task.status}
              style={{ top: (start - firstHour * 60) * pxPerMinute, height: Math.max((end - start) * pxPerMinute, 34), left: `${column * 100 / columns}%`, width: `${100 / columns}%` }}
              onClick={() => onOpen(task.id)} aria-label={`${task.title}, ${task.due_time?.slice(0,5)} a ${task.end_time?.slice(0,5) ?? 'sin hora de fin'}`}>
              <strong>{task.title}</strong><small>{task.due_time?.slice(0, 5)}{task.end_time ? `–${task.end_time.slice(0, 5)}` : ''} · {task.space_id ? 'Pareja' : 'Personal'}</small>
            </button>)}
          </div>
        </div>
      </div>
      {withoutTime.length > 0 && <div className="task-unscheduled"><h3>Sin hora</h3><ul>
        {withoutTime.map((task) => <li key={task.id}><button type="button" onClick={() => onOpen(task.id)}>{task.title}<small>{task.space_id ? 'Pareja' : 'Personal'} · {task.status === 'done' ? 'Hecha' : 'Pendiente'}</small></button></li>)}
      </ul></div>}
    </div>}
  </section>;
}
