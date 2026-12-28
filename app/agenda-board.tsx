'use client';

import { useMemo, useState } from 'react';
import { eachDay, monthStart, nextMonth, shiftDay, weekStart } from '../lib/planner';
import type { AgendaItem } from '../lib/planner-sources';
import { eventColor } from '../lib/calendar-colors';
import { GlassButton, GlassSelector, GlassSkeleton } from './design/components';
import { LavenderIcon } from './lavender-ui';
import PlannerTimeline from './planner-timeline';
import styles from './agenda.module.css';

export type View = 'month' | 'week' | 'day';
export type Scope = 'all' | 'personal' | 'shared' | 'work';
export const scopeNames = { all: 'Todo', personal: 'Personal', shared: 'Pareja', work: 'Reparto' };
export const weekdays = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
export function agendaRange(day: string, view: View) {
  const start = view === 'day' ? day : weekStart(view === 'week' ? day : monthStart(day));
  const end = view === 'day' ? shiftDay(day, 1) : view === 'week' ? shiftDay(start, 7) : shiftDay(weekStart(shiftDay(nextMonth(day), -1)), 7);
  return { start, end };
}
export const labelDay = (day: string, options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) =>
  new Date(day + 'T12:00:00Z').toLocaleDateString('es-PE', { ...options, timeZone: 'UTC' });
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
export const tone = (item: AgendaItem) => item.shared ? 'shared' : item.source === 'shift' ? 'plan' : item.source;
export const sourceNames = { task: 'Tarea', plan: 'Reparto', shared: 'Pareja', google: 'Google', reminder: 'Aviso', block: 'Bloque' };
export const icons = { task: 'tasks', plan: 'scooter', shift: 'scooter', google: 'calendar', reminder: 'bell', block: 'clock' } as const;

export function AgendaLoading() {
  return <GlassSkeleton label="Cargando Agenda" rows={[[40, 38, 22], [46, 100], [44, 75, 20],
    [38, 100], [38, 100], [38, 100], [38, 100], [38, 100], [60, 100], [60, 100]]} />;
}

