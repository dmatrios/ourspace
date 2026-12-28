export type Recurrence = 'none' | 'daily' | 'weekly' | 'monthly';
export type PlannerEntry = {
  id: string;
  owner_id: string;
  space_id: string | null;
  category_id: string | null;
  color_id?: string | null;
  title: string;
  starts_on: string | null;
  start_time: string;
  end_time: string;
  recurrence: Recurrence;
  repeat_until: string | null;
  is_template: boolean;
};

export type Occurrence = { entry: PlannerEntry; day: string };

export function shiftDay(day: string, amount: number): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

export function weekStart(day: string): string {
  const date = new Date(`${day}T12:00:00Z`);
  return shiftDay(day, -((date.getUTCDay() + 6) % 7));
}

export function monthStart(day: string): string { return `${day.slice(0, 7)}-01`; }

export function nextMonth(day: string): string {
  const date = new Date(`${monthStart(day)}T12:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + 1);
  return date.toISOString().slice(0, 10);
}

export function eachDay(start: string, endExclusive: string): string[] {
  const days: string[] = [];
  for (let day = start; day < endExclusive; day = shiftDay(day, 1)) days.push(day);
  return days;
}

export function occursOn(entry: PlannerEntry, day: string): boolean {
  if (entry.is_template || !entry.starts_on || day < entry.starts_on || (entry.repeat_until && day > entry.repeat_until)) return false;
  if (day === entry.starts_on) return true;
  if (entry.recurrence === 'none') return false;
  const first = new Date(`${entry.starts_on}T12:00:00Z`);
  const current = new Date(`${day}T12:00:00Z`);
  const delta = Math.round((current.getTime() - first.getTime()) / 86_400_000);
  if (entry.recurrence === 'daily') return true;
  if (entry.recurrence === 'weekly') return delta % 7 === 0;
  return first.getUTCDate() === current.getUTCDate();
}

export function occurrences(entries: PlannerEntry[], start: string, endExclusive: string): Occurrence[] {
  const result: Occurrence[] = [];
  for (const day of eachDay(start, endExclusive)) {
    for (const entry of entries) if (occursOn(entry, day)) result.push({ entry, day });
  }
  return result.sort((a, b) => a.day.localeCompare(b.day) || a.entry.start_time.localeCompare(b.entry.start_time));
}

export function overlaps(a: PlannerEntry, b: PlannerEntry): boolean {
  return a.start_time < b.end_time && b.start_time < a.end_time;
}

export function findConflicts(candidate: PlannerEntry, existing: PlannerEntry[]): Occurrence[] {
  if (!candidate.starts_on) return [];
  const horizon = shiftDay(candidate.starts_on, candidate.recurrence === 'none' ? 1 : 366);
  const until = candidate.repeat_until && candidate.repeat_until < horizon ? shiftDay(candidate.repeat_until, 1) : horizon;
  const sameCalendar = existing.filter((entry) => entry.id !== candidate.id && !entry.is_template && overlaps(candidate, entry));
  const conflicts: Occurrence[] = [];
  for (const day of eachDay(candidate.starts_on, until)) {
    if (!occursOn(candidate, day)) continue;
    for (const entry of sameCalendar) if (occursOn(entry, day)) conflicts.push({ entry, day });
    if (conflicts.length >= 3) break;
  }
  return conflicts;
}
