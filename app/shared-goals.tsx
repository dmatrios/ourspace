'use client';
import { LoadError } from './load-state';
import { confirmAction } from './confirm-action';

import { AppDateInput, AppInput, AppLabel, AppTextarea, AppSelect, type AppSelectOption } from './ui-fields';

import AppToast from './app-toast';
import StatusBadge from './status-badge';

import { useState, type FormEvent } from 'react';
import { connect } from '../lib/supabase';

type Client = NonNullable<ReturnType<typeof connect>>;
const unitOptions: AppSelectOption[] = [
  { value: 'soles', label: 'Soles (S/)' }, { value: 'días', label: 'Días' },
  { value: 'veces', label: 'Veces' }, { value: 'horas', label: 'Horas' },
  { value: 'pasos', label: 'Pasos' }, { value: 'kilómetros', label: 'Kilómetros' },
  { value: 'libros', label: 'Libros' }, { value: 'porcentaje', label: 'Porcentaje' },
];
export type SharedGoal = { id: string; space_id: string; title: string; description: string;
  target_value: number | string; current_value: number | string; unit: string; due_on: string | null;
  revision: number; created_at: string };

export function goalPercent(goal: SharedGoal) {
  return Math.min(100, Math.round(Number(goal.current_value) / Number(goal.target_value) * 100));
}

export function activeGoals(goals: SharedGoal[], spaceId: string | null) {
  return goals.filter(goal => goal.space_id === spaceId && goalPercent(goal) < 100)
    .sort((a, b) => (a.due_on ?? '9999').localeCompare(b.due_on ?? '9999') || a.id.localeCompare(b.id));
}

export function overallGoalPercent(goals: SharedGoal[]) {
  return goals.length ? Math.round(goals.reduce((sum, goal) => sum + goalPercent(goal), 0) / goals.length) : 0;
}

