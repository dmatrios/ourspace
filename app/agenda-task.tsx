'use client';

import { useState } from 'react';
import { AgendaColors } from './agenda-colors';
import { GlassButton, GlassSelector } from './design/components';
import { AppInput, AppSelect, AppTextarea, AppTimeInput } from './ui-fields';
import type { AgendaItem } from '../lib/planner-sources';
import styles from './agenda.module.css';

export type TaskFields = {
  color_id?: string | null;
  title: string; space_id: string | null; due_on: string | null; due_time: string | null; end_time: string | null;
  priority: 'low' | 'medium' | 'high'; status: 'pending' | 'in_progress' | 'done'; requirements: string | null;
};
export type AgendaTask = TaskFields & { id: string; completed: boolean };

export function AgendaTaskForm({ task, day, spaceId, shared, busy, onSave, items }: {
  task?: AgendaTask; day: string; spaceId: string | null; shared: boolean; busy: boolean;
  onSave: (fields: TaskFields) => Promise<void>; items: AgendaItem[];
}) {
  const [date, setDate] = useState(task ? task.due_on ?? '' : day);
  const [start, setStart] = useState(task?.due_time?.slice(0, 5) ?? '');
  const [end, setEnd] = useState(task?.end_time?.slice(0, 5) ?? '');
  const [scope, setScope] = useState(task ? !!task.space_id : shared);
  const [priority, setPriority] = useState(task?.priority ?? 'medium');
  const [status, setStatus] = useState(task?.status ?? 'pending');
  const [color, setColor] = useState(task?.color_id ?? null);
  const [message, setMessage] = useState('');
  const conflict = date && start && items.find(item => item.day === date && item.start && !item.done &&
    !(item.source === 'task' && item.id === task?.id) && item.start < (end || start + ':59') && (item.end ?? item.start + ':59') > start);
  return <form className={styles.editor} onSubmit={async event => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const title = String(data.get('title') ?? '').trim();
    if (!title || (end && (!start || end <= start)) || (scope && !spaceId)) {
      setMessage('Revisa el título, el horario y el ámbito.');
      return;
    }
    try {
      await onSave({ title, color_id: color, space_id: scope ? spaceId : null, due_on: date || null, due_time: date && start || null,
        end_time: date && end || null, priority, status, requirements: String(data.get('requirements') ?? '').trim() || null });
    } catch { setMessage('No se pudo guardar la tarea. Revisa los permisos y la conexión.'); }
  }}>
    <AppInput label="Tarea" name="title" maxLength={160} defaultValue={task?.title} required />
    <AgendaColors value={color} onChange={setColor} />
    {spaceId && !task && <GlassSelector label="Ámbito" value={scope ? 'shared' : 'personal'} onChange={value => setScope(value === 'shared')}
      options={[{ value: 'personal', label: 'Personal' }, { value: 'shared', label: 'Pareja' }]} />}
    {task && <small>{task.space_id ? 'Pareja' : 'Personal'}</small>}
    <div className={styles.fields}>
      <AppSelect label="Prioridad" name="priority" value={priority} onValueChange={value => setPriority(value as TaskFields['priority'])}
        options={[{ value: 'high', label: 'Alta' }, { value: 'medium', label: 'Normal' }, { value: 'low', label: 'Baja' }]} />
      <AppSelect label="Estado" name="status" value={status} onValueChange={value => setStatus(value as TaskFields['status'])}
        options={[{ value: 'pending', label: 'Pendiente' }, { value: 'in_progress', label: 'En curso' }, { value: 'done', label: 'Hecha' }]} />
    </div>
    <AppInput type="date" label="Fecha (opcional)" value={date} onChange={event => {
      setDate(event.target.value);
      if (!event.target.value) { setStart(''); setEnd(''); }
    }} />
    {date && <div className={styles.fields}>
      <AppTimeInput label="Inicio" value={start} onChange={value => { setStart(value); if (!value) setEnd(''); }} clearable />
      <AppTimeInput label="Fin" value={end} onChange={setEnd} disabled={!start} clearable />
    </div>}
    <AppTextarea label="Requisitos" name="requirements" defaultValue={task?.requirements ?? ''} maxLength={500} />
    {conflict && <p className={styles.warning}>Se cruza con {conflict.title}.</p>}
    {message && <p role="alert">{message}</p>}
    <GlassButton disabled={busy} type="submit">{conflict ? 'Guardar con solapamiento' : task ? 'Guardar cambios' : 'Guardar tarea'}</GlassButton>
  </form>;
}