export function AgendaBoard({ day, today, view, onDay, onView, items, onItem, onNew, onSettings, onGoogle, onToggle, onStart,
  canStart, categories, scope, busy, connected, undated, onSlot, zone }: {
  zone?: string;
  day: string; today: string; view: View; onDay: (day: string) => void; onView: (view: View) => void;
  items: AgendaItem[]; onItem: (item: AgendaItem) => void; onNew: () => void; onSettings: () => void; onGoogle: () => void;
  onToggle: (item: AgendaItem) => void; onStart: (item: AgendaItem) => void; canStart: (item: AgendaItem) => boolean;
  categories: { id: string; color: string | null }[]; scope: Scope; busy: boolean; connected: boolean;
  undated: AgendaItem[]; onSlot: (day: string, hour: number) => void;
}) {
  const { start, end } = agendaRange(day, view);
  const days = eachDay(start, end);
  const byDay = useMemo(() => {
    const map = new Map<string, AgendaItem[]>();
    for (const item of items) {
      const list = map.get(item.day);
      if (list) list.push(item);
      else map.set(item.day, [item]);
    }
    return map;
  }, [items]);
  const chosen = byDay.get(day) ?? [];
  const turns = chosen.filter(item => item.source === 'plan').length;
  const [expanded, setExpanded] = useState(false);
  const color = (item: AgendaItem) => eventColor(item.colorId) ?? categories.find(c => c.id === item.categoryId)?.color;
  const weekEnd = shiftDay(end, -1);
  const heading = view === 'month' ? labelDay(day, { month: 'long', year: 'numeric' }) : view === 'week'
    ? (start.slice(0, 7) === weekEnd.slice(0, 7) ? String(Number(start.slice(-2))) : labelDay(start)) + '–' + labelDay(weekEnd)
    : labelDay(day, { weekday: 'long', day: 'numeric', month: 'short' });
  function move(distance: number) {
    if (view !== 'month') return onDay(shiftDay(day, distance * (view === 'week' ? 7 : 1)));
    const month = distance > 0 ? nextMonth(day) : monthStart(shiftDay(monthStart(day), -1));
    const count = Number(shiftDay(nextMonth(month), -1).slice(-2));
    onDay(shiftDay(month, Math.min(count, Number(day.slice(-2))) - 1));
  }
  function rows(list: AgendaItem[]) {
    return list.map(item => <article key={item.key} data-tone={tone(item)} className={styles.event}
      style={color(item) ? { '--color': color(item) } as React.CSSProperties : undefined}>
      {item.source === 'task' ? <button className={styles.toggle} type="button" role="checkbox" aria-checked={item.done}
        aria-label={item.title} disabled={busy} onClick={() => onToggle(item)}>{item.done && <LavenderIcon name="check" size={16} />}</button>
        : <LavenderIcon name={icons[item.source]} />}
      <button type="button" className={styles.eventText} onClick={() => onItem(item)}>
        <strong>{item.start && (item.start + (item.end ? '–' + item.end : '') + ' · ')}{item.title}</strong>
        <small>{item.source === 'task' ? item.shared ? 'Pareja' : 'Personal' : item.detail}</small>
      </button>
      {canStart(item) ? <button type="button" className={styles.start} onClick={() => onStart(item)}>Iniciar</button> :
        <small className={styles.tag}>{sourceNames[tone(item)]}</small>}
    </article>);
  }

  return <section className={styles.board}>
    <header className={styles.header}><h1>Agenda</h1>
      <GlassButton variant="icon" aria-label="Google Calendar" aria-pressed={connected} onClick={onGoogle}><LavenderIcon name="calendar" /></GlassButton>
      <GlassButton variant="icon" aria-label="Ajustes de Agenda" onClick={onSettings}><LavenderIcon name="settings" /></GlassButton>
    </header>
    <GlassSelector<View> label="Vista de Agenda" value={view} onChange={onView}
      options={[{ value: 'month', label: 'Mes' }, { value: 'week', label: 'Semana' }, { value: 'day', label: 'Día' }]} />
    <div className={styles.navigation}>
      <button type="button" aria-label="Periodo anterior" onClick={() => move(-1)}><LavenderIcon name="back" /></button>
      <strong>{capitalize(heading)}</strong>
      <button type="button" aria-label="Periodo siguiente" onClick={() => move(1)}><LavenderIcon name="chevron" /></button>
      <button type="button" onClick={() => onDay(today)}>Hoy</button>
    </div>
    {scope !== 'all' && <button type="button" className={styles.filter} onClick={onSettings}>{scopeNames[scope]} · Cambiar filtro</button>}
    {view !== 'week' && <div className={styles.grid} data-month={view === 'month'}>
      {weekdays.map(name => <strong key={name}>{name}</strong>)}
      {(view === 'month' ? days : eachDay(weekStart(day), shiftDay(weekStart(day), 7))).map(date => {
        const entries = byDay.get(date) ?? [];
        return <button type="button" key={date} aria-pressed={date === day} data-outside={view === 'month' && date.slice(0, 7) !== day.slice(0, 7)}
          aria-label={labelDay(date) + ' · ' + entries.length + ' actividades'} onClick={() => onDay(date)}>
          {Number(date.slice(-2))}
          {view === 'month' && <span>{entries.slice(0, 4).map(item => <i key={item.key} data-tone={tone(item)} style={{ background: color(item) ?? undefined }} />)}</span>}
        </button>;
      })}
    </div>}
    {view === 'month' ? <section className={styles.list}>
      <h2>{capitalize(labelDay(day, { weekday: 'long', day: 'numeric', month: 'short' }))}</h2>
      {chosen.length ? rows(chosen) : <p>Sin actividades para este día.</p>}
    </section> : <>
      {view === 'day' && <div className={styles.count}>{chosen.filter(item => item.source === 'task' && !item.done).length} pendientes · {turns} {turns === 1 ? 'turno' : 'turnos'}</div>}
      <PlannerTimeline days={days} byDay={byDay} categories={categories} selected={day} zone={zone}
        onDay={date => { onDay(date); onView('day'); }} onCreate={onSlot} onItem={onItem}
        onToggle={onToggle} onStart={onStart} canStart={canStart} />
      {view === 'week' && <div className={styles.legend}>{Object.entries(sourceNames).map(([key, value]) =>
        <span key={key}><i data-tone={key} />{value}</span>)}</div>}
    </>}
    {undated.length > 0 && <section className={styles.list}>
      <button type="button" className={styles.filter} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>Sin fecha · {undated.length}</button>
      {expanded && rows(undated)}
    </section>}
    <GlassButton className={styles.add} onClick={onNew}><LavenderIcon name="plus" />{view === 'day' ? 'Agendar' : 'Nuevo evento'}</GlassButton>
  </section>;
}
