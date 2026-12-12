'use client';

import { layoutAgenda, type AgendaItem } from '../lib/planner-sources';

type Category = { id: string; color: string | null };
type Props = { days: string[]; byDay: Map<string, AgendaItem[]>; categories: Category[];
  onDay: (day: string) => void; onCreate: (day: string, hour: number) => void; onItem: (item: AgendaItem) => void };
const dayLabel = new Intl.DateTimeFormat('es-PE', { weekday: 'short', day: 'numeric', timeZone: 'UTC' });
const readableDay = (day: string) => dayLabel.format(new Date(`${day}T12:00:00Z`));
const hourLabel = (hour: number) => `${String(hour).padStart(2, '0')}:00`;
const heightPerHour = 54;

export default function PlannerTimeline({ days, byDay, categories, onDay, onCreate, onItem }: Props) {
  const timed = days.map((day) => layoutAgenda(byDay.get(day) ?? []));
  const allTimed = timed.flat();
  const firstHour = Math.min(6, ...allTimed.map((item) => Math.floor(item.startMinute / 60)));
  const lastHour = Math.max(22, ...allTimed.map((item) => Math.ceil(item.endMinute / 60)));
  const hours = Array.from({ length: lastHour - firstHour }, (_, index) => firstHour + index);
  const height = hours.length * heightPerHour;
  const pxPerMinute = heightPerHour / 60;
  const week = days.length > 1;
  const untimed = days.flatMap((day) => (byDay.get(day) ?? []).filter((item) => !item.start));
  return <div className="planner-timeline-wrap">
    {untimed.length > 0 && <section className="planner-untimed"><h2>Sin hora</h2><div>{untimed.map((item) =>
      <button key={item.key} type="button" onClick={() => onItem(item)}><small>{readableDay(item.day)}</small><strong>{item.title}</strong></button>)}</div></section>}
    <div className="planner-timeline-scroll" aria-label={week ? 'Calendario semanal por horas' : 'Calendario diario por horas'}>
      <div className="planner-timeline-grid" data-week={week}>
        <div className="planner-timeline-heading"><span aria-hidden="true" />{days.map((day) => <button key={day} type="button"
          onClick={() => onDay(day)}>{readableDay(day)}</button>)}</div>
        <div className="planner-timeline-body" style={{ height }}>
          <div className="planner-time-rail" aria-hidden="true">{hours.map((hour) =>
            <time key={hour} style={{ top: (hour - firstHour) * heightPerHour }}>{hourLabel(hour)}</time>)}</div>
          {days.map((day, index) => <div key={day} className="planner-time-column">
            {hours.map((hour) => <button type="button" key={hour} className="planner-hour-slot"
              style={{ top: (hour - firstHour) * heightPerHour }} aria-label={`Agendar el ${readableDay(day)} a las ${hourLabel(hour)}`}
              onClick={() => onCreate(day, hour)}><span>+ Agendar</span></button>)}
            {timed[index].map((item) => {
              const categoryColor = categories.find((category) => category.id === item.categoryId)?.color;
              return <button key={item.key} type="button" className="planner-time-event" data-source={item.source}
                style={{ top: (item.startMinute - firstHour * 60) * pxPerMinute,
                  height: Math.max((item.endMinute - item.startMinute) * pxPerMinute, 30),
                  left: `${item.column * 100 / item.columns}%`, width: `${100 / item.columns}%`,
                  ...(categoryColor ? { borderInlineStartColor: categoryColor } : {}) }}
                onClick={() => onItem(item)} aria-label={`${item.title}, ${item.start} a ${item.end ?? 'sin hora de fin'}, ${item.detail}`}>
                <strong>{item.title}</strong><small>{item.start}{item.end ? `–${item.end}` : ''}</small>
                {!week && <small>{item.detail}</small>}</button>;
            })}
          </div>)}
        </div>
      </div>
    </div>
  </div>;
}
