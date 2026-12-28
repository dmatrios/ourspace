import { defaultZone, localParts } from './agenda-time.ts';
import { eachDay, occurrences, shiftDay, type PlannerEntry } from './planner.ts';

export type PlannerTask = { id: string; title: string; space_id: string | null; due_on: string | null; color_id?: string | null;
  due_time: string | null; end_time: string | null; status: 'pending' | 'in_progress' | 'done' };
export type ShiftPlan = { id: string; platform_id: string; scheduled_start_at: string; scheduled_end_at: string; color_id?: string | null;
  status: 'scheduled' | 'cancelled'; started_shift_id: string | null };
export type WorkShift = { id: string; platform_id: string; started_at: string; ended_at: string | null;
  status: 'active' | 'paused' | 'completed' };
export type AgendaItem = { key: string; id: string; source: 'block' | 'task' | 'plan' | 'shift' | 'google' | 'reminder';
  shared?: boolean; done?: boolean; allDay?: boolean;
  day: string; start: string | null; end: string | null; title: string; detail: string;
  categoryId?: string | null; colorId?: string | null; entry?: PlannerEntry };
export type TimedAgendaItem = AgendaItem & { startMinute: number; endMinute: number; column: number; columns: number };

export function layoutAgenda(items: AgendaItem[]): TimedAgendaItem[] {
  const minute = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
  const sorted: TimedAgendaItem[] = items.filter((item) => item.start).map((item) => {
    const startMinute = minute(item.start!);
    return { ...item, startMinute, endMinute: Math.min(1440, Math.max(startMinute + 15, item.end ? minute(item.end) : startMinute + 30)),
      column: 0, columns: 1 };
  }).sort((a, b) => a.startMinute - b.startMinute || a.endMinute - b.endMinute);
  let group: TimedAgendaItem[] = [];
  let groupEnd = -1;
  const finish = () => {
    if (!group.length) return;
    const occupied: number[] = [];
    for (const item of group) {
      let column = occupied.findIndex((end) => end <= item.startMinute);
      if (column < 0) column = occupied.length;
      occupied[column] = item.endMinute;
      item.column = column;
    }
    for (const item of group) item.columns = occupied.length;
    group = [];
  };
  for (const item of sorted) {
    if (item.startMinute >= groupEnd) finish();
    group.push(item); groupEnd = Math.max(groupEnd, item.endMinute);
  }
  finish();
  return sorted;
}

export function spanItems(source: 'plan' | 'shift' | 'google', id: string, title: string, detail: string,
  from: string, to: string, rangeStart: string, rangeEnd: string, zone = defaultZone): AgendaItem[] {
  const dateAt = (value: string) => localParts(value, zone).day;
  const timeAt = (value: string) => localParts(value, zone).time;
  const startDay = dateAt(from);
  const endDay = dateAt(new Date(Math.max(new Date(from).getTime(), new Date(to).getTime() - 1)).toISOString());
  const first = startDay > rangeStart ? startDay : rangeStart;
  const last = shiftDay(endDay, 1) < rangeEnd ? shiftDay(endDay, 1) : rangeEnd;
  if (first >= last) return [];
  return eachDay(first, last).map((day) => ({ key: `${source}:${id}:${day}`, id, source, day,
    start: day === startDay ? timeAt(from) : '00:00', end: day === endDay && dateAt(to) === endDay ? timeAt(to) : '24:00', title, detail }));
}

export function agendaItems({ entries, tasks, plans, shifts, platforms, start, end, now, zone = defaultZone }: {
  entries: PlannerEntry[]; tasks: PlannerTask[]; plans: ShiftPlan[]; shifts: WorkShift[];
  platforms: { id: string; name: string }[]; start: string; end: string; now: string; zone?: string;
}): AgendaItem[] {
  const items: AgendaItem[] = occurrences(entries, start, end).map(({ entry, day }) => ({ key: `block:${entry.id}:${day}`,
    id: entry.id, source: 'block', day, start: entry.start_time.slice(0, 5), end: entry.end_time.slice(0, 5),
    title: entry.title, detail: entry.recurrence === 'none' ? 'Bloque' : 'Bloque repetido', categoryId: entry.category_id, colorId: entry.color_id, shared: !!entry.space_id, entry }));
  for (const task of tasks) if (task.due_on && task.due_on >= start && task.due_on < end) items.push({
    key: `task:${task.id}`, id: task.id, source: 'task', day: task.due_on,
    start: task.due_time?.slice(0, 5) ?? null, end: task.end_time?.slice(0, 5) ?? null, colorId: task.color_id,
    title: task.title, shared: !!task.space_id, done: task.status === 'done', detail: task.status === 'done' ? 'Tarea hecha' : 'Tarea pendiente',
  });
  const platformName = (id: string) => platforms.find((item) => item.id === id)?.name ?? 'Reparto';
  for (const plan of plans) if (plan.status === 'scheduled' && !plan.started_shift_id) items.push(...spanItems('plan', plan.id,
    platformName(plan.platform_id), 'Turno previsto', plan.scheduled_start_at, plan.scheduled_end_at, start, end, zone)
    .map(item => ({ ...item, colorId: plan.color_id })));
  for (const shift of shifts) items.push(...spanItems('shift', shift.id, platformName(shift.platform_id),
    shift.status === 'paused' ? 'Jornada real · en pausa' : shift.status === 'active' ? 'Jornada real · en curso' : 'Jornada real · finalizada',
    shift.started_at, shift.ended_at ?? now, start, end, zone));
  return items.sort((a, b) => a.day.localeCompare(b.day) || (a.start ?? '99:99').localeCompare(b.start ?? '99:99') || a.title.localeCompare(b.title));
}
