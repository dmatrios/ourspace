'use client';

import { useState } from 'react';
import { GlassButton, GlassSelector } from './design/components';
import { GoalCard } from './goal-card';
import { amount, goalType, kinds, stepCount, units, type GoalFund, type GoalType, type SharedGoal } from './goal-data';
import { GoalLibrary } from './goal-library';
import { LavenderIcon } from './lavender-ui';
import { AppDateInput, AppInput, AppLabel, AppSelect, AppTextarea } from './ui-fields';
import styles from './goals.module.css';

export function GoalForm({ initial, spaceId, funds, goals, busy, onSave }: {
  initial: SharedGoal; spaceId: string | null; funds: GoalFund[]; goals: SharedGoal[]; busy: boolean;
  onSave: (goal: SharedGoal) => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [library, setLibrary] = useState(false);
  const [error, setError] = useState('');
  const kind = goalType(draft);
  const steps = draft.steps ?? [];
  const fund = funds.find(item => item.id === draft.fund_id);
  const linked = Boolean(draft.fund_id);
  const editableFund = !initial.fund_id && !Number(initial.current_value);
  const available = funds.filter(item => item.space_id === draft.space_id && (item.id === initial.fund_id ||
    (item.active && !goals.some(goal => goal.fund_id === item.id && goal.id !== draft.id))));
  function change(fields: Partial<SharedGoal>) {
    setDraft(current => ({ ...current, ...fields }));
    setError('');
  }
  const preview = kind === 'steps' ? { ...draft, current_value: stepCount(draft), target_value: steps.length } : draft;
  if (library) return <GoalLibrary goal={draft} onBack={() => setLibrary(false)}
    onSelect={fields => { change(fields); setLibrary(false); }} />;

  return <form className={styles.stack} onSubmit={event => {
    event.preventDefault();
    if (!draft.title.trim()) return setError('Escribe un título.');
    if ((kind === 'mixed' || kind === 'steps') && (!steps.length || steps.some(step => !step.title.trim()))) {
      return setError('Agrega al menos un paso y completa su nombre.');
    }
    if (!linked && Number(preview.current_value) > Number(preview.target_value)) return setError('El avance supera el objetivo.');
    onSave({ ...preview, title: preview.title.trim(), description: preview.description.trim(),
      steps: kind === 'steps' || kind === 'mixed' ? steps.map(step => ({ ...step, title: step.title.trim() })) : [] });
  }}>
    <GoalCard goal={preview} />
    <GlassButton variant="secondary" onClick={() => setLibrary(true)}>
      <LavenderIcon name="photo" />{draft.illustration || draft.has_photo ? 'Cambiar ilustración' : 'Elegir ilustración'}
    </GlassButton>
    <AppInput required label="Título" maxLength={160} placeholder="Ej. Viaje juntos a la playa" value={draft.title}
      onChange={event => change({ title: event.target.value })} />
    <strong>Ámbito</strong>
    <GlassSelector label="Ámbito" value={draft.space_id ? 'shared' : 'personal'} options={[
      { value: 'personal', label: 'Personal', disabled: Boolean(initial.fund_id) },
      { value: 'shared', label: 'Pareja', disabled: !spaceId || Boolean(initial.fund_id) },
    ]} onChange={scope => change({ space_id: scope === 'shared' ? spaceId : null, fund_id: null,
      current_value: linked ? 0 : draft.current_value })} />
    {draft.space_id !== initial.space_id && <small>{draft.space_id ? 'Tu pareja podrá ver la meta, sus aportes y su foto.' : 'Solo tú podrás ver esta meta.'}</small>}
    <strong>Tipo</strong>
    <GlassSelector<GoalType> label="Tipo" value={kind} options={kinds.map(option => ({
      ...option, disabled: linked && option.value !== 'mixed' && option.value !== 'savings',
    }))} onChange={value => change({ kind: value, unit: value === 'numeric' ? 'veces' : value === 'steps' ? 'pasos' : 'soles' })} />
    {kind === 'numeric' && <AppSelect name="unit" label="Unidad" value={draft.unit}
      options={[...new Set([...units, draft.unit])].map(value => ({ value, label: value }))}
      onValueChange={unit => change({ unit, kind: unit === 'soles' ? 'savings' : 'numeric' })} />}
    {kind !== 'steps' && <>
      <div className={styles.pair}>
        <AppInput label={kind === 'numeric' ? 'Objetivo' : 'Monto objetivo (S/)'} type="number" min="0.01"
          step="0.01" max="9999999999.99" required value={draft.target_value || ''}
          onChange={event => change({ target_value: event.target.value })} />
        <AppInput label={linked ? 'Saldo del fondo' : kind === 'numeric' ? 'Avance actual' : initial.created_at ? 'Ahorro actual' : 'Ahorro inicial'}
          type="number" min="0" max="9999999999.99" step="0.01" required disabled={linked}
          value={draft.current_value} onChange={event => change({ current_value: event.target.value })} />
      </div>
      {draft.unit === 'soles' && (linked || (editableFund && available.length > 0)) && <>
        <AppSelect label="Fondo vinculado" name="fund" value={draft.fund_id || 'none'}
          options={[{ value: 'none', label: 'Sin fondo' }, ...available.map(item => ({
            value: item.id, label: item.name + ' · ' + amount(item.balance, 'soles'),
          }))]} onValueChange={value => {
            if (initial.fund_id) return;
            const next = available.find(item => item.id === value);
            change({ fund_id: next?.id ?? null, current_value: next?.balance ?? 0 });
          }} />
        {linked && <small>El saldo de {fund?.name || 'este fondo'} se usa directamente. Cada aporte se registra una vez en el fondo.</small>}
      </>}
    </>}
    {(kind === 'mixed' || kind === 'steps') && <>
      <strong>Pasos</strong>
      {steps.map((step, index) => <div key={index} className={styles.step}>
        <input type="checkbox" aria-label={'Completar paso ' + (index + 1)} checked={step.done}
          onChange={event => change({ steps: steps.map((item, i) => i === index ? { ...item, done: event.target.checked } : item) })} />
        <AppInput required maxLength={140} aria-label={'Paso ' + (index + 1)} placeholder="Actividad pendiente" value={step.title}
          onChange={event => change({ steps: steps.map((item, i) => i === index ? { ...item, title: event.target.value } : item) })} />
        <GlassButton variant="icon" aria-label="Quitar paso" onClick={() => change({ steps: steps.filter((_, i) => i !== index) })}>×</GlassButton>
      </div>)}
      <GlassButton variant="secondary" disabled={steps.length >= 80}
        onClick={() => change({ steps: [...steps, { title: '', done: false }] })}>+ Agregar paso</GlassButton>
    </>}
    <AppLabel>Fecha objetivo<AppDateInput name="due_on" value={draft.due_on} onChange={value => change({ due_on: value })} /></AppLabel>
    <AppTextarea label="Descripción" rows={2} maxLength={500} value={draft.description}
      onChange={event => change({ description: event.target.value })} />
    {error && <p role="alert">{error}</p>}
    <GlassButton type="submit" disabled={busy}>{busy ? 'Guardando…' : initial.created_at ? 'Guardar cambios' : 'Guardar meta'}</GlassButton>
  </form>;
}
