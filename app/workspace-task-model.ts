import type { StatusTone } from './status-badge';
import type { AppSelectOption } from './ui-fields';
export type TaskPriority = 'high' | 'medium' | 'low';
export type TaskStatus = 'pending' | 'in_progress' | 'done';

export type TaskView = 'backlog' | 'today' | 'tomorrow' | 'date' | 'history' | 'calendar';
export const taskPriorityOptions: AppSelectOption[] = [
  { value: 'high', label: 'Alta' },
  { value: 'medium', label: 'Normal' },
  { value: 'low', label: 'Baja' },
];
export const taskStatuses: { value: TaskStatus; label: string }[] = [
  { value: 'pending', label: 'Pendiente' },
  { value: 'in_progress', label: 'En curso' },
  { value: 'done', label: 'Hecha' },
];
export const taskStatusTone: Record<TaskStatus, StatusTone> = { pending: 'pending', in_progress: 'progress', done: 'done' };
export const taskPriorityTone: Record<TaskPriority, StatusTone> = { high: 'urgent', medium: 'pending', low: 'neutral' };

export const taskVisibilityOptions: AppSelectOption[] = [
  { value: 'personal', label: 'Solo yo' },
  { value: 'home', label: 'Compartida' },
];

export function limaDate(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export function followingDate(day: string): string {
  const next = new Date(`${day}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
}
