'use client';

import { useEffect, useRef, useState } from 'react';
import { localParts } from '../lib/agenda-time';
import { eventColor } from '../lib/calendar-colors';
import { layoutAgenda, type AgendaItem } from '../lib/planner-sources';

import { LavenderIcon } from './lavender-ui';
import styles from './agenda.module.css';

type Category = { id: string; color: string | null };
type Props = { days: string[]; byDay: Map<string, AgendaItem[]>; categories: Category[]; zone?: string;
  selected: string; onToggle: (item: AgendaItem) => void; onStart: (item: AgendaItem) => void; canStart: (item: AgendaItem) => boolean;
  onDay: (day: string) => void; onCreate: (day: string, hour: number) => void; onItem: (item: AgendaItem) => void };
const dayLabel = new Intl.DateTimeFormat('es-PE', { weekday: 'short', day: 'numeric', timeZone: 'UTC' });
const readableDay = (day: string) => dayLabel.format(new Date(`${day}T12:00:00Z`));
const hourLabel = (hour: number) => `${String(hour).padStart(2, '0')}:00`;


export default function PlannerTimeline({ days, byDay, categories, selected, zone, onToggle, onStart, canStart, onDay, onCreate, onItem }: Props) {
  const week = days.length > 1;
  const scroll = useRef<HTMLDivElement>(null);
  const [now, setNow] = useState(() => localParts(new Date(), zone));
  useEffect(() => {
    const update = () => setNow(localParts(new Date(), zone));
    const first = window.setTimeout(update, 0);
    const timer = window.setInterval(update, 15000);
    window.addEventListener('focus', update);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
      window.removeEventListener('focus', update);
    };
  }, [zone]);
  const currentDay = days.indexOf(now.day);
  const minute = Number(now.time.slice(0, 2)) * 60 + Number(now.time.slice(3));
  const heightPerHour = week ? 40 : 62;
  const timed = days.map((day) => layoutAgenda(byDay.get(day) ?? []));
  const allTimed = timed.flat();
  const firstHour = Math.min(8, currentDay < 0 ? 8 : Math.floor(minute / 60), ...allTimed.map((item) => Math.floor(item.startMinute / 60)));
  const lastHour = Math.max(20, currentDay < 0 ? 20 : Math.floor(minute / 60) + 1, ...allTimed.map((item) => Math.ceil(item.endMinute / 60)));
  const hours = Array.from({ length: lastHour - firstHour }, (_, index) => firstHour + index);
  const height = hours.length * heightPerHour;
  const pxPerMinute = heightPerHour / 60;
  const offset = (minute - firstHour * 60) * pxPerMinute;
  const initialPosition = useRef('');
  useEffect(() => {
    const container = scroll.current;
    const key = days[0] + ':' + week + ':' + zone;
    if (!container || initialPosition.current === key) return;
    initialPosition.current = key;
    container.scrollTop = currentDay >= 0 ? Math.max(0, offset - container.clientHeight / 3) : 0;
  }, [days, week, currentDay, offset, zone]);
  const untimed = days.flatMap((day) => (byDay.get(day) ?? []).filter((item) => !item.start));
  return <div className={styles.timeline}>
    {untimed.length > 0 && <section className={styles.untimed}><h2>Sin hora y día completo</h2><div>{untimed.map((item) =>
      <div key={item.key} data-tone={item.shared ? 'shared' : item.source}>
        <button type="button" onClick={() => onItem(item)}><small>{readableDay(item.day)}</small><strong>{item.title}</strong></button>
        {item.source === 'task' && <button type="button" aria-label={item.done ? 'Reabrir tarea' : 'Completar tarea'} onClick={() => onToggle(item)}>
          <LavenderIcon name={item.done ? 'check' : 'tasks'} /></button>}</div>)}</div></section>}
    <div ref={scroll} className={styles.scroll} aria-label={week ? 'Calendario semanal por horas' : 'Calendario diario por horas'}>
      <div className={styles.timelineGrid} data-week={week}>
        <div className={styles.heading}><span aria-hidden="true" />{days.map((day) => <button key={day} type="button"
          aria-pressed={selected === day} onClick={() => onDay(day)}>{readableDay(day)}</button>)}</div>
        <div className={styles.body} style={{ height }}>
          <div className={styles.rail}>{hours.filter(hour => currentDay < 0 || Math.abs(hour * 60 - minute) * pxPerMinute > 21).map((hour) =>
            <time key={hour} aria-hidden="true" style={{ top: (hour - firstHour) * heightPerHour }}>{hourLabel(hour)}</time>)}
            {currentDay >= 0 && <time className={styles.now} style={{ top: offset }} aria-label={'Hora actual ' + now.time}>{now.time}</time>}
          </div>
          {days.map((day, index) => <div key={day} className={styles.column}>
            {index === currentDay && <span className={styles.nowLine} style={{ top: offset }} aria-hidden="true" />}
            {hours.map((hour) => <button type="button" key={hour} className={styles.slot}
              style={{ top: (hour - firstHour) * heightPerHour, height: heightPerHour }} aria-label={`Agendar el ${readableDay(day)} a las ${hourLabel(hour)}`}
              onClick={() => onCreate(day, hour)}><span>+ Agendar</span></button>)}
            {timed[index].map((item) => {
              const categoryColor = eventColor(item.colorId) ?? categories.find((category) => category.id === item.categoryId)?.color;
              return <div key={item.key} className={styles.block} data-tone={item.shared ? 'shared' : item.source === 'shift' ? 'plan' : item.source}
                style={{ top: (item.startMinute - firstHour * 60) * pxPerMinute,
                  height: Math.max((item.endMinute - item.startMinute) * pxPerMinute, 28),
                  left: `${item.column * 100 / item.columns}%`, width: `${100 / item.columns}%`,
                  ...(categoryColor ? { borderInlineStartColor: categoryColor, background: 'color-mix(in srgb,' + categoryColor + ' 25%, var(--os-surface))' } : {}) }}>
                <button type="button" className={styles.blockText}
                onClick={() => onItem(item)} aria-label={`${item.title}, ${item.start} a ${item.end ?? 'sin hora de fin'}, ${item.detail}`}>
                <strong>{item.title}</strong><small>{item.start}{item.end ? `–${item.end}` : ''}</small>
                {!week && <small>{item.shared ? 'Pareja' : item.detail}</small>}</button>
                {!week && item.source === 'task' && <button type="button" aria-label={item.done ? 'Reabrir tarea' : 'Completar tarea'}
                  onClick={() => onToggle(item)}><LavenderIcon name={item.done ? 'check' : 'tasks'} size={18} /></button>}
                {!week && canStart(item) && <button type="button" onClick={() => onStart(item)}>Iniciar</button>}
              </div>;
            })}
          </div>)}
        </div>
      </div>
    </div>
  </div>;
}