export default function SharedGoals({ client, userId, spaceId, canEdit, goals, onSaved, readError, startNew = false }: {
  client: Client; userId: string; spaceId: string | null; canEdit: boolean; goals: SharedGoal[];
  onSaved: () => Promise<void>; readError: boolean; startNew?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [screen, setScreen] = useState<'list' | 'new'>(startNew ? 'new' : 'list');
  const [editing, setEditing] = useState<string | null>(null);
  const [newUnit, setNewUnit] = useState('veces');
  const [editUnit, setEditUnit] = useState('veces');
  const sorted = [...goals].sort((a, b) => Number(goalPercent(a) === 100) - Number(goalPercent(b) === 100)
    || (a.due_on ?? '9999-12-31').localeCompare(b.due_on ?? '9999-12-31') || a.created_at.localeCompare(b.created_at));

  async function act(operation: () => Promise<void>, success: string) {
    setBusy(true); setMessage('');
    try { await operation(); await onSaved(); setMessage(success); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'No se pudo guardar. Revisa la conexión.'); }
    finally { setBusy(false); }
  }

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!spaceId || !canEdit) return;
    const form = event.currentTarget; const data = new FormData(form);
    void act(async () => {
      const { error } = await client.from('shared_goals').insert({
        space_id: spaceId, created_by: userId, title: String(data.get('title') ?? '').trim(),
        description: String(data.get('description') ?? '').trim(), target_value: data.get('target_value'),
        current_value: 0, unit: newUnit, due_on: data.get('due_on') || null,
      });
      if (error) throw error;
      form.reset();
    }, 'Meta compartida creada.');
  }

  function update(goal: SharedGoal, values: Record<string, unknown>, success: string) {
    void act(async () => {
      const { data, error } = await client.from('shared_goals').update(values).eq('id', goal.id)
        .eq('revision', goal.revision).select('id').maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('La meta cambió en otro dispositivo. Recarga sus datos antes de editarla.');
      setEditing(null);
    }, success);
  }

  return <section className="panel shared-goals lav-child">
    <h1>Metas de los dos</h1>
    {message && <AppToast message={message} setMessage={setMessage} />}
    {readError && <LoadError onRetry={() => { void onSaved().catch(() => setMessage('No pudimos actualizar las metas. Inténtalo nuevamente.')); }} />}
    {!canEdit ? <p>Vincúlense para empezar a seguir metas compartidas.</p> : <>
      <nav className="section-tabs" aria-label="Pantallas de metas">
        <button type="button" className="secondary" aria-current={screen === 'list' ? 'page' : undefined} onClick={() => setScreen('list')}>Seguimiento</button>
        <button type="button" className="secondary" aria-current={screen === 'new' ? 'page' : undefined} onClick={() => setScreen('new')}>+ Nueva meta</button>
      </nav>
      {screen === 'list' ? <>
      {(!readError || goals.length > 0) && <div className="goal-overview">
        <strong>{overallGoalPercent(goals)}% de avance conjunto</strong>
        <progress value={overallGoalPercent(goals)} max={100} data-tone={overallGoalPercent(goals) === 100 ? 'done' : overallGoalPercent(goals) > 0 ? 'progress' : 'pending'} aria-label="Avance conjunto de metas" />
        <span>{goals.filter((goal) => goalPercent(goal) === 100).length} de {goals.length} metas completadas</span>
      </div>}
      <h2>Seguimiento</h2>
      {sorted.length === 0 ? readError ? null : <div className="empty-state"><p>Aún no tienen metas.</p><button type="button" onClick={() => setScreen('new')}>Crear la primera</button></div>
        : <ul className="goal-list">{sorted.map((goal) => {
          const percent = goalPercent(goal);
          return <li key={goal.id}>
            <div className="goal-heading"><h3>{goal.title}</h3><StatusBadge tone={percent === 100 ? 'done' : percent > 0 ? 'progress' : 'pending'}>{percent === 100 ? 'Cumplida' : percent > 0 ? 'En progreso' : 'Pendiente'} · {percent}%</StatusBadge></div>
            {goal.description && <p>{goal.description}</p>}
            <progress value={percent} max={100} data-tone={percent === 100 ? 'done' : percent > 0 ? 'progress' : 'pending'} aria-label={`Avance de ${goal.title}`} />
            <p>{Number(goal.current_value).toLocaleString('es-PE')} de {Number(goal.target_value).toLocaleString('es-PE')} {goal.unit}
              {goal.due_on ? ` · Para ${new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${goal.due_on}T00:00:00Z`))}` : ''}</p>
            {percent === 100 ? <p className="goal-done">¡Meta cumplida! Su casa lo celebra.</p> : <button type="button" disabled={busy}
              onClick={() => update(goal, { current_value: Math.min(Number(goal.target_value),
                Math.round(Number(goal.current_value) * 100 + 100) / 100) }, 'Avance guardado.')}>+ 1 {goal.unit}</button>}
            <button type="button" className="text-button" aria-expanded={editing === goal.id} onClick={() => {
              setEditing(editing === goal.id ? null : goal.id); setEditUnit(goal.unit);
            }}>
              {editing === goal.id ? 'Cerrar edición' : 'Editar meta y avance'}</button>
            {editing === goal.id && <form className="goal-form" onSubmit={(event) => { event.preventDefault(); const data = new FormData(event.currentTarget);
              const target = Number(data.get('target_value')); const current = Number(data.get('current_value'));
              if (current > target) { setMessage('El avance no puede superar la meta.'); return; }
              update(goal, { title: String(data.get('title') ?? '').trim(), description: String(data.get('description') ?? '').trim(),
                target_value: target, current_value: current, unit: editUnit, due_on: data.get('due_on') || null },
              'Meta actualizada.'); }}>
              <AppLabel>Nombre<AppInput name="title" maxLength={160} defaultValue={goal.title} required /></AppLabel>
              <AppLabel>Meta numérica<AppInput name="target_value" type="number" min="0.01" step="0.01" defaultValue={goal.target_value} required /></AppLabel>
              <AppLabel>Avance actual<AppInput name="current_value" type="number" min="0" step="0.01" defaultValue={goal.current_value} required /></AppLabel>
              <AppSelect label="Unidad" name="unit" value={editUnit} options={unitOptions.some((option) => option.value === editUnit)
                ? unitOptions : [...unitOptions, { value: editUnit, label: editUnit }]} onValueChange={setEditUnit} />
              <AppLabel>Fecha deseada<AppDateInput name="due_on" defaultValue={goal.due_on ?? ''} /></AppLabel>
              <AppLabel className="goal-description">Cómo lo harán<AppTextarea name="description" maxLength={500} rows={2} defaultValue={goal.description} /></AppLabel>
              <button disabled={busy}>Guardar cambios</button>
            </form>}
            <button type="button" className="text-button" disabled={busy} onClick={async () => {
              if (!await confirmAction(`¿Eliminar la meta «${goal.title}»?`)) return;
              void act(async () => { const { data, error } = await client.from('shared_goals').delete().eq('id', goal.id)
                .eq('revision', goal.revision).select('id').maybeSingle();
                if (error) throw error;
                if (!data) throw new Error('La meta cambió. Recarga antes de eliminarla.');
              }, 'Meta eliminada.');
            }}>Eliminar meta</button>
          </li>;
        })}</ul>}
      </> : <>
      <h2>Nueva meta</h2>
      <form className="goal-form" onSubmit={create}>
        <AppLabel>¿Qué quieren lograr?<AppInput name="title" maxLength={160} placeholder="Ej. Ahorrar para un viaje" required /></AppLabel>
        <AppLabel>Meta numérica<AppInput name="target_value" type="number" min="0.01" step="0.01" placeholder="100" required /></AppLabel>
        <AppSelect label="Unidad" name="unit" value={newUnit} options={unitOptions} onValueChange={setNewUnit} />
        <details className="form-more"><summary>Fecha y plan (opcional)</summary><div>
          <AppLabel>Fecha deseada<AppDateInput name="due_on" /></AppLabel>
          <AppLabel>Cómo lo harán<AppTextarea name="description" maxLength={500} rows={2}
            placeholder="¿Qué cuenta como progreso?" /></AppLabel>
        </div></details>
        <button disabled={busy}>Crear meta</button>
      </form>
      </>}
    </>}
  </section>;
}
